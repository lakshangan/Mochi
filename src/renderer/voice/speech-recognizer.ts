import { Endpointer } from './endpointer';
import { STT_SAMPLE_RATE } from './moonshine';
import type { SttRequest, SttResponse } from './stt.worker';

const IDLE_UNLOAD_MS = 90_000;
const PRE_ROLL_FRAMES = 12; // ~0.4 s kept from before speech was detected

/** Owns the recognition worker: started on first use, shut down again when idle. */
class SttEngine {
  private worker: Worker | null = null;
  private nextId = 0;
  private pending = new Map<number, { resolve: (text: string) => void; reject: (e: Error) => void }>();
  private idleTimer: number | undefined;

  warmUp(): void {
    clearTimeout(this.idleTimer);
    if (this.worker) return;
    const worker = new Worker(new URL('./stt.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<SttResponse>) => {
      if (data.type === 'load-error') return this.fail(data.message);
      if (data.type === 'ready') return;
      const job = this.pending.get(data.id);
      this.pending.delete(data.id);
      if (data.type === 'result') job?.resolve(data.text);
      else job?.reject(new Error(data.message));
    };
    worker.onerror = (e) => this.fail(e.message || 'Voice worker crashed');
    this.worker = worker;
    this.send({ type: 'load', modelUrl: new URL('voice/moonshine/', document.baseURI).href });
  }

  async transcribe(audio: Float32Array): Promise<string> {
    this.warmUp();
    const id = this.nextId++;
    try {
      return await new Promise<string>((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        this.send({ type: 'transcribe', id, audio }, [audio.buffer]);
      });
    } finally {
      this.releaseWhenIdle();
    }
  }

  releaseWhenIdle(): void {
    clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => this.shutDown(), IDLE_UNLOAD_MS);
  }

  private send(message: SttRequest, transfer: Transferable[] = []): void {
    this.worker!.postMessage(message, transfer);
  }

  private fail(message: string): void {
    this.pending.forEach((job) => job.reject(new Error(message)));
    this.pending.clear();
    this.shutDown();
  }

  private shutDown(): void {
    clearTimeout(this.idleTimer);
    this.worker?.terminate();
    this.worker = null;
  }
}

const engine = new SttEngine();

export interface ListenHandlers {
  onLevel: (level: number) => void;
  onTranscribing: () => void;
}

export interface ListenSession {
  /** Resolves with what was said, or null if nothing was said or the turn was cancelled. */
  result: Promise<string | null>;
  /** Stop recording now and transcribe what was captured. */
  finish: () => void;
  /** Stop recording and discard it. */
  cancel: () => void;
}

export class MicrophoneError extends Error {}

async function openMicrophone(): Promise<MediaStream> {
  if (window.mochiApi?.requestMicrophone && !(await window.mochiApi.requestMicrophone())) {
    throw new MicrophoneError('Microphone access is off. Allow it in your system privacy settings, then restart Mochi.');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (err: any) {
    throw new MicrophoneError(
      err?.name === 'NotFoundError' ? 'No microphone found.' : 'I could not open the microphone. Check that it is allowed and not in use.'
    );
  }
}

/** Records a single spoken turn and transcribes it on this device. */
export function listenOnce(handlers: ListenHandlers): ListenSession {
  let cancelled = false;
  let stop: (discard: boolean) => void = (discard) => {
    cancelled = discard; // asked to stop before the microphone was even open
    stopEarly = true;
  };
  let stopEarly = false;

  const run = async (): Promise<string | null> => {
    engine.warmUp(); // load in parallel with the user talking
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    try {
      stream = await openMicrophone();
      if (stopEarly) return null;

      audioCtx = new AudioContext({ sampleRate: STT_SAMPLE_RATE });
      await audioCtx.audioWorklet.addModule(new URL('voice/pcm-worklet.js', document.baseURI).href);
      if (stopEarly) return null;

      const node = new AudioWorkletNode(audioCtx, 'pcm-capture', { numberOfOutputs: 0 });
      audioCtx.createMediaStreamSource(stream).connect(node);

      const endpointer = new Endpointer();
      const frames: Float32Array[] = [];
      const heard = await new Promise<boolean>((resolve) => {
        stop = (discard) => {
          cancelled = discard;
          resolve(endpointer.hasSpeech);
        };
        stream!.getAudioTracks()[0].onended = () => resolve(endpointer.hasSpeech);

        node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
          let energy = 0;
          for (let i = 0; i < data.length; i++) energy += data[i] * data[i];
          const rms = Math.sqrt(energy / data.length);
          handlers.onLevel(Math.min(1, Math.sqrt(rms) * 1.7));

          frames.push(data);
          const event = endpointer.push(rms, (data.length / STT_SAMPLE_RATE) * 1000);
          if (!endpointer.hasSpeech && frames.length > PRE_ROLL_FRAMES) frames.shift();
          if (event === 'speech-end') resolve(true);
          else if (event === 'no-speech') resolve(false);
        };
      });
      node.port.onmessage = null;
      if (cancelled || !heard) return null;

      handlers.onTranscribing();
      const audio = new Float32Array(frames.reduce((n, f) => n + f.length, 0));
      let offset = 0;
      for (const frame of frames) {
        audio.set(frame, offset);
        offset += frame.length;
      }
      // Release the mic before transcribing so the system indicator turns off right away.
      stream.getTracks().forEach((t) => t.stop());
      const text = await engine.transcribe(audio);
      return cancelled ? null : text || null;
    } finally {
      handlers.onLevel(0);
      stream?.getTracks().forEach((t) => t.stop());
      audioCtx?.close().catch(() => {});
      engine.releaseWhenIdle();
    }
  };

  return {
    result: run(),
    finish: () => stop(false),
    cancel: () => {
      cancelled = true;
      stop(true);
    },
  };
}
