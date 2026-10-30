import test from 'node:test';
import assert from 'node:assert/strict';
import { RuleEngine } from '../services/rule-engine.js';
import { CampaignRule, ParsedCommentEvent } from '../types/index.js';

test('RuleEngine - Normalização de texto', () => {
  assert.equal(RuleEngine.normalizeText('  QUÉRO   '), 'quero');
  assert.equal(RuleEngine.normalizeText('Promoção 100%'), 'promocao 100%');
  assert.equal(RuleEngine.normalizeText('LINK!!'), 'link!!');
});

test('RuleEngine - Correspondência contains', () => {
  const rule: CampaignRule = {
    id: '1',
    name: 'Teste Quero',
    platform: 'instagram',
    post_id: null,
    keywords: ['quero', 'link'],
    match_type: 'contains',
    dm_message: 'Oi {username}',
    public_reply_enabled: true,
    public_replies: ['Respondido!'],
    is_active: true,
    delay_seconds: 0,
  };

  const eventMatch: ParsedCommentEvent = {
    platform: 'instagram',
    postId: 'post_1',
    commentId: 'c1',
    userId: 'u1',
    username: 'maria_silva',
    commentText: 'Eu quero esse link agora mesmo pfv',
    timestamp: Date.now(),
  };

  const eventNoMatch: ParsedCommentEvent = {
    platform: 'instagram',
    postId: 'post_1',
    commentId: 'c2',
    userId: 'u2',
    username: 'joao_dev',
    commentText: 'Parabens pelo conteudo',
    timestamp: Date.now(),
  };

  assert.equal(RuleEngine.isMatch(rule, eventMatch), true);
  assert.equal(RuleEngine.isMatch(rule, eventNoMatch), false);
});

test('RuleEngine - Filtro por Post ID específico', () => {
  const rule: CampaignRule = {
    id: '2',
    name: 'Post Específico',
    platform: 'instagram',
    post_id: 'post_reels_99',
    keywords: ['info'],
    match_type: 'contains',
    dm_message: 'Aqui o link',
    public_reply_enabled: false,
    public_replies: [],
    is_active: true,
    delay_seconds: 0,
  };

  const correctPost: ParsedCommentEvent = {
    platform: 'instagram',
    postId: 'post_reels_99',
    commentId: 'c3',
    userId: 'u3',
    username: 'lucas',
    commentText: 'Quero mais info',
    timestamp: Date.now(),
  };

  const wrongPost: ParsedCommentEvent = {
    platform: 'instagram',
    postId: 'outro_post_44',
    commentId: 'c4',
    userId: 'u4',
    username: 'lucas',
    commentText: 'Quero mais info',
    timestamp: Date.now(),
  };

  assert.equal(RuleEngine.isMatch(rule, correctPost), true);
  assert.equal(RuleEngine.isMatch(rule, wrongPost), false);
});

test('RuleEngine - Substituição de templates {username}', () => {
  const event: ParsedCommentEvent = {
    platform: 'instagram',
    postId: 'post_1',
    commentId: 'c1',
    userId: 'u1',
    username: 'carlos_souza',
    commentText: 'quero',
    timestamp: Date.now(),
  };

  const formatted = RuleEngine.formatDmMessage('Olá @{username}! Aqui está seu link.', event);
  assert.equal(formatted, 'Olá @carlos_souza! Aqui está seu link.');
});

test('RuleEngine - Correspondência de botão optin e postback payload', () => {
  const optinButtonText = 'EU QUERO';
  const normOptin = RuleEngine.normalizeText(optinButtonText);

  // Payload gerado pela Meta: BUTTON_EU_QUERO
  const postbackPayload = 'BUTTON_EU_QUERO';
  const cleanPayload = postbackPayload.replace(/^BUTTON_/i, '').replace(/_/g, ' ').trim();
  const normalizedPayload = RuleEngine.normalizeText(cleanPayload);

  assert.equal(normalizedPayload, 'eu quero');
  assert.equal(normalizedPayload, normOptin);
});
