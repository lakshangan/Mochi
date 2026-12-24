/** Runs speech recognition off the UI thread. Terminating the worker frees all model memory. */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { MoonshineTranscriber } from './moonshine';

export type SttRequest = { type: 'load'; modelUrl: string } | { type: 'transcribe'; id: number; audio: Float32Array };
export type SttResponse =
  | { type: 'ready' }
  | { type: 'load-error'; message: string }
  | { type: 'result'; id: number; text: string }
  | { type: 'error'; id: number; message: string };

const post = (message: SttResponse) => self.postMessage(message);
let transcriber: Promise<MoonshineTranscriber> | null = null;

async function load(modelUrl: string): Promise<MoonshineTranscriber> {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href };

  const get = async (name: string) => {
    const res = await fetch(new URL(name, modelUrl));
    if (!res.ok) throw new Error(`Missing voice model file: ${name}`);
    return res;
  };
  const [encoder, decoder, tokenizer] = await Promise.all([
    get('encoder.onnx').then((r) => r.arrayBuffer()),
    get('decoder.onnx').then((r) => r.arrayBuffer()),
    get('tokenizer.json').then((r) => r.json()),
  ]);
  return MoonshineTranscriber.create(ort, {
    encoder: new Uint8Array(encoder),
    decoder: new Uint8Array(decoder),
    tokenizer,
  });
}

self.onmessage = async ({ data }: MessageEvent<SttRequest>) => {
  if (data.type === 'load') {
    transcriber = load(data.modelUrl);
    transcriber.then(
      () => post({ type: 'ready' }),
      (err) => post({ type: 'load-error', message: String(err?.message ?? err) })
    );
    return;
  }
  try {
    if (!transcriber) throw new Error('Voice model is not loaded');
    post({ type: 'result', id: data.id, text: await (await transcriber).transcribe(data.audio) });
  } catch (err: any) {
    post({ type: 'error', id: data.id, message: String(err?.message ?? err) });
  }
};
