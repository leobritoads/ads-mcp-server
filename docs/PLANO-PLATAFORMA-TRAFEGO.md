# Plataforma de gestão de tráfego com IA — LDA Solutions

Plano inicial de 20/10/2026. Escopo proposto: ferramenta interna da agência, com vários clientes e contas Google Ads e Meta Ads. Portal de clientes e comercialização como SaaS ficam para uma etapa posterior.

Implementação atual: `apps/api/` contém API, migrações PostgreSQL, login com sessões revogáveis, permissões por cliente, interface de clientes/contas/equipe e um agente com ferramentas de consulta. O agente conversa sobre todas as contas cadastradas às quais o usuário tem acesso, consulta campanhas em várias contas por pedido e identifica cliente, conta, período e moeda dos dados. Ele pode propor a pausa de uma campanha, que exige confirmação de um administrador antes da execução. O agente depende da chave OpenAI e das credenciais de anúncios configuradas como segredos no Coolify. Criação de campanhas, sincronização e dashboards continuam pendentes. `deploy/compose.yaml` prepara uma execução alternativa em contêiner.

As dependências da API foram separadas das do MCP. A inclusão dos SDKs de anúncios na API trouxe quatro alertas moderados transitivos na auditoria npm (`stream-json` e `uuid`, entre outros); as versões compatíveis não eliminam todos os alertas. O pacote MCP antigo também tinha alertas próprios. Revisar dependências antes de ampliar o uso.

## Diagnóstico verificado

- O repositório começou como servidor MCP em TypeScript, conectado por stdio, com sete ferramentas; a aplicação web foi adicionada em `apps/api/`.
- Já existem consultas e operações de escrita para Google Ads e Meta Ads, seleção de conta por chamada e suporte à MCC do Google.
- No repositório inicial não havia cadastro de clientes, autenticação, banco, painel web, sincronização ou trilha de aprovação. Cadastro, banco, painel, chat de leitura e aprovação da pausa de campanhas foram adicionados; sincronização e ações adicionais permanecem pendentes.
- Credenciais são lidas do ambiente; Meta inicializa um cliente global. Para conexões independentes, será necessário isolar credenciais por conexão e evitar estado global compartilhado.
- As operações genéricas de escrita recebem payloads amplos. Precisam de validação de entrada, autorização sobre a conta e registro de execução antes de serem usadas pelo painel e pela IA.
- Google limita a listagem atual a 50 campanhas, sem período explícito; Meta solicita insights com limite 100, sem iteração explícita de páginas. A sincronização deverá percorrer resultados completos e registrar período, moeda e fuso.
- A compilação foi verificada com `tsc --noEmit`, sem erros. Isso não confirma autenticação nem funcionamento das APIs externas.
- Hostinger: conexão com a API validada em 20/10/2026. A VPS `srv2078011.hstgr.cloud` (ID 2078011) está ativa no plano KVM 1, com 1 CPU, 4 GB de RAM e 51.200 MB de disco. O sistema informado é Ubuntu 24.04 com Coolify. A API não mostrou backups disponíveis. A listagem de projetos pelo Docker Manager da Hostinger respondeu que o sistema instalado não é compatível; isso não informa o estado dos projetos no Coolify. Acesso SSH, domínio e serviços internos ainda não foram verificados.
- Coolify: o projeto separado `Ads Manager` contém o PostgreSQL privado `ads-manager-postgres` (UUID `c71zplmi2e4eo4bxjaw1guai`) e a aplicação `ads-manager-api-preview` (UUID `gfk18hsdsyceyidu6qqjwzv6`). Há volume persistente e backup diário local com retenção de sete cópias; a primeira execução terminou com sucesso. O domínio `https://ads.leodoads.com.br` aponta para a VPS e respondeu por HTTPS válido em 20/10/2026. A aplicação e o banco responderam normalmente; o projeto `erp-iluminacao` permanece separado.

## Experiência pretendida

1. Cadastrar cliente, objetivos, site, metas e responsáveis.
2. Vincular contas autorizadas Google Ads e Meta Ads ao cliente.
3. Ver investimento, conversões, CPA e ROAS por cliente, plataforma e período.
4. Pedir análises por chat, por exemplo: “Compare os últimos 30 dias com o período anterior e explique a mudança no CPA”.
5. Pedir uma campanha informando cliente, objetivo, orçamento e oferta. A IA solicita dados faltantes e apresenta um rascunho editável com conta, segmentação, anúncios e valores.
6. Aprovar o rascunho; criar recursos pausados; conferir os resultados e ativar explicitamente. Cada ação registra autor, versão aprovada e resposta da plataforma.
7. Gerar relatório com números verificáveis, gráficos, análise e plano de ação. Entrega externa será configurada separadamente.

## Arquitetura proposta

Começar com uma aplicação modular e um processo separado para tarefas em segundo plano, evitando microsserviços no MVP.

- Painel web: clientes, visão geral da agência, campanhas, chat e relatórios.
- Backend: autenticação, permissões, contexto do cliente, consultas, aprovações e execução de operações.
- Integrações: extrair serviços reutilizáveis do MCP atual; manter o MCP como um adaptador. Não expor o processo stdio diretamente à internet.
- Banco relacional: clientes, usuários, vínculos de contas, histórico diário de métricas, rascunhos e auditoria. PostgreSQL é a opção inicial a validar com a infraestrutura.
- Worker: sincronização, relatórios e operações demoradas, com tentativas limitadas, controle de concorrência e prevenção de duplicação.
- IA: usa ferramentas autorizadas pelo backend. Nunca recebe liberdade para escolher contas fora do cliente ou executar mutações genéricas sem validação.
- VPS: implantação inicial enxuta via Coolify a partir do GitHub, sujeita a verificar o painel e os serviços já ativos. Usar proxy HTTPS, banco sem exposição pública, segredos fora do código, monitoramento e backup externo com restauração testada. Com 1 CPU e 4 GB de RAM, limitar a quantidade de processos e medir uso antes de ampliar carga ou adicionar serviços de IA locais.
- Seleção final de framework, fila e provedor/modelo de IA será registrada após validar requisitos e infraestrutura.

