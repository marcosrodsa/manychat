import { DatabaseService } from './supabase.js';
import { RuleEngine } from './rule-engine.js';
import { MetaApiService } from './meta-api.js';
import { N8nService } from './n8n.js';
import { config } from '../config/index.js';
import { Account, CampaignRule, ParsedCommentEvent, ParsedDirectMessageEvent, ExecutionLog, SimulationResult } from '../types/index.js';

// Cache em memória para deduplicação instantânea de comentários (anti-loop e anti-duplicidade)
const processedCommentIds = new Set<string>();

export class WebhookProcessor {
  /**
   * Extrai e normaliza eventos de comentários a partir de payloads oficiais da Meta.
   * Também tenta identificar a conta pelo page_id presente no payload.
   */
  static parseMetaPayload(body: any): ParsedCommentEvent[] {
    const events: ParsedCommentEvent[] = [];

    try {
      if (body.object === 'instagram' && Array.isArray(body.entry)) {
        for (const entry of body.entry) {
          const entryPageId = entry.id; // ID da conta Instagram no payload
          if (Array.isArray(entry.changes)) {
            for (const change of entry.changes) {
              if (change.field === 'comments') {
                const val = change.value;

                // Proteção 1: Ignora comentários postados pela própria conta ou página (anti-loop)
                const isFromSelf =
                  val.from?.id &&
                  (val.from.id === entryPageId ||
                   val.from.id === config.meta.instagramAccountId ||
                   val.from.id === config.meta.pageId);

                if (isFromSelf) {
                  console.log(`[WebhookProcessor] Ignorando comentário postado pela própria conta: @${val.from?.username} (${val.from?.id})`);
                  continue;
                }

                events.push({
                  platform: 'instagram',
                  postId: val.media?.id || entryPageId || 'unknown_post',
                  commentId: val.id,
                  userId: val.from?.id || 'unknown_user',
                  username: val.from?.username || 'usuario',
                  commentText: val.text || '',
                  timestamp: val.created_time ? Number(val.created_time) * 1000 : Date.now(),
                  rawPayload: val,
                  accountId: entryPageId || null,
                });
              }
            }
          }
        }
      } else if (body.object === 'page' && Array.isArray(body.entry)) {
        for (const entry of body.entry) {
          const entryPageId = entry.id;
          if (Array.isArray(entry.changes)) {
            for (const change of entry.changes) {
              if (change.field === 'feed' && change.value.item === 'comment' && change.value.verb === 'add') {
                const val = change.value;

                // Proteção 1 (Facebook): Ignora comentários postados pela própria página
                const senderId = val.sender_id || val.from?.id;
                const isFromSelf =
                  senderId &&
                  (senderId === entryPageId ||
                   senderId === config.meta.pageId ||
                   senderId === config.meta.instagramAccountId);

                if (isFromSelf) {
                  console.log(`[WebhookProcessor] Ignorando comentário postado pela própria página Facebook: ${val.sender_name} (${senderId})`);
                  continue;
                }

                events.push({
                  platform: 'facebook',
                  postId: val.post_id || entryPageId || 'unknown_post',
                  commentId: val.comment_id,
                  userId: senderId || 'unknown_user',
                  username: val.sender_name || val.from?.name || 'usuario',
                  commentText: val.message || '',
                  timestamp: val.created_time ? Number(val.created_time) * 1000 : Date.now(),
                  rawPayload: val,
                  accountId: entryPageId || null,
                });
              }
            }
          }
        }
      }
    } catch (err: any) {
      console.error('[WebhookProcessor] Erro ao parsear payload Meta:', err.message);
    }

    return events;
  }

  /**
   * Resolve a conta cadastrada a partir do page_id presente no evento.
   * Retorna null se não encontrar — usará credenciais do .env como fallback.
   */
  static async resolveAccount(event: ParsedCommentEvent): Promise<Account | null> {
    if (!event.accountId) return null;
    return DatabaseService.resolveAccountByPageId(event.accountId);
  }

