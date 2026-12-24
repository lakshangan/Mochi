import { useSyncExternalStore } from 'react';
import type { ChatMessage } from '../../shared/types';

/**
 * One conversation shared by the orb and the assistant window. Both windows load from the same
 * origin, so localStorage carries it across and the `storage` event keeps them in step.
 */
const KEY = 'mochi-chat-v1';
const MAX_MESSAGES = 60;
/** Set by the orb to make the assistant window show its chat tab. */
export const OPEN_CHAT_KEY = 'mochi-open-chat';

function read(): ChatMessage[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((m) => m && typeof m.text === 'string') : [];
  } catch {
    return [];
  }
}

let messages: ChatMessage[] = read();
const listeners = new Set<() => void>();

function set(next: ChatMessage[], persist = true): void {
  messages = next.slice(-MAX_MESSAGES);
  if (persist) localStorage.setItem(KEY, JSON.stringify(messages));
  listeners.forEach((l) => l());
}

window.addEventListener('storage', (e) => {
  // key is null when everything was cleared by "reset all data"
  if (e.key === KEY || e.key === null) {
    messages = read();
    listeners.forEach((l) => l());
  }
});

let counter = 0;

export const chatStore = {
  get: () => messages,
  add(message: Omit<ChatMessage, 'id' | 'timestamp'>, persist = true): string {
    const id = `msg-${Date.now()}-${counter++}`;
    set([...messages, { ...message, id, timestamp: Date.now() }], persist);
    return id;
  },
  /** Pass persist = false while streaming, so storage is written once per reply, not per token. */
  update(id: string, patch: Partial<ChatMessage>, persist = true): void {
    set(messages.map((m) => (m.id === id ? { ...m, ...patch } : m)), persist);
  },
  remove(id: string): void {
    set(messages.filter((m) => m.id !== id));
  },
  clear(): void {
    set([]);
  },
};

export function useChatMessages(): ChatMessage[] {
  return useSyncExternalStore((onChange) => {
    listeners.add(onChange);
    return () => listeners.delete(onChange);
  }, chatStore.get);
}
