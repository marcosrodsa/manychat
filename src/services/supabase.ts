import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { config } from '../config/index.js';
import { Account, CampaignRule, ExecutionLog, LogQueryOptions, LogQueryResult, LogStatsResult, PlatformType } from '../types/index.js';

let supabaseClient: SupabaseClient | null = null;

if (config.supabase.url && (config.supabase.serviceRoleKey || config.supabase.anonKey)) {
  const key = config.supabase.serviceRoleKey || config.supabase.anonKey;
  supabaseClient = createClient(config.supabase.url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

// --------------------------------------------------------------------------
// In-Memory fallback: Contas
// --------------------------------------------------------------------------
let inMemoryAccounts: Account[] = [];

// --------------------------------------------------------------------------
// In-Memory fallback: Regras
// --------------------------------------------------------------------------
let inMemoryRules: CampaignRule[] = [
  {
    id: 'rule-demo-1',
    account_id: null, // regra global
    name: 'Gatilho Padrão: Palavra "QUERO"',
    platform: 'instagram',
    post_id: null,
    keywords: ['quero', 'link', 'aula', 'info'],
    match_type: 'contains',
    dm_message: 'Olá @{username}! 🚀 Vi seu comentário e separei o link especial para você:\n\n👉 https://seusite.com/oferta\n\nQualquer dúvida estou por aqui!',
    public_reply_enabled: true,
    public_replies: [
      'Te enviei uma mensagem no direct! 🚀 Dá uma olhada lá 😉',
      'Acabei de te mandar o link no direct! Confere lá ✉️',
      'Prontinho! Link enviado no seu direct, aproveite! ✨'
    ],
    is_active: true,
    delay_seconds: 2,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'rule-demo-2',
    account_id: null,
    name: 'Gatilho Promoção: "DESCONTO"',
    platform: 'instagram',
    post_id: null,
    keywords: ['desconto', 'cupom', 'promo'],
    match_type: 'contains',
    dm_message: 'Oi @{username}! Seu cupom VIP com 20% OFF é: CLIENTE20 🎟️\n\nAcesse e garanta: https://seusite.com/cupom',
    public_reply_enabled: true,
    public_replies: [
      'Cupom enviado no direct com sucesso! 🎟️',
      'Mandei seu desconto exclusivo no direct! 🎁'
    ],
    is_active: true,
    delay_seconds: 3,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
];

let inMemoryLogs: ExecutionLog[] = [];

// Função auxiliar para normalizar accounts de schemas variados (Supabase legada vs novo schema)
function normalizeAccount(row: any): Account {
  if (!row) return row;
  const name = row.name || (row.username ? `@${row.username}` : 'Conta sem nome');
  const token = row.page_access_token || row.access_token || '';
  const igId = row.instagram_account_id || row.ig_user_id || null;
  const pageId = row.page_id || config.meta.pageId || null;
  const isActive = row.is_active !== undefined
    ? Boolean(row.is_active)
    : (row.active !== undefined ? Boolean(row.active) : true);

  return {
    id: String(row.id),
    name,
    platform: row.platform || 'instagram',
    page_id: pageId,
    instagram_account_id: igId,
    page_access_token: token,
    app_id: row.app_id || null,
    app_secret: row.app_secret || null,
    verify_token: row.verify_token || 'manychat_secret_token_12345',
    is_active: isActive,
    notes: row.notes || (row.username ? `Perfil: @${row.username}` : null),
    created_at: row.created_at,
    updated_at: row.updated_at || row.created_at,
  };
}

// --------------------------------------------------------------------------
// DatabaseService
// --------------------------------------------------------------------------
export class DatabaseService {
  static get client(): SupabaseClient | null {
    return supabaseClient;
  }

  // ========== ACCOUNTS ==========

  static async getAccounts(): Promise<Account[]> {
    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('accounts')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && data) return data.map(normalizeAccount);
      } catch (err) {
        console.warn('[Supabase] Falha ao consultar accounts:', (err as any).message);
      }
    }
    return inMemoryAccounts.map(normalizeAccount);
  }

  static async getAccountById(id: string): Promise<Account | null> {
    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('accounts')
          .select('*')
          .eq('id', id)
          .single();
        if (!error && data) return normalizeAccount(data);
      } catch (err) {
        console.warn('[Supabase] Falha ao buscar account:', (err as any).message);
      }
    }
    const mem = inMemoryAccounts.find(a => a.id === id);
    return mem ? normalizeAccount(mem) : null;
  }

  /**
   * Resolve qual account corresponde a uma page_id ou instagram_account_id recebida no payload da Meta.
   * Retorna null se nenhuma conta for encontrada (usará credenciais do .env como fallback).
   */
  static async resolveAccountByPageId(pageId: string): Promise<Account | null> {
    const all = await this.getAccounts();
    const found = all.find(
      a => (a.page_id === pageId || a.instagram_account_id === pageId || a.id === pageId) && a.is_active
    );
    if (!found && all.length === 1 && all[0].is_active) {
      return all[0];
    }
    return found || null;
  }

  static async createAccount(data: Omit<Account, 'id' | 'created_at' | 'updated_at'>): Promise<Account> {
    if (supabaseClient) {
      try {
        // Tentativa 1: schema moderno completo
        const modernPayload: any = {
          name: data.name,
          platform: data.platform || 'instagram',
          page_id: data.page_id || null,
          instagram_account_id: data.instagram_account_id || null,
          page_access_token: data.page_access_token,
          app_id: data.app_id || null,
          app_secret: data.app_secret || null,
          verify_token: data.verify_token || 'manychat_secret_token_12345',
          is_active: data.is_active !== false,
          notes: data.notes || null,
        };
        const { data: created, error } = await supabaseClient
          .from('accounts')
          .insert([modernPayload])
          .select()
          .single();
        if (!error && created) return normalizeAccount(created);

        // Tentativa 2: schema legado (colunas ig_user_id, access_token, active)
        const legacyPayload: any = {
          name: data.name,
          username: data.name ? data.name.replace(/^@/, '') : null,
          ig_user_id: data.instagram_account_id || data.page_id || null,
          access_token: data.page_access_token,
          active: data.is_active !== false,
        };
        const { data: legacyCreated, error: legacyErr } = await supabaseClient
          .from('accounts')
          .insert([legacyPayload])
          .select()
          .single();
        if (!legacyErr && legacyCreated) return normalizeAccount(legacyCreated);
      } catch (err) {
        console.warn('[Supabase] Account insert falhou:', (err as any).message);
      }
    }

    const newAccount: Account = {
      ...data,
      id: 'acc_' + Math.random().toString(36).substr(2, 9),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    inMemoryAccounts.unshift(newAccount);
    return newAccount;
  }

  static async updateAccount(id: string, updates: Partial<Account>): Promise<Account | null> {
    const timestamp = new Date().toISOString();
    const safeUpdates: any = { ...updates };
    delete safeUpdates.id;
    delete safeUpdates.created_at;

    if (supabaseClient) {
      try {
        // Tentativa 1: schema moderno
        const { data, error } = await supabaseClient
          .from('accounts')
          .update({ ...safeUpdates, updated_at: timestamp })
          .eq('id', id)
          .select()
          .single();
        if (!error && data) return normalizeAccount(data);

        // Tentativa 2: schema legado
        const legacyUpdates: any = {};
        if (updates.name !== undefined) {
          legacyUpdates.name = updates.name;
          legacyUpdates.username = updates.name ? updates.name.replace(/^@/, '') : null;
        }
        if (updates.page_access_token !== undefined) {
          legacyUpdates.access_token = updates.page_access_token;
        }
        if (updates.instagram_account_id !== undefined) {
          legacyUpdates.ig_user_id = updates.instagram_account_id;
        }
        if (updates.is_active !== undefined) {
          legacyUpdates.active = Boolean(updates.is_active);
        }

        const { data: legData, error: legErr } = await supabaseClient
          .from('accounts')
          .update(legacyUpdates)
          .eq('id', id)
          .select()
          .single();
        if (!legErr && legData) return normalizeAccount(legData);
      } catch (err) {
        console.warn('[Supabase] Account update falhou:', (err as any).message);
      }
    }

    const idx = inMemoryAccounts.findIndex(a => a.id === id);
    if (idx !== -1) {
      inMemoryAccounts[idx] = { ...inMemoryAccounts[idx], ...safeUpdates, updated_at: timestamp };
      return inMemoryAccounts[idx];
    }
    return null;
  }

  static async deleteAccount(id: string): Promise<boolean> {
    if (supabaseClient) {
      try {
        const { error } = await supabaseClient.from('accounts').delete().eq('id', id);
        if (!error) return true;
      } catch (err) {
        console.warn('[Supabase] Account delete falhou:', (err as any).message);
      }
    }
    const before = inMemoryAccounts.length;
    inMemoryAccounts = inMemoryAccounts.filter(a => a.id !== id);
    return inMemoryAccounts.length < before;
  }

  // ========== CAMPAIGN RULES ==========

  static async getRules(accountId?: string | null): Promise<CampaignRule[]> {
    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('campaign_rules')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && data) {
          const accs = await this.getAccounts();
          let rules = data.map((r: any) => ({
            ...r,
            account_id: r.account_id ?? null,
            account: r.account_id ? accs.find(a => a.id === r.account_id) || null : null,
          })) as CampaignRule[];

          if (accountId !== undefined) {
            rules = rules.filter(r => (r.account_id || null) === (accountId || null));
          }
          return rules;
        }
        if (error) {
          console.warn('[Supabase] Falha ao consultar campaign_rules:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] Falha ao consultar campaign_rules:', (err as any).message);
      }
    }
    if (accountId !== undefined) {
      return inMemoryRules.filter(r => (r.account_id || null) === (accountId || null));
    }
    return inMemoryRules;
  }

  static async getActiveRules(platform: PlatformType, accountId?: string | null): Promise<CampaignRule[]> {
    const rules = await this.getRules(accountId);
    return rules.filter(r => r.is_active && (r.platform === platform || !r.platform || r.platform === 'both' || r.platform === 'all'));
  }

  static async createRule(ruleData: Omit<CampaignRule, 'id' | 'created_at' | 'updated_at' | 'account'>): Promise<CampaignRule> {
    if (supabaseClient) {
      try {
        const payload: any = {
          name: ruleData.name,
          platform: ruleData.platform || 'instagram',
          post_id: ruleData.post_id || null,
          keywords: ruleData.keywords || [],
          match_type: ruleData.match_type || 'contains',
          dm_message: ruleData.dm_message,
          public_reply_enabled: ruleData.public_reply_enabled !== false,
          public_replies: ruleData.public_replies || [],
          is_active: ruleData.is_active !== false,
          delay_seconds: ruleData.delay_seconds || 3,
          optin_button_text: ruleData.optin_button_text || null,
          followup_message: ruleData.followup_message || null,
          card_title: ruleData.card_title || null,
          card_subtitle: ruleData.card_subtitle || null,
          card_image_url: ruleData.card_image_url || null,
          card_button_text: ruleData.card_button_text || null,
          card_button_url: ruleData.card_button_url || null,
        };
        if (ruleData.account_id) {
          payload.account_id = ruleData.account_id;
        }

        const { data, error } = await supabaseClient
          .from('campaign_rules')
          .insert([payload])
          .select()
          .single();
        if (!error && data) return data as CampaignRule;

        // Se falhou por causa das novas colunas, tenta sem elas
        if (error) {
          console.warn('[Supabase] Rule insert falhou, tentando fallback:', error.message);
          const fallbackPayload: any = {
            name: ruleData.name,
            platform: ruleData.platform || 'instagram',
            post_id: ruleData.post_id || null,
            keywords: ruleData.keywords || [],
            match_type: ruleData.match_type || 'contains',
            dm_message: ruleData.dm_message,
            public_reply_enabled: ruleData.public_reply_enabled !== false,
            public_replies: ruleData.public_replies || [],
            is_active: ruleData.is_active !== false,
            delay_seconds: ruleData.delay_seconds || 3,
          };
          if (ruleData.account_id) {
            fallbackPayload.account_id = ruleData.account_id;
          }
          const { data: fbData, error: fbErr } = await supabaseClient
            .from('campaign_rules')
            .insert([fallbackPayload])
            .select()
            .single();
          if (!fbErr && fbData) return { ...fbData, ...ruleData } as CampaignRule;
        }
      } catch (err) {
        console.warn('[Supabase] Rule insert falhou:', (err as any).message);
      }
    }

    const newRule: CampaignRule = {
      ...ruleData,
      id: 'rule_' + Math.random().toString(36).substr(2, 9),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    inMemoryRules.unshift(newRule);
    return newRule;
  }

  static async updateRule(id: string, updates: Partial<CampaignRule>): Promise<CampaignRule | null> {
    const timestamp = new Date().toISOString();
    const safeUpdates: any = { ...updates };
    delete safeUpdates.id;
    delete safeUpdates.created_at;

    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('campaign_rules')
          .update({ ...safeUpdates, updated_at: timestamp })
          .eq('id', id)
          .select()
          .single();
        if (!error && data) return data as CampaignRule;

        if (error && safeUpdates.account_id !== undefined) {
          delete safeUpdates.account_id;
          const { data: legData, error: legErr } = await supabaseClient
            .from('campaign_rules')
            .update({ ...safeUpdates, updated_at: timestamp })
            .eq('id', id)
            .select()
            .single();
          if (!legErr && legData) return legData as CampaignRule;
        }
      } catch (err) {
        console.warn('[Supabase] Rule update falhou:', (err as any).message);
      }
    }

    const idx = inMemoryRules.findIndex(r => r.id === id);
    if (idx !== -1) {
      inMemoryRules[idx] = { ...inMemoryRules[idx], ...safeUpdates, updated_at: timestamp };
      return inMemoryRules[idx];
    }
    return null;
  }

  static async deleteRule(id: string): Promise<boolean> {
    if (supabaseClient) {
      try {
        const { error } = await supabaseClient.from('campaign_rules').delete().eq('id', id);
        if (!error) return true;
      } catch (err) {
        console.warn('[Supabase] Rule delete falhou:', (err as any).message);
      }
    }
    const before = inMemoryRules.length;
    inMemoryRules = inMemoryRules.filter(r => r.id !== id);
    return inMemoryRules.length < before;
  }

  // ========== EXECUTION LOGS ==========

  static async saveLog(logData: Omit<ExecutionLog, 'id' | 'created_at'>): Promise<ExecutionLog> {
    const memoryLog: ExecutionLog = {
      ...logData,
      id: 'log_' + Math.random().toString(36).substr(2, 9),
      created_at: new Date().toISOString(),
    };

    if (supabaseClient) {
      try {
        const payload: any = {
          rule_id: logData.rule_id || null,
          platform: logData.platform,
          post_id: logData.post_id,
          comment_id: logData.comment_id,
          user_id: logData.user_id,
          username: logData.username,
          comment_text: logData.comment_text,
          dm_status: logData.dm_status,
          dm_error_message: logData.dm_error_message || null,
          public_reply_status: logData.public_reply_status,
        };

        if (logData.account_id) {
          payload.account_id = logData.account_id;
        }

        const { data, error } = await supabaseClient
          .from('execution_logs')
          .insert([payload])
          .select()
          .single();

        if (!error && data) {
          return {
            ...data,
            account_id: logData.account_id || null,
          } as ExecutionLog;
        }

        // Se falhou por conta da coluna account_id inexistente
        if (error && payload.account_id) {
          delete payload.account_id;
          const { data: retryData, error: retryErr } = await supabaseClient
            .from('execution_logs')
            .insert([payload])
            .select()
            .single();

          if (!retryErr && retryData) {
            return {
              ...retryData,
              account_id: logData.account_id || null,
            } as ExecutionLog;
          }
        }
      } catch (err) {
        console.warn('[Supabase] Log insert falhou:', (err as any).message);
      }
    }

    inMemoryLogs.unshift(memoryLog);
    if (inMemoryLogs.length > 500) inMemoryLogs.pop();
    return memoryLog;
  }

  static async getLogs(limitOrOptions: number | LogQueryOptions = 100, accountId?: string): Promise<ExecutionLog[]> {
    if (typeof limitOrOptions === 'object') {
      const result = await this.getLogsWithCount(limitOrOptions);
      return result.logs;
    }

    const limit = typeof limitOrOptions === 'number' ? limitOrOptions : 100;
    const result = await this.getLogsWithCount({ limit, accountId });
    return result.logs;
  }

  /**
   * Busca logs com paginação, filtros avançados (data, status, plataforma, busca)
   * e retorna o total exato de registros no banco.
   */
  static async getLogsWithCount(options: LogQueryOptions = {}): Promise<LogQueryResult> {
    const limit = options.limit !== undefined ? options.limit : 100;
    const offset = options.offset || 0;
    const orderAsc = options.orderDirection === 'asc';

    if (supabaseClient) {
      try {
        let query = supabaseClient
          .from('execution_logs')
          .select('*', { count: 'exact' });

        if (options.accountId) {
          query = query.eq('account_id', options.accountId);
        }

        if (options.platform && options.platform !== 'all') {
          query = query.eq('platform', options.platform);
        }

        if (options.status && options.status !== 'all') {
          query = query.eq('dm_status', options.status);
        }

        if (options.startDate) {
          query = query.gte('created_at', options.startDate);
        }

        if (options.endDate) {
          query = query.lte('created_at', options.endDate);
        }

        if (options.step === 'step1') {
          query = query.neq('post_id', 'dm_thread').not('comment_text', 'ilike', '[DM recebida]%');
        } else if (options.step === 'step2') {
          query = query.or('post_id.eq.dm_thread,comment_text.ilike.[DM recebida]%');
        }

        if (options.search) {
          const s = options.search.replace(/[%_]/g, '').trim();
          if (s) {
            query = query.or(`username.ilike.%${s}%,comment_text.ilike.%${s}%,user_id.ilike.%${s}%`);
          }
        }

        query = query.order('created_at', { ascending: orderAsc });

        if (limit > 0) {
          query = query.range(offset, offset + limit - 1);
        }

        const { data, count, error } = await query;
        if (!error && data) {
          return {
            logs: data as ExecutionLog[],
            total: count ?? data.length,
            limit,
            offset,
          };
        }
        if (error) {
          console.warn('[Supabase] Falha ao consultar execution_logs:', error.message);
        }
      } catch (err: any) {
        console.warn('[Supabase] Erro em getLogsWithCount:', err.message);
      }
    }

    // Fallback: em memória
    let filtered = [...inMemoryLogs];
    if (options.accountId) filtered = filtered.filter(l => l.account_id === options.accountId);
    if (options.platform && options.platform !== 'all') filtered = filtered.filter(l => l.platform === options.platform);
    if (options.status && options.status !== 'all') filtered = filtered.filter(l => l.dm_status === options.status);
    if (options.startDate) filtered = filtered.filter(l => new Date(l.created_at) >= new Date(options.startDate!));
    if (options.endDate) filtered = filtered.filter(l => new Date(l.created_at) <= new Date(options.endDate!));
    if (options.step === 'step1') filtered = filtered.filter(l => l.post_id !== 'dm_thread' && !(l.comment_text || '').startsWith('[DM recebida]'));
    if (options.step === 'step2') filtered = filtered.filter(l => l.post_id === 'dm_thread' || (l.comment_text || '').startsWith('[DM recebida]'));
    if (options.search) {
      const s = options.search.toLowerCase().trim();
      filtered = filtered.filter(l =>
        (l.username || '').toLowerCase().includes(s) ||
        (l.comment_text || '').toLowerCase().includes(s) ||
        (l.user_id || '').toLowerCase().includes(s)
      );
    }
    filtered.sort((a, b) => {
      const tA = new Date(a.created_at).getTime();
      const tB = new Date(b.created_at).getTime();
      return orderAsc ? tA - tB : tB - tA;
    });

    const total = filtered.length;
    const logs = limit > 0 ? filtered.slice(offset, offset + limit) : filtered;
    return { logs, total, limit, offset };
  }

  /**
   * Calcula métricas agregadas reais do banco (Total, DMs entregues, Falhas, Passo 1, Passo 2, Conversão)
   * sem precisar transferir todos os logs para o frontend.
   */
  static async getStats(options: { accountId?: string; startDate?: string; endDate?: string } = {}): Promise<LogStatsResult> {
    if (supabaseClient) {
      try {
        let query = supabaseClient
          .from('execution_logs')
          .select('dm_status, post_id, comment_text, created_at');

        if (options.accountId) {
          query = query.eq('account_id', options.accountId);
        }
        if (options.startDate) {
          query = query.gte('created_at', options.startDate);
        }
        if (options.endDate) {
          query = query.lte('created_at', options.endDate);
        }

        const { data, error } = await query;
        if (!error && data) {
          let sent = 0;
          let failed = 0;
          let skipped = 0;
          let step1 = 0;
          let step2 = 0;

          for (const item of data) {
            if (item.dm_status === 'sent') sent++;
            else if (item.dm_status === 'failed') failed++;
            else skipped++;

            const isS2 = item.post_id === 'dm_thread' || (item.comment_text || '').startsWith('[DM recebida]');
            if (isS2) step2++;
            else step1++;
          }

          const total = data.length;
          const conversionRate = step1 > 0 ? Math.round((step2 / step1) * 100) : (step2 > 0 ? 100 : 0);
          const successRate = total > 0 ? Math.round((sent / total) * 100) : 100;

          return {
            total,
            sent,
            failed,
            skipped,
            step1,
            step2,
            conversionRate,
            successRate,
          };
        }
      } catch (err: any) {
        console.warn('[Supabase] Falha ao calcular stats:', err.message);
      }
    }

    // Fallback: em memória
    let list = [...inMemoryLogs];
    if (options.accountId) list = list.filter(l => l.account_id === options.accountId);
    if (options.startDate) list = list.filter(l => new Date(l.created_at) >= new Date(options.startDate!));
    if (options.endDate) list = list.filter(l => new Date(l.created_at) <= new Date(options.endDate!));

    let sent = 0, failed = 0, skipped = 0, step1 = 0, step2 = 0;
    for (const item of list) {
      if (item.dm_status === 'sent') sent++;
      else if (item.dm_status === 'failed') failed++;
      else skipped++;

      const isS2 = item.post_id === 'dm_thread' || (item.comment_text || '').startsWith('[DM recebida]');
      if (isS2) step2++;
      else step1++;
    }

    const total = list.length;
    const conversionRate = step1 > 0 ? Math.round((step2 / step1) * 100) : (step2 > 0 ? 100 : 0);
    const successRate = total > 0 ? Math.round((sent / total) * 100) : 100;

    return { total, sent, failed, skipped, step1, step2, conversionRate, successRate };
  }

  /**
   * Busca o registro mais recente de um usuário pelo seu ID (IGSID/Meta ID) para herdar contexto (username, regra, post).
   */
  static async findLatestLogByUserId(userId: string): Promise<ExecutionLog | null> {
    if (!userId) return null;
    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('execution_logs')
          .select('*')
          .eq('user_id', userId)
          .neq('username', 'direct_user')
          .order('created_at', { ascending: false })
          .limit(1);

        if (!error && data && data.length > 0) {
          return data[0] as ExecutionLog;
        }
      } catch (err: any) {
        console.warn('[Supabase] Falha ao buscar log anterior por user_id:', err.message);
      }
    }

    const found = inMemoryLogs.find(
      l => l.user_id === userId && l.username && l.username !== 'direct_user'
    );
    return found || null;
  }

  /**
   * Retorna o username real de um usuário pelo seu user_id se já registrado em logs anteriores.
   */
  static async findLatestUsernameByUserId(userId: string): Promise<string | null> {
    const log = await DatabaseService.findLatestLogByUserId(userId);
    return log?.username || null;
  }

  static async isCommentAlreadyProcessed(commentId: string): Promise<boolean> {
    if (!commentId || commentId === 'sim_comment' || commentId.startsWith('sim_')) return false;
    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('execution_logs')
          .select('id, dm_status')
          .eq('comment_id', commentId)
          .in('dm_status', ['sent', 'simulated'])
          .limit(1);
        if (!error && data && data.length > 0) {
          return true;
        }
      } catch (err) {
        console.warn('[Supabase] Falha ao verificar comentário duplicado:', (err as any).message);
      }
    }
    return inMemoryLogs.some(
      l => l.comment_id === commentId && (l.dm_status === 'sent' || l.dm_status === 'simulated')
    );
  }

  static async checkConnection(): Promise<{ connected: boolean; message: string }> {
    if (!supabaseClient) {
      return { connected: false, message: 'Supabase não configurado' };
    }
    try {
      const { error } = await supabaseClient.from('accounts').select('id').limit(1);
      if (error && error.code === '42P01') {
        return { connected: true, message: 'Conectado — execute sql/schema.sql para criar as tabelas' };
      }
      if (error) {
        return { connected: true, message: `Conectado (${error.message})` };
      }
      return { connected: true, message: 'Conectado e tabelas prontas!' };
    } catch (err: any) {
      return { connected: false, message: err.message || 'Erro de conexão' };
    }
  }
}
