export type EndpointEvent = 'speech-start' | 'speech-end' | 'no-speech' | null;

export interface EndpointerOptions {
  /** Silence after speech that ends the turn. */
  silenceMs?: number;
  /** Give up if nobody has said anything by now. */
  noSpeechMs?: number;
  /** Hard limit for one turn. */
  maxMs?: number;
}

/**
 * Decides when someone started and stopped talking from frame loudness alone.
 * The threshold rides above a running estimate of the room's background noise.
 */
export class Endpointer {
  private noise = 0.004;
  private loudMs = 0;
  private quietMs = 0;
  private totalMs = 0;
  private speechMs = 0;
  private speaking = false;
  private readonly opts: Required<EndpointerOptions>;

  constructor(options: EndpointerOptions = {}) {
    this.opts = { silenceMs: 850, noSpeechMs: 7000, maxMs: 25000, ...options };
  }

  get hasSpeech(): boolean {
    return this.speaking;
  }

  push(rms: number, frameMs: number): EndpointEvent {
    this.totalMs += frameMs;
    const threshold = Math.max(0.01, this.noise * (this.speaking ? 2 : 3));
    const loud = rms > threshold;

    if (!loud) {
      // Follow drops quickly and rises slowly, so speech never becomes the "noise".
      this.noise += (rms - this.noise) * (rms < this.noise ? 0.3 : 0.03);
    }

    if (!this.speaking) {
      this.loudMs = loud ? this.loudMs + frameMs : Math.max(0, this.loudMs - frameMs);
      if (this.loudMs >= 90) {
        this.speaking = true;
        this.quietMs = 0;
        return 'speech-start';
      }
      return this.totalMs >= this.opts.noSpeechMs ? 'no-speech' : null;
    }

    this.speechMs += frameMs;
    this.quietMs = loud ? 0 : this.quietMs + frameMs;
    return this.quietMs >= this.opts.silenceMs || this.speechMs >= this.opts.maxMs ? 'speech-end' : null;
  }
}
