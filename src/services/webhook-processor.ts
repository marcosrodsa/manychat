import { DatabaseService } from './supabase.js';
import { RuleEngine } from './rule-engine.js';
import { MetaApiService } from './meta-api.js';
import { N8nService } from './n8n.js';
import { ParsedCommentEvent, ExecutionLog, SimulationResult } from '../types/index.js';

export class WebhookProcessor {
  /**
   * Extrai e normaliza eventos de comentários a partir de payloads oficiais da Meta
   */
  static parseMetaPayload(body: any): ParsedCommentEvent[] {
    const events: ParsedCommentEvent[] = [];

    try {
      if (body.object === 'instagram' && Array.isArray(body.entry)) {
        for (const entry of body.entry) {
          if (Array.isArray(entry.changes)) {
            for (const change of entry.changes) {
              if (change.field === 'comments') {
                const val = change.value;
                events.push({
                  platform: 'instagram',
                  postId: val.media?.id || entry.id || 'unknown_post',
                  commentId: val.id,
                  userId: val.from?.id || 'unknown_user',
                  username: val.from?.username || 'usuario',
                  commentText: val.text || '',
                  timestamp: val.created_time ? Number(val.created_time) * 1000 : Date.now(),
                  rawPayload: val,
                });
              }
            }
          }
        }
      } else if (body.object === 'page' && Array.isArray(body.entry)) {
        // Facebook Page Feed / Comments
        for (const entry of body.entry) {
          if (Array.isArray(entry.changes)) {
            for (const change of entry.changes) {
              if (change.field === 'feed' && change.value.item === 'comment' && change.value.verb === 'add') {
                const val = change.value;
                events.push({
                  platform: 'facebook',
                  postId: val.post_id || entry.id || 'unknown_post',
                  commentId: val.comment_id,
                  userId: val.sender_id || val.from?.id || 'unknown_user',
                  username: val.sender_name || val.from?.name || 'usuario',
                  commentText: val.message || '',
                  timestamp: val.created_time ? Number(val.created_time) * 1000 : Date.now(),
                  rawPayload: val,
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
   * Processa um evento individual de comentário
   */
  static async processComment(event: ParsedCommentEvent, isSimulation = false): Promise<SimulationResult> {
    console.log(`[WebhookProcessor] Processando comentário de @${event.username} (${event.platform}): "${event.commentText}"`);

    // 1. Busca regras ativas do banco / Supabase
    const activeRules = await DatabaseService.getActiveRules(event.platform);

    // 2. Avalia correspondência
    const matchedRule = RuleEngine.findMatchingRule(activeRules, event);

    if (!matchedRule) {
      console.log(`[WebhookProcessor] Nenhuma regra correspondente para o comentário: "${event.commentText}"`);

      const log = await DatabaseService.saveLog({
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

      // Dispara n8n mesmo sem regra, caso o usuário queira logar tudo lá
      await N8nService.triggerWebhook(event, null, 'skipped');

      return {
        matchedRule: null,
        preparedDm: null,
        preparedPublicReply: null,
        delaySeconds: 0,
        n8nDispatched: true,
        log,
      };
    }

    console.log(`[WebhookProcessor] Regra acionada: "${matchedRule.name}" (Delay: ${matchedRule.delay_seconds}s)`);

    // 3. Prepara mensagens
    const dmText = RuleEngine.formatDmMessage(matchedRule.dm_message, event);
    const publicReplyText = RuleEngine.pickPublicReply(matchedRule, event);

    // 4. Se não for simulação, aplica delay e dispara Meta API
    let dmSuccess = true;
    let dmError: string | null = null;
    let publicSuccess = false;

    if (!isSimulation) {
      // Delay humanizado contra bloqueio da Meta
      if (matchedRule.delay_seconds > 0) {
        await new Promise(resolve => setTimeout(resolve, matchedRule.delay_seconds * 1000));
      }

      // Envia Private Reply no Direct
      const dmRes = await MetaApiService.sendPrivateReply(event.platform, event.commentId, dmText);
      dmSuccess = dmRes.success;
      dmError = dmRes.error || null;

      // Responde comentário publicamente (se configurado)
      if (publicReplyText) {
        const pubRes = await MetaApiService.replyToComment(event.platform, event.commentId, publicReplyText);
        publicSuccess = pubRes.success;
      }
    } else {
      // Modo simulação
      console.log(`[Simulação] DM preparada: "${dmText}"`);
      if (publicReplyText) {
        console.log(`[Simulação] Resposta pública preparada: "${publicReplyText}"`);
      }
    }

    // 5. Notifica n8n
    await N8nService.triggerWebhook(event, matchedRule, isSimulation ? 'simulated' : dmSuccess ? 'sent' : 'failed');

    // 6. Registra no Supabase
    const log = await DatabaseService.saveLog({
      rule_id: matchedRule.id,
      platform: event.platform,
      post_id: event.postId,
      comment_id: event.commentId,
      user_id: event.userId,
      username: event.username,
      comment_text: event.commentText,
      dm_status: isSimulation ? 'simulated' : dmSuccess ? 'sent' : 'failed',
      dm_error_message: dmError,
      public_reply_status: publicReplyText
        ? (isSimulation ? 'simulated' : publicSuccess ? 'sent' : 'failed')
        : 'disabled',
    });

    return {
      matchedRule,
      preparedDm: dmText,
      preparedPublicReply: publicReplyText,
      delaySeconds: matchedRule.delay_seconds,
      n8nDispatched: true,
      log,
    };
  }
}
