import { Router, Request, Response } from 'express';
import { DatabaseService } from '../services/supabase.js';
import { N8nService } from '../services/n8n.js';
import { MetaApiService } from '../services/meta-api.js';
import { config } from '../config/index.js';

const router = Router();

// GET /api/health
router.get('/', async (_req: Request, res: Response) => {
  const [supabaseStatus, n8nStatus, metaStatus] = await Promise.all([
    DatabaseService.checkConnection(),
    N8nService.checkConnection(),
    MetaApiService.checkToken(),
  ]);

  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: config.nodeEnv,
    services: {
      supabase: {
        url: config.supabase.url,
        connected: supabaseStatus.connected,
        message: supabaseStatus.message,
      },
      n8n: {
        url: config.n8n.url,
        connected: n8nStatus.connected,
        message: n8nStatus.message,
      },
      meta: {
        configured: !!config.meta.pageAccessToken,
        valid: metaStatus.valid,
        accountName: metaStatus.name || null,
        message: metaStatus.error || (metaStatus.valid ? 'Token ativo' : 'Aguardando configuração'),
      },
    },
    webhook: {
      url: `${config.appUrl}/api/webhook`,
      verifyToken: config.meta.verifyToken,
    }
  });
});

export default router;
