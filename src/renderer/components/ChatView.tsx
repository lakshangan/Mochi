import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  Check,
  Copy,
  Droplet,
  Ellipsis,
  Lightbulb,
  ListChecks,
  Mic,
  Play,
  Square,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatSuggestedAction } from '../../shared/types';
import { Companion, CompanionPhase, runSuggestedAction } from '../hooks/useCompanion';
import { chatStore, useChatMessages } from '../services/chat-store';
import { Waveform } from './Waveform';
import '../styles/chat-view.css';

const SUGGESTIONS = [
  { icon: Timer, text: 'Start a 25 minute focus session' },
  { icon: Droplet, text: 'Remind me to drink water every 45 minutes' },
  { icon: ListChecks, text: "How's my day looking?" },
  { icon: Lightbulb, text: 'Give me a productivity tip' },
];

const PHASE_LABEL: Record<CompanionPhase, string> = {
  idle: 'Ready',
  listening: 'Listening',
  transcribing: 'Got it',
  thinking: 'Thinking',
  speaking: 'Speaking',
};

function greeting(name: string): string {
  const hour = new Date().getHours();
  const part = hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return `${part}${name ? `, ${name}` : ''}${hour < 5 ? '?' : ''}`;
}

interface MessageProps {
  message: ChatMessage;
  onReplay: (text: string) => void;
  onAction: (message: ChatMessage, action: ChatSuggestedAction) => void;
  canOpenResult: boolean;
}

