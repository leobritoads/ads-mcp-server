import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { resolve } from 'node:path';

test('health is public and client routes require the API key', async () => {
  const port = 34000 + Math.floor(Math.random() * 1000);
  const apiKey = 'test-key-with-at-least-thirty-two-bytes';
  const child = spawn(process.execPath, [resolve('build/server.js')], {
    env: {
      ...process.env,
      APP_HOST: '127.0.0.1',
      APP_PORT: String(port),
      APP_API_KEY: apiKey,
      DATABASE_URL: 'postgresql://unused:unused@127.0.0.1:1/unused'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    let ready = false;
    child.stdout.on('data', chunk => {
      if (chunk.toString().includes('listening')) ready = true;
    });
    for (let attempt = 0; attempt < 50 && !ready; attempt++) {
      if (child.exitCode !== null) throw new Error('API process exited');
      await delay(50);
    }
    assert.equal(ready, true, 'API did not start');

    const health = await fetch('http://127.0.0.1:' + port + '/health');
    assert.equal(health.status, 200);
    assert.equal((await health.json()).status, 'ok');

    const page = await fetch('http://127.0.0.1:' + port + '/');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
    assert.match(await page.text(), /id="login-form"/);
    const script = await fetch('http://127.0.0.1:' + port + '/app.js');
    assert.equal(script.status, 200);
    assert.match(await script.text(), /auth\/browser-login/);

    const readiness = await fetch('http://127.0.0.1:' + port + '/ready');
    assert.equal(readiness.status, 503);
    assert.equal((await readiness.json()).status, 'unavailable');

    const denied = await fetch('http://127.0.0.1:' + port + '/clients');
    assert.equal(denied.status, 401);

    const invalidLogin = await fetch('http://127.0.0.1:' + port + '/auth/login', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'invalid', password: 'x' })
    });
    assert.equal(invalidLogin.status, 400);

    const blockedBrowserLogin = await fetch('http://127.0.0.1:' + port + '/auth/browser-login', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
      body: JSON.stringify({ email: 'someone@example.com', password: 'password' })
    });
    assert.equal(blockedBrowserLogin.status, 403);

    const deniedAdmin = await fetch('http://127.0.0.1:' + port + '/auth/me', {
      headers: { authorization: 'Bearer ' + apiKey }
    });
    assert.equal(deniedAdmin.status, 403);

    const invalidClient = await fetch('http://127.0.0.1:' + port + '/clients', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'A' })
    });
    assert.equal(invalidClient.status, 422);

    const invalidAccount = await fetch('http://127.0.0.1:' + port + '/clients/00000000-0000-0000-0000-000000000000/accounts', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ platform: 'meta_ads', account_id: '123456789', label: 'Conta' })
    });
    assert.equal(invalidAccount.status, 422);

    const missing = await fetch('http://127.0.0.1:' + port + '/missing', {
      headers: { authorization: 'Bearer ' + apiKey }
    });
    assert.equal(missing.status, 404);
  } finally {
    child.kill();
  }
});
