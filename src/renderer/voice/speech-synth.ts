import { takeSentences, toSpeakable } from '../../shared/speech-text';

// macOS ships joke voices alongside the real ones.
const NOVELTY = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|deranged|hysterical|pipe organ|princess|agnes|bruce|vicki|victoria|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
const PREFERRED = [/premium/i, /enhanced/i, /natural/i, /\b(ava|zoe|samantha|allison|susan|aria|jenny|libby)\b/i, /\b(daniel|karen|moira|tessa|rishi|tara|zira)\b/i];

export function listEnglishVoices(voices = window.speechSynthesis?.getVoices() ?? []): SpeechSynthesisVoice[] {
  const seen = new Set<string>();
  const rank = (v: SpeechSynthesisVoice) => {
    const i = PREFERRED.findIndex((p) => p.test(v.name));
    return (i < 0 ? PREFERRED.length : i) + (v.lang.startsWith('en-US') ? 0 : 0.5);
  };
  return voices
    .filter((v) => {
      const key = `${v.name}|${v.lang}`;
      // Local voices only: remote ones would send the text to a server.
      if (!v.lang.startsWith('en') || !v.localService || NOVELTY.test(v.name) || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => rank(a) - rank(b));
}

export interface SpeakOptions {
  voiceURI?: string;
  rate?: number;
}

/**
 * Speaks with the operating system's own voices: nothing to download, almost no memory.
 * Text can be fed in piece by piece; each sentence is spoken as soon as it is complete.
 */
export class SpeechSynth {
  private buffer = '';
  private open = false; // more text may still arrive
  private queued = new Set<SpeechSynthesisUtterance>(); // also stops Chromium from GC'ing them
  private lastWordAt = 0;
  private options: SpeakOptions = {};

  constructor(private onSpeakingChange: (speaking: boolean) => void) {}

  get speaking(): boolean {
    return this.queued.size > 0;
  }

  /** Approximate loudness for animation, pulsing on every spoken word. */
  level(now = performance.now()): number {
    return this.speaking ? 0.35 + 0.6 * Math.exp(-(now - this.lastWordAt) / 160) : 0;
  }

  speak(text: string, options: SpeakOptions = {}): void {
    this.begin(options);
    this.feed(text);
    this.end();
  }

  begin(options: SpeakOptions = {}): void {
    this.cancel();
    this.options = options;
    this.open = true;
  }

  feed(chunk: string): void {
    if (!this.open) return;
    const { sentences, rest } = takeSentences(this.buffer + chunk);
    this.buffer = rest;
    sentences.forEach((s) => this.enqueue(s));
  }

  end(): void {
    if (!this.open) return;
    this.open = false;
    this.enqueue(this.buffer);
    this.buffer = '';
  }

  cancel(): void {
    this.open = false;
    this.buffer = '';
    const wasSpeaking = this.speaking;
    this.queued.clear();
    window.speechSynthesis?.cancel();
    if (wasSpeaking) this.onSpeakingChange(false);
  }

  private enqueue(raw: string): void {
    const text = toSpeakable(raw);
    if (!text || !/[\p{L}\p{N}]/u.test(text) || !window.speechSynthesis) return;

    const utterance = new SpeechSynthesisUtterance(text);
    const voices = listEnglishVoices();
    const voice = voices.find((v) => v.voiceURI === this.options.voiceURI) ?? voices[0];
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? 'en-US';
    utterance.rate = this.options.rate ?? 1;

    const mark = () => (this.lastWordAt = performance.now());
    utterance.onstart = mark;
    utterance.onboundary = mark;
    utterance.onend = utterance.onerror = () => {
      // Utterances dropped by cancel() are no longer in the set and must not report.
      if (this.queued.delete(utterance) && !this.speaking) this.onSpeakingChange(false);
    };

    const wasSpeaking = this.speaking;
    this.queued.add(utterance);
    if (!wasSpeaking) this.onSpeakingChange(true);
    window.speechSynthesis.speak(utterance);
  }
}
