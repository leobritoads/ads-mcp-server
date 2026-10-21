import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { timingSafeEqual, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { hashPassword, hashToken, newSessionToken, verifyPassword } from './auth';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { answerChat, chatConfigured, AdAccount } from './chat';
import { pauseCampaign, classifyActionFailure } from './ads-write';

const host = process.env.APP_HOST || '127.0.0.1';
const port = Number(process.env.APP_PORT || '3000');
const apiKey = process.env.APP_API_KEY;
const databaseUrl = process.env.DATABASE_URL;
const publicOrigin = process.env.APP_PUBLIC_ORIGIN;

if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('APP_PORT inválida');
if (!apiKey || Buffer.byteLength(apiKey) < 32) throw new Error('APP_API_KEY precisa ter pelo menos 32 bytes');
if (!databaseUrl) throw new Error('DATABASE_URL é obrigatório');
if (publicOrigin && (!/^https?:\/\//.test(publicOrigin) || new URL(publicOrigin).origin !== publicOrigin)) throw new Error('APP_PUBLIC_ORIGIN inválida');

const pool = new Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 5000 });

function send(response: ServerResponse, status: number, data: unknown, headers: Record<string, string> = {}) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...headers
  });
  response.end(JSON.stringify(data));
}

function internalAuthorized(request: IncomingMessage): boolean {
  const supplied = request.headers.authorization?.replace(/^Bearer /i, '') || '';
  const expectedBytes = Buffer.from(apiKey!);
  const suppliedBytes = Buffer.from(supplied);
  return suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}

type Actor = { id: string | null; role: 'admin' | 'member'; sessionId: string | null; method: 'internal' | 'bearer' | 'cookie' };

function cookieToken(request: IncomingMessage): string | null {
  const value = request.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith('tm_session='))?.slice(11);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

function sameOrigin(request: IncomingMessage): boolean {
  const origin = request.headers.origin;
  if (!origin) return false;
  try {
    if (publicOrigin) return origin === publicOrigin;
    return new URL(origin).host === request.headers.host;
  } catch { return false; }
}

function sessionCookie(token: string, maxAge: number): string {
  return `tm_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${publicOrigin?.startsWith('https://') ? '; Secure' : ''}`;
}

async function actorFor(request: IncomingMessage): Promise<Actor | null> {
  if (internalAuthorized(request)) return { id: null, role: 'admin', sessionId: null, method: 'internal' };
  const bearer = request.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
  const token = bearer || cookieToken(request);
  if (!token) return null;
  const result = await pool.query(
    `SELECT s.id AS session_id, u.id, u.role FROM user_sessions s
     JOIN app_users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.status = 'active'`,
    [hashToken(token)]
  );
  if (!result.rows[0]) return null;
  return { id: result.rows[0].id, role: result.rows[0].role, sessionId: result.rows[0].session_id, method: bearer ? 'bearer' : 'cookie' };
}

async function canAccessClient(actor: Actor, clientId: string): Promise<boolean> {
  if (actor.role === 'admin') return true;
  const result = await pool.query('SELECT 1 FROM user_client_access WHERE user_id = $1 AND client_id = $2', [actor.id, clientId]);
  return result.rowCount === 1;
}

