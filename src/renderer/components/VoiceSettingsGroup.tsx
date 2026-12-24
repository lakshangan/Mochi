import React, { useEffect, useRef, useState } from 'react';
import { Mic } from 'lucide-react';
import { DEFAULT_VOICE_SETTINGS, VoiceSettings } from '../../shared/types';
import { listEnglishVoices, SpeechSynth } from '../voice/speech-synth';

interface VoiceSettingsGroupProps {
  voice?: VoiceSettings;
  onChange: (voice: VoiceSettings) => void;
}

const TOGGLES = [
  { key: 'muted', invert: true, name: 'Spoken replies', desc: 'Mochi answers out loud as well as in text' },
  { key: 'speakReminders', invert: false, name: 'Spoken reminders', desc: 'Read water, break and timer alerts aloud' },
  { key: 'handsFree', invert: false, name: 'Hands-free conversation', desc: 'Listen again after each spoken reply. Stops when you go quiet' },
] as const;

export const VoiceSettingsGroup: React.FC<VoiceSettingsGroupProps> = ({ voice, onChange }) => {
  const settings = { ...DEFAULT_VOICE_SETTINGS, ...voice };
  const [voices, setVoices] = useState(() => listEnglishVoices());
  const synth = useRef<SpeechSynth | null>(null);

  useEffect(() => {
    // Chromium fills the voice list in the background after the first request.
    const refresh = () => setVoices(listEnglishVoices());
    window.speechSynthesis?.addEventListener('voiceschanged', refresh);
    return () => {
      window.speechSynthesis?.removeEventListener('voiceschanged', refresh);
      synth.current?.cancel();
    };
  }, []);

  const preview = () => {
    synth.current ??= new SpeechSynth(() => {});
    synth.current.speak("Hi, I'm Mochi. This is how I sound.", settings);
  };

  return (
    <div className="settings-group">
      <div className="group-title">
        <Mic size={16} /> Voice Assistant
      </div>

      {TOGGLES.map(({ key, invert, name, desc }) => (
        <div className="setting-item" key={key}>
          <div className="setting-label-col">
            <span className="setting-name">{name}</span>
            <span className="setting-desc">{desc}</span>
          </div>
          <label className="toggle-switch">
            <input
              type="checkbox"
              aria-label={name}
              checked={settings[key] !== invert}
              onChange={(e) => onChange({ ...settings, [key]: e.target.checked !== invert })}
            />
            <span className="slider" />
          </label>
        </div>
      ))}

      <div className="setting-item">
        <div className="setting-label-col">
          <span className="setting-name">Voice</span>
          <span className="setting-desc">Voices installed on this computer</span>
        </div>
        <select
          aria-label="Voice"
          className="voice-select"
          value={settings.voiceURI ?? ''}
          onChange={(e) => onChange({ ...settings, voiceURI: e.target.value || undefined })}
        >
          <option value="">Automatic</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name}
            </option>
          ))}
        </select>
      </div>

      <div className="setting-item">
        <div className="setting-label-col">
          <span className="setting-name">Speaking speed</span>
          <span className="setting-desc">{settings.rate.toFixed(1)}x</span>
        </div>
        <input
          type="range"
          className="range-slider"
          aria-label="Speaking speed"
          min={0.7}
          max={1.5}
          step={0.1}
          value={settings.rate}
          onChange={(e) => onChange({ ...settings, rate: Number(e.target.value) })}
        />
        <button className="btn btn-outline" onClick={preview}>
          Preview
        </button>
      </div>
    </div>
  );
};
