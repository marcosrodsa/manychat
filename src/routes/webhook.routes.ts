import { Router, Request, Response } from 'express';
import { config } from '../config/index.js';
import { WebhookProcessor } from '../services/webhook-processor.js';

const router = Router();

/**
 * GET /api/webhook
 * Handshake e verificação obrigatória da Meta Graph API
 */
router.get('/', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  console.log(`[Webhook GET] Recebida solicitação de verificação Meta. Mode: ${mode}`);

  if (mode === 'subscribe' && token === config.meta.verifyToken) {
    console.log('[Webhook GET] Token de verificação validado com sucesso!');
    res.status(200).send(challenge);
  } else {
    console.warn('[Webhook GET] Falha na verificação do token Meta. Token recebido:', token);
    res.sendStatus(403);
  }
});

/**
 * POST /api/webhook
 * Recebimento de eventos em tempo real da Meta (Instagram Comments / Facebook Page Feed)
 */
router.post('/', async (req: Request, res: Response) => {
  const body = req.body;

  // A Meta exige resposta 200 imediata para não considerar falha e reenviar
  res.status(200).send('EVENT_RECEIVED');

  try {
    console.log(`[Webhook POST] Payload recebido (${body?.object || 'desconhecido'}):`, JSON.stringify(body).slice(0, 500));

    const events = WebhookProcessor.parseMetaPayload(body);

    if (events.length > 0) {
      console.log(`[Webhook POST] ${events.length} evento(s) de comentário extraído(s).`);

      // Processa eventos em segundo plano
      for (const event of events) {
        await WebhookProcessor.processComment(event);
      }
    }

    // Processa mensagens diretas e cliques em botões (Quick Replies e Postbacks)
    const dmEvents = WebhookProcessor.parseMetaDirectMessages(body);
    if (dmEvents.length > 0) {
      console.log(`[Webhook POST] ${dmEvents.length} evento(s) de DM / botão extraído(s).`);
      for (const dmEvent of dmEvents) {
        await WebhookProcessor.processDirectMessage(dmEvent);
      }
    }
  } catch (err: any) {
    console.error('[Webhook POST] Erro durante o processamento do evento:', err.message);
  }
});

export default router;
