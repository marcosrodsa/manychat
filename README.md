# ManyChat Clone (Comment-to-DM) 🚀

Plataforma própria de automação de **Instagram Direct e Facebook Messenger** focada em conversão de comentários em vendas (**Comment-to-DM**), sem limites de contatos e sem mensalidades de ferramentas terceiras.

---

## 🌟 Funcionalidades Principais

- **Funil em 2 Etapas (ManyChat Style):**
  - **Passo 1 (Opt-in):** O seguidor comenta no post/Reels. O bot responde publicamente e envia uma DM com o botão integrado **`[ EU QUERO ]`** (Button Template nativo Meta).
  - **Passo 2 (Entrega):** O seguidor clica no botão, disparando o evento `messaging_postbacks`. O robô entrega o link de checkout com botão oficial de redirecionamento (**`web_url`**) ou **Card Rico** com imagem da capa do produto.
- **Proteção Antispam & Fallback Inteligente:**
  - Evita bloqueios da Meta em contas novas convertendo automaticamente URLs de texto em botões oficiais da Meta API.
- **Dashboard Web em Tempo Real:**
  - Métricas de conversão do funil (Passo 1 vs. Passo 2).
  - Visualização encadeada por seguidor (`@usuario`).
  - Simulador de gatilhos integrado para testes sem gastar comentários reais.
  - 100% responsivo para celular e computador.
- **Arquitetura Multi-Contas:**
  - Suporte a múltiplas contas do Instagram e Páginas do Facebook simultâneas.
- **Integrações Nativas:**
  - **Supabase:** Armazenamento seguro de contas, regras e logs de execução.
  - **n8n:** Disparo de webhooks de automação pós-conversão.
  - **Docker:** Deploy simples e leve em qualquer VPS Linux.

---

## 🏗️ Arquitetura Técnica

```
Instagram / Facebook Post
        │
        ▼ (Webhook: comments)
/api/webhook (Express Backend)
        │
        ├──► Supabase (Armazena log Passo 1)
        ├──► Meta Graph API (Public Reply aleatório + DM Button Template [ EU QUERO ])
        │
Follower clica em [ EU QUERO ]
        │
        ▼ (Webhook: messaging_postbacks)
/api/webhook (Express Backend)
        │
        ├──► Identifica histórico do lead (@usuario)
        ├──► Meta Graph API (DM Passo 2 com Botão de Checkout [ Acessar Livro ])
        └──► Supabase (Atualiza métricas do funil)
```

---

## 🚀 Como Rodar o Projeto

### Pré-requisitos
- Node.js 20+
- Docker e Docker Compose
- Conta Meta for Developers com permissões de Instagram Graph API

### Configuração de Ambiente (`.env`)
```env
PORT=3001
APP_URL=https://manychat.seudominio.com

# Meta Graph API
META_APP_ID=seu_app_id
META_APP_SECRET=seu_app_secret
META_PAGE_ID=sua_page_id
META_INSTAGRAM_ACCOUNT_ID=seu_instagram_account_id
META_PAGE_ACCESS_TOKEN=seu_access_token_da_pagina
META_VERIFY_TOKEN=seu_verify_token_do_webhook

# Supabase
SUPABASE_URL=https://supabase.seudominio.com
SUPABASE_SERVICE_ROLE_KEY=sua_service_role_key

# n8n (Opcional)
N8N_WEBHOOK_URL=https://n8n.seudominio.com/webhook/...
```

### Instalação Local
```bash
npm install
npm run build
npm start
```

### Deploy em Produção com Docker
```bash
docker compose build --no-cache
docker compose up -d
```

---

## 📋 Licença
MIT

