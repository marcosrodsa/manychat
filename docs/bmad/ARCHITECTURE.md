# Architecture Document: ManyChat Self-Hosted Clone

## 1. Visão Geral da Arquitetura

O sistema é desenhado como uma arquitetura modular orientada a eventos, com backend em TypeScript/Node.js, integração com banco de dados **Supabase** (`https://supabase.ulbrads.site/`), automação de workflows no **n8n** (`https://n8n.ulbrads.site/`) e consumo das APIs oficiais da Meta.

```mermaid
graph TD
    User([Usuário no Instagram/Facebook]) -->|1. Comenta no Post| Meta[Meta Graph API / Webhooks]
    Meta -->|2. Webhook Event| WebhookServer[Servidor Webhook Node.js / Express]
    WebhookServer -->|3. Consulta Regras| Supabase[(Supabase PostgreSQL: ulbrads.site)]
    WebhookServer -->|4. (Opcional) Dispara Workflow| N8N[n8n Automation: ulbrads.site]
    WebhookServer -->|5. Private Reply Direct| Meta
    WebhookServer -->|6. Resposta Pública Comentário| Meta
    WebhookServer -->|7. Salva Log de Execução| Supabase
    Meta -->|8. Entrega DM & Resposta| User
    Admin([Painel de Controle]) -->|Gerencia Regras e Vê Logs| WebhookServer
```

---

## 2. Esquema do Banco de Dados (Supabase PostgreSQL)

O Supabase hospedado em `https://supabase.ulbrads.site/` gerencia as seguintes tabelas principais:

### Tabela `campaign_rules`
Armazena as regras de automação ativas.
```sql
CREATE TABLE IF NOT EXISTS campaign_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    platform VARCHAR(50) DEFAULT 'instagram', -- 'instagram' ou 'facebook'
    post_id VARCHAR(255), -- NULL para todos os posts, ou ID específico do post/reel
    keywords TEXT[] NOT NULL, -- ex: ARRAY['quero', 'link', 'aula']
    match_type VARCHAR(50) DEFAULT 'contains', -- 'exact', 'contains', 'regex', 'any'
    dm_message TEXT NOT NULL, -- Mensagem com placeholders ex: Olá {username}, aqui está o link!
    public_reply_enabled BOOLEAN DEFAULT true,
    public_replies TEXT[] DEFAULT ARRAY['Te enviei uma mensagem no direct! 🚀', 'Dá uma olhada no seu direct 😉'],
    is_active BOOLEAN DEFAULT true,
    delay_seconds INT DEFAULT 3,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### Tabela `execution_logs`
Histórico de cada comentário processado e mensagem enviada.
```sql
CREATE TABLE IF NOT EXISTS execution_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id UUID REFERENCES campaign_rules(id) ON DELETE SET NULL,
    platform VARCHAR(50) NOT NULL,
    post_id VARCHAR(255) NOT NULL,
    comment_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    username VARCHAR(255),
    comment_text TEXT NOT NULL,
    dm_status VARCHAR(50) NOT NULL, -- 'sent', 'failed', 'skipped'
    dm_error_message TEXT,
    public_reply_status VARCHAR(50), -- 'sent', 'failed', 'disabled'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

---

## 3. Endpoints da Aplicação

### Webhooks da Meta
- `GET /api/webhook`: Endpoint de desafio (`hub.verify_token` e `hub.challenge`) exigido pela Meta para aprovar a URL do webhook.
- `POST /api/webhook`: Recebe os eventos de comentários e menções do Instagram e Facebook Pages.

### Gestão de Regras (CRUD)
- `GET /api/rules`: Lista regras cadastradas.
- `POST /api/rules`: Cria uma nova regra de Comment-to-DM.
- `PUT /api/rules/:id`: Atualiza regra existente.
- `DELETE /api/rules/:id`: Remove uma regra.

### Logs e Métricas
- `GET /api/logs`: Lista o histórico recente de disparos com status.
- `POST /api/simulate`: Dispara uma simulação de comentário para testar o motor sem chamar a API da Meta.

### Integração n8n
- Dispara webhooks HTTP para `https://n8n.ulbrads.site/webhook/...` passando o payload completo do comentário para orquestrações complexas adicionais (ex: disparar e-mail, adicionar no CRM, cadastrar planilha).

---

## 4. Segurança e Resiliência
1. **Validação de Assinatura X-Hub-Signature-256**: Validação criptográfica do payload recebido da Meta com o `META_APP_SECRET`.
2. **Prevenção de Loop e Rate Limit**: Verificação de duplicidade no Supabase para evitar disparos repetidos ao mesmo comentário ou usuário em intervalo curto.
3. **Tratamento de Janela de 24 Horas**: Utilização do endpoint de Private Replies, que não exige que o usuário tenha aberto o direct previamente.
