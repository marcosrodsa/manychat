import { Router, Request, Response } from 'express';
import { DatabaseService } from '../services/supabase.js';

const router = Router();

// GET /api/rules?account_id=xxx  (omitir = todas; 'global' = sem conta)
router.get('/', async (req: Request, res: Response) => {
  try {
    const accountId = req.query.account_id as string | undefined;
    // 'global' retorna regras sem conta vinculada
    const filter = accountId === 'global' ? null : accountId;
    const rules = await DatabaseService.getRules(filter);
    res.json(rules);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/rules
router.post('/', async (req: Request, res: Response) => {
  try {
    const {
      account_id = null,
      name,
      platform = 'instagram',
      post_id = null,
      keywords = [],
      match_type = 'contains',
      dm_message,
      public_reply_enabled = true,
      public_replies = [],
      is_active = true,
      delay_seconds = 3,
      optin_button_text = null,
      card_title = null,
      card_subtitle = null,
      card_image_url = null,
      card_button_text = null,
      card_button_url = null,
      followup_message = null,
    } = req.body;

    if (!name || !dm_message) {
      return res.status(400).json({ error: 'Os campos "name" e "dm_message" são obrigatórios.' });
    }

    const newRule = await DatabaseService.createRule({
      account_id: account_id || null,
      name,
      platform,
      post_id: post_id ? post_id.trim() : null,
      keywords: Array.isArray(keywords)
        ? keywords
        : (keywords as string).split(',').map(k => k.trim()).filter(Boolean),
      match_type,
      dm_message,
      public_reply_enabled,
      public_replies: Array.isArray(public_replies) ? public_replies : [],
      is_active,
      delay_seconds: Number(delay_seconds) || 0,
      optin_button_text: optin_button_text || null,
      card_title: card_title || null,
      card_subtitle: card_subtitle || null,
      card_image_url: card_image_url || null,
      card_button_text: card_button_text || null,
      card_button_url: card_button_url || null,
      followup_message: followup_message || null,
    });

    res.status(201).json(newRule);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/rules/:id
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id;
    const updates = req.body;

    if (updates.keywords && typeof updates.keywords === 'string') {
      updates.keywords = updates.keywords.split(',').map((k: string) => k.trim()).filter(Boolean);
    }

    const updated = await DatabaseService.updateRule(id, updates);
    if (!updated) {
      return res.status(404).json({ error: 'Regra não encontrada.' });
    }

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/rules/:id
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id;
    const success = await DatabaseService.deleteRule(id);
    if (!success) {
      return res.status(404).json({ error: 'Regra não encontrada para exclusão.' });
    }
    res.json({ success: true, message: 'Regra removida com sucesso.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
