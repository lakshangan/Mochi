import { describe, it, expect } from 'vitest';
import { Endpointer, EndpointEvent } from '../src/renderer/voice/endpointer';
import { createDetokenizer } from '../src/renderer/voice/moonshine';

const FRAME = 32;
function feed(ep: Endpointer, rms: number, ms: number): EndpointEvent {
  for (let t = 0; t < ms; t += FRAME) {
    const event = ep.push(rms, FRAME);
    if (event) return event;
  }
  return null;
}

describe('Endpointer', () => {
  it('ends a turn after speech followed by silence', () => {
    const ep = new Endpointer();
    expect(feed(ep, 0.003, 500)).toBeNull();
    expect(feed(ep, 0.08, 500)).toBe('speech-start');
    expect(feed(ep, 0.08, 1000)).toBeNull();
    expect(feed(ep, 0.003, 400)).toBeNull(); // a natural pause
    expect(feed(ep, 0.08, 400)).toBeNull();
    expect(feed(ep, 0.003, 1500)).toBe('speech-end');
  });

  it('gives up when nobody speaks and ignores clicks', () => {
    const ep = new Endpointer({ noSpeechMs: 2000 });
    expect(ep.push(0.5, FRAME)).toBeNull();
    expect(feed(ep, 0.003, 3000)).toBe('no-speech');
    expect(ep.hasSpeech).toBe(false);
  });

  it('adapts to a steady background hum', () => {
    const ep = new Endpointer();
    expect(feed(ep, 0.009, 3000)).toBeNull();
    expect(feed(ep, 0.02, 600)).toBeNull();
    expect(feed(ep, 0.12, 300)).toBe('speech-start');
  });

  it('caps very long turns', () => {
    const ep = new Endpointer({ maxMs: 1000 });
    feed(ep, 0.1, 200);
    expect(feed(ep, 0.1, 3000)).toBe('speech-end');
  });
});

describe('detokenizer', () => {
  it('joins pieces, raw bytes and skips special tokens', () => {
    const decode = createDetokenizer({
      model: { vocab: { '</s>': 0, '▁hello': 1, '▁wor': 2, ld: 3, '<0xC3>': 4, '<0xA9>': 5 } },
      added_tokens: [{ id: 0, special: true }],
    });
    expect(decode([1, 2, 3, 4, 5, 0])).toBe('hello worldé');
  });
});
