# Aplicação de gestão de tráfego

Esta pasta inicia a aplicação web/API, separada do servidor MCP existente em `src/`. Por enquanto ela expõe apenas `GET /health`, para validar execução local e preparar a implantação. Ainda não há cadastro, login, dashboard, banco de dados ou chamadas à API de anúncios neste serviço.

## Execução local

```bash
npm ci
npm run build:app
npm run start:app
```

Por padrão, o serviço escuta em `127.0.0.1:3000`. `APP_HOST` e `APP_PORT` podem alterar esse endereço.

## Implantação planejada

`deploy/compose.yaml` contém somente o serviço de verificação, vinculado à interface local da VPS. Após inspecionar a VPS, a implantação deverá incluir proxy HTTPS, autenticação, banco de dados, backups e monitoramento. Não publique a porta 3000 diretamente na internet.

O servidor MCP atual continua com `npm run build` e `npm start`.
