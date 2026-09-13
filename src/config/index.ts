import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: process.env.APP_URL || 'http://localhost:3001',

  // Supabase
  supabase: {
    url: process.env.SUPABASE_URL || 'https://supabase.ulbrads.site',
    anonKey: process.env.SUPABASE_ANON_KEY || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  },

  // n8n
  n8n: {
    url: process.env.N8N_URL || 'https://n8n.ulbrads.site',
    apiKey: process.env.N8N_API_KEY || '',
    webhookUrl: process.env.N8N_WEBHOOK_URL || 'https://n8n.ulbrads.site/webhook/instagram-comments',
  },

  // Meta Graph API
  meta: {
    appId: process.env.META_APP_ID || '',
    appSecret: process.env.META_APP_SECRET || '',
    pageId: process.env.META_PAGE_ID || '',
    instagramAccountId: process.env.META_INSTAGRAM_ACCOUNT_ID || '',
    pageAccessToken: process.env.META_PAGE_ACCESS_TOKEN || '',
    verifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || 'manychat_secret_token_12345',
    graphApiVersion: 'v20.0',
  },

  // Defaults
  defaults: {
    replyDelaySeconds: parseInt(process.env.DEFAULT_REPLY_DELAY_SECONDS || '3', 10),
    enablePublicReply: process.env.ENABLE_PUBLIC_COMMENT_REPLY === 'true',
  },
};
