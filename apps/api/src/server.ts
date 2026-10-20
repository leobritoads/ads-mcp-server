import { createServer } from 'node:http';

const host = process.env.APP_HOST || '127.0.0.1';
const port = Number(process.env.APP_PORT || '3000');

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('APP_PORT precisa ser um número entre 1 e 65535');
}

const server = createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify({ status: 'ok', service: 'traffic-manager-api' }));
    return;
  }

  response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify({ error: 'not_found' }));
});

server.listen(port, host, () => {
  console.log(`Traffic Manager API listening on ${host}:${port}`);
});