const Message = React.memo<MessageProps>(({ message, onReplay, onAction, canOpenResult }) => {
  const [copied, setCopied] = useState(false);
  const action = message.suggestedAction;

  if (message.sender === 'user') return <div className="cv-msg cv-user">{message.text}</div>;

  return (
    <div className="cv-msg cv-mochi">
      <p>{message.text}</p>
      <div className="cv-msg-foot">
        {action &&
          (action.autoExecuted && !canOpenResult ? (
            <span className="cv-receipt">
              <Check size={12} /> {action.label}
            </span>
          ) : (
            <button className={action.autoExecuted ? 'cv-receipt' : 'cv-action'} onClick={() => onAction(message, action)}>
              {action.autoExecuted && <Check size={12} />} {action.label.replace(/\s*→$/, '')}
            </button>
          ))}
        <span className="cv-tools">
          <button className="cv-icon sm" onClick={() => onReplay(message.text)} aria-label="Read aloud" title="Read aloud">
            <Play size={13} />
          </button>
          <button
            className="cv-icon sm"
            aria-label="Copy reply"
            title="Copy"
            onClick={() => {
              navigator.clipboard.writeText(message.text).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
          </button>
        </span>
      </div>
    </div>
  );
});

export interface ChatViewProps {
  companion: Companion;
  /** Shows the result of an action, e.g. by switching tabs. */
  onOpenResult?: (action: ChatSuggestedAction) => void;
}

export const ChatView: React.FC<ChatViewProps> = ({ companion, onOpenResult }) => {
  const { phase, error, voice, model, getLevel, send, listen, say } = companion;
  const messages = useChatMessages();
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const feedRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight });
  }, [messages, phase]);

  useEffect(() => {
    if (phase === 'idle') inputRef.current?.focus();
  }, [phase]);

  const submit = () => {
    if (!draft.trim() || phase === 'thinking') return;
    send(draft);
    setDraft('');
  };

  const handleAction = React.useCallback(
    (message: ChatMessage, action: ChatSuggestedAction) => {
      if (action.type === 'view_tab') {
        onOpenResult?.(action);
      } else if (action.autoExecuted) {
        onOpenResult?.(action);
      } else {
        runSuggestedAction(message.id, action);
      }
    },
    [onOpenResult]
  );

  const capturing = phase === 'listening' || phase === 'transcribing';
  const busy = phase === 'thinking' || phase === 'speaking';
  const lastIsUser = messages[messages.length - 1]?.sender === 'user';

  return (
    <section className="cv" data-phase={phase} aria-label="Chat with Mochi" onClick={() => menuOpen && setMenuOpen(false)}>
      <header className="cv-head">
        <div className="cv-status">
          <strong>Mochi</strong>
          <span className="cv-phase" role="status">
            {phase === 'speaking' ? <Waveform getLevel={getLevel} bars={7} /> : <i className="cv-dot" />}
            {PHASE_LABEL[phase]}
          </span>
        </div>
        <button
          className="cv-icon"
          aria-pressed={voice.handsFree}
          onClick={() => companion.updateVoice({ handsFree: !voice.handsFree })}
          aria-label="Hands-free conversation"
          title={voice.handsFree ? 'Hands-free is on: Mochi listens again after each reply' : 'Turn on hands-free conversation'}
        >
          <AudioLines size={17} />
        </button>
        <button
          className="cv-icon"
          data-muted={voice.muted}
          aria-pressed={voice.muted}
          onClick={companion.toggleMute}
          aria-label="Mute Mochi's voice"
          title={voice.muted ? "Unmute Mochi's voice" : "Mute Mochi's voice"}
        >
          {voice.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
        <button
          className="cv-icon"
          aria-expanded={menuOpen}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((o) => !o);
          }}
          aria-label="More options"
          title="More"
        >
          <Ellipsis size={17} />
        </button>
        {menuOpen && (
          <div className="cv-menu" onClick={(e) => e.stopPropagation()}>
            <button
              disabled={messages.length === 0}
              onClick={() => {
                companion.stop();
                chatStore.clear();
                setMenuOpen(false);
              }}
            >
              <Trash2 size={14} /> Clear conversation
            </button>
            <p>
              {model ? (
                <>
                  Replies by <b>{model}</b>, running on this computer.
                </>
              ) : (
                <>
                  Using built-in replies. For open conversation, install the free Ollama app and run <code>ollama pull llama3.2:1b</code>
                </>
              )}
            </p>
          </div>
        )}
      </header>

      <div className="cv-feed" ref={feedRef} aria-live="polite">
        {messages.length === 0 ? (
          <div className="cv-empty">
            <h2>{greeting(companion.userName)}</h2>
            <p>Type, or tap the mic and just talk.</p>
            <div className="cv-suggest">
              {SUGGESTIONS.map(({ icon: Icon, text }) => (
                <button key={text} onClick={() => send(text)}>
                  <Icon size={15} />
                  <span>{text}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => <Message key={m.id} message={m} onReplay={say} onAction={handleAction} canOpenResult={Boolean(onOpenResult)} />)
        )}
        {phase === 'thinking' && lastIsUser && (
          <div className="cv-thinking" aria-label="Mochi is thinking">
            <i />
            <i />
            <i />
          </div>
        )}
      </div>

      <footer className="cv-foot">
        {error && (
          <p className="cv-error" role="alert">
            {error}
          </p>
        )}
        {capturing ? (
          <div className="cv-composer cv-capture">
            <button className="cv-icon" onClick={companion.stop} aria-label="Cancel recording" title="Cancel (Esc)">
              <X size={17} />
            </button>
            {phase === 'listening' ? <Waveform getLevel={getLevel} /> : <span className="cv-capture-text">Working out what you said</span>}
            <button className="cv-main" onClick={companion.finishListening} disabled={phase !== 'listening'} aria-label="Done talking" title="Done">
              <Check size={18} />
            </button>
          </div>
        ) : (
          <form
            className="cv-composer"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={draft}
              maxLength={2000}
              placeholder="Ask Mochi anything"
              aria-label="Message Mochi"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
            />
            {busy && !draft.trim() ? (
              <button type="button" className="cv-main" onClick={companion.stop} aria-label="Stop" title="Stop">
                <Square size={14} fill="currentColor" />
              </button>
            ) : draft.trim() ? (
              <button type="submit" className="cv-main" disabled={phase === 'thinking'} aria-label="Send" title="Send">
                <ArrowUp size={18} />
              </button>
            ) : (
              <button type="button" className="cv-main" onClick={listen} aria-label="Talk to Mochi" title="Talk (Option/Alt + Shift + M)">
                <Mic size={18} />
              </button>
            )}
          </form>
        )}
      </footer>
    </section>
  );
};
