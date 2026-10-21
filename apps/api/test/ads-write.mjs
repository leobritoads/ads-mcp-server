import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyActionFailure } from '../build/ads-write.js';

test('Google Ads validation errors are recorded as definitive failures', () => {
  const failure = { errors: [{ message: 'Resource name is missing.', error_code: { request_error: 'RESOURCE_NAME_MISSING' } }] };
  assert.deepEqual(classifyActionFailure(failure), { status: 'failed', code: 'google_ads.RESOURCE_NAME_MISSING' });
});

test('unverified or transport outcomes remain uncertain', () => {
  assert.deepEqual(classifyActionFailure(new Error('pause_not_verified')), { status: 'uncertain', code: 'pause_not_verified' });
  assert.deepEqual(classifyActionFailure(new Error('network timeout')), { status: 'uncertain', code: 'transport_or_unknown' });
});
