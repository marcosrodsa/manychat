import { CampaignRule, ParsedCommentEvent } from '../types/index.js';

export class RuleEngine {
  /**
   * Normaliza texto removendo acentos e convertendo para minúsculas
   */
  static normalizeText(text: string): string {
    return (text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  /**
   * Avalia se um comentário ativa uma regra específica
   */
  static isMatch(rule: CampaignRule, event: ParsedCommentEvent): boolean {
    if (!rule.is_active) return false;

    // Filtro de plataforma (aceita 'both' ou 'all' para ambas as redes)
    if (rule.platform && rule.platform !== 'both' && rule.platform !== 'all' && rule.platform !== event.platform) {
      return false;
    }

    // Filtro de Post específico (se post_id estiver preenchido, suporta múltiplos IDs separados por vírgula ou espaço)
    if (rule.post_id && rule.post_id.trim() !== '') {
      const targetPostIds = rule.post_id
        .split(/[,;\s]+/)
        .map(id => id.trim())
        .filter(Boolean);

      const cleanEventPostId = event.postId.trim();
      const isMatchedPost = targetPostIds.some(targetId =>
        targetId === cleanEventPostId ||
        cleanEventPostId.includes(targetId) ||
        targetId.includes(cleanEventPostId)
      );

      if (!isMatchedPost) {
        return false;
      }
    }

    // Se o tipo for 'any', qualquer comentário ativa
    if (rule.match_type === 'any') {
      return true;
    }

    const normalizedComment = this.normalizeText(event.commentText);
    const keywords = (rule.keywords || []).map(k => this.normalizeText(k)).filter(k => k.length > 0);

    if (keywords.length === 0) {
      // Se não definiu palavras-chave, age como 'any'
      return true;
    }

    if (rule.match_type === 'exact') {
      return keywords.some(keyword => normalizedComment === keyword);
    }

    if (rule.match_type === 'contains') {
      return keywords.some(keyword => {
        // Verifica se a palavra está contida no comentário
        // Usa regex com fronteira de palavra ou inclusão direta
        const wordRegex = new RegExp(`(^|\\s|[.,!?;])${keyword}($|\\s|[.,!?;])`, 'i');
        return wordRegex.test(normalizedComment) || normalizedComment.includes(keyword);
      });
    }

    if (rule.match_type === 'regex') {
      return keywords.some(pattern => {
        try {
          const regex = new RegExp(pattern, 'i');
          return regex.test(event.commentText);
        } catch {
          return false;
        }
      });
    }

    return false;
  }

  /**
   * Encontra a melhor regra correspondente entre as ativas
   */
  static findMatchingRule(rules: CampaignRule[], event: ParsedCommentEvent): CampaignRule | null {
    // Prevenção anti-loop: se o comentário for idêntico a qualquer frase de resposta pública automática, ignora
    const normalizedComment = this.normalizeText(event.commentText);
    for (const r of rules) {
      if (r.public_replies && Array.isArray(r.public_replies)) {
        for (const pub of r.public_replies) {
          if (pub && this.normalizeText(pub) === normalizedComment) {
            console.log(`[RuleEngine] Comentário detectado como resposta automática do próprio bot ("${pub}"). Ignorando para evitar loop.`);
            return null;
          }
        }
      }
    }

    // Dá prioridade para regras com post_id específico antes de regras globais
    const specificPostRules = rules.filter(r => r.post_id && r.post_id.trim() !== '');
    const globalRules = rules.filter(r => !r.post_id || r.post_id.trim() === '');

    for (const rule of specificPostRules) {
      if (this.isMatch(rule, event)) return rule;
    }

    for (const rule of globalRules) {
      if (this.isMatch(rule, event)) return rule;
    }

    return null;
  }

  /**
   * Formata o texto da mensagem no Direct com variáveis dinâmicas
   */
  static formatDmMessage(template: string, event: ParsedCommentEvent): string {
    return template
      .replace(/{username}/g, event.username || 'amigo(a)')
      .replace(/{postId}/g, event.postId)
      .replace(/{commentId}/g, event.commentId);
  }

  /**
   * Escolhe aleatoriamente uma resposta pública para o comentário
   */
  static pickPublicReply(rule: CampaignRule, event: ParsedCommentEvent): string | null {
    if (!rule.public_reply_enabled || !rule.public_replies || rule.public_replies.length === 0) {
      return null;
    }

    const randomIndex = Math.floor(Math.random() * rule.public_replies.length);
    const chosenTemplate = rule.public_replies[randomIndex];

    return this.formatDmMessage(chosenTemplate, event);
  }
}
