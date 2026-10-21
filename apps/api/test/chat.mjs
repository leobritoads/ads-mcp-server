import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerChat, executeReadTool } from '../build/chat.js';

const google = { id: 'google-1', client_id: 'client-1', client_name: 'Cliente A', platform: 'google_ads', account_id: '1234567890', label: 'Teste' };
const meta = { id: 'meta-1', client_id: 'client-2', client_name: 'Cliente B', platform: 'meta_ads', account_id: 'act_123456789', label: 'Teste' };

test('chat tools reject mutations and cross-platform calls before contacting ad APIs', async () => {
  await assert.rejects(executeReadTool('mutate_google_ads', '{}', [google]), /não permitida/);
  await assert.rejects(executeReadTool('query_google_ads', '{"account_ref":"google-1","query":"DELETE FROM campaign LIMIT 1"}', [google]), /não permitida/);
  await assert.rejects(executeReadTool('query_google_ads', '{"account_ref":"google-1","query":"SELECT campaign.id FROM campaign; DELETE LIMIT 1"}', [google]), /não permitida/);
  await assert.rejects(executeReadTool('get_campaign_performance', '{"account_ref":"meta-1","date_preset":"last_7d"}', [google]), /fora do seu acesso/);
  await assert.rejects(executeReadTool('get_campaign_performance', '{"account_ref":"meta-1","date_preset":"maximum"}', [meta]), /não permitida/);
  assert.deepEqual((await executeReadTool('list_accounts', '{}', [google])).accounts.map(x => x.client), ['Cliente A']);
});

test('chat exposes only authorized read tools to a member and does not store provider conversation', async () => {
  const previousFetch = global.fetch;
  const previousKey = process.env.OPENAI_API_KEY;
  let request;
  process.env.OPENAI_API_KEY = 'unit-test-key';
  global.fetch = async (_url, options) => {
    request = JSON.parse(options.body);
    return { ok: true, json: async () => ({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'Resposta de teste' }] }] }) };
  };
  try {
    assert.equal(await answerChat([{ role: 'user', content: 'Antes' }], 'Agora', [google]), 'Resposta de teste');
    assert.equal(request.store, false);
    assert.equal(request.tools.some(tool => tool.name === 'list_accounts'), true);
    assert.equal(request.tools.some(tool => tool.name === 'propose_pause_campaign'), false);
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
      ? { output: [{ type: 'function_call', name: 'propose_pause_campaign', call_id: 'call_1', arguments: JSON.stringify({ account_ref: 'google-1', campaign_id: '123456', reason: 'Solicitado pelo usuário' }) }] }
      : { output: [{ type: 'message', content: [{ type: 'output_text', text: 'Proposta aguardando aprovação.' }] }] } };
  };
  try {
    const answer = await answerChat([], 'Pause a campanha 123456', [google, meta], async (account, id, reason) => {
      proposals.push({ account: account.id, id, reason }); return 'proposal-1';
    });
    assert.match(answer, /aguardando aprovação/);
    assert.deepEqual(proposals, [{ account: 'google-1', id: '123456', reason: 'Solicitado pelo usuário' }]);
    assert.equal(requests[0].tools.some(tool => tool.name === 'propose_pause_campaign'), true);
    assert.equal(requests[0].tools.some(tool => tool.name === 'pause_campaign'), false);
    assert.deepEqual(JSON.parse(requests[1].input.at(-1).output), { proposal_id: 'proposal-1', status: 'pending_approval', account_ref: 'google-1' });
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});

test('performance request without a successful platform query never returns invented metrics', async () => {
  const previousFetch = global.fetch;
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'unit-test-key';
  global.fetch = async () => ({ ok: true, json: async () => ({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'O gasto foi 999 reais.' }] }] }) });
  try {
    const answer = await answerChat([], 'Qual foi o desempenho da conta?', [google]);
    assert.match(answer, /Não consegui obter métricas verificadas/);
    assert.doesNotMatch(answer, /999/);
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});
