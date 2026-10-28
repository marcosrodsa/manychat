-- ==============================================================================
-- SCHEMA DO SUPABASE PARA AUTODM — MULTI-ACCOUNT
-- Execute este script no SQL Editor do seu Supabase (https://supabase.ulbrads.site/)
-- ==============================================================================

-- 1. Tabela de Contas (Instagram / Facebook Pages)
CREATE TABLE IF NOT EXISTS accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,                          -- Nome amigável ex: "Página da Marca X"
    platform VARCHAR(50) NOT NULL DEFAULT 'instagram',   -- 'instagram' ou 'facebook'
    page_id VARCHAR(255),                                -- ID da Página Facebook
    instagram_account_id VARCHAR(255),                   -- ID da conta Instagram
    page_access_token TEXT NOT NULL,                     -- Token de acesso da página
    app_id VARCHAR(255),                                 -- Meta App ID (pode ser diferente por conta)
    app_secret TEXT,                                     -- Meta App Secret
    verify_token VARCHAR(255) DEFAULT 'manychat_secret_token_12345',
    is_active BOOLEAN DEFAULT true,
    notes TEXT,                                          -- Anotações livres
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Compatibilidade com bancos que já possuam a tabela accounts com schema anterior
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS platform VARCHAR(50) DEFAULT 'instagram';
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS page_id VARCHAR(255);
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS instagram_account_id VARCHAR(255);
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS page_access_token TEXT;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS app_id VARCHAR(255);
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS app_secret TEXT;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS verify_token VARCHAR(255) DEFAULT 'manychat_secret_token_12345';
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Compatibilidade com campaign_rules e execution_logs existentes
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'campaign_rules') THEN
    ALTER TABLE campaign_rules ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE CASCADE;
    ALTER TABLE campaign_rules ADD COLUMN IF NOT EXISTS optin_button_text VARCHAR(100);
    ALTER TABLE campaign_rules ADD COLUMN IF NOT EXISTS followup_message TEXT;
    ALTER TABLE campaign_rules ADD COLUMN IF NOT EXISTS card_title VARCHAR(255);
    ALTER TABLE campaign_rules ADD COLUMN IF NOT EXISTS card_subtitle VARCHAR(255);
    ALTER TABLE campaign_rules ADD COLUMN IF NOT EXISTS card_image_url TEXT;
    ALTER TABLE campaign_rules ADD COLUMN IF NOT EXISTS card_button_text VARCHAR(100);
    ALTER TABLE campaign_rules ADD COLUMN IF NOT EXISTS card_button_url TEXT;
  END IF;
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'execution_logs') THEN
    ALTER TABLE execution_logs ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 2. Tabela de Regras de Campanha (Comment-to-DM) — agora vinculada à conta
CREATE TABLE IF NOT EXISTS campaign_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID REFERENCES accounts(id) ON DELETE CASCADE,  -- NULL = regra global (fallback .env)
    name VARCHAR(255) NOT NULL,
    platform VARCHAR(50) DEFAULT 'instagram',
    post_id VARCHAR(255),
    keywords TEXT[] NOT NULL DEFAULT '{}',
    match_type VARCHAR(50) DEFAULT 'contains',
    dm_message TEXT NOT NULL,
    public_reply_enabled BOOLEAN DEFAULT true,
    public_replies TEXT[] DEFAULT ARRAY['Te enviei uma mensagem no direct! 🚀', 'Dá uma olhada no seu direct 😉', 'Enviado! Confere seu direct ✉️'],
    is_active BOOLEAN DEFAULT true,
    delay_seconds INT DEFAULT 3,
    optin_button_text VARCHAR(100),
    followup_message TEXT,
    card_title VARCHAR(255),
    card_subtitle VARCHAR(255),
    card_image_url TEXT,
    card_button_text VARCHAR(100),
    card_button_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Tabela de Logs de Execução — agora vinculada à conta
CREATE TABLE IF NOT EXISTS execution_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    rule_id UUID REFERENCES campaign_rules(id) ON DELETE SET NULL,
    platform VARCHAR(50) NOT NULL,
    post_id VARCHAR(255) NOT NULL,
    comment_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    username VARCHAR(255),
    comment_text TEXT NOT NULL,
    dm_status VARCHAR(50) NOT NULL,
    dm_error_message TEXT,
    public_reply_status VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices para alta performance
CREATE INDEX IF NOT EXISTS idx_accounts_active ON accounts(is_active);
CREATE INDEX IF NOT EXISTS idx_accounts_platform ON accounts(platform);
CREATE INDEX IF NOT EXISTS idx_accounts_page_id ON accounts(page_id);
CREATE INDEX IF NOT EXISTS idx_accounts_ig_id ON accounts(instagram_account_id);
CREATE INDEX IF NOT EXISTS idx_campaign_rules_active ON campaign_rules(is_active);
CREATE INDEX IF NOT EXISTS idx_campaign_rules_account ON campaign_rules(account_id);
CREATE INDEX IF NOT EXISTS idx_execution_logs_comment_id ON execution_logs(comment_id);
CREATE INDEX IF NOT EXISTS idx_execution_logs_created_at ON execution_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_execution_logs_account ON execution_logs(account_id);

-- Trigger para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER accounts_updated_at
  BEFORE UPDATE ON accounts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE OR REPLACE TRIGGER campaign_rules_updated_at
  BEFORE UPDATE ON campaign_rules
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
