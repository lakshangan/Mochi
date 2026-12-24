import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Copy, Maximize2, Mic, Phone, Play, Plus, Square, Sun, Timer, Volume2, VolumeX, X } from 'lucide-react';
import { Companion, runSuggestedAction } from '../hooks/useCompanion';
import { useChatMessages } from '../services/chat-store';
import { Waveform } from './Waveform';
import '../styles/orb-chat.css';

interface OrbChatProps {
  companion: Companion;
  onClose: () => void;
  /** Opens the full conversation in the assistant window. */
  onExpand: () => void;
}

/**
 * The on-screen chat: a message field beside Mochi, with only the latest exchange floating above
 * it as bubbles. Mochi stays in view; what it is doing shows on its name tag (OrbNameTag).
 */
export const OrbChat: React.FC<OrbChatProps> = ({ companion, onClose, onExpand }) => {
  const { phase, error, voice, getLevel, send, listen, say } = companion;
  const messages = useChatMessages();
  const [openedAt] = useState(() => Date.now());
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  let questionAt = messages.length - 1;
  while (questionAt >= 0 && messages[questionAt].sender !== 'user') questionAt--;
  const question = messages[questionAt]?.timestamp >= openedAt ? messages[questionAt] : undefined;
  const answer = question && messages[questionAt + 1];
  const action = answer?.suggestedAction;

  useEffect(() => {
    if (phase === 'idle' || phase === 'speaking') inputRef.current?.focus();
    else setMenuOpen(false);
  }, [phase]);
  useEffect(() => setCopied(false), [answer?.id]);

  const capturing = phase === 'listening' || phase === 'transcribing';
  const hasDraft = Boolean(draft.trim());

  const submit = () => {
    if (!hasDraft || phase === 'thinking') return;
    send(draft);
    setDraft('');
  };

  const menuItem = (Icon: typeof Phone, label: string, run: () => void, checked?: boolean) => (
    <button
      role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={checked}
      onClick={() => {
        setMenuOpen(false);
        run();
      }}
    >
      <Icon size={15} />
      <span>{label}</span>
      {checked && <Check size={14} />}
    </button>
  );

  return (
    <section className="ob" data-phase={phase} aria-label="Chat with Mochi">
      <div className="ob-thread" aria-live="polite">
        {question && (
          <div key={question.id} className="ob-bubble ob-you" title={question.text}>
            {question.text}
          </div>
        )}
        {error ? (
          <div className="ob-bubble" role="alert">
            {error}
          </div>
        ) : (
          answer && (
            <div key={answer.id} className="ob-reply">
              <div className="ob-bubble">
                {answer.text}
                {action && !action.autoExecuted && phase !== 'thinking' && (
                  <button
                    className="ob-link"
                    onClick={() => (action.type === 'view_tab' ? onExpand() : runSuggestedAction(answer.id, action))}
                  >
                    {action.label.replace(/\s*→$/, '')}
                  </button>
                )}
              </div>
              {phase !== 'thinking' && (
                <div className="ob-tools">
                  <button onClick={() => say(answer.text)} aria-label="Read aloud" title="Read aloud">
                    <Play size={12} />
                  </button>
                  <button
                    onClick={() => navigator.clipboard.writeText(answer.text).then(() => setCopied(true))}
                    aria-label="Copy reply"
                    title="Copy"
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </div>

      {menuOpen && (
        <>
          <div className="ob-backdrop" onClick={() => setMenuOpen(false)} />
          <div className="ob-menu" role="menu">
            {menuItem(Timer, 'Focus for 25 minutes', () => send('Start a 25 minute focus session'))}
            {menuItem(Sun, "How's my day looking?", () => send("How's my day looking?"))}
            {menuItem(
              Phone,
              'Hands-free talk',
              () => {
                companion.updateVoice({ handsFree: !voice.handsFree });
                if (!voice.handsFree) listen();
              },
              voice.handsFree
            )}
            {menuItem(Maximize2, 'Open full chat', onExpand)}
            {menuItem(X, 'Close', onClose)}
          </div>
        </>
      )}

      {capturing ? (
        <div className="ob-composer">
          <button className="ob-icon" onClick={companion.stop} aria-label="Cancel recording" title="Cancel (Esc)">
            <X size={16} />
          </button>
          <Waveform className="ob-wave" getLevel={getLevel} bars={34} />
          <button
            className="ob-main"
            onClick={companion.finishListening}
            disabled={phase !== 'listening'}
            aria-label="Done talking"
            title="Done"
          >
            <Check size={16} />
          </button>
        </div>
      ) : (
        <form
          className="ob-composer"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <button
            type="button"
            className="ob-icon"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="More options"
            title="More"
          >
            <Plus size={17} />
          </button>
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            maxLength={2000}
            placeholder={phase === 'thinking' ? 'Thinking…' : 'Message'}
            aria-label="Message Mochi"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <button
            type="button"
            className="ob-icon"
            aria-pressed={voice.muted}
            onClick={companion.toggleMute}
            aria-label="Mute Mochi's voice"
            title={voice.muted ? "Unmute Mochi's voice" : "Mute Mochi's voice"}
          >
            {voice.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          {hasDraft ? (
            <button type="submit" className="ob-main" disabled={phase === 'thinking'} aria-label="Send" title="Send">
              <ArrowUp size={16} />
            </button>
          ) : phase === 'thinking' || phase === 'speaking' ? (
            <button type="button" className="ob-main" onClick={companion.stop} aria-label="Stop" title="Stop (Esc)">
              <Square size={11} fill="currentColor" />
            </button>
          ) : (
            <button type="button" className="ob-main" onClick={listen} aria-label="Talk to Mochi" title="Talk (Option/Alt + Shift + M)">
              <Mic size={16} />
            </button>
          )}
        </form>
      )}
    </section>
  );
};

const STATUS: Record<Companion['phase'], string> = {
  idle: '',
  listening: 'Listening…',
  transcribing: 'One moment…',
  thinking: 'Thinking…',
  speaking: 'Speaking…',
};

/** Mochi's name and what it is doing right now, worn on the orb while chatting. */
export const OrbNameTag: React.FC<{ phase: Companion['phase']; idleStatus: string }> = ({ phase, idleStatus }) => (
  <div className="ob-tag" role="status">
    <strong>Mochi</strong>
    <span>{STATUS[phase] || idleStatus}</span>
  </div>
);
