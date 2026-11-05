# Changelog

Todas as alterações notáveis deste projeto serão documentadas neste arquivo.

## [2.1.0] - 2026-11-05 (Suporte Multiplataforma "Ambas" & Duplicação de Regras)

### ✨ Novas Funcionalidades
- **Plataforma "🌐 Ambas" (Instagram & Facebook):**
  - Permite que uma mesma regra de campanha atenda simultaneamente comentários e DMs no **Instagram** e no **Facebook Messenger**.
  - Badge visual dedicado no dashboard (`🌐 Ambas (IG + FB)`).
  - Atualização do `RuleEngine` e `DatabaseService` para correspondência transparente em qualquer uma das duas plataformas.
- **Botão "Copiar / Duplicar Automação":**
  - Novo botão de ação em cada card de regra no painel web com 1 clique.
  - Pré-carrega todos os campos (palavras-chave, DMs, respostas públicas, botões e cards) com sufixo `(Cópia)` para criação ágil de novas campanhas.

## [2.0.0] - 2026-11-04 (Release de Produção - Funil Completo)

### ✨ Principais Funcionalidades Adicionadas
- **Funil de Opt-In em 2 Etapas (ManyChat Style):**
  - **Passo 1 (Opt-in):** Envio de resposta privada a comentário via **Button Template nativo da Meta** (`[ EU QUERO ]`) com fallback automático para Quick Reply.
  - **Passo 2 (Entrega de Link):** Recebimento do clique via webhook `messaging_postbacks`, processamento de contexto do lead e entrega do link de checkout via **Botão Oficial de Link (`type: web_url`)** ou **Card Rico (Generic Template)** com imagem de capa, título e botão.
- **Proteção Antispam & Fallback Inteligente:**
  - Extração automática de URLs em mensagens de texto para contornar a restrição da Meta (Code 508 / 2534122) em contas novas, convertendo URLs em botões seguros `web_url`.
  - Suporte a personalização do texto do botão de compra (`card_button_text`).
- **Dashboard Web Moderno & Responsivo (`public/index.html`):**
  - Métricas do funil em tempo real: Comentários (Passo 1), Cliques no Botão (Passo 2), Taxa de Conversão do Funil (%) e Total de DMs entregues com 100% de sucesso.
  - Tabela com abas de filtro: **Lista Cronológica**, **Funil Encadeado por Lead**, **Passo 1** e **Passo 2**.
  - Rastreamento individual de cada lead (`@usuario`) com badges coloridos (`💬 PASSO 1` e `🎯 PASSO 2`).
  - Layout totalmente responsivo com suporte a dispositivos móveis e desktop.
- **Integração Completa com Meta Graph API v20.0 - v27.0:**
  - Suporte a Modo Publicado (Live Mode).
  - Assinaturas de Webhook ativas: `comments`, `messages`, `messaging_postbacks` e `standby`.
  - Deduplicação em memória e banco de dados para evitar loops e envios duplicados.
- **Infraestrutura em Produção:**
  - Docker Compose com build multi-stage e restart automatizado.
  - Banco de dados Supabase para persistência de regras de campanha, contas e logs de execução.
  - Webhooks n8n para automações externas.

