export type PlatformType = 'instagram' | 'facebook';

export type MatchType = 'exact' | 'contains' | 'regex' | 'any';

export interface Account {
  id: string;
  name: string;
  platform: PlatformType;
  page_id?: string | null;
  instagram_account_id?: string | null;
  page_access_token: string;
  app_id?: string | null;
  app_secret?: string | null;
  verify_token?: string;
  is_active: boolean;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CampaignRule {
  id: string;
  account_id?: string | null;  // null = regra global usando credenciais do .env
  name: string;
  platform: PlatformType;
  post_id: string | null;
  keywords: string[];
  match_type: MatchType;
  dm_message: string;
  public_reply_enabled: boolean;
  public_replies: string[];
  is_active: boolean;
  delay_seconds: number;
  created_at?: string;
  updated_at?: string;
  // join
  account?: Account;
}

export interface ExecutionLog {
  id: string;
  account_id?: string | null;
  rule_id?: string | null;
  platform: PlatformType;
  post_id: string;
  comment_id: string;
  user_id: string;
  username: string;
  comment_text: string;
  dm_status: 'sent' | 'failed' | 'simulated' | 'skipped';
  dm_error_message?: string | null;
  public_reply_status?: 'sent' | 'failed' | 'simulated' | 'disabled';
  created_at: string;
}

export interface ParsedCommentEvent {
  platform: PlatformType;
  postId: string;
  commentId: string;
  userId: string;
  username: string;
  commentText: string;
  timestamp: number;
  rawPayload?: any;
  // Identified account (resolved from page_id in payload)
  accountId?: string | null;
}

export interface SimulationRequest {
  platform?: PlatformType;
  postId?: string;
  commentText: string;
  username?: string;
  userId?: string;
  accountId?: string;
}

export interface SimulationResult {
  matched?: boolean;
  matchedRule: CampaignRule | null;
  rule?: CampaignRule | null;
  preparedDm: string | null;
  dmMessage?: string | null;
  dmSent?: boolean;
  preparedPublicReply: string | null;
  publicReply?: string | null;
  publicReplySent?: boolean;
  delaySeconds: number;
  n8nDispatched: boolean;
  log: ExecutionLog;
}
