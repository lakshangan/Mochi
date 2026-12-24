/** Text helpers that sit between speech (or loosely typed text) and the command parser. */

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

const TENS_WORDS = Object.keys(TENS).join('|');
const UNIT_WORDS = Object.keys(UNITS).join('|');
const NUMBER_WORDS = new RegExp(`\\b(?:(${TENS_WORDS})(?:[\\s-]+(${UNIT_WORDS}))?|(${UNIT_WORDS}))\\b`, 'gi');

/** "twenty five minutes" -> "25 minutes" */
export function wordsToNumbers(text: string): string {
  return text.replace(NUMBER_WORDS, (_match, tens?: string, unit?: string, single?: string) => {
    if (single) return String(UNITS[single.toLowerCase()]);
    const base = TENS[tens!.toLowerCase()];
    if (!unit) return String(base);
    const value = UNITS[unit.toLowerCase()];
    return value > 0 && value < 10 ? String(base + value) : `${base} ${value}`;
  });
}

// "Mochi" is not a dictionary word, so speech recognition spells it in a few ways.
const WAKE_NAME = /^(?:(?:hey|hi|hello|ok|okay)[\s,]+)?(?:moch(?:i|ie|y|a)|moki|mulchi|emoji)\b[\s,.!:]*/i;

/** Turns natural or transcribed phrasing into the shape the command parser expects. */
export function normalizeCommand(raw: string): string {
  let text = raw.trim();
  const withoutName = text.replace(WAKE_NAME, '');
  if (withoutName) text = withoutName;

  text = text
    .replace(/[.!?\s]+$/, '')
    .replace(/^(?:please|can you|could you|would you|will you)\s+(?:please\s+)?/i, '')
    .replace(/\s+please$/i, '')
    .replace(/\bhalf an hour\b/gi, '30 minutes')
    .replace(/\ban? (hour|minute)\b/gi, '1 $1')
    // Common mishearing of "add a task to ..."
    .replace(/^and (?:a|are) task(?:ed)?\b/i, 'add task')
    .replace(/^(add|create|make) (?:a |an )?(?:new )?(task|note)\b/i, 'add $2');

  // Only durations need digits; leave numbers inside task and note text alone.
  if (!/^(?:add (?:task|note)|task|note|todo)\b/i.test(text)) text = wordsToNumbers(text);
  return text || raw.trim();
}

/** Questions should be answered, not matched against loose command keywords. */
export function isQuestion(raw: string): boolean {
  const text = raw.trim().replace(WAKE_NAME, '');
  return /^(?:what|whats|why|how|who|whose|when|where|which|is|are|am|was|does|do|did|should|explain|define|describe|tell me)\b/i.test(text);
}

/** Strips everything a voice should not read out: emoji, markdown, code and links. */
export function toSpeakable(text: string): string {
  return text
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'the link')
    .replace(/<\/>/g, '')
    .replace(/[*_`#>~|]+/g, '')
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu, '')
    .replace(/^\s*[•-]\s*/gm, '')
    .replace(/\s*→\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits off complete sentences so speech can start while a reply is still streaming.
 * Whatever is left over is returned as `rest`.
 */
export function takeSentences(buffer: string): { sentences: string[]; rest: string } {
  const sentences: string[] = [];
  const boundary = /[.!?…]+["')\]]*\s+|\n+/g;
  let start = 0;
  let match: RegExpExecArray | null;
  while ((match = boundary.exec(buffer))) {
    const end = match.index + match[0].length;
    const sentence = buffer.slice(start, end).trim();
    // Do not break after abbreviations, list numbers or initials ("e.g. ", "1. ").
    if (/(?:^|\s)(?:e\.g|i\.e|mr|mrs|dr|vs|etc|\d+|[a-z])\.$/i.test(sentence)) continue;
    if (sentence) sentences.push(sentence);
    start = end;
  }
  return { sentences, rest: buffer.slice(start) };
}
