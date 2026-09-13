# Product Requirements Document (PRD) - ManyChat Self-Hosted Clone

## 1. Visão Geral do Produto
Uma plataforma própria, autônoma e auto-hospedada para substituir os planos pagos do ManyChat, concentrada no caso de uso de maior conversão para marketing e vendas: **Comment-to-DM no Instagram e Facebook**.

## 2. Objetivos
- **Custo Zero de Assinatura**: Eliminar as mensalidades baseadas no número de contatos do ManyChat.
- **Conexão Oficial Meta**: 100% em conformidade com as políticas da Meta Graph API (Private Replies) sem risco de bloqueio de conta.
- **Backend Integrado**:
  - Armazenamento e persistência no Supabase (`https://supabase.ulbrads.site/`).
  - Orquestração de fluxos e webhooks no n8n (`https://n8n.ulbrads.site/`).
- **Engajamento Máximo**: Envio de Direct imediato com link e resposta pública no comentário (com rotação de frases) para alavancar o algoritmo do Instagram/Facebook.

## 3. Personas e Casos de Uso

### Persona: Gestor de Tráfego / Produtor de Conteúdo / Empresa
- Posta Reels ou posts no Instagram convidando a audiência a comentar (ex: *"Comente 'AULA' para receber o link exclusivo"*).
- Precisa que qualquer seguidor receba instantaneamente uma mensagem privada no Direct com o link ou material.
- Deseja visualizar métricas simples: quantos comentários foram processados, quantas mensagens foram entregues e taxa de sucesso.

## 4. Requisitos Funcionais

### RF01: Configuração de Gatilhos (Triggers)
- O usuário pode definir uma ou mais palavras-chave para acionar a automação (ex: "QUERO", "LINK", "CURSO").
- Suporte a correspondência:
  - Correspondência exata da palavra.
  - "Contém a palavra" dentro de uma frase maior.
  - Qualquer comentário no post (gatilho universal).
- Possibilidade de limitar a regra a uma publicação/Reel específico (por Post ID ou URL) ou aplicar a todas as publicações da conta.

### RF02: Resposta Privada (Comment-to-DM)
- Envio de mensagem privada no Direct do Instagram ou Messenger do Facebook através do endpoint de *Private Replies* da Meta.
- Personalização de texto com placeholders como `{username}`.
- Inserção de links com rastreamento UTM.

### RF03: Resposta Pública nos Comentários
- Possibilidade de responder o comentário publicamente (ex: *"Te enviei no direct! 🚀"*).
- Suporte a um pool de frases aleatórias para evitar padrão repetitivo detectável como spam pela Meta.

### RF04: Integração com n8n & Supabase
- O webhook recebido da Meta pode ser processado localmente ou repassado para workflows no n8n (`https://n8n.ulbrads.site/`).
- Todos os leads, regras e logs de execução são salvos no banco de dados Supabase (`https://supabase.ulbrads.site/`).

### RF05: Simulador de Comentários
- Interface para testar o comportamento da regra sem precisar publicar no Instagram ou esperar comentários reais.

## 5. Requisitos Não Funcionais
- **Latência**: Processamento do comentário e disparo do Direct em menos de 5 segundos.
- **Anti-Spam / Jitter**: Atraso natural configurável (2 a 5 segundos) entre a leitura do comentário e a resposta.
- **Idempotência / Prevenção de Duplicidade**: Evitar enviar múltiplas DMs se o usuário comentar repetidas vezes no mesmo post.
