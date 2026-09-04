/**
 * Parse the custom bracket encoding returned by alquran.cloud's quran-tajweed edition.
 *
 * Format: `[X[content]` or `[X:NN[content]`
 *   X  = single-letter tajweed rule code
 *   NN = optional word position number (ignored for coloring)
 *   content = the Arabic character(s) the rule applies to
 *
 * Rule code → Tajweed rule mapping (based on alquran.cloud encoding):
 *   g  → Ghunna (nasal sound)
 *   n  → Ikhfa (noon/tanween hiding rules)
 *   m  → Ikhfa Shafawi (meem sakinah rules)
 *   l  → Idgham (lam merging rules)
 *   o  → Madd Tabii (natural prolongation)
 *   p  → Madd Jaiz/Wajib (permissible/required prolongation)
 *   q  → Qalqalah (vibration)
 *   s  → Iqlab (conversion)
 *   f  → Idgham Ghunna (merging with nasal)
 *   a  → Madd Wajib (required prolongation variant)
 *   u  → Madd Lazim (obligatory prolongation)
 */

export interface TajweedSpan {
  text: string;
  ruleId: string | null;
}

// Map alquran.cloud rule codes to our TajweedRule IDs (from quran-types.ts)
const RULE_CODE_MAP: Record<string, string> = {
  g: 'p1',   // Ghunna
  m: 'p2',   // Ikhfa Shafawi
  s: 'p3',   // Iqlab
  f: 'p4',   // Idgham Ghunna
  l: 'p5',   // Idgham
  n: 'p7',   // Ikhfa
  o: 'p8',   // Madd Tabii
  p: 'p9',   // Madd Jaiz
  a: 'p10',  // Madd Wajib
  q: 'p11',  // Qalqalah
  u: 'p12',  // Madd Lazim
};

// Direct color mapping for rule codes (fallback in case TAJWEED_RULES import fails)
const RULE_COLORS: Record<string, string> = {
  p1:  '#5B9BD5', // Ghunna — blue
  p2:  '#C27BA0', // Ikhfa Shafawi — pink/mauve
  p3:  '#E06666', // Iqlab — red
  p4:  '#93C47D', // Idgham Ghunna — green
  p5:  '#6D9EEB', // Idgham — light blue
  p6:  '#F6B26B', // Idgham Shafawi — orange
  p7:  '#FFD966', // Ikhfa — yellow/gold
  p8:  '#A64D79', // Madd Tabii — dark pink
  p9:  '#8E7CC3', // Madd Jaiz — purple
  p10: '#E69138', // Madd Wajib — dark orange
  p11: '#76A5AF', // Qalqalah — teal
  p12: '#CC4125', // Madd Lazim — dark red
};

// Regex to match the tajweed bracket encoding:
// [X[content] or [X:NN[content]
const TAJWEED_BRACKET_RE = /\[([a-z])(?::(\d+))?\[([^\]]*)\]/g;

export function parseTajweedHTML(text: string): TajweedSpan[] {
  const spans: TajweedSpan[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = TAJWEED_BRACKET_RE.exec(text)) !== null) {
    // Push any plain text before this bracket
    if (match.index > lastIndex) {
      const plain = text.slice(lastIndex, match.index);
      if (plain) spans.push({ text: plain, ruleId: null });
    }

    const code = match[1];
    const content = match[3];
    const ruleId = RULE_CODE_MAP[code] || null;

    spans.push({ text: content, ruleId });
    lastIndex = match.index + match[0].length;
  }

  // Remaining text after last bracket
  if (lastIndex < text.length) {
    const remaining = text.slice(lastIndex);
    if (remaining) spans.push({ text: remaining, ruleId: null });
  }

  return spans;
}

export function getTajweedColor(ruleId: string | null): string | undefined {
  if (!ruleId) return undefined;
  return RULE_COLORS[ruleId];
}