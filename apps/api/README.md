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
- `GET /clients` e `POST /clients`: listar ou cadastrar clientes.
- `GET /clients/:id/accounts` e `POST /clients/:id/accounts`: listar ou vincular IDs de contas Google Ads/Meta Ads ao cliente.

As rotas de cadastro exigem `Authorization: Bearer <APP_API_KEY>`. Elas registram o vínculo, mas ainda não verificam acesso real à conta na plataforma. O banco usado pelo ERP existente no Coolify não deve ser compartilhado.

As dependências desta API ficam em `apps/api/package.json`, separadas das dependências do servidor MCP. A instalação inicial deste pacote passou na auditoria do npm sem alertas; o pacote MCP antigo possui alertas próprios e deverá ser atualizado antes de qualquer exposição pública.

## Implantação planejada

`deploy/compose.yaml` vincula a API somente à interface local da VPS. A máquina identificada na Hostinger usa Ubuntu 24.04 com Coolify. O Coolify está acessível, mas sua integração GitHub ainda não lista este repositório privado. Antes de implantar, conceda acesso desse repositório à integração e crie um banco dedicado. Use `apps/api/Dockerfile` como origem; execute a migração após disponibilizar o banco e antes de iniciar a API. A implantação pública exige autenticação por usuário e proxy HTTPS. Não publique a porta 3000 diretamente na internet.

O servidor MCP atual continua com `npm run build` e `npm start`.
