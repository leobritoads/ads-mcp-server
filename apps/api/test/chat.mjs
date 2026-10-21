import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerChat, executeReadTool } from '../build/chat.js';

const google = { platform: 'google_ads', account_id: '1234567890', label: 'Teste' };
const meta = { platform: 'meta_ads', account_id: 'act_123456789', label: 'Teste' };

test('chat tools reject mutations and cross-platform calls before contacting ad APIs', async () => {
  await assert.rejects(executeReadTool('mutate_google_ads', '{}', google), /não permitida/);
  await assert.rejects(executeReadTool('query_google_ads', '{"query":"DELETE FROM campaign"}', google), /não permitida/);
  await assert.rejects(executeReadTool('query_google_ads', '{"query":"SELECT campaign.id FROM campaign; DELETE"}', google), /não permitida/);
  await assert.rejects(executeReadTool('list_meta_campaigns', '{"date_preset":"last_7d"}', google), /não permitida/);
  await assert.rejects(executeReadTool('list_meta_campaigns', '{"date_preset":"maximum"}', meta), /não permitida/);
});

test('chat sends no write tools or stored conversation to the AI provider', async () => {
  const previousFetch = global.fetch;
  const previousKey = process.env.OPENAI_API_KEY;
  let request;
  process.env.OPENAI_API_KEY = 'unit-test-key';
  global.fetch = async (_url, options) => {
    request = JSON.parse(options.body);
    return { ok: true, json: async () => ({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'Resposta de teste' }] }] }) };
  };
  try {
    assert.equal(await answerChat([{ role: 'user', content: 'Antes' }], 'Agora', null), 'Resposta de teste');
    assert.equal(request.store, false);
    assert.deepEqual(request.tools, []);
    assert.equal(request.input.at(-1).content, 'Agora');
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});

test('pause command creates a proposal and never executes a mutation during chat', async () => {
  const previousFetch = global.fetch;
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'unit-test-key';
  const requests = [];
  const proposals = [];
  global.fetch = async (_url, options) => {
    const request = JSON.parse(options.body);
    requests.push(request);
    return { ok: true, json: async () => requests.length === 1
      ? { output: [{ type: 'function_call', name: 'propose_pause_campaign', call_id: 'call_1', arguments: JSON.stringify({ campaign_id: '123456', reason: 'Solicitado pelo usuário' }) }] }
      : { output: [{ type: 'message', content: [{ type: 'output_text', text: 'Proposta aguardando aprovação.' }] }] } };
  };
  try {
    const answer = await answerChat([], 'Pause a campanha 123456', google, async (id, reason) => {
      proposals.push({ id, reason }); return 'proposal-1';
    });
    assert.match(answer, /aguardando aprovação/);
    assert.deepEqual(proposals, [{ id: '123456', reason: 'Solicitado pelo usuário' }]);
    assert.equal(requests[0].tools.some(tool => tool.name === 'propose_pause_campaign'), true);
    assert.equal(requests[0].tools.some(tool => tool.name === 'pause_campaign'), false);
    assert.deepEqual(JSON.parse(requests[1].input.at(-1).output), { proposal_id: 'proposal-1', status: 'pending_approval' });
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});
