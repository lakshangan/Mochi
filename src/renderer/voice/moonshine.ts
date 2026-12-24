/**
 * Minimal Moonshine Tiny (English) speech-to-text runner.
 *
 * Talks to ONNX Runtime directly instead of pulling in transformers.js: the model takes
 * raw 16 kHz audio, so all that is needed is a greedy decode loop and a vocabulary lookup.
 */
import type * as Ort from 'onnxruntime-web/wasm';

export const STT_SAMPLE_RATE = 16000;

const BOS = 1;
const EOS = 2;
const LAYERS = 6;
const HEADS = 8;
const HEAD_DIM = 36; // hidden_size 288 / 8 heads
const TOKENS_PER_SECOND = 6.5; // from the Moonshine paper; caps runaway repetition

type OrtModule = typeof Ort;

/** Maps SentencePiece ids back to text, including <0xNN> raw byte tokens. */
export function createDetokenizer(tokenizerJson: any): (ids: number[]) => string {
  const pieces: string[] = [];
  const vocab: Record<string, number> = tokenizerJson?.model?.vocab ?? {};
  for (const [piece, id] of Object.entries(vocab)) pieces[id] = piece;

  const special = new Set<number>(
    (tokenizerJson?.added_tokens ?? []).filter((t: any) => t.special).map((t: any) => t.id)
  );
  const encoder = new TextEncoder();

  return (ids) => {
    const bytes: number[] = [];
    for (const id of ids) {
      const piece = pieces[id];
      if (piece === undefined || special.has(id)) continue;
      const raw = /^<0x([0-9A-F]{2})>$/i.exec(piece);
      if (raw) bytes.push(parseInt(raw[1], 16));
      else bytes.push(...encoder.encode(piece.replace(/\u2581/g, ' ')));
    }
    return new TextDecoder().decode(new Uint8Array(bytes)).trim();
  };
}

export class MoonshineTranscriber {
  private constructor(
    private ort: OrtModule,
    private encoder: Ort.InferenceSession,
    private decoder: Ort.InferenceSession,
    private detokenize: (ids: number[]) => string
  ) {}

  static async create(
    ort: OrtModule,
    files: { encoder: Uint8Array; decoder: Uint8Array; tokenizer: any }
  ): Promise<MoonshineTranscriber> {
    const options: Ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'] };
    const encoder = await ort.InferenceSession.create(files.encoder, options);
    const decoder = await ort.InferenceSession.create(files.decoder, options);
    return new MoonshineTranscriber(ort, encoder, decoder, createDetokenizer(files.tokenizer));
  }

  async transcribe(audio: Float32Array): Promise<string> {
    const text = await this.decode(audio);
    if (text) return text;
    // Very occasionally the quantized model emits end-of-text straight away for a hot
    // signal. Retrying at half gain recovers it.
    return this.decode(audio.map((x) => x * 0.5));
  }

  private async decode(audio: Float32Array): Promise<string> {
    const { ort } = this;
    const { last_hidden_state: hidden } = await this.encoder.run({
      input_values: new ort.Tensor('float32', audio, [1, audio.length]),
    });

    const empty = () => new ort.Tensor('float32', new Float32Array(0), [0, HEADS, 1, HEAD_DIM]);
    const cache: Record<string, Ort.Tensor> = {};
    for (let i = 0; i < LAYERS; i++) {
      for (const side of ['decoder', 'encoder']) {
        for (const kind of ['key', 'value']) cache[`past_key_values.${i}.${side}.${kind}`] = empty();
      }
    }

    const maxTokens = Math.max(8, Math.ceil((audio.length / STT_SAMPLE_RATE) * TOKENS_PER_SECOND));
    const tokens: number[] = [];
    let next = BOS;

    for (let step = 0; step < maxTokens; step++) {
      const out = await this.decoder.run({
        input_ids: new ort.Tensor('int64', BigInt64Array.from([BigInt(next)]), [1, 1]),
        encoder_hidden_states: hidden,
        use_cache_branch: new ort.Tensor('bool', [step > 0], [1]),
        ...cache,
      });

      const logits = out.logits.data as Float32Array;
      next = 0;
      for (let i = 1; i < logits.length; i++) if (logits[i] > logits[next]) next = i;
      if (next === EOS) break;
      tokens.push(next);

      for (const name of Object.keys(cache)) {
        // Encoder key/values only come out of the first pass; keep reusing them afterwards.
        if (step > 0 && name.includes('.encoder.')) continue;
        cache[name] = out[name.replace('past_key_values', 'present')];
      }
    }

    return this.detokenize(tokens);
  }
}
