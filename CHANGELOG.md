# Changelog

Todas as alterações notáveis deste projeto serão documentadas neste arquivo.

## [2.3.0] - 2026-11-09 (Múltiplos IDs de Post, Token de Sistema Permanente & Funil de Receitas)

### ✨ Novas Funcionalidades
- **Suporte a Múltiplos IDs no campo `Post ID / Reel ID`:**
  - O motor `RuleEngine` agora aceita múltiplos IDs separados por vírgula, ponto-e-vírgula ou espaço.
  - Permite amarrar uma única regra de campanha simultaneamente a um **Reel do Instagram** e a um **Post/Vídeo do Facebook**.
- **Compatibilidade Plena com Tokens de Usuário do Sistema (System User Tokens):**
  - Integração com tokens de serviço permanentes da Meta (imunes a expiração por alteração de senha de perfil pessoal ou logout de dispositivos).
  - Suporte aos escopos essenciais: `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`, `pages_messaging`, `pages_show_list` e `pages_read_engagement`.
- **Fallback Inteligente de Credenciais:**
  - Garantia de resolução de `pageId` e `instagramAccountId` globais quando a conta no Supabase pertencer ao schema legado simplificado.
- **Funil de Receitas com Reciprocidade & Upsell:**
  - Estruturação do envio da receita completa formatada no Direct (adaptada para medidas padrão brasileiras: gramas, colheres, xícaras e graus Celsius).
  - Apresentação da oferta do livro digital via botão nativo da Meta (`[ 📖 MAIS RECEITAS ]`) com abertura da janela segura de 24h e entrega de Card Rico de checkout.

## [2.2.0] - 2026-11-06 (Métricas Acumuladas Reais, Filtros Avançados de Data e Exportação CSV)

### ✨ Melhorias de Painel e Desempenho
- **Métricas Acumuladas no Banco de Dados (Endpoint `/api/logs/stats`):**
  - Contagem exata de registros diretamente no Supabase (`totalEvents`, `totalSent`, `totalFailed` e `conversionRate`), eliminando contagens limitadas ao tamanho da página.
- **Filtros Avançados na Tabela de Logs:**
  - Filtro por período de data (`Todo o Histórico`, `Hoje`, `Ontem`, `Últimos 7 dias`, `Últimos 30 dias` e `Personalizado`).
  - Filtro por plataforma (`Todas`, `Instagram`, `Facebook`) e status (`Todos`, `Enviado`, `Falhou`, `Ignorado`).
  - Ordenação dinâmica (`Mais Recentes` / `Mais Antigos`) e seletor de paginação (50, 100, 250, 500, 1000).
- **Exportação para CSV:**
  - Botão de download de logs com todos os dados tratados para análise em planilhas.
- **Economia de 50% de Rate Limit no Facebook:**
  - Otimização automática de respostas públicas no Facebook para evitar consumo desnecessário da cota da Meta API em contas sem App Review aprovado.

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

