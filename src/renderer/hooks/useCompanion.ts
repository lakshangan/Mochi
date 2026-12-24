import { useCallback, useEffect, useRef, useState } from 'react';
import { AppSettings, ChatSuggestedAction, DEFAULT_VOICE_SETTINGS, VoiceSettings } from '../../shared/types';
import { SoundEffects } from '../../shared/sound-effects';
import { AiCompanionService } from '../services/ai-service';
import { runAction } from '../services/action-runner';
import { chatStore } from '../services/chat-store';
import { listenOnce, ListenSession } from '../voice/speech-recognizer';
import { SpeechSynth } from '../voice/speech-synth';

export type CompanionPhase = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking';

export interface Companion {
  phase: CompanionPhase;
  error: string | null;
  voice: VoiceSettings;
  userName: string;
  /** Name of the local language model, or null when only built-in replies are available. */
  model: string | null;
  /** 0..1 loudness of whoever is talking; read once per animation frame. */
  getLevel: () => number;
  send: (text: string) => Promise<void>;
  listen: () => void;
  finishListening: () => void;
  stop: () => void;
  say: (text: string) => void;
  /** Speaks a reminder, unless muted or mid-conversation. */
  announce: (text: string) => void;
  updateVoice: (patch: Partial<VoiceSettings>) => void;
  toggleMute: () => void;
}

