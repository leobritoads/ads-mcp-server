# Ads MCP Server 🚀

Um servidor MCP (Model Context Protocol) projetado para gerenciar e analisar múltiplas contas do **Google Ads** e **Meta Ads** (Facebook/Instagram) diretamente através de assistentes de IA (como o Claude Desktop).

## 🌟 Funcionalidades

- **Google Ads:** 
  - Suporte à conta MCC (Minha Conta de Clientes) para gerenciar várias contas simultaneamente.
  - Relatórios de performance de campanhas (Cliques, Custo, Conversões, CTR, CPC, ROAS, etc).
  - Capacidade de mutação (Criação/Edição) de campanhas e orçamentos via GAQL.
- **Meta Ads:**
  - Gerenciamento dinâmico de múltiplas Ad Accounts.
  - Extração de Insights completos (Impressões, Valor Investido, Ticket Médio, Compras, etc).
  - Suporte a filtros de datas avançados (`last_7d`, `this_month`) e detalhamentos (breakdowns).
  - Mutação (Criação/Edição) de Campanhas, Conjuntos de Anúncios e Anúncios.

---

## 🛠️ Instalação e Uso

1. Clone o repositório:
```bash
git clone https://github.com/leobritoads/ads-mcp-server.git
cd ads-mcp-server
```

2. Instale as dependências e compile o código:
```bash
npm install
npm run build
```

3. Crie o arquivo `.env` na raiz do projeto baseado no `.env.example`:
```bash
cp .env.example .env
```
*(Preencha as variáveis conforme o tutorial abaixo).*

4. Adicione o servidor ao arquivo de configuração do seu Claude Desktop (`claude_desktop_config.json`):
```json
{
  "mcpServers": {
    "ads-mcp": {
      "command": "node",
      "args": [
        "/caminho/absoluto/para/ads-mcp-server/build/index.js"
      ]
    }
  }
}
```

---

## 🔑 Configurando as Credenciais (Tutorial)

Para que o servidor funcione, você precisa preencher o arquivo `.env` com as chaves das duas plataformas.

### 1. Google Ads

Você precisará acessar o **Google Cloud Console** e o painel do **Google Ads**.

- **`GOOGLE_ADS_DEVELOPER_TOKEN`**:
  1. Entre na sua conta MCC do Google Ads.
  2. Vá em Ferramentas e Configurações > Central da API.
  3. Preencha o formulário para solicitar um Token de Desenvolvedor (mesmo que fique como "Acesso de Teste", já serve).
  4. Copie a string gerada.

- **`GOOGLE_ADS_CLIENT_ID` e `GOOGLE_ADS_CLIENT_SECRET`**:
  1. Acesse o [Google Cloud Console](https://console.cloud.google.com/).
  2. Crie um novo projeto.
  3. Vá em **APIs e Serviços > Biblioteca** e ative a **Google Ads API**.
  4. Vá em **Tela de Permissão OAuth** e configure como "Externo" (adicione seu e-mail de teste nos usuários de teste).
  5. Vá em **Credenciais > Criar Credenciais > ID do cliente OAuth**. 
  6. Escolha "Aplicativo para Computador" ou "Web". Copie o ID e o Secret gerados.

- **`GOOGLE_ADS_REFRESH_TOKEN`**:
  1. Com o Client ID e Secret em mãos, você precisará gerar um Token de Atualização.
  2. A maneira mais fácil é usar a [página do OAuth 2.0 Playground do Google](https://developers.google.com/oauthplayground/) ou rodar o script de autenticação oficial do Google Ads em NodeJS.
  3. *(Aviso: Se o seu app no Cloud estiver em "Fase de Teste", o Refresh Token expira a cada 7 dias).*

- **`GOOGLE_ADS_LOGIN_CUSTOMER_ID`**:
  - O número da sua **Conta de Administrador (MCC)** do Google Ads, sem traços (ex: `1234567890`).

### 2. Meta Ads (Facebook/Instagram)

A melhor forma de autenticar o Meta Ads para gerenciar contas de terceiros ou múltiplas contas é usar um *System User* do Gerenciador de Negócios.

- **`META_ACCESS_TOKEN`**:
  1. Acesse suas [Configurações do Negócio](https://business.facebook.com/settings).
  2. Vá em **Contas > Aplicativos** e adicione o seu Aplicativo (ou crie um no [Meta for Developers](https://developers.facebook.com/)).
  3. Vá em **Usuários > Usuários do Sistema** (crie um usuário Administrador se não tiver).
  4. Clique em **Adicionar Ativos** para o Usuário do Sistema:
     - Dê controle total do **Aplicativo**.
     - Dê controle total das **Contas de Anúncios**.
  5. Clique em **Gerar Novo Token**.
  6. Selecione seu App, marque as permissões obrigatórias: `ads_management`, `ads_read` e `business_management`.
  7. Gere e copie o token longo.

- **`META_AD_ACCOUNT_ID`**:
  - Vá em **Contas de Anúncios** no Business Manager.
  - Copie o número de identificação da conta principal que deseja usar.
  - No `.env`, insira esse número obrigatoriamente com o prefixo `act_` (ex: `act_123456789012345`).

---

## 📂 Scripts de Exemplo

Na pasta `examples/` você encontrará scripts demonstrativos para rodar relatórios e testes manualmente via terminal, sem a interface do Claude:
- `test_meta.ts`: Busca campanhas dos últimos 7 dias.
- `report.ts`: Gera relatórios avançados de métricas conjuntas.

Para rodá-los:
```bash
npx ts-node examples/report.ts
```