  /**
   * Processa um evento individual de comentário.
   */
  static async processComment(
    event: ParsedCommentEvent,
    isSimulation = false,
    specificRuleId?: string | null
  ): Promise<SimulationResult> {
    console.log(`[WebhookProcessor] Processando comentário de @${event.username} (${event.platform}): "${event.commentText}"`);

    // 0. Deduplicação em memória (anti-loop / anti-duplicidade)
    if (processedCommentIds.has(event.commentId)) {
      console.log(`[WebhookProcessor] Comentário ${event.commentId} já processado em memória recentemente. Ignorando.`);
      return {
        matched: false,
        matchedRule: null,
        rule: null,
        preparedDm: null,
        dmMessage: null,
        dmSent: false,
        preparedPublicReply: null,
        publicReply: null,
        publicReplySent: false,
        delaySeconds: 0,
        n8nDispatched: false,
        log: {
          id: `dedup_mem_${Date.now()}`,
          platform: event.platform,
          post_id: event.postId,
          comment_id: event.commentId,
          user_id: event.userId,
          username: event.username,
          comment_text: event.commentText,
          dm_status: 'skipped',
          dm_error_message: 'Comentário duplicado (já processado recentemente)',
          public_reply_status: 'disabled',
          created_at: new Date().toISOString(),
        },
      };
    }

    // 0.1 Deduplicação no banco de dados
    if (!isSimulation) {
      const alreadyInDb = await DatabaseService.isCommentAlreadyProcessed(event.commentId);
      if (alreadyInDb) {
        console.log(`[WebhookProcessor] Comentário ${event.commentId} já possui execução registrada no banco. Ignorando.`);
        processedCommentIds.add(event.commentId);
        return {
          matched: false,
          matchedRule: null,
          rule: null,
          preparedDm: null,
          dmMessage: null,
          dmSent: false,
          preparedPublicReply: null,
          publicReply: null,
          publicReplySent: false,
          delaySeconds: 0,
          n8nDispatched: false,
          log: {
            id: `dedup_db_${Date.now()}`,
            platform: event.platform,
            post_id: event.postId,
            comment_id: event.commentId,
            user_id: event.userId,
            username: event.username,
            comment_text: event.commentText,
            dm_status: 'skipped',
            dm_error_message: 'Comentário já processado anteriormente no banco',
            public_reply_status: 'disabled',
            created_at: new Date().toISOString(),
          },
        };
      }
    }

    // Marca o comentário como processado em memória
    processedCommentIds.add(event.commentId);
    if (processedCommentIds.size > 2000) {
      const first = processedCommentIds.values().next().value;
      if (first) processedCommentIds.delete(first);
    }

    // 1. Resolve conta pelo page_id (multi-account)
    const account = event.accountId
      ? await this.resolveAccount(event)
      : null;

    if (account) {
      console.log(`[WebhookProcessor] Conta identificada: "${account.name}" (${account.id})`);
      // Sobrescreve accountId no evento com o ID interno
      event.accountId = account.id;

      // Proteção 2: Se o comentário foi feito pela própria conta, descarta para evitar loop
      const cleanAccName = (account.name || '').replace(/^@/, '').toLowerCase().trim();
      const cleanUsername = (event.username || '').toLowerCase().trim();
      const isSelf =
        event.userId === account.instagram_account_id ||
        event.userId === account.page_id ||
        (cleanAccName && cleanAccName === cleanUsername);

      if (isSelf) {
        console.log(`[WebhookProcessor] Comentário de si mesmo ignorado (@${event.username}) para evitar loop.`);
        return {
          matched: false,
          matchedRule: null,
          rule: null,
          preparedDm: null,
          dmMessage: null,
          dmSent: false,
          preparedPublicReply: null,
          publicReply: null,
          publicReplySent: false,
          delaySeconds: 0,
          n8nDispatched: false,
          log: {
            id: `self_${Date.now()}`,
            platform: event.platform,
            post_id: event.postId,
            comment_id: event.commentId,
            user_id: event.userId,
            username: event.username,
            comment_text: event.commentText,
            dm_status: 'skipped',
            dm_error_message: 'Comentário feito pela própria conta gerenciada',
            public_reply_status: 'disabled',
            created_at: new Date().toISOString(),
          },
        };
      }
    }

    // 2. Busca regras ativas
    let activeRules: CampaignRule[] = [];

    // Se foi selecionada uma regra específica (ex: simulador), prioriza ela
    if (specificRuleId) {
      const allRules = await DatabaseService.getRules();
      const specific = allRules.find(r => r.id === specificRuleId);
      if (specific && specific.is_active) {
        activeRules = [specific];
        console.log(`[WebhookProcessor] Usando regra específica selecionada: "${specific.name}" (${specific.id})`);
      }
    }

    if (activeRules.length === 0) {
      // Primeiro tenta regras da conta, depois regras globais
      activeRules = await DatabaseService.getActiveRules(event.platform, account?.id ?? null);

      // Se a conta existe mas não tem regras próprias, busca regras globais
      if (activeRules.length === 0 && account) {
        console.log(`[WebhookProcessor] Conta sem regras próprias, usando regras globais.`);
        activeRules = await DatabaseService.getActiveRules(event.platform, null);
      }
    }

    // 3. Avalia correspondência
    const matchedRule = RuleEngine.findMatchingRule(activeRules, event);

    if (!matchedRule) {
      console.log(`[WebhookProcessor] Nenhuma regra correspondente para: "${event.commentText}"`);

      const log = await DatabaseService.saveLog({
        account_id: account?.id ?? null,
        rule_id: null,
        platform: event.platform,
        post_id: event.postId,
        comment_id: event.commentId,
        user_id: event.userId,
        username: event.username,
        comment_text: event.commentText,
        dm_status: 'skipped',
        dm_error_message: 'Nenhuma regra correspondeu às palavras-chave',
        public_reply_status: 'disabled',
      });

      await N8nService.triggerWebhook(event, null, 'skipped');

      return {
        matched: false,
        matchedRule: null,
        rule: null,
        preparedDm: null,
        dmMessage: null,
        dmSent: false,
        preparedPublicReply: null,
        publicReply: null,
        publicReplySent: false,
        delaySeconds: 0,
        n8nDispatched: true,
        log,
      };
    }

    console.log(`[WebhookProcessor] Regra acionada: "${matchedRule.name}" (Delay: ${matchedRule.delay_seconds}s)`);

    // 4. Prepara mensagens
    const dmText = RuleEngine.formatDmMessage(matchedRule.dm_message, event);
    const publicReplyText = RuleEngine.pickPublicReply(matchedRule, event);

    // 5. Se não for simulação, aplica delay e dispara Meta API com credenciais corretas
    let dmSuccess = true;
    let dmError: string | null = null;
    let publicSuccess = false;

    if (!isSimulation) {
      if (matchedRule.delay_seconds > 0) {
        await new Promise(resolve => setTimeout(resolve, matchedRule.delay_seconds * 1000));
      }

      // Usa account para resolver token correto (ou fallback .env)
      const buttonOption = matchedRule.optin_button_text || null;
      const dmRes = await MetaApiService.sendPrivateReply(event.platform, event.commentId, dmText, account, buttonOption);
      dmSuccess = dmRes.success;
      dmError = dmRes.error || null;

      // No Facebook, a Meta restringe respostas públicas no feed sem App Review (pages_manage_engagement).
      // Para economizar 50% das chamadas da Meta API e evitar erros nos logs, mantemos a resposta pública
      // 100% ativa no Instagram e desativamos automaticamente no Facebook (focando na DM privada).
      if (publicReplyText && event.platform !== 'facebook') {
        const pubRes = await MetaApiService.replyToComment(event.platform, event.commentId, publicReplyText, account);
        publicSuccess = pubRes.success;
      }
    } else {
      console.log(`[Simulação] DM preparada: "${dmText}"`);
      if (publicReplyText && event.platform !== 'facebook') {
        console.log(`[Simulação] Resposta pública preparada: "${publicReplyText}"`);
      }
    }

    // 6. Notifica n8n
    await N8nService.triggerWebhook(event, matchedRule, isSimulation ? 'simulated' : dmSuccess ? 'sent' : 'failed');

    // 7. Registra no Supabase
    const log = await DatabaseService.saveLog({
      account_id: account?.id ?? null,
      rule_id: matchedRule.id,
      platform: event.platform,
      post_id: event.postId,
      comment_id: event.commentId,
      user_id: event.userId,
      username: event.username,
      comment_text: event.commentText,
      dm_status: isSimulation ? 'simulated' : dmSuccess ? 'sent' : 'failed',
      dm_error_message: dmError,
      public_reply_status: event.platform === 'facebook'
        ? 'disabled'
        : (publicReplyText
            ? (isSimulation ? 'simulated' : publicSuccess ? 'sent' : 'failed')
            : 'disabled'),
    });

    return {
      matched: true,
      matchedRule,
      rule: matchedRule,
      preparedDm: dmText,
      dmMessage: dmText,
      dmSent: true,
      preparedPublicReply: publicReplyText,
      publicReply: publicReplyText,
      publicReplySent: Boolean(publicReplyText),
      delaySeconds: matchedRule.delay_seconds,
      n8nDispatched: true,
      log,
    };
  }

