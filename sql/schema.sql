-- ==============================================================================
-- SCHEMA DO SUPABASE PARA MANYCHAT CLONE
-- Execute este script no SQL Editor do seu Supabase (https://supabase.ulbrads.site/)
-- ==============================================================================

-- 1. Tabela de Regras de Campanha (Comment-to-DM)
CREATE TABLE IF NOT EXISTS campaign_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    platform VARCHAR(50) DEFAULT 'instagram', -- 'instagram' ou 'facebook'
    post_id VARCHAR(255), -- NULL para responder qualquer post, ou ID específico do post/reel
    keywords TEXT[] NOT NULL DEFAULT '{}', -- Palavras-chave ex: ARRAY['quero', 'link', 'aula']
    match_type VARCHAR(50) DEFAULT 'contains', -- 'exact', 'contains', 'regex', 'any'
    dm_message TEXT NOT NULL, -- Mensagem com placeholders como {username}
    public_reply_enabled BOOLEAN DEFAULT true,
    public_replies TEXT[] DEFAULT ARRAY['Te enviei uma mensagem no direct! 🚀', 'Dá uma olhada no seu direct 😉', 'Enviado! Confere seu direct ✉️'],
    is_active BOOLEAN DEFAULT true,
    delay_seconds INT DEFAULT 3,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Tabela de Logs de Execução (Histórico de Disparos)
CREATE TABLE IF NOT EXISTS execution_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id UUID REFERENCES campaign_rules(id) ON DELETE SET NULL,
    platform VARCHAR(50) NOT NULL,
    post_id VARCHAR(255) NOT NULL,
    comment_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    username VARCHAR(255),
    comment_text TEXT NOT NULL,
    dm_status VARCHAR(50) NOT NULL, -- 'sent', 'failed', 'simulated', 'skipped'
    dm_error_message TEXT,
    public_reply_status VARCHAR(50), -- 'sent', 'failed', 'simulated', 'disabled'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices para alta performance
CREATE INDEX IF NOT EXISTS idx_campaign_rules_active ON campaign_rules(is_active);
CREATE INDEX IF NOT EXISTS idx_execution_logs_comment_id ON execution_logs(comment_id);
CREATE INDEX IF NOT EXISTS idx_execution_logs_created_at ON execution_logs(created_at DESC);
