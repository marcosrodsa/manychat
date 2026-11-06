import { Router, Request, Response } from 'express';
import { DatabaseService } from '../services/supabase.js';

const router = Router();

// GET /api/logs/stats - Estatísticas agregadas reais do banco (contagem exata)
router.get('/stats', async (req: Request, res: Response) => {
  try {
    const { accountId, startDate, endDate } = req.query;
    const stats = await DatabaseService.getStats({
      accountId: accountId as string,
      startDate: startDate as string,
      endDate: endDate as string,
    });
    res.json(stats);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/logs - Lista com filtros (data, status, plataforma, busca, ordenação)
router.get('/', async (req: Request, res: Response) => {
  try {
    const limit = req.query.limit !== undefined ? parseInt(req.query.limit as string, 10) : 100;
    const offset = parseInt(req.query.offset as string, 10) || 0;
    const platform = (req.query.platform as any) || 'all';
    const status = (req.query.status as any) || 'all';
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const sort = (req.query.sort as 'asc' | 'desc') || 'desc';
    const search = req.query.search as string;
    const step = (req.query.step as any) || 'all';
    const accountId = req.query.accountId as string;

    const result = await DatabaseService.getLogsWithCount({
      limit,
      offset,
      platform,
      status,
      startDate,
      endDate,
      orderDirection: sort,
      search,
      step,
      accountId,
    });

    res.setHeader('X-Total-Count', result.total.toString());

    if (req.query.format === 'full' || req.query.includeMeta === 'true') {
      res.json(result);
    } else {
      res.json(result.logs);
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
