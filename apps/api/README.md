# Aplicação de gestão de tráfego

Esta pasta contém a interface de gestão da LDA Solutions e sua API, separadas do servidor MCP existente em `src/`. O painel oferece login, visão geral, cadastro e edição de clientes, vínculo de contas de anúncios, permissões da equipe e um agente de IA. O agente pode listar as contas autorizadas, consultar várias delas em uma conversa e indicar a origem de cada conjunto de métricas. Administradores também podem propor a pausa de uma campanha; a execução exige confirmação separada no painel. A chave `APP_API_KEY` é exclusiva para automação interna e nunca deve ser enviada ao navegador.

## Execução local

```bash
cd apps/api
npm ci
npm run build
npm run migrate
npm start
```

Configure `DATABASE_URL` para um banco PostgreSQL **dedicado** à aplicação e `APP_API_KEY` com pelo menos 32 bytes. As migrações criam clientes, contas vinculadas, usuários, sessões e permissões por cliente. Por padrão, o serviço escuta em `127.0.0.1:3000`; `APP_HOST` e `APP_PORT` podem alterar esse endereço.

A interface está em `GET /` e seus arquivos em `apps/api/public/`. O navegador entra por `POST /auth/browser-login`, que define um cookie `HttpOnly` e não devolve o token ao JavaScript. Requisições de escrita feitas com esse cookie exigem a mesma origem. Ao configurar o domínio HTTPS, defina `APP_PUBLIC_ORIGIN` com a origem exata (por exemplo `https://ads.exemplo.com`); isso restringe a origem aceita e marca o cookie como `Secure`.

O agente precisa de `OPENAI_API_KEY` como segredo **somente no servidor**. `OPENAI_MODEL` é opcional e usa `gpt-5.4-mini` por padrão. Para consultas reais, configure no Coolify as credenciais Google Ads (`GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET`, `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_REFRESH_TOKEN`, `GOOGLE_ADS_MCC_ID`) e/ou `META_ACCESS_TOKEN`; não copie o arquivo `.env` inteiro nem exponha esses valores ao navegador. O servidor busca os vínculos de conta que o usuário pode acessar e resolve os IDs internamente; o modelo não pode escolher uma conta fora dessa lista. Consultas de desempenho devolvem linhas por campanha com cliente, conta e período. O resultado pode ser parcial quando há mais de 100 linhas, e isso deve ser informado. As mensagens globais ficam no PostgreSQL por usuário. A IA não recebe ferramenta de mutação: ela pode registrar uma proposta de pausa, que fica pendente até um administrador confirmar no painel. O servidor consulta a campanha após a alteração; uma rejeição explícita da plataforma fica como `failed`, enquanto resultado sem confirmação fica como `uncertain`. Confira na plataforma antes de repetir uma ação incerta. Criação e outras alterações ainda não estão disponíveis.

Para criar o primeiro administrador, execute `npm run create-admin` com `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_NAME` e `ADMIN_PASSWORD` (mínimo de 12 caracteres) no ambiente. O comando não altera um e-mail já cadastrado. Forneça a senha por um mecanismo de segredo, sem registrá-la em código ou histórico do shell.

Rotas iniciais:

- `GET /health`: verificação do processo, sem autenticação.
- `GET /ready`: verificação da conexão com o PostgreSQL, sem autenticação; retorna 503 quando o banco não está acessível.
- `POST /auth/login`: recebe `email` e `password` e retorna um token de sessão válido por sete dias.
- `POST /auth/browser-login`: login do painel, com cookie de sessão `HttpOnly`.
- `GET /auth/me` e `POST /auth/logout`: consulta o usuário ou revoga sua sessão.
- `GET /users` e `POST /users`: administrador lista e cadastra usuários com `name`, `email`, `password` e `role` (`admin` ou `member`).
- `GET /clients`, `GET /clients/:id`, `POST /clients` e `PATCH /clients/:id`: consulta, cadastro e edição de clientes.
- `GET /clients/:id/accounts`, `POST /clients/:id/accounts` e `DELETE /clients/:id/accounts/:accountId`: consulta, vínculo e remoção de contas Google Ads/Meta Ads.
- `GET /clients/:clientId/access`, `PUT` e `DELETE /clients/:clientId/access/:userId`: administrador consulta, concede ou revoga acesso ao cliente.
- `GET /chat/config`, `GET /chat/messages` e `POST /chat/messages`: configuração e histórico do chat por usuário, cliente e conta; as consultas às plataformas são somente leitura.
- `GET /chat/actions` e `POST /chat/actions/:id/approve|reject`: propostas de pausa e decisão de um administrador; somente a rota de aprovação executa a alteração.

As rotas protegidas exigem `Authorization: Bearer <token de sessão>`. Administradores podem cadastrar clientes, contas e usuários; membros só listam clientes autorizados e suas contas. Tokens são guardados no banco apenas como hash SHA-256, e senhas usam scrypt com salt aleatório. A chave interna `APP_API_KEY` ainda aceita operações administrativas para automação controlada. Os vínculos de contas não verificam acesso real à plataforma. O banco usado pelo ERP existente no Coolify não deve ser compartilhado.

As dependências desta API ficam em `apps/api/package.json`, separadas das dependências do servidor MCP. A instalação inicial deste pacote passou na auditoria do npm sem alertas; o pacote MCP antigo possui alertas próprios e deverá ser atualizado antes de qualquer exposição pública.

## Implantação interna no Coolify

A aplicação `ads-manager-api-preview` (UUID `gfk18hsdsyceyidu6qqjwzv6`) está no projeto `Ads Manager`, a partir da branch `codex/traffic-manager-foundation` do repositório privado. Usa `apps/api/Dockerfile`, porta interna 3000, `DATABASE_URL` do PostgreSQL dedicado e `APP_API_KEY` como segredo no Coolify. O contêiner aplica as migrações antes de iniciar o servidor e o Coolify consulta `GET /ready`. O domínio `https://ads.leodoads.com.br` e `APP_PUBLIC_ORIGIN` estão configurados; não há mapeamento público da porta 3000. O acesso pelo domínio depende do registro DNS na HostGator e da emissão do certificado HTTPS. O primeiro administrador foi criado em 20/10/2026 com uma senha gerada fora do repositório; as variáveis de bootstrap foram removidas do Coolify. Novas instalações ainda precisam executar o comando acima.

O deploy automático está desligado para esta versão interna; após novos commits, faça um deploy manual e verifique o estado e os logs no Coolify. `deploy/compose.yaml` permanece como alternativa local, não como configuração ativa do Coolify. O endereço escolhido é `https://ads.leodoads.com.br`. Na zona DNS da HostGator para `leodoads.com.br`, crie um registro **A** com nome `ads`, valor `200.141.16.144` e TTL 3600 segundos (ou o padrão da zona). Não altere os nameservers nem os registros existentes. O Coolify deverá emitir o certificado HTTPS depois que esse registro resolver para a VPS. Não publique a porta 3000 diretamente na internet.

O banco tem volume persistente e backup diário local com retenção de sete cópias. A primeira cópia foi concluída com sucesso em 20/10/2026. Ainda é necessário configurar uma cópia fora da VPS e testar uma restauração antes de depender do backup em produção.

O servidor MCP atual continua com `npm run build` e `npm start`.