/** Conversation state machine: listen, transcribe, think, speak, and around again if hands-free. */
export function useCompanion(active: boolean): Companion {
  const [phase, setPhaseState] = useState<CompanionPhase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoice] = useState<VoiceSettings>(DEFAULT_VOICE_SETTINGS);
  const [userName, setUserName] = useState('');
  const [model, setModel] = useState<string | null>(null);

  const phaseRef = useRef<CompanionPhase>('idle');
  const voiceRef = useRef(voice);
  const modelRef = useRef(model);
  const activeRef = useRef(active);
  const settingsRef = useRef<Partial<AppSettings>>({});
  const micLevel = useRef(0);
  const session = useRef<ListenSession | null>(null);
  const turn = useRef(0); // bumped to abandon whatever is in flight
  const continueByVoice = useRef(false);
  const listenRef = useRef<() => void>(() => {});
  activeRef.current = active;

  const setPhase = useCallback((next: CompanionPhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  /** The reply is fully delivered: go idle, or take the next spoken turn. */
  const finishTurn = useCallback(() => {
    setPhase('idle');
    if (continueByVoice.current && voiceRef.current.handsFree && activeRef.current) listenRef.current();
  }, [setPhase]);

  const synthRef = useRef<SpeechSynth | null>(null);
  if (!synthRef.current) {
    synthRef.current = new SpeechSynth((speaking) => {
      if (speaking && (phaseRef.current === 'idle' || phaseRef.current === 'thinking')) setPhase('speaking');
      if (!speaking && phaseRef.current === 'speaking') finishTurn();
    });
  }
  const synth = synthRef.current;

  // Settings, live across windows
  useEffect(() => {
    const apply = (settings?: AppSettings) => {
      if (!settings) return;
      settingsRef.current = settings;
      setUserName(settings.userName || '');
      const next = { ...DEFAULT_VOICE_SETTINGS, ...settings.voice };
      voiceRef.current = next;
      setVoice(next);
      if (next.muted) synth.cancel();
    };
    window.mochiApi?.getInitialState().then((s) => apply(s.settings)).catch(() => {});
    return window.mochiApi?.onStateUpdated((s) => apply(s.settings));
  }, [synth]);

  // Look for a local model whenever the chat opens; it may have been started since.
  useEffect(() => {
    if (!active) return;
    let stale = false;
    window.mochiApi
      ?.getOllamaModels?.()
      .then((res) => {
        if (stale) return;
        const name = res.available ? settingsRef.current.ai?.model || res.models[0] || null : null;
        modelRef.current = name;
        setModel(name);
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [active]);

  const stop = useCallback(() => {
    turn.current++;
    continueByVoice.current = false;
    session.current?.cancel();
    session.current = null;
    setPhase('idle');
    synth.cancel();
  }, [setPhase, synth]);

  // Closing the chat always closes the microphone and ends speech.
  useEffect(() => {
    if (!active) return;
    return stop;
  }, [active, stop]);
  useEffect(() => () => synth.cancel(), [synth]);

  const deliver = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || phaseRef.current === 'thinking') return;
      const myTurn = ++turn.current;
      const current = () => turn.current === myTurn;

      session.current?.cancel();
      session.current = null;
      // Leave 'speaking' before cutting speech off, or its end would count as a finished turn
      setPhase('thinking');
      synth.cancel();
      setError(null);
      const history = chatStore.get();
      chatStore.add({ sender: 'user', text });

      const speakAloud = !voiceRef.current.muted;
      const speech = { voiceURI: voiceRef.current.voiceURI, rate: voiceRef.current.rate };
      let replyId: string | null = null;
      let streamed = '';

      const ai = settingsRef.current.ai ?? { provider: 'offline-local' as const };
      try {
        const context = await window.mochiApi?.getInitialState().catch(() => undefined);
        const reply = await AiCompanionService.generateResponse(text, history, ai, {
          context,
          localModelAvailable: Boolean(modelRef.current),
          onToken: (chunk) => {
            if (!current()) return;
            streamed += chunk;
            if (replyId) {
              chatStore.update(replyId, { text: streamed }, false);
            } else {
              replyId = chatStore.add({ sender: 'mochi', text: streamed }, false);
              if (speakAloud) synth.begin(speech);
            }
            if (speakAloud) synth.feed(chunk);
          },
        });
        if (!current()) return;

        if (reply.suggestedAction?.autoExecuted) await runAction(reply.suggestedAction);
        const message = { text: reply.text, suggestedAction: reply.suggestedAction };
        if (replyId) chatStore.update(replyId, message);
        else chatStore.add({ sender: 'mochi', ...message });

        if (speakAloud && !voiceRef.current.muted) {
          if (replyId && streamed.trim() === reply.text.trim()) synth.end();
          else synth.speak(reply.text, speech);
        }
      } catch (err) {
        console.warn('[Companion] Reply failed:', err);
        if (!current()) return;
        chatStore.add({ sender: 'mochi', text: 'Sorry, something went wrong with that one. Could you try again?' });
      }
      if (!current()) return;
      if (synth.speaking) setPhase('speaking');
      else finishTurn();
    },
    [finishTurn, setPhase, synth]
  );

  /** Typed messages end a hands-free exchange; only spoken ones continue it. */
  const send = useCallback(
    (text: string) => {
      continueByVoice.current = false;
      return deliver(text);
    },
    [deliver]
  );

  const listen = useCallback(async () => {
    if (phaseRef.current === 'listening' || phaseRef.current === 'transcribing') return;
    const myTurn = ++turn.current;
    setPhase('listening');
    synth.cancel(); // never record Mochi's own voice
    setError(null);
    SoundEffects.micOn();

    const mySession = listenOnce({
      onLevel: (level) => (micLevel.current = level),
      onTranscribing: () => {
        if (turn.current !== myTurn) return;
        SoundEffects.micOff();
        setPhase('transcribing');
      },
    });
    session.current = mySession;
    try {
      const text = await mySession.result;
      if (turn.current !== myTurn) return;
      session.current = null;
      if (text) {
        continueByVoice.current = true;
        await deliver(text);
      } else {
        // Silence ends a hands-free conversation, so the mic is never left open.
        continueByVoice.current = false;
        setPhase('idle');
      }
    } catch (err: any) {
      if (turn.current !== myTurn) return;
      session.current = null;
      continueByVoice.current = false;
      setPhase('idle');
      setError(
        /voice model/i.test(err?.message)
          ? 'The voice model is missing. Run "npm run setup:voice", then restart Mochi.'
          : err?.message || 'I could not hear that. Please try again.'
      );
    }
  }, [deliver, setPhase, synth]);
  listenRef.current = listen;

  const finishListening = useCallback(() => session.current?.finish(), []);

  const say = useCallback(
    (text: string) => synth.speak(text, { voiceURI: voiceRef.current.voiceURI, rate: voiceRef.current.rate }),
    [synth]
  );

  const announce = useCallback(
    (text: string) => {
      const { muted, speakReminders } = voiceRef.current;
      if (muted || !speakReminders || phaseRef.current !== 'idle') return;
      continueByVoice.current = false;
      say(text);
    },
    [say]
  );

  const updateVoice = useCallback(
    (patch: Partial<VoiceSettings>) => {
      const next = { ...voiceRef.current, ...patch };
      voiceRef.current = next;
      setVoice(next);
      if (patch.muted) synth.cancel();
      window.mochiApi?.saveSettings({ voice: next });
    },
    [synth]
  );
  const toggleMute = useCallback(() => updateVoice({ muted: !voiceRef.current.muted }), [updateVoice]);

  const getLevel = useCallback(
    () => (phaseRef.current === 'listening' ? micLevel.current : synth.level()),
    [synth]
  );

  return { phase, error, voice, userName, model, getLevel, send, listen, finishListening, stop, say, announce, updateVoice, toggleMute };
}

/** Runs a suggestion the user tapped and marks it as done in the conversation. */
export async function runSuggestedAction(messageId: string, action: ChatSuggestedAction): Promise<void> {
  await runAction(action);
  chatStore.update(messageId, { suggestedAction: { ...action, autoExecuted: true } });
}
