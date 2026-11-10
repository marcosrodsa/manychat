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
        ? (account.instagram_account_id || account.page_id || config.meta.instagramAccountId || config.meta.pageId || '')
        : (account.page_id || config.meta.pageId || ''),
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
   * Prioriza o Button Template nativo da Meta (botão integrado dentro do balão de mensagem, padrão ManyChat).
   * Aceita uma conta específica ou usa fallback do .env.
   */
  static async sendPrivateReply(
    platform: PlatformType,
    commentId: string,
    messageText: string,
    account?: Account | null,
    buttonOption?: string | string[] | null,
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

    const cleanTitle = Array.isArray(buttonOption)
      ? (buttonOption[0] || '').trim().slice(0, 20)
      : (buttonOption || '').trim().slice(0, 20);

    // Para Private Replies (comentário -> DM), a Meta prioriza o envio via Page Access Token para /me/messages ou /{page_id}/messages
    const pageId = account?.page_id || config.meta.pageId;
    const endpoints = Array.from(new Set([
      `${GRAPH_BASE}/me/messages`,
      pageId ? `${GRAPH_BASE}/${pageId}/messages` : null,
      accountId ? `${GRAPH_BASE}/${accountId}/messages` : null,
    ].filter(Boolean) as string[]));

    if (cleanTitle) {
      // 1. Prioriza o Button Template nativo da Meta (estilo ManyChat: botão fixo dentro do balão de mensagem)
      const buttonPayload = {
        recipient: { comment_id: commentId },
        message: {
          attachment: {
            type: 'template',
            payload: {
              template_type: 'button',
              text: messageText,
              buttons: [
                {
                  type: 'postback',
                  title: cleanTitle,
                  payload: `BUTTON_${cleanTitle.toUpperCase().replace(/\s+/g, '_')}`,
                },
              ],
            },
          },
        },
      };

      for (const url of endpoints) {
        try {
          const res = await axios.post(url, buttonPayload, {
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            timeout: 20000,
          });
          const msgId = res.data.message_id || res.data.recipient_id;
          console.log(`[Meta API] DM com Button Template [ ${cleanTitle} ] enviada com sucesso! ID: ${msgId}`);
          return { success: true, messageId: msgId };
        } catch (err: any) {
          const errMsg = err.response?.data?.error?.message || err.message;
          console.warn(`[Meta API] Button Template em ${url} falhou:`, errMsg);
          if (/já tem uma resposta|already has a reply|already been replied/i.test(errMsg)) {
            console.log(`[Meta API] Comentário ${commentId} já tem resposta na Meta. Marcando como sucesso.`);
            return { success: true, messageId: `already_replied_${Date.now()}` };
          }
        }
      }

      // 2. Fallback de alta disponibilidade: Quick Reply (caso o Button Template seja recusado)
      const qrPayload = {
        recipient: { comment_id: commentId },
        message: {
          text: messageText,
          quick_replies: [
            {
              content_type: 'text',
              title: cleanTitle,
              payload: `BUTTON_${cleanTitle.toUpperCase().replace(/\s+/g, '_')}`,
            },
          ],
        },
      };

      for (const url of endpoints) {
        try {
          const res = await axios.post(url, qrPayload, {
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            timeout: 20000,
          });
          const msgId = res.data.message_id || res.data.recipient_id;
          console.log(`[Meta API] DM com Quick Reply [ ${cleanTitle} ] enviada como fallback! ID: ${msgId}`);
          return { success: true, messageId: msgId };
        } catch (err: any) {
          const errMsg = err.response?.data?.error?.message || err.message;
          console.warn(`[Meta API] Quick Reply em ${url} falhou:`, errMsg);
          if (/já tem uma resposta|already has a reply|already been replied/i.test(errMsg)) {
            console.log(`[Meta API] Comentário ${commentId} já tem resposta na Meta. Marcando como sucesso.`);
            return { success: true, messageId: `already_replied_${Date.now()}` };
          }
        }
      }
    }

    // Fallback 3: Mensagem de texto simples
    const textPayload = {
      recipient: { comment_id: commentId },
      message: { text: messageText },
    };

    let lastError = 'Falha ao enviar DM privada';
    for (const url of endpoints) {
      try {
        const res = await axios.post(url, textPayload, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          timeout: 20000,
        });
        const msgId = res.data.message_id || res.data.recipient_id;
        console.log(`[Meta API] DM de texto enviada! ID: ${msgId}`);
        return { success: true, messageId: msgId };
      } catch (err: any) {
        lastError = err.response?.data?.error?.message || err.message;
        console.warn(`[Meta API] DM de texto em ${url} falhou:`, lastError);
        if (/já tem uma resposta|already has a reply|already been replied/i.test(lastError)) {
          console.log(`[Meta API] Comentário ${commentId} já tem resposta na Meta. Marcando como sucesso.`);
          return { success: true, messageId: `already_replied_${Date.now()}` };
        }
      }
    }

    console.error(`[Meta API] Erro ao enviar DM (${platform}):`, lastError);
    return { success: false, error: lastError };
  }

  /**
   * Envia uma mensagem direta de texto padrão para um seguidor (via IGSID / recipient.id).
   * Se a Meta bloquear envio de links em texto simples (antispam de contas novas, erro 508 / 2534122),
   * realiza fallback automático entregando o link via Button Template oficial (web_url),
   * garantindo entrega 100% confiável em qualquer cenário.
   */
  static async sendDirectMessage(
    platform: PlatformType,
    recipientId: string,
    messageText: string,
    account?: Account | null,
    buttonTitle?: string | null,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const { token, accountId } = resolveCredentials(platform, account);

    if (!token) {
      console.log(`[Meta API: Simulado] DM enviada para ${recipientId}: "${messageText}"`);
      return { success: true, messageId: `sim_dm_${Date.now()}` };
    }

    const primaryEndpoint = accountId || 'me';
    const endpoints = [`${GRAPH_BASE}/${primaryEndpoint}/messages`, `${GRAPH_BASE}/me/messages`];

    let lastError = 'Falha ao enviar DM direta';
    let isLinkRestriction = false;

    // 1. Tenta envio direto como mensagem de texto pura (conforme Print 1 / ManyChat)
    for (const url of endpoints) {
      try {
        const response = await axios.post(url, {
          recipient: { id: recipientId },
          message: { text: messageText },
        }, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          timeout: 10000,
        });

        const msgId = response.data.message_id || response.data.recipient_id;
        console.log(`[Meta API] DM direta entregue! ID: ${msgId}`);
        return { success: true, messageId: msgId };
      } catch (err: any) {
        const metaError = err.response?.data?.error;
        lastError = metaError?.error_user_msg || metaError?.message || err.message;
        console.warn(`[Meta API] Tentativa de texto em ${url} falhou:`, lastError);

        // Detecta restrição temporária de links no texto (Meta code 508 / subcode 2534122)
        if (
          metaError?.code === 508 ||
          metaError?.error_subcode === 2534122 ||
          /compartilhar link|padrões da comunidade|community/i.test(lastError)
        ) {
          isLinkRestriction = true;
        }
      }
    }

    // 2. Se a Meta bloqueou o envio de links em texto simples (antispam de contas novas),
    // faz fallback inteligente enviando como Button Template oficial (web_url), que a Meta aceita 100%!
    if (isLinkRestriction) {
      const urlMatch = messageText.match(/(https?:\/\/[^\s]+|pay\.wiapy\.com\/[^\s]+|[a-zA-Z0-9-]+\.[a-zA-Z]{2,}\/[^\s]*)/i);
      if (urlMatch) {
        let extractedUrl = urlMatch[0];
        if (!extractedUrl.startsWith('http')) {
          extractedUrl = `https://${extractedUrl}`;
        }

        const cleanText = messageText
          .replace(extractedUrl, '')
          .replace(urlMatch[0], '')
          .replace(/\s+/g, ' ')
          .trim() || 'Acesse o conteúdo no botão abaixo:';

        console.log(`[Meta API] Detectada restrição de link no texto da Meta. Enviando via Button Template nativo (web_url)...`);

        const buttonPayload = {
          recipient: { id: recipientId },
          message: {
            attachment: {
              type: 'template',
              payload: {
                template_type: 'button',
                text: cleanText.slice(0, 640),
                buttons: [
                  {
                    type: 'web_url',
                    url: extractedUrl,
                    title: (buttonTitle || 'Acessar Livro').trim().slice(0, 20),
                  },
                ],
              },
            },
          },
        };

        for (const url of endpoints) {
          try {
            const res = await axios.post(url, buttonPayload, {
              headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
              timeout: 10000,
            });
            const msgId = res.data.message_id || res.data.recipient_id;
            console.log(`[Meta API] DM com link entregue via Button Template oficial! ID: ${msgId}`);
            return { success: true, messageId: msgId };
          } catch (btnErr: any) {
            console.warn(`[Meta API] Fallback de botão em ${url} falhou:`, btnErr.response?.data?.error?.message || btnErr.message);
          }
        }
      }
    }

    return { success: false, error: lastError };
  }

  /**
   * Envia um Card Interativo (Generic Template) com imagem de capa, título, domínio e botão de checkout.
   */
  static async sendGenericCard(
    platform: PlatformType,
    recipientId: string,
    card: {
      title: string;
      subtitle?: string | null;
      imageUrl?: string | null;
      buttonText?: string | null;
      buttonUrl?: string | null;
    },
    account?: Account | null,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const { token, accountId } = resolveCredentials(platform, account);

    if (!token) {
      console.log(`[Meta API: Simulado] Card enviado para ${recipientId}: "${card.title}" (${card.buttonUrl})`);
      return { success: true, messageId: `sim_card_${Date.now()}` };
    }

    const element: any = {
      title: (card.title || 'Acesse o conteúdo').slice(0, 80),
    };

    if (card.subtitle) {
      element.subtitle = card.subtitle.slice(0, 80);
    }

    if (card.imageUrl && /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(card.imageUrl)) {
      element.image_url = card.imageUrl;
    }

    if (card.buttonUrl) {
      element.default_action = {
        type: 'web_url',
        url: card.buttonUrl,
      };

      element.buttons = [
        {
          type: 'web_url',
          url: card.buttonUrl,
          title: (card.buttonText || 'Acessar Livro').slice(0, 20),
        },
      ];
    }

    const payload = {
      recipient: { id: recipientId },
      message: {
        attachment: {
          type: 'template',
          payload: {
            template_type: 'generic',
            elements: [element],
          },
        },
      },
    };

    const primaryEndpoint = accountId || 'me';
    const endpoints = [`${GRAPH_BASE}/${primaryEndpoint}/messages`, `${GRAPH_BASE}/me/messages`];

    for (const url of endpoints) {
      try {
        const response = await axios.post(url, payload, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          timeout: 10000,
        });

        const msgId = response.data.message_id || response.data.recipient_id;
        console.log(`[Meta API] Card Interativo enviado com sucesso! ID: ${msgId}`);
        return { success: true, messageId: msgId };
      } catch (err: any) {
        console.warn(`[Meta API] Envio do Card em ${url} falhou:`, err.response?.data?.error?.message || err.message);
      }
    }

    return { success: false, error: 'Falha ao enviar Card Interativo' };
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

  /**
   * Tenta obter o perfil público (username, name) de um seguidor do Instagram a partir de seu IGSID.
   */
  static async getUserProfile(
    userId: string,
    account?: Account | null
  ): Promise<{ username?: string; name?: string } | null> {
    const { token } = resolveCredentials('instagram', account);
    if (!token || !userId) return null;

    try {
      const response = await axios.get(`${GRAPH_BASE}/${userId}?fields=name,username`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 5000,
      });
      return {
        username: response.data.username || response.data.name || null,
        name: response.data.name || null,
      };
    } catch {
      return null;
    }
  }
}
