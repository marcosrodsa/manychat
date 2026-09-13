import axios from 'axios';
import { config } from '../config/index.js';
import { PlatformType } from '../types/index.js';

export class MetaApiService {
  private static baseUrl = `https://graph.facebook.com/${config.meta.graphApiVersion}`;

  /**
   * Envia uma mensagem privada (Private Reply) respondendo a um comentário no Instagram ou Facebook
   */
  static async sendPrivateReply(
    platform: PlatformType,
    commentId: string,
    messageText: string
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const token = config.meta.pageAccessToken;
    const accountId = platform === 'instagram'
      ? config.meta.instagramAccountId || config.meta.pageId
      : config.meta.pageId;

    if (!token || !accountId) {
      console.log(`[Meta API: Simulado] Token ou Account ID ausente. DM enviada em modo simulação para o comentário ${commentId}: "${messageText}"`);
      return {
        success: true,
        messageId: `sim_${Date.now()}`,
        error: 'Simulação: Adicione META_PAGE_ACCESS_TOKEN e META_INSTAGRAM_ACCOUNT_ID no .env para envio real'
      };
    }

    try {
      const url = `${this.baseUrl}/${accountId}/messages`;
      const payload = {
        recipient: {
          comment_id: commentId
        },
        message: {
          text: messageText
        }
      };

      const response = await axios.post(url, payload, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });

      console.log(`[Meta API] Direct enviado com sucesso via Private Reply! ID: ${response.data.message_id || response.data.recipient_id}`);
      return {
        success: true,
        messageId: response.data.message_id || response.data.recipient_id
      };
    } catch (err: any) {
      const errorMsg = err.response?.data?.error?.message || err.message;
      console.error(`[Meta API] Erro ao enviar Private Reply (${platform}):`, errorMsg);
      return {
        success: false,
        error: errorMsg
      };
    }
  }

  /**
   * Responde publicamente a um comentário no post
   */
  static async replyToComment(
    platform: PlatformType,
    commentId: string,
    replyText: string
  ): Promise<{ success: boolean; replyId?: string; error?: string }> {
    const token = config.meta.pageAccessToken;

    if (!token) {
      console.log(`[Meta API: Simulado] Resposta pública simulada para comentário ${commentId}: "${replyText}"`);
      return { success: true, replyId: `sim_reply_${Date.now()}` };
    }

    try {
      // Instagram: /{comment-id}/replies
      // Facebook: /{comment-id}/comments
      const endpoint = platform === 'instagram' ? 'replies' : 'comments';
      const url = `${this.baseUrl}/${commentId}/${endpoint}`;

      const response = await axios.post(url, {
        message: replyText
      }, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });

      console.log(`[Meta API] Resposta pública publicada com sucesso! ID: ${response.data.id}`);
      return {
        success: true,
        replyId: response.data.id
      };
    } catch (err: any) {
      const errorMsg = err.response?.data?.error?.message || err.message;
      console.error(`[Meta API] Erro ao responder comentário publicamente:`, errorMsg);
      return {
        success: false,
        error: errorMsg
      };
    }
  }

  /**
   * Verifica a validade do Token da Meta
   */
  static async checkToken(): Promise<{ valid: boolean; name?: string; error?: string }> {
    const token = config.meta.pageAccessToken;
    if (!token) {
      return { valid: false, error: 'META_PAGE_ACCESS_TOKEN não configurado no .env' };
    }

    try {
      const response = await axios.get(`${this.baseUrl}/me?fields=id,name`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 5000
      });

      return {
        valid: true,
        name: response.data.name
      };
    } catch (err: any) {
      return {
        valid: false,
        error: err.response?.data?.error?.message || err.message
      };
    }
  }
}
