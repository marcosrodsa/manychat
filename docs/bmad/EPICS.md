# Épicos e Histórias de Usuário (BMAD)

## Épico 1: Infraestrutura e Integração (Supabase & n8n)
- **História 1.1**: Configuração do cliente Supabase (`https://supabase.ulbrads.site/`) com fallback em memória para desenvolvimento e testes locais.
- **História 1.2**: Migrações e scripts SQL para criação automática das tabelas `campaign_rules` e `execution_logs`.
- **História 1.3**: Serviço de integração com o webhook do n8n (`https://n8n.ulbrads.site/`) com envio assíncrono de eventos.

## Épico 2: Motor de Automação Comment-to-DM
- **História 2.1**: Implementação do validador de Webhook da Meta (`GET /api/webhook`) respondendo ao handshake `hub.challenge`.
- **História 2.2**: Receptor de eventos de comentário (`POST /api/webhook`) para Instagram (`changes: [{ field: 'comments' }]`) e Facebook Page (`entry: [{ changes: [{ field: 'feed' }] }]`).
- **História 2.3**: Motor de correspondência de palavras-chave (normalização de acentos, maiúsculas/minúsculas, correspondência exata, parcial ou regex).
- **História 2.4**: Cliente oficial da Meta Graph API para envio de Private Replies (`POST /{ig-user-id}/messages` com `recipient: { comment_id }`) e respostas públicas nos comentários.
- **História 2.5**: Controle anti-spam, jitter de delay e rotação aleatória de respostas públicas.

## Épico 3: Dashboard Visual e Simulador
- **História 3.1**: Interface web moderna (dark mode, glassmorphism) com visualização das regras ativas.
- **História 3.2**: Formulário de criação e edição de regras (seleção de plataforma, post ID, palavras-chave, texto da DM e respostas públicas).
- **História 3.3**: Simulador interativo de comentários para testar o fluxo de ponta a ponta sem necessidade de posts reais.
- **História 3.4**: Feed de logs de execuções com status de entrega e mensagens de erro.

## Épico 4: Testes e Verificação de Qualidade
- **História 4.1**: Testes automatizados do analisador de regras e correspondência de palavras-chave.
- **História 4.2**: Testes de validação dos payloads da Meta API.
