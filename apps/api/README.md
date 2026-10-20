# Aplicação de gestão de tráfego

Esta pasta inicia a API da aplicação, separada do servidor MCP existente em `src/`. Ela oferece cadastro de clientes, vínculo de contas de anúncios e autenticação por usuário. Ainda não há dashboard ou consultas às plataformas neste serviço. A chave `APP_API_KEY` é exclusiva para automação interna e nunca deve ser enviada ao navegador.

## Execução local

```bash
cd apps/api
npm ci
npm run build
npm run migrate
npm start
```

Configure `DATABASE_URL` para um banco PostgreSQL **dedicado** à aplicação e `APP_API_KEY` com pelo menos 32 bytes. As migrações criam clientes, contas vinculadas, usuários, sessões e permissões por cliente. Por padrão, o serviço escuta em `127.0.0.1:3000`; `APP_HOST` e `APP_PORT` podem alterar esse endereço.

Para criar o primeiro administrador, execute `npm run create-admin` com `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_NAME` e `ADMIN_PASSWORD` (mínimo de 12 caracteres) no ambiente. O comando não altera um e-mail já cadastrado. Forneça a senha por um mecanismo de segredo, sem registrá-la em código ou histórico do shell.

Rotas iniciais:

- `GET /health`: verificação do processo, sem autenticação.
- `GET /ready`: verificação da conexão com o PostgreSQL, sem autenticação; retorna 503 quando o banco não está acessível.
- `POST /auth/login`: recebe `email` e `password` e retorna um token de sessão válido por sete dias.
- `GET /auth/me` e `POST /auth/logout`: consulta o usuário ou revoga sua sessão.
- `POST /users`: administrador cadastra usuário com `name`, `email`, `password` e `role` (`admin` ou `member`).
- `GET /clients` e `POST /clients`: listar ou cadastrar clientes.
- `GET /clients/:id/accounts` e `POST /clients/:id/accounts`: listar ou vincular IDs de contas Google Ads/Meta Ads ao cliente.
- `PUT` e `DELETE /clients/:clientId/access/:userId`: administrador concede ou revoga acesso ao cliente.

As rotas protegidas exigem `Authorization: Bearer <token de sessão>`. Administradores podem cadastrar clientes, contas e usuários; membros só listam clientes autorizados e suas contas. Tokens são guardados no banco apenas como hash SHA-256, e senhas usam scrypt com salt aleatório. A chave interna `APP_API_KEY` ainda aceita operações administrativas para automação controlada. Os vínculos de contas não verificam acesso real à plataforma. O banco usado pelo ERP existente no Coolify não deve ser compartilhado.

As dependências desta API ficam em `apps/api/package.json`, separadas das dependências do servidor MCP. A instalação inicial deste pacote passou na auditoria do npm sem alertas; o pacote MCP antigo possui alertas próprios e deverá ser atualizado antes de qualquer exposição pública.

## Implantação interna no Coolify

A aplicação `ads-manager-api-preview` (UUID `gfk18hsdsyceyidu6qqjwzv6`) está no projeto `Ads Manager`, a partir da branch `codex/traffic-manager-foundation` do repositório privado. Usa `apps/api/Dockerfile`, porta interna 3000, `DATABASE_URL` do PostgreSQL dedicado e `APP_API_KEY` como segredo no Coolify. O contêiner aplica as migrações antes de iniciar o servidor e o Coolify consulta `GET /ready`. Não há domínio nem mapeamento público de porta. O primeiro administrador foi criado em 20/10/2026 com uma senha gerada fora do repositório; as variáveis de bootstrap foram removidas do Coolify. Novas instalações ainda precisam executar o comando acima.

O deploy automático está desligado para esta versão interna; após novos commits, faça um deploy manual e verifique o estado e os logs no Coolify. `deploy/compose.yaml` permanece como alternativa local, não como configuração ativa do Coolify. Antes da exposição pública, ainda são necessários HTTPS, recuperação de acesso, política de armazenamento do token no frontend e revisão dos limites de requisições. Não publique a porta 3000 diretamente na internet.

O banco tem volume persistente e backup diário local com retenção de sete cópias. A primeira cópia foi concluída com sucesso em 20/10/2026. Ainda é necessário configurar uma cópia fora da VPS e testar uma restauração antes de depender do backup em produção.

O servidor MCP atual continua com `npm run build` e `npm start`.
