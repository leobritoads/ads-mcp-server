# Aplicação de gestão de tráfego

Esta pasta inicia a API da aplicação, separada do servidor MCP existente em `src/`. Ela oferece cadastro inicial de clientes e associação de IDs de contas de anúncios. Ainda não há login individual, dashboard ou consultas às plataformas neste serviço. A chave única da API é provisória para uso interno e nunca deve ser enviada ao navegador.

## Execução local

```bash
cd apps/api
npm ci
npm run build
npm run migrate
npm start
```

Configure `DATABASE_URL` para um banco PostgreSQL **dedicado** à aplicação e `APP_API_KEY` com pelo menos 32 bytes. A migração inicial cria as tabelas `clients` e `client_ad_accounts`. Por padrão, o serviço escuta em `127.0.0.1:3000`; `APP_HOST` e `APP_PORT` podem alterar esse endereço.

Rotas iniciais:

- `GET /health`: verificação do processo, sem autenticação.
- `GET /ready`: verificação da conexão com o PostgreSQL, sem autenticação; retorna 503 quando o banco não está acessível.
- `GET /clients` e `POST /clients`: listar ou cadastrar clientes.
- `GET /clients/:id/accounts` e `POST /clients/:id/accounts`: listar ou vincular IDs de contas Google Ads/Meta Ads ao cliente.

As rotas de cadastro exigem `Authorization: Bearer <APP_API_KEY>`. Elas registram o vínculo, mas ainda não verificam acesso real à conta na plataforma. O banco usado pelo ERP existente no Coolify não deve ser compartilhado.

As dependências desta API ficam em `apps/api/package.json`, separadas das dependências do servidor MCP. A instalação inicial deste pacote passou na auditoria do npm sem alertas; o pacote MCP antigo possui alertas próprios e deverá ser atualizado antes de qualquer exposição pública.

## Implantação interna no Coolify

A aplicação `ads-manager-api-preview` (UUID `gfk18hsdsyceyidu6qqjwzv6`) foi implantada no projeto `Ads Manager` em 20/10/2026, a partir da branch `codex/traffic-manager-foundation` do repositório privado. Usa `apps/api/Dockerfile`, porta interna 3000, `DATABASE_URL` do PostgreSQL dedicado e `APP_API_KEY` gerada como segredo no Coolify. O contêiner aplica a migração antes de iniciar o servidor e o Coolify consulta `GET /ready`. O deploy do commit `7cdac26` terminou `finished` e a aplicação foi verificada como `running:healthy`. Não há domínio nem mapeamento público de porta.

O deploy automático está desligado para esta versão interna; após novos commits, faça um deploy manual e verifique o estado e os logs no Coolify. `deploy/compose.yaml` permanece como alternativa local, não como configuração ativa do Coolify. A implantação pública exige autenticação por usuário e proxy HTTPS. Não publique a porta 3000 diretamente na internet.

O banco tem volume persistente e backup diário local com retenção de sete cópias. A primeira cópia foi concluída com sucesso em 20/10/2026. Ainda é necessário configurar uma cópia fora da VPS e testar uma restauração antes de depender do backup em produção.

O servidor MCP atual continua com `npm run build` e `npm start`.
