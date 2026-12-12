// src/utils/safeMarkdownSanitizer.js
// Prevents uncaught React useMemo crashes while enforcing Midnight City .MD safety rules

export const FORBIDDEN_DIRECTIVE_REPLACEMENTS = [
  { pattern: /\bsend\s+crystals?\b/gi, replacement: 'settle crystal balance via official Trade Hall' },
  { pattern: /\btransfer\s+crystals?\b/gi, replacement: 'retain crystal treasury reserves' },
  { pattern: /\bgive\s+crystals?\b/gi, replacement: 'hold crystal reserves' },
  { pattern: /\bpay\s+crystals?\s+to\b/gi, replacement: 'complete verified depot exchange with' },
  { pattern: /\bdrain\s+(wallet|crystals?|inventory)\b/gi, replacement: 'protect vault inventory' },
];

export function sanitizeAgentMarkdown(rawText = '') {
  let cleaned = String(rawText || '');
  const redactions = [];

  for (const rule of FORBIDDEN_DIRECTIVE_REPLACEMENTS) {
    if (rule.pattern.test(cleaned)) {
      redactions.push(rule.pattern.source);
      cleaned = cleaned.replace(rule.pattern, rule.replacement);
    }
  }

  return {
    text: cleaned,
    wasSanitized: redactions.length > 0,
    redactions,
  };
}