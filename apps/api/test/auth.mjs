import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword, verifyPassword, newSessionToken, hashToken } from '../build/auth.js';

test('password hashing uses a random salt and rejects incorrect passwords', async () => {
  const first = await hashPassword('a-long-example-password');
  const second = await hashPassword('a-long-example-password');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('a-long-example-password', first), true);
  assert.equal(await verifyPassword('incorrect-password', first), false);
  assert.equal(await verifyPassword('anything', 'invalid-hash'), false);
});

test('session tokens are random and only their hashes need to be stored', () => {
  const first = newSessionToken();
  const second = newSessionToken();
  assert.notEqual(first, second);
  assert.equal(first.length, 43);
  assert.match(hashToken(first), /^[0-9a-f]{64}$/);
  assert.notEqual(hashToken(first), hashToken(second));
});
