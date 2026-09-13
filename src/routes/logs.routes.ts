import { Router, Request, Response } from 'express';
import { DatabaseService } from '../services/supabase.js';

const router = Router();

// GET /api/logs
router.get('/', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string, 10) || 50;
    const logs = await DatabaseService.getLogs(limit);
    res.json(logs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
