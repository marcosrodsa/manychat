import axios from 'axios';
import { config } from '../config/index.js';
import { Account, PlatformType } from '../types/index.js';

const GRAPH_BASE = `https://graph.facebook.com/${config.meta.graphApiVersion}`;

/**
 * Resolve credenciais: usa a conta cadastrada se disponível,
 * caso contrário usa fallback do .env.
 */
function resolveCredentials(platform: PlatformType, account?: Account | null) {
  if (account) {
    return {
      token: account.page_access_token,
      accountId: platform === 'instagram'
        ? (account.instagram_account_id || account.page_id || '')
        : (account.page_id || ''),
    };
  }
  // Fallback: credenciais globais do .env
  return {
    token: config.meta.pageAccessToken,
    accountId: platform === 'instagram'
      ? (config.meta.instagramAccountId || config.meta.pageId)
      : config.meta.pageId,
  };
}

export class MetaApiService {

  /**
   * Envia DM privada (Private Reply) respondendo a um comentário.
   * Aceita uma conta específica ou usa fallback do .env.
   */
  static async sendPrivateReply(
    platform: PlatformType,
    commentId: string,
    messageText: string,
    account?: Account | null,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const { token, accountId } = resolveCredentials(platform, account);

    if (!token || !accountId) {
      console.log(`[Meta API: Simulado] Token/AccountID ausente. DM simulada para ${commentId}: "${messageText}"`);
      return {
        success: true,
        messageId: `sim_${Date.now()}`,
        error: 'Simulação: configure META_PAGE_ACCESS_TOKEN e META_INSTAGRAM_ACCOUNT_ID (ou cadastre uma conta)',
      };
    }

    try {
      // Tenta primeiro com accountId (padrão Unified Login: /{ig-user-id}/messages)
      const primaryEndpoint = accountId || 'me';
      const url = `${GRAPH_BASE}/${primaryEndpoint}/messages`;
      const response = await axios.post(url, {
        recipient: { comment_id: commentId },
        message: { text: messageText },
      }, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        timeout: 10000,
      });

      const msgId = response.data.message_id || response.data.recipient_id;
      console.log(`[Meta API] DM enviada! ID: ${msgId}`);
      return { success: true, messageId: msgId };
    } catch (err: any) {
      const originalError = err.response?.data?.error?.message || err.message;
      // Fallback: se falhou com accountId, tenta via /me/messages (padrão Page Access Token)
      try {
        const fallbackUrl = `${GRAPH_BASE}/me/messages`;
        const fallbackRes = await axios.post(fallbackUrl, {
          recipient: { comment_id: commentId },
          message: { text: messageText },
        }, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          timeout: 10000,
        });
        const fMsgId = fallbackRes.data.message_id || fallbackRes.data.recipient_id;
        console.log(`[Meta API] DM enviada via fallback /me/messages! ID: ${fMsgId}`);
        return { success: true, messageId: fMsgId };
      } catch {
        // Mantém erro original
      }

      console.error(`[Meta API] Erro ao enviar DM (${platform}):`, originalError);
      return { success: false, error: originalError };
    }
  }

  /**
   * Responde publicamente a um comentário no post.
   */
  static async replyToComment(
    platform: PlatformType,
    commentId: string,
    replyText: string,
    account?: Account | null,
  ): Promise<{ success: boolean; replyId?: string; error?: string }> {
    const { token } = resolveCredentials(platform, account);

    if (!token) {
      console.log(`[Meta API: Simulado] Resposta pública simulada para ${commentId}: "${replyText}"`);
      return { success: true, replyId: `sim_reply_${Date.now()}` };
    }

    try {
      const endpoint = platform === 'instagram' ? 'replies' : 'comments';
      const url = `${GRAPH_BASE}/${commentId}/${endpoint}`;

      const response = await axios.post(url, { message: replyText }, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        timeout: 10000,
      });

      console.log(`[Meta API] Resposta pública publicada! ID: ${response.data.id}`);
      return { success: true, replyId: response.data.id };
    } catch (err: any) {
      const errorMsg = err.response?.data?.error?.message || err.message;
      console.error(`[Meta API] Erro ao responder comentário publicamente:`, errorMsg);
      return { success: false, error: errorMsg };
    }
  }

  /**
   * Verifica a validade de um token (global ou de uma conta específica).
   */
  static async checkToken(account?: Account | null): Promise<{ valid: boolean; name?: string; error?: string }> {
    const token = account ? account.page_access_token : config.meta.pageAccessToken;

    if (!token) {
      return { valid: false, error: 'Token não configurado' };
    }

    try {
      const response = await axios.get(`${GRAPH_BASE}/me?fields=id,name`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 5000,
      });
      return { valid: true, name: response.data.name };
    } catch (err: any) {
      return { valid: false, error: err.response?.data?.error?.message || err.message };
    }
  }
}
