import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { config } from '../config/index.js';
import { CampaignRule, ExecutionLog } from '../types/index.js';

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

// In-Memory fallback storage for rules and logs
let inMemoryRules: CampaignRule[] = [
  {
    id: 'rule-demo-1',
    name: 'Gatilho Padrão: Palavra "QUERO"',
    platform: 'instagram',
    post_id: null, // Todos os posts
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

export class DatabaseService {
  static get client(): SupabaseClient | null {
    return supabaseClient;
  }

  // --- Campaign Rules ---
  static async getRules(): Promise<CampaignRule[]> {
    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('campaign_rules')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && data && data.length > 0) {
          return data as CampaignRule[];
        }
      } catch (err) {
        console.warn('[Supabase] Falha ao consultar campaign_rules remota, usando memória local:', (err as any).message);
      }
    }
    return inMemoryRules;
  }

  static async getActiveRules(platform: 'instagram' | 'facebook'): Promise<CampaignRule[]> {
    const rules = await this.getRules();
    return rules.filter(r => r.is_active && (r.platform === platform || !r.platform));
  }

  static async createRule(ruleData: Omit<CampaignRule, 'id' | 'created_at' | 'updated_at'>): Promise<CampaignRule> {
    const newRule: CampaignRule = {
      ...ruleData,
      id: 'rule_' + Math.random().toString(36).substr(2, 9),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('campaign_rules')
          .insert([newRule])
          .select()
          .single();

        if (!error && data) {
          return data as CampaignRule;
        }
      } catch (err) {
        console.warn('[Supabase] Insert falhou, salvando na memória:', (err as any).message);
      }
    }

    inMemoryRules.unshift(newRule);
    return newRule;
  }

  static async updateRule(id: string, updates: Partial<CampaignRule>): Promise<CampaignRule | null> {
    const timestamp = new Date().toISOString();

    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('campaign_rules')
          .update({ ...updates, updated_at: timestamp })
          .eq('id', id)
          .select()
          .single();

        if (!error && data) {
          return data as CampaignRule;
        }
      } catch (err) {
        console.warn('[Supabase] Update falhou, atualizando na memória:', (err as any).message);
      }
    }

    const idx = inMemoryRules.findIndex(r => r.id === id);
    if (idx !== -1) {
      inMemoryRules[idx] = { ...inMemoryRules[idx], ...updates, updated_at: timestamp };
      return inMemoryRules[idx];
    }
    return null;
  }

  static async deleteRule(id: string): Promise<boolean> {
    if (supabaseClient) {
      try {
        const { error } = await supabaseClient
          .from('campaign_rules')
          .delete()
          .eq('id', id);

        if (!error) return true;
      } catch (err) {
        console.warn('[Supabase] Delete falhou, removendo da memória:', (err as any).message);
      }
    }

    const initialLength = inMemoryRules.length;
    inMemoryRules = inMemoryRules.filter(r => r.id !== id);
    return inMemoryRules.length < initialLength;
  }

  // --- Execution Logs ---
  static async saveLog(logData: Omit<ExecutionLog, 'id' | 'created_at'>): Promise<ExecutionLog> {
    const newLog: ExecutionLog = {
      ...logData,
      id: 'log_' + Math.random().toString(36).substr(2, 9),
      created_at: new Date().toISOString(),
    };

    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('execution_logs')
          .insert([newLog])
          .select()
          .single();

        if (!error && data) {
          return data as ExecutionLog;
        }
      } catch (err) {
        console.warn('[Supabase] Log insert falhou, mantendo em memória:', (err as any).message);
      }
    }

    inMemoryLogs.unshift(newLog);
    if (inMemoryLogs.length > 500) inMemoryLogs.pop(); // Limite de 500 logs locais
    return newLog;
  }

  static async getLogs(limit = 50): Promise<ExecutionLog[]> {
    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('execution_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(limit);

        if (!error && data) {
          return data as ExecutionLog[];
        }
      } catch (err) {
        console.warn('[Supabase] Falha ao consultar execution_logs remota:', (err as any).message);
      }
    }
    return inMemoryLogs.slice(0, limit);
  }

  static async checkConnection(): Promise<{ connected: boolean; message: string }> {
    if (!supabaseClient) {
      return { connected: false, message: 'Supabase não configurado' };
    }
    try {
      const { error } = await supabaseClient.from('campaign_rules').select('id').limit(1);
      if (error && error.code !== 'PGRST116') {
        // Code 42P01 is table does not exist yet
        return { connected: true, message: `Conectado ao Supabase (Tabelas precisam ser criadas via SQL)` };
      }
      return { connected: true, message: 'Conectado e tabelas prontas!' };
    } catch (err: any) {
      return { connected: false, message: err.message || 'Erro de conexão' };
    }
  }
}
