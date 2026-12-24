/** Questions Mochi can answer exactly, without a language model: time, sums, and its own state. */
import type { MochiFullState } from './types';
import { wordsToNumbers } from './speech-text';

export type CompanionContext = Pick<MochiFullState, 'settings' | 'tasks' | 'timer'>;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function describeDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const parts = [
    [Math.floor(s / 3600), 'hour'],
    [Math.floor((s % 3600) / 60), 'minute'],
    [s >= 600 ? 0 : s % 60, 'second'],
  ] as const;
  return parts.filter(([n]) => n > 0).map(([n, w]) => plural(n, w)).join(' and ') || '0 seconds';
}

/** Evaluates + - * / and parentheses. A tiny parser, because the CSP rightly forbids eval. */
export function evaluateArithmetic(expression: string): number | null {
  const tokens = expression.match(/\d+(?:\.\d+)?|[-+*/()]/g);
  if (!tokens || tokens.join('') !== expression.replace(/\s+/g, '')) return null;
  let i = 0;

  const factor = (): number => {
    const token = tokens[i++];
    if (token === '-') return -factor();
    if (token === '(') {
      const value = sum();
      return tokens[i++] === ')' ? value : NaN;
    }
    return token === undefined ? NaN : Number(token);
  };
  const product = (): number => {
    let value = factor();
    while (tokens[i] === '*' || tokens[i] === '/') value = tokens[i++] === '*' ? value * factor() : value / factor();
    return value;
  };
  const sum = (): number => {
    let value = product();
    while (tokens[i] === '+' || tokens[i] === '-') value = tokens[i++] === '+' ? value + product() : value - product();
    return value;
  };

  const result = sum();
  return i === tokens.length && Number.isFinite(result) ? result : null;
}

function answerMath(text: string): string | null {
  const cleaned = wordsToNumbers(text.toLowerCase())
    .replace(/^(?:what is|what's|whats|calculate|compute|how much is|solve)\s+/, '')
    .replace(/[=?]+$/, '')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+/g, '$1/100*')
    .replace(/\bplus\b/g, '+')
    .replace(/\bminus\b/g, '-')
    .replace(/\b(?:times|multiplied by|x)\b|×/g, '*')
    .replace(/\bdivided by\b|÷/g, '/')
    .trim();
  if (!/\d\s*[-+*/]/.test(cleaned)) return null;
  const value = evaluateArithmetic(cleaned);
  if (value === null) return null;
  return `That's ${Number(value.toFixed(6)).toLocaleString('en-US', { maximumFractionDigits: 6 })}.`;
}

export function answerFromFacts(question: string, context?: CompanionContext, now = new Date()): string | null {
  const text = question.toLowerCase().trim().replace(/[?.!]+$/, '');

  if (/\bwhat(?:'s| is)?\s+(?:the\s+)?time\b(?! zone)|^(?:the )?time now$/.test(text)) {
    return `It's ${now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`;
  }
  if (/\bwhat(?:'s| is)?\s+(?:the\s+|today's\s+)?(?:day|date)\b|\bwhat day is it\b/.test(text)) {
    return `Today is ${now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}.`;
  }

  const math = answerMath(text);
  if (math) return math;
  if (!context) return null;

  const { timer, tasks, settings } = context;
  const timerLine = () => {
    const left = describeDuration(timer.remainingSeconds);
    // Custom reminders use the user's own words as the label, e.g. "call mom"
    const custom = timer.mode === 'countdown' && timer.label && !/^(?:countdown|timer|quick timer)$/i.test(timer.label);
    if (timer.status === 'running') return `You have ${left} left ${custom ? `until "${timer.label}"` : `on your ${timer.label || 'timer'}`}.`;
    if (timer.status === 'paused') return `Your timer is paused with ${left} left.`;
    return null;
  };
  const pending = tasks.filter((t) => !t.completed);
  const taskLine = () => {
    if (pending.length === 0) return 'Your task list is clear';
    const names = pending.slice(0, 3).map((t) => t.title).join(', ');
    return `You have ${plural(pending.length, 'open task')}: ${names}${pending.length > 3 ? ', and more' : ''}`;
  };
  // Must match the day key used by ReminderService when it logs a drink.
  const water = settings.waterReminders;
  const drinks = water.lastLoggedDate === now.toISOString().slice(0, 10) ? water.todayCount || 0 : 0;

  if (/\b(?:how (?:long|much time)|time left|time remaining)\b.*\b(?:left|remaining|timer|session)\b|\btime (?:left|remaining)\b/.test(text)) {
    const line = timerLine();
    return line ?? 'No timer is running right now. Want me to start one?';
  }
  if (/\b(?:what|which|how many|any)\b.*\b(?:tasks?|to-?dos?)\b|\bwhat(?:'s| is) on my (?:list|plate)\b/.test(text)) {
    return `${taskLine()}.`;
  }
  if (/\bhow (?:much|many)\b.*\b(?:water|glasses|drinks?|drunk|drank)\b/.test(text) && /\b(?:i|today|my)\b/.test(text) && !/\bshould\b/.test(text)) {
    return drinks ? `You've logged ${plural(drinks, 'drink')} today.` : "You haven't logged any water today. A good time for a glass?";
  }
  if (/\b(?:when|next)\b.*\b(?:reminder|break|water)\b/.test(text)) {
    const upcoming = ([['water', water], ['break', settings.breakReminders]] as const)
      .filter(([, r]) => r.enabled && r.nextDue && r.nextDue > now.getTime())
      .map(([name, r]) => `${name} in ${describeDuration(Math.max(60, Math.round((r.nextDue! - now.getTime()) / 60000) * 60))}`);
    return upcoming.length ? `Coming up: ${upcoming.join(', and ')}.` : 'You have no reminders scheduled.';
  }
  if (/\b(?:how(?:'s| is) my day|my day (?:look|so far)|status update|catch me up|brief me)\b/.test(text)) {
    const line = timerLine();
    return [`${taskLine()}.`, drinks ? `You've logged ${plural(drinks, 'drink')} of water.` : 'No water logged yet today.', line ?? '']
      .filter(Boolean)
      .join(' ');
  }
  return null;
}