const loginAttempts = new Map<string, { count: number; until: number }>();
const chatAttempts = new Map<string, { count: number; until: number }>();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fakeHash = 'scrypt:00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';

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
  const url = new URL(request.url || '/', 'http://localhost');
  const path = url.pathname;

  const asset = path === '/' ? ['index.html', 'text/html; charset=utf-8'] :
    path === '/app.js' ? ['app.js', 'text/javascript; charset=utf-8'] :
    path === '/styles.css' ? ['styles.css', 'text/css; charset=utf-8'] : null;
  if (request.method === 'GET' && asset) {
    try {
      const body = await readFile(resolve(__dirname, '../public', asset[0]));
      response.writeHead(200, {
        'content-type': asset[1], 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
        'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
      });
      response.end(body);
    } catch { send(response, 500, { error: 'asset_unavailable' }); }
    return;
  }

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
  try {
    if (request.method === 'POST' && (path === '/auth/login' || path === '/auth/browser-login')) {
      const browserLogin = path === '/auth/browser-login';
      if (browserLogin && !sameOrigin(request)) { send(response, 403, { error: 'invalid_origin' }); return; }
      const body = await readJson(request);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length > 1024 || !password) {
        send(response, 400, { error: 'invalid_credentials' });
        return;
      }
      const now = Date.now();
      const attempts = loginAttempts.get(email);
      if (attempts && attempts.until > now && attempts.count >= 5) {
        send(response, 429, { error: 'too_many_attempts' });
        return;
      }
      const result = await pool.query('SELECT id, name, email, role, password_hash FROM app_users WHERE email = $1 AND status = $2', [email, 'active']);
      const user = result.rows[0];
      const valid = await verifyPassword(password, user?.password_hash || fakeHash);
      if (!user || !valid) {
        if (loginAttempts.size > 10_000) {
          for (const [key, entry] of loginAttempts) if (entry.until <= now) loginAttempts.delete(key);
          if (loginAttempts.size > 10_000) loginAttempts.delete(loginAttempts.keys().next().value!);
        }
        loginAttempts.set(email, { count: attempts && attempts.until > now ? attempts.count + 1 : 1, until: now + 15 * 60_000 });
        send(response, 401, { error: 'invalid_credentials' });
        return;
      }
      loginAttempts.delete(email);
      const token = newSessionToken();
      const session = await pool.query(
        `INSERT INTO user_sessions (id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, now() + interval '7 days') RETURNING expires_at`,
        [randomUUID(), user.id, hashToken(token)]
      );
      send(response, 200, {
        ...(browserLogin ? {} : { token }), expires_at: session.rows[0].expires_at,
        user: { id: user.id, name: user.name, email: user.email, role: user.role }
      }, browserLogin ? { 'set-cookie': sessionCookie(token, 604800) } : {});
      return;
    }

    const actor = await actorFor(request);
    if (!actor) {
      send(response, 401, { error: 'unauthorized' });
      return;
    }
    if (actor.method === 'cookie' && !['GET', 'HEAD'].includes(request.method || '') && !sameOrigin(request)) {
      send(response, 403, { error: 'invalid_origin' }); return;
    }
    if (request.method === 'GET' && path === '/auth/me') {
      if (!actor.id) { send(response, 403, { error: 'user_session_required' }); return; }
      const result = await pool.query('SELECT id, name, email, role FROM app_users WHERE id = $1', [actor.id]);
      send(response, 200, { user: result.rows[0] });
      return;
    }
    if (request.method === 'GET' && path === '/chat/config') {
      if (!actor.id) { send(response, 403, { error: 'user_session_required' }); return; }
      send(response, 200, { enabled: chatConfigured(), model: process.env.OPENAI_MODEL || 'gpt-5.4-mini' }); return;
    }
    if (request.method === 'GET' && path === '/chat/actions') {
      if (!actor.id || actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
      const clientId = url.searchParams.get('client_id'), accountId = url.searchParams.get('account_id');
      if ((clientId && !uuidPattern.test(clientId)) || (accountId && !uuidPattern.test(accountId))) { send(response, 422, { error: 'invalid_chat_context' }); return; }
      const result = await pool.query(
        `SELECT a.id, a.kind, a.campaign_id, a.reason, a.status, a.result, a.created_at, a.decided_at, a.completed_at,
                c.label AS account_label, c.platform, cl.name AS client_name
         FROM chat_actions a JOIN client_ad_accounts c ON c.id = a.account_id JOIN clients cl ON cl.id = a.client_id
         WHERE ($1::uuid IS NULL OR a.client_id = $1) AND ($2::uuid IS NULL OR a.account_id = $2)
         ORDER BY a.created_at DESC LIMIT 30`,
        [clientId || null, accountId || null]
      );
      send(response, 200, { actions: result.rows }); return;
    }
    const chatActionMatch = path.match(/^\/chat\/actions\/([0-9a-f-]{36})\/(approve|reject)$/i);
    if (chatActionMatch && request.method === 'POST') {
      if (!actor.id || actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
      const id = chatActionMatch[1], decision = chatActionMatch[2];
      if (!uuidPattern.test(id)) { send(response, 422, { error: 'invalid_action' }); return; }
      const result = await pool.query(
        `UPDATE chat_actions SET status = $2, decided_by = $3, decided_at = now()
         WHERE id = $1 AND status = 'pending'
         RETURNING id, account_id, client_id, campaign_id`,
        [id, decision === 'reject' ? 'rejected' : 'executing', actor.id]
      );
      const action = result.rows[0];
      if (!action) { send(response, 409, { error: 'action_not_pending' }); return; }
      if (decision === 'reject') { send(response, 200, { status: 'rejected' }); return; }
      const linked = await pool.query('SELECT platform, account_id, label FROM client_ad_accounts WHERE id = $1 AND client_id = $2', [action.account_id, action.client_id]);
      if (!linked.rows[0]) {
        await pool.query("UPDATE chat_actions SET status = 'uncertain', result = $2, completed_at = now() WHERE id = $1", [id, JSON.stringify({ error: 'account_not_found' })]);
        send(response, 409, { error: 'account_not_found' }); return;
      }
      try {
        const outcome = await pauseCampaign(linked.rows[0] as AdAccount, action.campaign_id);
        await pool.query("UPDATE chat_actions SET status = 'succeeded', result = $2, completed_at = now() WHERE id = $1", [id, JSON.stringify(outcome)]);
        send(response, 200, { status: 'succeeded' }); return;
      } catch (error) {
        const failure = classifyActionFailure(error);
        await pool.query('UPDATE chat_actions SET status = $2, result = $3, completed_at = now() WHERE id = $1', [id, failure.status, JSON.stringify({ error_code: failure.code })]);
        console.error('Ad action failed', id, failure.status, failure.code);
        send(response, 502, { error: failure.status === 'failed' ? 'action_failed' : 'action_uncertain', code: failure.code }); return;
      }
    }
    if ((request.method === 'GET' || request.method === 'POST') && path === '/chat/messages') {
      if (!actor.id) { send(response, 403, { error: 'user_session_required' }); return; }
      const body = request.method === 'POST' ? await readJson(request) : null;
      const clientId = request.method === 'POST' ? body?.client_id : url.searchParams.get('client_id');
      const accountId = request.method === 'POST' ? body?.account_id : url.searchParams.get('account_id');
      if ((clientId != null && (typeof clientId !== 'string' || !uuidPattern.test(clientId))) ||
          (accountId != null && (typeof accountId !== 'string' || !uuidPattern.test(accountId)))) {
        send(response, 422, { error: 'invalid_chat_context' }); return;
      }
      if (accountId && !clientId) { send(response, 422, { error: 'invalid_chat_context' }); return; }
      if (clientId && !await canAccessClient(actor, clientId)) { send(response, 403, { error: 'forbidden' }); return; }
      const accountsResult = await pool.query(
        `SELECT a.id, a.client_id, cl.name AS client_name, a.platform, a.account_id, a.label
         FROM client_ad_accounts a JOIN clients cl ON cl.id = a.client_id
         WHERE cl.status = 'active' AND ($1::uuid IS NULL OR a.client_id = $1)
           AND ($2::uuid IS NULL OR a.id = $2)
           AND ($3::boolean OR EXISTS (SELECT 1 FROM user_client_access uca WHERE uca.user_id = $4 AND uca.client_id = cl.id))
         ORDER BY cl.name, a.platform, a.label LIMIT 500`,
        [clientId || null, accountId || null, actor.role === 'admin', actor.id]
      );
      const accounts = accountsResult.rows as AdAccount[];
      if (accountId && !accounts.length) { send(response, 404, { error: 'account_not_found' }); return; }
      if (request.method === 'GET') {
        const result = await pool.query(
          'SELECT id, role, content, created_at FROM chat_messages WHERE user_id = $1 AND client_id IS NOT DISTINCT FROM $2 AND account_id IS NOT DISTINCT FROM $3 ORDER BY sequence DESC LIMIT 100',
          [actor.id, clientId, accountId || null]
        );
        send(response, 200, { messages: result.rows.reverse() }); return;
      }
      if (!chatConfigured()) { send(response, 503, { error: 'ai_not_configured' }); return; }
      const message = body?.message;
      if (typeof message !== 'string' || !message.trim() || message.length > 4000) { send(response, 422, { error: 'invalid_chat_message' }); return; }
      const now = Date.now();
      const attempt = chatAttempts.get(actor.id);
      if (attempt && attempt.until > now && attempt.count >= 10) { send(response, 429, { error: 'chat_rate_limited' }); return; }
      if (chatAttempts.size > 10_000) for (const [key, value] of chatAttempts) if (value.until <= now) chatAttempts.delete(key);
      chatAttempts.set(actor.id, { count: attempt && attempt.until > now ? attempt.count + 1 : 1, until: now + 60_000 });
      const history = await pool.query(
        'SELECT role, content FROM chat_messages WHERE user_id = $1 AND client_id IS NOT DISTINCT FROM $2 AND account_id IS NOT DISTINCT FROM $3 ORDER BY sequence DESC LIMIT 20',
        [actor.id, clientId, accountId || null]
      );
      let answer: string;
      try {
        const propose = actor.role === 'admin' ? async (account: AdAccount, campaignId: string, reason: string) => {
          const id = randomUUID();
          await pool.query(
            "INSERT INTO chat_actions (id, proposed_by, client_id, account_id, kind, campaign_id, reason) VALUES ($1,$2,$3,$4,'pause_campaign',$5,$6)",
            [id, actor.id, account.client_id, account.id, campaignId, reason]
          );
          return id;
        } : undefined;
        answer = await answerChat(history.rows.reverse(), message.trim(), accounts, propose);
      }
      catch (error) {
        console.error('Chat failed', error instanceof Error ? error.message : 'unknown');
        send(response, 502, { error: 'ai_unavailable' }); return;
      }
      const ids = [randomUUID(), randomUUID()];
      const result = await pool.query(
        `INSERT INTO chat_messages (id, user_id, client_id, account_id, role, content)
         VALUES ($1,$3,$4,$5,'user',$6), ($2,$3,$4,$5,'assistant',$7)
         RETURNING id, role, content, created_at`,
        [ids[0], ids[1], actor.id, clientId, accountId || null, message.trim(), answer]
      );
      send(response, 201, { messages: result.rows }); return;
    }
    if (request.method === 'POST' && path === '/auth/logout') {
      if (!actor.sessionId) { send(response, 403, { error: 'user_session_required' }); return; }
      await pool.query('UPDATE user_sessions SET revoked_at = now() WHERE id = $1', [actor.sessionId]);
      send(response, 200, { status: 'logged_out' }, { 'set-cookie': sessionCookie('', 0) });
      return;
    }
    if (request.method === 'GET' && path === '/users') {
      if (actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
      const result = await pool.query('SELECT id, name, email, role, status, created_at FROM app_users ORDER BY name LIMIT 500');
      send(response, 200, { users: result.rows }); return;
    }
    if (request.method === 'POST' && path === '/users') {
      if (actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
      const body = await readJson(request);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !validName(body.name) ||
          typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 1024 ||
          (body.role !== 'admin' && body.role !== 'member')) {
        send(response, 422, { error: 'invalid_user' }); return;
      }
      const result = await pool.query(
        'INSERT INTO app_users (id, email, name, password_hash, role) VALUES ($1, $2, $3, $4, $5) RETURNING id, email, name, role, status, created_at',
        [randomUUID(), email, body.name.trim(), await hashPassword(body.password), body.role]
      );
      send(response, 201, { user: result.rows[0] }); return;
    }
    const clientMatch = path.match(/^\/clients\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
    if (clientMatch && request.method === 'PATCH') {
      if (actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
      const body = await readJson(request);
      if ((body.name !== undefined && !validName(body.name)) || (body.status !== undefined && body.status !== 'active' && body.status !== 'archived') || (body.name === undefined && body.status === undefined)) {
        send(response, 422, { error: 'invalid_client' }); return;
      }
      const result = await pool.query('UPDATE clients SET name = COALESCE($2, name), status = COALESCE($3, status) WHERE id = $1 RETURNING id, name, status, created_at',
        [clientMatch[1], typeof body.name === 'string' ? body.name.trim() : null, body.status || null]);
      if (!result.rows[0]) { send(response, 404, { error: 'client_not_found' }); return; }
      send(response, 200, { client: result.rows[0] }); return;
    }
    if (clientMatch && request.method === 'GET') {
      if (!await canAccessClient(actor, clientMatch[1])) { send(response, 403, { error: 'forbidden' }); return; }
      const result = await pool.query('SELECT id, name, status, created_at FROM clients WHERE id = $1', [clientMatch[1]]);
      if (!result.rows[0]) { send(response, 404, { error: 'client_not_found' }); return; }
      send(response, 200, { client: result.rows[0] }); return;
    }
    const accessListMatch = path.match(/^\/clients\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/access$/i);
    if (accessListMatch && request.method === 'GET') {
      if (actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
      const result = await pool.query('SELECT user_id FROM user_client_access WHERE client_id = $1', [accessListMatch[1]]);
      send(response, 200, { user_ids: result.rows.map(row => row.user_id) }); return;
    }
    const accessMatch = path.match(/^\/clients\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/access\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
    if (accessMatch && request.method === 'PUT') {
      if (actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
      await pool.query('INSERT INTO user_client_access (user_id, client_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [accessMatch[2], accessMatch[1]]);
      send(response, 200, { status: 'granted' }); return;
    }
    if (accessMatch && request.method === 'DELETE') {
      if (actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
      await pool.query('DELETE FROM user_client_access WHERE user_id = $1 AND client_id = $2', [accessMatch[2], accessMatch[1]]);
      send(response, 200, { status: 'revoked' }); return;
    }
    if (request.method === 'GET' && path === '/clients') {
      const result = actor.role === 'admin'
        ? await pool.query('SELECT id, name, status, created_at FROM clients ORDER BY name LIMIT 500')
        : await pool.query('SELECT c.id, c.name, c.status, c.created_at FROM clients c JOIN user_client_access a ON a.client_id = c.id WHERE a.user_id = $1 ORDER BY c.name LIMIT 500', [actor.id]);
      send(response, 200, { clients: result.rows });
      return;
    }
    if (request.method === 'POST' && path === '/clients') {
      if (actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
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
      if (!await canAccessClient(actor, accountsMatch[1])) { send(response, 403, { error: 'forbidden' }); return; }
      const result = await pool.query('SELECT id, platform, account_id, label, created_at FROM client_ad_accounts WHERE client_id = $1 ORDER BY platform, label LIMIT 500', [accountsMatch[1]]);
      send(response, 200, { accounts: result.rows });
      return;
    }
    if (accountsMatch && request.method === 'POST') {
      if (actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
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
    const accountMatch = path.match(/^\/clients\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/accounts\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
    if (accountMatch && request.method === 'DELETE') {
      if (actor.role !== 'admin') { send(response, 403, { error: 'forbidden' }); return; }
      const result = await pool.query('DELETE FROM client_ad_accounts WHERE client_id = $1 AND id = $2 RETURNING id', [accountMatch[1], accountMatch[2]]);
      if (!result.rows[0]) { send(response, 404, { error: 'account_not_found' }); return; }
      send(response, 200, { status: 'removed' }); return;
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
      send(response, 409, { error: 'already_exists' });
      return;
    }
    console.error('Request failed', error);
    send(response, 500, { error: 'internal_error' });
  }
});

server.listen(port, host, () => console.log(`Traffic Manager API listening on ${host}:${port}`));
