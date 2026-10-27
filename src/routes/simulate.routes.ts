import { Router, Request, Response } from 'express';
import { WebhookProcessor } from '../services/webhook-processor.js';
import { ParsedCommentEvent } from '../types/index.js';

const router = Router();

// POST /api/simulate
router.post('/', async (req: Request, res: Response) => {
  try {
    const {
      platform = 'instagram',
      postId = 'post_demo_123',
      commentText,
      username = 'lead_interessado',
      userId = 'user_demo_456',
      accountId = null,
      account_id = null,
      ruleId = null,
      rule_id = null,
    } = req.body;

    if (!commentText) {
      return res.status(400).json({ error: 'O texto do comentário é obrigatório.' });
    }

    const event: ParsedCommentEvent = {
      platform,
      postId,
      commentId: `comment_${Date.now()}`,
      userId,
      username,
      commentText,
      timestamp: Date.now(),
      accountId: accountId || account_id || null,
    };

    // Processa com a flag isSimulation = true e prioriza ruleId se informado
    const result = await WebhookProcessor.processComment(
      event,
      true,
      ruleId || rule_id || null
    );

    res.json({
      success: true,
      simulation: result,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
