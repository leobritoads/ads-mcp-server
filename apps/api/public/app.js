const $ = (selector) => document.querySelector(selector);
const state = { user: null, clients: [], users: [], accounts: [], access: [], view: 'overview', selected: null, search: '', filter: 'all', chatClientId: '', chatAccountId: '', chatAccounts: [], chatMessages: [], chatActions: [], chatEnabled: false };
const content = $('#content');

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function initials(name) { return String(name || '?').trim().slice(0, 2).toUpperCase(); }
function niceDate(value) { return value ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value)) : '—'; }
function toast(message, error = false) {
  const element = $('#toast'); element.textContent = message; element.classList.toggle('error', error); element.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { element.hidden = true; }, 4200);
}
const errors = { unauthorized: 'Sua sessão terminou. Entre novamente.', invalid_credentials: 'E-mail ou senha incorretos.', too_many_attempts: 'Muitas tentativas. Aguarde 15 minutos.', already_exists: 'Este registro já existe.', invalid_account: 'Revise o ID e o nome da conta.', invalid_name: 'Informe um nome com pelo menos 2 caracteres.', invalid_user: 'Revise os dados do usuário. A senha deve ter ao menos 12 caracteres.', forbidden: 'Você não tem permissão para esta ação.', ai_not_configured: 'Configure OPENAI_API_KEY no Coolify para ativar o chat.', ai_unavailable: 'A IA está indisponível no momento. Tente novamente.', chat_rate_limited: 'Limite temporário de mensagens. Aguarde um minuto.', action_not_pending: 'Esta proposta já foi decidida.', action_uncertain: 'A execução teve resultado incerto. Confira a campanha na plataforma antes de tentar outra ação.' };
async function api(path, options = {}) {
  const response = await fetch(path, { credentials: 'same-origin', ...options, headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/browser-login') showLogin();
    throw new Error(errors[data.error] || 'Não foi possível concluir a solicitação.');
  }
  return data;
}
function showLogin() {
  state.user = null; $('#app-view').hidden = true; $('#login-view').hidden = false;
  $('#login-password').value = ''; $('#login-error').hidden = true;
}
function showApp() {
  $('#login-view').hidden = true; $('#app-view').hidden = false;
  const name = state.user?.name || 'Usuário';
  $('#sidebar-name').textContent = name; $('#sidebar-role').textContent = state.user?.role === 'admin' ? 'Administrador' : 'Membro da equipe';
  $('#sidebar-avatar').textContent = initials(name); $('#top-avatar').textContent = initials(name);
  $('#nav-team').hidden = state.user?.role !== 'admin';
  render();
}
async function loadClients() {
  const data = await api('/clients'); state.clients = data.clients;
  $('#nav-client-count').textContent = state.clients.length;
}
async function loadUsers() { if (state.user?.role === 'admin') state.users = (await api('/users')).users; }
async function openClient(id) {
  state.selected = id; state.view = 'detail'; render();
  try {
    const [accounts, access] = await Promise.all([
      api(`/clients/${id}/accounts`),
      state.user.role === 'admin' ? api(`/clients/${id}/access`) : Promise.resolve({ user_ids: [] })
    ]);
    if (state.selected !== id) return;
    state.accounts = accounts.accounts; state.access = access.user_ids; render();
  } catch (error) { toast(error.message, true); }
}
function pageTitle(kicker, title, subtitle, actions = '') {
  return `<div class="page-heading"><div><p class="eyebrow">${kicker}</p><h1>${title}</h1><p>${subtitle}</p></div><div class="heading-actions">${actions}</div></div>`;
}
function stat(label, value, foot, symbol) {
  return `<div class="stat-card"><div class="stat-head"><span>${label}</span><span class="stat-icon">${symbol}</span></div><div class="stat-value">${value}</div><div class="stat-foot">${foot}</div></div>`;
}
function clientTable(clients) {
  if (!clients.length) return `<div class="empty-state"><div class="empty-illustration">▤</div><h3>Nenhum cliente por aqui</h3><p>Cadastre um cliente para começar a organizar suas contas e sua equipe.</p>${state.user.role === 'admin' ? '<button class="button primary" data-action="new-client">Adicionar cliente</button>' : ''}</div>`;
  return `<div class="table-wrap"><table><thead><tr><th>CLIENTE</th><th>STATUS</th><th>CRIADO EM</th><th></th></tr></thead><tbody>${clients.map(client => `<tr><td><div class="client-cell"><span class="client-logo">${esc(initials(client.name))}</span><strong>${esc(client.name)}</strong></div></td><td><span class="badge ${client.status === 'archived' ? 'archived' : ''}">${client.status === 'archived' ? 'Arquivado' : 'Ativo'}</span></td><td>${niceDate(client.created_at)}</td><td><button class="table-action" data-action="open-client" data-id="${esc(client.id)}">Ver detalhes →</button></td></tr>`).join('')}</tbody></table></div>`;
}
function overview() {
  const active = state.clients.filter(c => c.status === 'active');
  const actions = state.user.role === 'admin' ? '<button class="button primary" data-action="new-client">＋ Novo cliente</button>' : '';
  return `${pageTitle('VISÃO GERAL', `Olá, ${esc(state.user.name.split(' ')[0])} 👋`, 'Acompanhe o que está organizado no seu workspace.', actions)}
    <div class="stats">${stat('Clientes ativos', active.length, 'Clientes em operação', '▤')}${stat('Total de clientes', state.clients.length, 'Cadastrados no workspace', '▦')}${stat('Seu acesso', state.user.role === 'admin' ? 'Admin' : 'Membro', state.user.role === 'admin' ? 'Controle completo' : 'Clientes autorizados', '◎')}</div>
    <section class="panel"><div class="panel-header"><div><h2>Clientes recentes</h2><p>Selecione um cliente para ver suas contas e permissões.</p></div><button class="button small" data-action="show-clients">Ver todos →</button></div>${clientTable(state.clients.slice(0, 5))}</section>`;
}
function clientList() {
  const actions = state.user.role === 'admin' ? '<button class="button primary" data-action="new-client">＋ Novo cliente</button>' : '';
  const filtered = state.clients.filter(client => (state.filter === 'all' || client.status === state.filter) && client.name.toLowerCase().includes(state.search.toLowerCase()));
  return `${pageTitle('CARTEIRA', 'Clientes', 'Organize seus clientes e as contas de anúncios vinculadas.', actions)}
    <div class="toolbar"><input id="client-search" class="search-input" type="search" placeholder="Buscar cliente..." value="${esc(state.search)}" aria-label="Buscar cliente"><div class="tabs"><button class="tab ${state.filter === 'all' ? 'active' : ''}" data-filter="all">Todos</button><button class="tab ${state.filter === 'active' ? 'active' : ''}" data-filter="active">Ativos</button><button class="tab ${state.filter === 'archived' ? 'active' : ''}" data-filter="archived">Arquivados</button></div></div>
    <section class="panel"><div class="panel-header"><div><h2>Todos os clientes</h2><p>${filtered.length} ${filtered.length === 1 ? 'cliente encontrado' : 'clientes encontrados'}</p></div></div>${clientTable(filtered)}</section>`;
}
function detail() {
  const client = state.clients.find(c => c.id === state.selected);
  if (!client) return `<div class="empty-state"><h3>Cliente não encontrado</h3><button class="button" data-action="show-clients">Voltar</button></div>`;
  const admin = state.user.role === 'admin';
  const accountRows = state.accounts.length ? state.accounts.map(account => `<div class="team-row"><span class="client-logo">${account.platform === 'google_ads' ? 'G' : 'M'}</span><div><strong>${esc(account.label)}</strong><small>${account.platform === 'google_ads' ? 'Google Ads' : 'Meta Ads'} · ${esc(account.account_id)}</small></div>${admin ? `<button class="button icon danger" title="Remover conta" aria-label="Remover conta ${esc(account.label)}" data-action="remove-account" data-id="${esc(account.id)}">×</button>` : ''}</div>`).join('') : `<div class="empty-state"><div class="empty-illustration">▦</div><h3>Sem contas vinculadas</h3><p>Adicione uma conta Google Ads ou Meta Ads para organizar este cliente.</p></div>`;
  const memberRows = state.users.filter(user => user.role === 'member' && user.status === 'active').map(user => `<div class="team-row"><span class="avatar">${esc(initials(user.name))}</span><div><strong>${esc(user.name)}</strong><small>${esc(user.email)}</small></div><button class="toggle ${state.access.includes(user.id) ? 'on' : ''}" title="${state.access.includes(user.id) ? 'Revogar acesso' : 'Conceder acesso'}" aria-label="Acesso de ${esc(user.name)}" aria-pressed="${state.access.includes(user.id)}" data-action="toggle-access" data-id="${esc(user.id)}"></button></div>`).join('');
  return `<button class="back-link" data-action="show-clients">← Voltar para clientes</button>${pageTitle('DETALHES DO CLIENTE', `<span class="detail-title"><span class="client-logo">${esc(initials(client.name))}</span>${esc(client.name)}</span>`, 'Contas de anúncios e acesso da equipe em um só lugar.')}
    <div class="detail-grid"><div class="stack"><section class="panel"><div class="panel-header"><div><h2>Contas de anúncios</h2><p>${state.accounts.length} ${state.accounts.length === 1 ? 'conta vinculada' : 'contas vinculadas'}</p></div></div><div class="panel-body">${accountRows}${admin ? `<div class="divider"></div><form id="account-form"><div class="field-row"><label class="field">Plataforma<select name="platform" required><option value="google_ads">Google Ads</option><option value="meta_ads">Meta Ads</option></select></label><label class="field">ID da conta<input name="account_id" required placeholder="1234567890 ou act_12345"></label></div><label class="field">Nome de identificação<input name="label" required minlength="2" maxlength="160" placeholder="Ex.: Conta principal"></label><div class="form-actions"><button class="button primary" type="submit">Vincular conta</button></div></form>` : ''}</div></section></div>
    <div class="stack"><section class="panel"><div class="panel-header"><div><h2>Informações</h2><p>Dados gerais do cliente</p></div><span class="badge ${client.status === 'archived' ? 'archived' : ''}">${client.status === 'archived' ? 'Arquivado' : 'Ativo'}</span></div><div class="panel-body">${admin ? `<form id="client-edit-form"><label class="field">Nome do cliente<input name="name" value="${esc(client.name)}" required minlength="2" maxlength="160"></label><label class="field">Status<select name="status"><option value="active" ${client.status === 'active' ? 'selected' : ''}>Ativo</option><option value="archived" ${client.status === 'archived' ? 'selected' : ''}>Arquivado</option></select></label><div class="form-actions"><button class="button small" type="submit">Salvar alterações</button></div></form>` : `<div class="secondary-text">Cadastrado em ${niceDate(client.created_at)}</div>`}</div></section>${admin ? `<section class="panel"><div class="panel-header"><div><h2>Acesso da equipe</h2><p>Defina quem pode visualizar este cliente</p></div></div><div class="panel-body">${memberRows || '<p class="muted">Nenhum membro cadastrado.</p>'}<div class="note-box">Administradores têm acesso a todos os clientes. Membros visualizam somente os clientes liberados aqui.</div></div></section>` : ''}</div></div>`;
}
function team() {
  const rows = state.users.length ? state.users.map(user => `<tr><td><div class="client-cell"><span class="avatar">${esc(initials(user.name))}</span><div><strong>${esc(user.name)}</strong><div class="secondary-text">${esc(user.email)}</div></div></div></td><td><span class="badge blue">${user.role === 'admin' ? 'Administrador' : 'Membro'}</span></td><td>${niceDate(user.created_at)}</td></tr>`).join('') : '';
  return `${pageTitle('PESSOAS', 'Equipe', 'Gerencie quem participa do workspace e o acesso aos clientes.')}
    <div class="detail-grid"><section class="panel"><div class="panel-header"><div><h2>Pessoas cadastradas</h2><p>${state.users.length} ${state.users.length === 1 ? 'usuário' : 'usuários'} no workspace</p></div></div><div class="table-wrap"><table><thead><tr><th>USUÁRIO</th><th>PAPEL</th><th>DESDE</th></tr></thead><tbody>${rows}</tbody></table></div></section><section class="panel"><div class="panel-header"><div><h2>Adicionar pessoa</h2><p>Convide um membro criando seu acesso inicial.</p></div></div><div class="panel-body"><form id="user-form"><label class="field">Nome completo<input name="name" required minlength="2" maxlength="160" placeholder="Nome do colaborador"></label><label class="field">E-mail<input name="email" type="email" required placeholder="pessoa@empresa.com"></label><label class="field">Papel<select name="role"><option value="member">Membro</option><option value="admin">Administrador</option></select></label><label class="field">Senha inicial<input name="password" type="password" required minlength="12" autocomplete="new-password" placeholder="Mínimo de 12 caracteres"></label><div class="form-actions"><button class="button primary" type="submit">Criar usuário</button></div></form><div class="divider"></div><div class="note-box">Compartilhe a senha inicial com a pessoa por um canal seguro. O envio de convites por e-mail ainda não está disponível.</div></div></section></div>`;
}
function chat() {
  const clients = state.clients.filter(client => client.status === 'active');
  const clientOptions = clients.map(client => `<option value="${esc(client.id)}" ${state.chatClientId === client.id ? 'selected' : ''}>${esc(client.name)}</option>`).join('');
  const accountOptions = state.chatAccounts.map(account => `<option value="${esc(account.id)}" ${state.chatAccountId === account.id ? 'selected' : ''}>${esc(account.platform === 'google_ads' ? 'Google Ads' : 'Meta Ads')} · ${esc(account.label)}</option>`).join('');
  const messages = state.chatMessages.length ? state.chatMessages.map(item => `<div class="chat-message ${item.role === 'user' ? 'from-user' : 'from-assistant'}"><span class="chat-author">${item.role === 'user' ? 'Você' : 'Assistente'}</span><div>${esc(item.content)}</div></div>`).join('') : '<div class="chat-empty">Escolha uma conta e pergunte sobre campanhas, desempenho ou próximos passos.</div>';
  const actionCards = state.user.role === 'admin' && state.chatAccountId ? state.chatActions.map(item => `<div class="chat-action"><div><strong>Pausar campanha ${esc(item.campaign_id)}</strong><span class="badge ${item.status === 'succeeded' ? '' : 'blue'}">${esc(({ pending: 'Aguardando aprovação', executing: 'Executando', succeeded: 'Concluída', rejected: 'Rejeitada', uncertain: 'Verificar na plataforma' })[item.status] || item.status)}</span></div><p>${esc(item.platform === 'google_ads' ? 'Google Ads' : 'Meta Ads')} · ${esc(item.account_label)} · ${esc(item.reason)}</p>${item.status === 'pending' ? `<div class="chat-action-buttons"><button class="button small primary" data-action="approve-chat-action" data-id="${esc(item.id)}">Confirmar pausa</button><button class="button small" data-action="reject-chat-action" data-id="${esc(item.id)}">Rejeitar</button></div>` : ''}</div>`).join('') : '';
  return `${pageTitle('ASSISTENTE IA', 'Converse com seus dados', 'Pergunte sobre uma conta de anúncios e consulte métricas pelo chat.')}
    <section class="panel chat-panel"><div class="chat-context"><label class="field">Cliente<select id="chat-client" ${clients.length ? '' : 'disabled'}>${clientOptions || '<option value="">Cadastre um cliente primeiro</option>'}</select></label><label class="field">Conta de anúncios<select id="chat-account" ${clients.length ? '' : 'disabled'}><option value="">Sem conta · estratégia geral</option>${accountOptions}</select></label></div>
    <div class="chat-notice">As consultas são somente leitura. Administradores podem pedir a pausa de uma campanha; ela só é executada após confirmação explícita abaixo. Mensagens e dados consultados são enviados à OpenAI.</div>
    ${actionCards ? `<div class="chat-actions"><h2>Comandos propostos</h2>${actionCards}</div>` : ''}
    <div id="chat-log" class="chat-log" aria-live="polite">${messages}</div>
    <form id="chat-form" class="chat-compose"><textarea name="message" maxlength="4000" rows="3" placeholder="Ex.: Quais campanhas tiveram mais cliques nos últimos 7 dias?" aria-label="Mensagem" required ${!state.chatEnabled || !clients.length ? 'disabled' : ''}></textarea><button class="button primary" type="submit" ${!state.chatEnabled || !clients.length ? 'disabled' : ''}>Enviar ↗</button></form>
    ${state.chatEnabled ? '' : '<p class="chat-setup">O chat aguarda a configuração de OPENAI_API_KEY no Coolify.</p>'}</section>`;
}
async function loadChatMessages() {
  if (!state.chatClientId) { state.chatMessages = []; state.chatActions = []; render(); return; }
  const params = new URLSearchParams({ client_id: state.chatClientId });
  if (state.chatAccountId) params.set('account_id', state.chatAccountId);
  state.chatMessages = (await api(`/chat/messages?${params}`)).messages;
  state.chatActions = state.user.role === 'admin' && state.chatAccountId ? (await api(`/chat/actions?${params}`)).actions : [];
  render();
  $('#chat-log')?.scrollTo(0, $('#chat-log').scrollHeight);
}
async function loadChatContext() {
  state.chatEnabled = (await api('/chat/config')).enabled;
  const active = state.clients.filter(client => client.status === 'active');
  if (!active.some(client => client.id === state.chatClientId)) state.chatClientId = active[0]?.id || '';
  state.chatAccounts = state.chatClientId ? (await api(`/clients/${state.chatClientId}/accounts`)).accounts : [];
  if (!state.chatAccounts.some(account => account.id === state.chatAccountId)) state.chatAccountId = '';
  await loadChatMessages();
}
function newClient() {
  return `${pageTitle('CARTEIRA', 'Novo cliente', 'Cadastre um cliente para vincular suas contas de anúncios.')}
    <section class="panel narrow-panel"><div class="panel-header"><div><h2>Informações do cliente</h2><p>Você poderá editar depois.</p></div></div><div class="panel-body"><form id="client-form"><label class="field">Nome do cliente<input name="name" required minlength="2" maxlength="160" autofocus placeholder="Ex.: Empresa Alpha"></label><div class="form-actions"><button class="button" type="button" data-action="show-clients">Cancelar</button><button class="button primary" type="submit">Criar cliente</button></div></form></div></section>`;
}
function render() {
  if (!state.user) return;
  const labels = { overview: 'Visão geral', clients: 'Clientes', detail: 'Cliente', team: 'Equipe', new: 'Novo cliente', chat: 'Assistente IA' };
  $('#breadcrumb-current').textContent = labels[state.view];
  for (const view of ['overview', 'clients', 'chat', 'team']) $(`#nav-${view}`).classList.toggle('active', state.view === view || (view === 'clients' && ['detail', 'new'].includes(state.view)));
  content.innerHTML = ({ overview, clients: clientList, detail, team, new: newClient, chat })[state.view]();
}
async function navigate(view) {
  state.view = view; state.selected = null;
  if (view === 'team') await loadUsers();
  if (view === 'chat') await loadChatContext();
  render(); content.focus();
}
$('#login-form').addEventListener('submit', async event => {
  event.preventDefault(); const button = event.target.querySelector('button[type=submit]'); button.disabled = true;
  $('#login-error').hidden = true;
  try {
    const data = await api('/auth/browser-login', { method: 'POST', body: JSON.stringify({ email: $('#login-email').value, password: $('#login-password').value }) });
    state.user = data.user; await Promise.all([loadClients(), loadUsers()]); showApp();
  } catch (error) { $('#login-error').textContent = error.message; $('#login-error').hidden = false; }
  finally { button.disabled = false; }
});
$('#logout-button').addEventListener('click', async () => {
  try { await api('/auth/logout', { method: 'POST' }); } catch (error) { toast(error.message, true); }
  showLogin();
});
for (const view of ['overview', 'clients', 'chat', 'team']) $(`#nav-${view}`).addEventListener('click', () => navigate(view).catch(error => toast(error.message, true)));
content.addEventListener('change', async event => {
  try {
    if (event.target.id === 'chat-client') { state.chatClientId = event.target.value; state.chatAccountId = ''; await loadChatContext(); }
    if (event.target.id === 'chat-account') { state.chatAccountId = event.target.value; await loadChatMessages(); }
  } catch (error) { toast(error.message, true); }
});
content.addEventListener('input', event => {
  if (event.target.id === 'client-search') {
    const position = event.target.selectionStart; state.search = event.target.value; render();
    const input = $('#client-search'); input.focus(); input.setSelectionRange(position, position);
  }
});
content.addEventListener('click', async event => {
  const filter = event.target.closest('[data-filter]');
  if (filter) { state.filter = filter.dataset.filter; render(); return; }
  const button = event.target.closest('[data-action]'); if (!button) return;
  try {
    const action = button.dataset.action;
    if (action === 'show-clients') await navigate('clients');
    if (action === 'new-client') await navigate('new');
    if (action === 'open-client') await openClient(button.dataset.id);
    if (action === 'approve-chat-action' || action === 'reject-chat-action') {
      const proposal = state.chatActions.find(item => item.id === button.dataset.id && item.status === 'pending');
      if (!proposal) throw new Error('Esta proposta já foi decidida.');
      if (action === 'approve-chat-action' && !confirm(`Pausar a campanha ${proposal.campaign_id} na conta ${proposal.account_label} (${proposal.platform === 'google_ads' ? 'Google Ads' : 'Meta Ads'})?`)) return;
      button.disabled = true;
      try { await api(`/chat/actions/${proposal.id}/${action === 'approve-chat-action' ? 'approve' : 'reject'}`, { method: 'POST' }); toast(action === 'approve-chat-action' ? 'Pausa solicitada. Confira o status da campanha.' : 'Proposta rejeitada.'); }
      finally { await loadChatMessages(); }
    }
    if (action === 'remove-account') {
      if (!confirm('Remover esta conta do cliente?')) return;
      await api(`/clients/${state.selected}/accounts/${button.dataset.id}`, { method: 'DELETE' });
      state.accounts = (await api(`/clients/${state.selected}/accounts`)).accounts; render(); toast('Conta removida.');
    }
    if (action === 'toggle-access') {
      const granted = state.access.includes(button.dataset.id);
      await api(`/clients/${state.selected}/access/${button.dataset.id}`, { method: granted ? 'DELETE' : 'PUT' });
      state.access = (await api(`/clients/${state.selected}/access`)).user_ids; render(); toast(granted ? 'Acesso revogado.' : 'Acesso concedido.');
    }
  } catch (error) { toast(error.message, true); }
});
content.addEventListener('submit', async event => {
  event.preventDefault(); const form = event.target; const button = form.querySelector('button[type=submit]'); button.disabled = true;
  const values = Object.fromEntries(new FormData(form));
  try {
    if (form.id === 'chat-form') {
      const clientId = state.chatClientId, accountId = state.chatAccountId;
      await api('/chat/messages', { method: 'POST', body: JSON.stringify({ client_id: clientId, account_id: accountId || null, message: values.message }) });
      await loadChatMessages(); return;
    }
    if (form.id === 'client-form') {
      const data = await api('/clients', { method: 'POST', body: JSON.stringify({ name: values.name }) });
      await loadClients(); toast('Cliente criado.'); await openClient(data.client.id);
    }
    if (form.id === 'client-edit-form') {
      await api(`/clients/${state.selected}`, { method: 'PATCH', body: JSON.stringify({ name: values.name, status: values.status }) });
      await loadClients(); render(); toast('Cliente atualizado.');
    }
    if (form.id === 'account-form') {
      await api(`/clients/${state.selected}/accounts`, { method: 'POST', body: JSON.stringify(values) });
      state.accounts = (await api(`/clients/${state.selected}/accounts`)).accounts; render(); toast('Conta vinculada.');
    }
    if (form.id === 'user-form') {
      await api('/users', { method: 'POST', body: JSON.stringify(values) });
      await loadUsers(); render(); toast('Usuário criado.');
    }
  } catch (error) { toast(error.message, true); button.disabled = false; }
});

(async () => {
  try {
    state.user = (await api('/auth/me')).user;
    await Promise.all([loadClients(), loadUsers()]); showApp();
  } catch { showLogin(); }
})();
