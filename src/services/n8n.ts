import axios from 'axios';
import { config } from '../config/index.js';
import { ParsedCommentEvent, CampaignRule } from '../types/index.js';

export class N8nService {
  /**
   * Dispara um webhook para o n8n para orquestrações adicionais
   */
  static async triggerWebhook(event: ParsedCommentEvent, matchedRule: CampaignRule | null, status: string): Promise<boolean> {
    if (!config.n8n.webhookUrl) return false;

    try {
      const payload = {
        event: 'comment_received',
        timestamp: new Date().toISOString(),
        source: 'manychat_clone',
        platform: event.platform,
        postId: event.postId,
        commentId: event.commentId,
        user: {
          id: event.userId,
          username: event.username,
        },
        comment: {
          text: event.commentText,
        },
        automation: {
          matched: !!matchedRule,
          ruleId: matchedRule?.id || null,
          ruleName: matchedRule?.name || null,
          status,
        }
      };

      // Disparo assíncrono para o n8n
      axios.post(config.n8n.webhookUrl, payload, {
        timeout: 4000,
        headers: {
          'Content-Type': 'application/json',
          'X-N8N-API-KEY': config.n8n.apiKey || undefined,
        }
      }).catch(err => {
        // Log leve caso o webhook do n8n ainda não tenha sido criado/ativado
        console.warn(`[n8n] Webhook disparado, resposta: ${err.response?.status || err.message}`);
      });

      return true;
    } catch (err: any) {
      console.error('[n8n] Erro ao preparar envio para n8n:', err.message);
      return false;
    }
  }

  /**
   * Testa a conexão com a API REST do n8n
   */
  static async checkConnection(): Promise<{ connected: boolean; message: string }> {
    if (!config.n8n.apiKey) {
      return { connected: false, message: 'N8N_API_KEY não configurada' };
    }

    try {
      const response = await axios.get(`${config.n8n.url}/api/v1/workflows?limit=1`, {
        headers: {
          'X-N8N-API-KEY': config.n8n.apiKey,
        },
        timeout: 5000,
      });

      if (response.status === 200) {
        return { connected: true, message: 'Autenticado com sucesso na API do n8n' };
      }
      return { connected: false, message: `Status HTTP ${response.status}` };
    } catch (err: any) {
      return { connected: false, message: err.response?.data?.message || err.message };
    }
  }
}