## Modelo de dados inicial

Entidades: Agency, User, Membership, Client, ClientAccess, PlatformConnection, AdAccount, ClientAdAccount, Campaign, DailyMetric, SyncRun, Conversation, Message, CampaignDraft, Approval, Execution, Report e AuditEvent.

Toda consulta e ação deve aplicar autorização no servidor por agência, cliente e conta. Nunca confiar apenas no identificador recebido da interface ou da IA. Refresh tokens e access tokens devem ser criptografados no armazenamento, com chave fora do banco, e omitidos de logs e prompts.

Métricas devem guardar origem, moeda, fuso, data de extração e contexto de atribuição. CTR, CPC, CPA e ROAS são calculados pelos totais; não pela média de percentuais. Não somar conversões das plataformas como pessoas únicas. Não agregar investimentos de moedas diferentes sem conversão explícita. Reprocessar uma janela recente configurável para capturar conversões tardias.

## Etapas e critérios de conclusão

### 0 — Conexões e infraestrutura

Conexão Hostinger, inventário básico da VPS e acesso ao Coolify concluídos. Banco privado dedicado, primeiro backup local e API interna com autenticação básica implantada. Primeiro administrador criado; variáveis temporárias removidas após o bootstrap. Próximo: verificar uso de recursos e destino para cópia externa, depois testar restauração. Antes de expor a API, concluir recuperação de acesso, limites de requisições e HTTPS. Fazer consultas mínimas de leitura nas plataformas de anúncios e validar versões/permissões. Conclusão: inventário operacional e diagnóstico de cada conexão, sem publicar campanhas.

### 1 — Base de gestão

Criar aplicação web, login, permissões, cadastro de clientes, vínculo de contas e armazenamento seguro de conexões. Adaptar as integrações existentes com validação e isolamento. Conclusão: usuário autorizado acessa somente os clientes e contas permitidos; testes comprovam bloqueio de acesso cruzado.

### 2 — Métricas e dashboards

Sincronizar dados paginados em segundo plano, persistir histórico e oferecer filtros e comparação entre períodos. Mostrar última atualização e falhas de sincronização. Conclusão: reconciliar uma amostra de métricas com os painéis das plataformas usando o mesmo período, fuso e atribuição.

### 3 — IA para análise e relatórios

Adicionar chat com contexto do cliente e ferramentas de leitura; registrar consultas e período usados para sustentar respostas. Criar relatório revisável para exportação. Conclusão: números do relatório correspondem às consultas e a IA informa dados ausentes, sem inventar resultados.

### 4 — Campanhas por prompts

Começar com um fluxo de Google Search e um objetivo Meta escolhido para o piloto. Incluir dados de anúncio, criativos/ativos exigidos, validação, orçamento, aprovação vinculada ao conteúdo, criação pausada e ativação explícita. Operações terão chaves de idempotência e reconciliação de falhas parciais para evitar anúncios duplicados. Conclusão: um fluxo completo por plataforma validado em ambiente apropriado antes de uso real.

### 5 — Operação na VPS

Preparar ambiente de homologação, HTTPS, monitoramento e backups. Validar restauração, reinício, atualização e reversão de aplicação. Implantação depende de conhecer a máquina e seus serviços atuais. Conclusão: piloto com poucos clientes e recuperação documentada antes de ampliar uso.

## Prioridade atual

1. Ativar o chat no Coolify com chave OpenAI e credenciais de anúncios como segredos; testar consultas reais em uma conta piloto de cada plataforma e conferir os números com as interfaces oficiais.
2. Validar em conta piloto a aprovação e execução da pausa de campanha; depois estender o fluxo a reativação e criação de campanhas com orçamento, segmentação e criativos revisados antes do envio. Nunca expor mutações genéricas diretamente ao modelo.
3. Criar o fluxo de campanhas por prompts: rascunho de Google Search e de um objetivo Meta, orçamento e criativos validados, criação pausada, conferência e ativação explícita.
4. Expandir sincronização, dashboards e relatórios usando os mesmos vínculos e controles de acesso.

## Pendências para refinar o plano

- Acesso SSH, uso real de recursos e domínio/subdomínio destinado à plataforma.
- Cópia do banco fora da VPS e teste de restauração.
- Número de clientes, contas e usuários; frequência desejada de atualização.
- Uso somente interno ou acesso de clientes; necessidade de múltiplas agências no futuro.
- Situação das permissões de produção, ativos e contas nas duas plataformas.
- Primeiro objetivo Meta e primeiro cliente piloto; regras para orçamento e ativação.
- Provedor de IA e limite mensal de custo; identidade visual e modelo dos relatórios.

## Referências para validação das integrações

- Google Ads — níveis de acesso: https://developers.google.com/google-ads/api/docs/api-policy/access-levels
- Google Ads — credenciais e acesso: https://developers.google.com/google-ads/api/docs/api-policy/developer-token
- Meta — documentação da Marketing API a verificar durante o diagnóstico: https://developers.facebook.com/docs/marketing-apis/

Este documento combina funcionalidades já implantadas e etapas futuras. Não presume que credenciais de anúncios ou chave da OpenAI estejam configuradas na VPS, nem que as APIs externas já tenham sido testadas por este painel.