  /**
   * Extrai mensagens diretas e cliques em botões (Quick Replies e Postbacks) do payload da Meta.
   * Suporta tanto entry.messaging quanto entry.standby (protocolo de handover).
   */
  static parseMetaDirectMessages(body: any): ParsedDirectMessageEvent[] {
    const events: ParsedDirectMessageEvent[] = [];

    try {
      if ((body.object === 'instagram' || body.object === 'page') && Array.isArray(body.entry)) {
        for (const entry of body.entry) {
          const entryPageId = entry.id;
          const messagingItems = [
            ...(Array.isArray(entry.messaging) ? entry.messaging : []),
            ...(Array.isArray(entry.standby) ? entry.standby : []),
          ];

          for (const item of messagingItems) {
            const senderId = item.sender?.id;
            const recipientId = item.recipient?.id || entryPageId;

            // Ignora mensagens enviadas pela própria página/conta
            const isSelf =
              senderId &&
              (senderId === entryPageId ||
               senderId === config.meta.instagramAccountId ||
               senderId === config.meta.pageId);

            if (isSelf) {
              continue;
            }

            // 1. Clique em botão de postback (Button Template nativo Meta)
            if (item.postback) {
              const postbackPayload = item.postback.payload || null;
              const cleanPayload = postbackPayload ? postbackPayload.replace(/^BUTTON_/i, '').replace(/_/g, ' ').trim() : '';
              const text = item.postback.title || cleanPayload || postbackPayload || 'EU QUERO';
              const messageId = item.postback.mid || `mid_pb_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

              events.push({
                platform: body.object === 'instagram' ? 'instagram' : 'facebook',
                senderId,
                recipientId,
                messageId,
                text,
                quickReplyPayload: postbackPayload,
                timestamp: item.timestamp || Date.now(),
                rawPayload: item,
                accountId: entryPageId || null,
              });
            }
            // 2. Mensagem de texto normal ou Quick Reply
            else if (item.message && !item.message.is_echo) {
              const text = item.message.text || '';
              const quickReplyPayload = item.message.quick_reply?.payload || null;
              const messageId = item.message.mid || `mid_${Date.now()}`;

              events.push({
                platform: body.object === 'instagram' ? 'instagram' : 'facebook',
                senderId,
                recipientId,
                messageId,
                text,
                quickReplyPayload,
                timestamp: item.timestamp || Date.now(),
                rawPayload: item,
                accountId: entryPageId || null,
              });
            }
          }
        }
      }
    } catch (err: any) {
      console.error('[WebhookProcessor] Erro ao parsear DMs Meta:', err.message);
    }

    return events;
  }

  /**
   * Processa uma mensagem direta ou clique em botão (Quick Reply / Postback) no Direct.
   * Se corresponder a uma regra com fluxo de opt-in (ex: seguidor clicou em [ EU QUERO ]),
   * envia a mensagem com o link de checkout (ou Card Interativo se configurado).
   */
  static async processDirectMessage(event: ParsedDirectMessageEvent): Promise<void> {
    console.log(`[WebhookProcessor] Processando DM recebida de ${event.senderId} (${event.platform}): "${event.text}" (payload: ${event.quickReplyPayload || 'nenhum'})`);

    // Deduplicação de DM em memória
    if (processedCommentIds.has(event.messageId)) {
      console.log(`[WebhookProcessor] DM ${event.messageId} já processada recentemente. Ignorando.`);
      return;
    }
    processedCommentIds.add(event.messageId);

    // 1. Resolve conta
    const account = event.accountId
      ? await DatabaseService.resolveAccountByPageId(event.accountId)
      : null;

    // 2. Busca histórico recente do usuário para herdar contexto (username real, regra anterior, post)
    const previousLog = await DatabaseService.findLatestLogByUserId(event.senderId);
    let resolvedUsername = (previousLog?.username && previousLog.username !== 'direct_user')
      ? previousLog.username
      : null;

    if (!resolvedUsername) {
      const profile = await MetaApiService.getUserProfile(event.senderId, account);
      if (profile?.username) {
        resolvedUsername = profile.username;
      }
    }

    if (!resolvedUsername) {
      resolvedUsername = `lead_${event.senderId.slice(-6)}`;
    }

    console.log(`[WebhookProcessor] Usuário resolvido para DM: @${resolvedUsername} (senderId: ${event.senderId})`);

    // 3. Busca regras ativas da conta ou globais
    let rules = await DatabaseService.getActiveRules(event.platform, account?.id ?? null);
    if (rules.length === 0 && account) {
      rules = await DatabaseService.getActiveRules(event.platform, null);
    }

    // 3. Normaliza textos candidatos para correspondência precisa de botões e mensagens
    const rawInputs = [
      event.text,
      event.quickReplyPayload,
      event.quickReplyPayload ? event.quickReplyPayload.replace(/^BUTTON_/i, '').replace(/_/g, ' ') : '',
      event.text ? event.text.replace(/^BUTTON_/i, '').replace(/_/g, ' ') : '',
    ].filter(Boolean) as string[];

    const normalizedCandidates = Array.from(new Set(rawInputs.map(t => RuleEngine.normalizeText(t))));
    let matchedRule: CampaignRule | null = null;

    // A) Correspondência direta com optin_button_text da regra
    for (const rule of rules) {
      if (rule.optin_button_text) {
        const normOptin = RuleEngine.normalizeText(rule.optin_button_text);
        const match = normalizedCandidates.some(c =>
          c === normOptin ||
          c.includes(normOptin) ||
          normOptin.includes(c)
        );
        if (match) {
          matchedRule = rule;
          break;
        }
      }
    }

    // B) Se não encontrou por opt-in direto, testa keywords gerais da regra
    if (!matchedRule) {
      for (const rule of rules) {
        if (rule.keywords && rule.keywords.length > 0) {
          const match = rule.keywords.some(k => {
            const normK = RuleEngine.normalizeText(k);
            if (normK === '*') return false; // wildcard '*' é para comentários, não para DMs arbitrárias
            return normalizedCandidates.some(c => c === normK || c.includes(normK));
          });
          if (match) {
            matchedRule = rule;
            break;
          }
        }
      }
    }

    // C) Fallback de alta assertividade: se só existe 1 regra de campanha com follow-up
    // e o evento é postback de botão ou texto confirmando interesse ("quero", "eu quero", "sim", "livro", "receita")
    if (!matchedRule) {
      const rulesWithFollowup = rules.filter(r => r.followup_message || r.optin_button_text);
      if (rulesWithFollowup.length === 1) {
        const isOptinIntent = Boolean(event.quickReplyPayload) ||
          normalizedCandidates.some(c =>
            c.includes('quero') ||
            c.includes('sim') ||
            c.includes('livro') ||
            c.includes('receita')
          );
        if (isOptinIntent) {
          matchedRule = rulesWithFollowup[0];
        }
      }
    }

    // D) Fallback contextual: herda a regra do comentário anterior do lead
    if (!matchedRule && previousLog?.rule_id) {
      const parentRule = rules.find(r => r.id === previousLog.rule_id);
      if (parentRule && (parentRule.followup_message || parentRule.optin_button_text)) {
        matchedRule = parentRule;
        console.log(`[WebhookProcessor] Regra herdada do comentário anterior do lead: "${matchedRule.name}"`);
      }
    }

    if (!matchedRule) {
      console.log(`[WebhookProcessor] Nenhuma regra correspondente para a DM: "${event.text}"`);
      return;
    }

    console.log(`[WebhookProcessor] Regra acionada para DM de @${resolvedUsername}: "${matchedRule.name}"`);

    let dmSuccess = false;
    let dmErrorMsg: string | null = null;

    // 4. Determina se envia Card Rico (Generic Template com imagem) ou Mensagem com Botão de Link
    const hasCardConfig = Boolean(
      matchedRule.card_title &&
      (matchedRule.card_button_url || matchedRule.card_image_url || matchedRule.followup_message?.match(/https?:\/\/[^\s]+/))
    );

    if (hasCardConfig) {
      // Se configurou Card Rico (com foto de capa do livro):
      if (matchedRule.followup_message) {
        const followupIntro = matchedRule.followup_message
          .replace(/{username}/g, resolvedUsername)
          .replace(/https?:\/\/[^\s]+/g, '')
          .trim();
        if (followupIntro) {
          await MetaApiService.sendDirectMessage(
            event.platform,
            event.senderId,
            followupIntro,
            account
          );
        }
      }

      console.log(`[WebhookProcessor] Enviando Card Interativo para @${resolvedUsername} (${event.senderId})...`);
      const extractedUrl = matchedRule.card_button_url || matchedRule.followup_message?.match(/https?:\/\/[^\s]+/)?.[0] || 'https://pay.wiapy.com';
      const res = await MetaApiService.sendGenericCard(
        event.platform,
        event.senderId,
        {
          title: matchedRule.card_title!,
          subtitle: matchedRule.card_subtitle,
          imageUrl: (matchedRule.card_image_url && /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(matchedRule.card_image_url)) ? matchedRule.card_image_url : null,
          buttonText: matchedRule.card_button_text || 'Acessar Livro',
          buttonUrl: extractedUrl,
        },
        account
      );
      dmSuccess = res.success;
      dmErrorMsg = res.error || null;
    } else if (matchedRule.followup_message) {
      // Envia mensagem com o botão de link direto (web_url)
      const followup = matchedRule.followup_message
        .replace(/{username}/g, resolvedUsername)
        .trim();
      console.log(`[WebhookProcessor] Enviando mensagem de follow-up com botão de link para @${resolvedUsername} (${event.senderId})...`);
      const res = await MetaApiService.sendDirectMessage(
        event.platform,
        event.senderId,
        followup,
        account,
        matchedRule.card_button_text
      );
      dmSuccess = res.success;
      dmErrorMsg = res.error || null;
    }

    // 5. Registra log de execução no banco de dados com usuário real
    await DatabaseService.saveLog({
      account_id: account?.id ?? previousLog?.account_id ?? null,
      rule_id: matchedRule.id,
      platform: event.platform,
      post_id: 'dm_thread',
      comment_id: event.messageId,
      user_id: event.senderId,
      username: resolvedUsername,
      comment_text: `[DM recebida] ${event.text}`,
      dm_status: dmSuccess ? 'sent' : 'failed',
      dm_error_message: dmErrorMsg,
      public_reply_status: 'disabled',
    });
  }
}
