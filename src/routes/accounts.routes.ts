import { Router, Request, Response } from 'express';
import { DatabaseService } from '../services/supabase.js';
import { MetaApiService } from '../services/meta-api.js';

const router = Router();

// GET /api/accounts
router.get('/', async (_req: Request, res: Response) => {
  try {
    const accounts = await DatabaseService.getAccounts();
    // Oculta tokens completos na listagem
    const safe = accounts.map(a => ({
      ...a,
      page_access_token: a.page_access_token ? '***' + a.page_access_token.slice(-6) : '',
      app_secret: a.app_secret ? '***' : undefined,
    }));
    res.json(safe);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/accounts/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const account = await DatabaseService.getAccountById(req.params.id);
    if (!account) return res.status(404).json({ error: 'Conta não encontrada.' });
    res.json({
      ...account,
      page_access_token: account.page_access_token ? '***' + account.page_access_token.slice(-6) : '',
      app_secret: account.app_secret ? '***' : undefined,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/accounts
router.post('/', async (req: Request, res: Response) => {
  try {
    const {
      name,
      platform = 'instagram',
      page_id,
      instagram_account_id,
      page_access_token,
      app_id,
      app_secret,
      verify_token,
      is_active = true,
      notes,
    } = req.body;

    if (!name || !page_access_token) {
      return res.status(400).json({ error: 'Os campos "name" e "page_access_token" são obrigatórios.' });
    }

    const newAccount = await DatabaseService.createAccount({
      name,
      platform,
      page_id: page_id?.trim() || null,
      instagram_account_id: instagram_account_id?.trim() || null,
      page_access_token,
      app_id: app_id?.trim() || null,
      app_secret: app_secret?.trim() || null,
      verify_token: verify_token?.trim() || 'manychat_secret_token_12345',
      is_active,
      notes: notes || null,
    });

    res.status(201).json({
      ...newAccount,
      page_access_token: '***' + newAccount.page_access_token.slice(-6),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/accounts/:id
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id;
    const updates = { ...req.body };

    const updated = await DatabaseService.updateAccount(id, updates);
    if (!updated) return res.status(404).json({ error: 'Conta não encontrada.' });

    res.json({
      ...updated,
      page_access_token: updated.page_access_token ? '***' + updated.page_access_token.slice(-6) : '',
      app_secret: updated.app_secret ? '***' : undefined,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/accounts/:id
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const success = await DatabaseService.deleteAccount(req.params.id);
    if (!success) return res.status(404).json({ error: 'Conta não encontrada.' });
    res.json({ success: true, message: 'Conta removida com sucesso.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/accounts/test-token — testa qualquer token passado no body
router.post('/test-token', async (req: Request, res: Response) => {
  try {
    const { token } = req.body;
    if (!token) return res.status(400).json({ valid: false, error: 'Token não informado.' });

    const result = await MetaApiService.checkToken({
      id: 'temp',
      name: 'Temp Test',
      platform: 'instagram',
      page_id: null,
      instagram_account_id: null,
      page_access_token: token,
      app_id: null,
      app_secret: null,
      verify_token: '',
      is_active: true,
      notes: null,
      created_at: '',
      updated_at: '',
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ valid: false, error: err.message });
  }
});

// POST /api/accounts/:id/test — testa o token da conta
router.post('/:id/test', async (req: Request, res: Response) => {
  try {
    const account = await DatabaseService.getAccountById(req.params.id);
    if (!account) return res.status(404).json({ error: 'Conta não encontrada.' });

    const result = await MetaApiService.checkToken(account);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
