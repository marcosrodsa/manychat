export type PlatformType = 'instagram' | 'facebook';

export type MatchType = 'exact' | 'contains' | 'regex' | 'any';

export interface CampaignRule {
  id: string;
  name: string;
  platform: PlatformType;
  post_id: string | null; // null means all posts
  keywords: string[];
  match_type: MatchType;
  dm_message: string;
  public_reply_enabled: boolean;
  public_replies: string[];
  is_active: boolean;
  delay_seconds: number;
  created_at?: string;
  updated_at?: string;
}

export interface ExecutionLog {
  id: string;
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
}

export interface SimulationRequest {
  platform?: PlatformType;
  postId?: string;
  commentText: string;
  username?: string;
  userId?: string;
}

export interface SimulationResult {
  matchedRule: CampaignRule | null;
  preparedDm: string | null;
  preparedPublicReply: string | null;
  delaySeconds: number;
  n8nDispatched: boolean;
  log: ExecutionLog;
}
