import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { timingSafeEqual, randomUUID } from 'node:crypto';
import { Pool } from 'pg';

const host = process.env.APP_HOST || '127.0.0.1';
const port = Number(process.env.APP_PORT || '3000');
const apiKey = process.env.APP_API_KEY;
const databaseUrl = process.env.DATABASE_URL;

if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('APP_PORT inválida');
if (!apiKey || Buffer.byteLength(apiKey) < 32) throw new Error('APP_API_KEY precisa ter pelo menos 32 bytes');
if (!databaseUrl) throw new Error('DATABASE_URL é obrigatório');

const pool = new Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 5000 });

function send(response: ServerResponse, status: number, data: unknown) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  response.end(JSON.stringify(data));
}

function authorized(request: IncomingMessage): boolean {
  const supplied = request.headers.authorization?.replace(/^Bearer /i, '') || '';
  const expectedBytes = Buffer.from(apiKey!);
  const suppliedBytes = Buffer.from(supplied);
  return suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > 16_384) throw new Error('body_too_large');
    chunks.push(bytes);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new Error('invalid_json');
  }
}

function validName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 2 && value.trim().length <= 160;
}

const server = createServer(async (request, response) => {
  const path = new URL(request.url || '/', 'http://localhost').pathname;

  if (request.method === 'GET' && path === '/health') {
    send(response, 200, { status: 'ok', service: 'traffic-manager-api' });
    return;
  }
  if (request.method === 'GET' && path === '/ready') {
    try {
      await pool.query('SELECT 1');
      send(response, 200, { status: 'ready' });
    } catch {
      send(response, 503, { status: 'unavailable' });
    }
    return;
  }
  if (!authorized(request)) {
    send(response, 401, { error: 'unauthorized' });
    return;
  }

  try {
    if (request.method === 'GET' && path === '/clients') {
      const result = await pool.query('SELECT id, name, status, created_at FROM clients ORDER BY name LIMIT 500');
      send(response, 200, { clients: result.rows });
      return;
    }
    if (request.method === 'POST' && path === '/clients') {
      const body = await readJson(request);
      if (!validName(body.name)) {
        send(response, 422, { error: 'invalid_name' });
        return;
      }
      const result = await pool.query('INSERT INTO clients (id, name) VALUES ($1, $2) RETURNING id, name, status, created_at', [randomUUID(), body.name.trim()]);
      send(response, 201, { client: result.rows[0] });
      return;
    }

    const accountsMatch = path.match(/^\/clients\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/accounts$/i);
    if (accountsMatch && request.method === 'GET') {
      const result = await pool.query('SELECT id, platform, account_id, label, created_at FROM client_ad_accounts WHERE client_id = $1 ORDER BY platform, label LIMIT 500', [accountsMatch[1]]);
      send(response, 200, { accounts: result.rows });
      return;
    }
    if (accountsMatch && request.method === 'POST') {
      const body = await readJson(request);
      const validAccountId = (body.platform === 'google_ads' && typeof body.account_id === 'string' && /^[0-9]{10}$/.test(body.account_id)) ||
        (body.platform === 'meta_ads' && typeof body.account_id === 'string' && /^act_[0-9]{5,20}$/.test(body.account_id));
      if (!validAccountId ||
          !validName(body.label)) {
        send(response, 422, { error: 'invalid_account' });
        return;
      }
      const result = await pool.query(
        'INSERT INTO client_ad_accounts (id, client_id, platform, account_id, label) VALUES ($1, $2, $3, $4, $5) RETURNING id, platform, account_id, label, created_at',
        [randomUUID(), accountsMatch[1], body.platform, body.account_id, body.label.trim()]
      );
      send(response, 201, { account: result.rows[0] });
      return;
    }
    send(response, 404, { error: 'not_found' });
  } catch (error) {
    if (error instanceof Error && (error.message === 'body_too_large' || error.message === 'invalid_json')) {
      send(response, error.message === 'body_too_large' ? 413 : 400, { error: error.message });
      return;
    }
    const code = (error as { code?: string }).code;
    if (code === '23503') {
      send(response, 404, { error: 'client_not_found' });
      return;
    }
    if (code === '23505') {
      send(response, 409, { error: 'account_already_linked' });
      return;
    }
    console.error('Request failed', error);
    send(response, 500, { error: 'internal_error' });
  }
});

server.listen(port, host, () => console.log(`Traffic Manager API listening on ${host}:${port}`));
