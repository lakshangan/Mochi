import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS, ElectronMochiAPI } from '../shared/ipc-contracts';
import {
  AppSettings,
  MochiFullState,
  PetAnimationState,
  PetPosition,
  TaskItem,
  NoteItem,
  ActiveTimerState,
  ReminderNotificationEvent,
  PomodoroPhase,
  SystemActivityEvent,
} from '../shared/types';

const mochiApi: ElectronMochiAPI = {
  // Window
  dragPet: (deltaX: number, deltaY: number) => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_DRAG, deltaX, deltaY);
  },
  setPosition: (pos: PetPosition) => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_POSITION, pos);
  },
  getPosition: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_GET_POSITION);
  },
  toggleAssistant: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_TOGGLE_ASSISTANT);
  },
  closeAssistant: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CLOSE_ASSISTANT);
  },
  minimizeWindow: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE);
  },
  closeAlertWindow: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CLOSE_ALERT);
  },
  triggerFullScreenAlertPreview: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.ALERT_PREVIEW);
  },
  togglePetVisibility: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_TOGGLE_PET);
  },
  setPetVisible: (visible: boolean) => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_PET_VISIBLE, visible);
  },
  setAlwaysOnTop: (alwaysOnTop: boolean) => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_ALWAYS_ON_TOP, alwaysOnTop);
  },
  setIgnoreMouseEvents: (ignore: boolean, forward?: boolean) => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_IGNORE_MOUSE, ignore, forward);
  },

  // State
  getInitialState: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.GET_INITIAL_STATE);
  },
  saveSettings: (settings: Partial<AppSettings>) => {
    return ipcRenderer.invoke(IPC_CHANNELS.SAVE_SETTINGS, settings);
  },
  saveTasks: (tasks: TaskItem[]) => {
    return ipcRenderer.invoke(IPC_CHANNELS.SAVE_TASKS, tasks);
  },
  saveNotes: (notes: NoteItem[]) => {
    return ipcRenderer.invoke(IPC_CHANNELS.SAVE_NOTES, notes);
  },
  resetAllData: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.STATE_RESET);
  },
  onStateUpdated: (callback: (state: Partial<MochiFullState>) => void) => {
    const handler = (_event: any, state: Partial<MochiFullState>) => callback(state);
    ipcRenderer.on(IPC_CHANNELS.STATE_UPDATED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.STATE_UPDATED, handler);
    };
  },

  // Timers
  startTimer: (seconds: number, label?: string) => {
    return ipcRenderer.invoke(IPC_CHANNELS.TIMER_START, seconds, label);
  },
  pauseTimer: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.TIMER_PAUSE);
  },
  resumeTimer: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.TIMER_RESUME);
  },
  resetTimer: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.TIMER_RESET);
  },
  startPomodoro: (phase?: PomodoroPhase) => {
    return ipcRenderer.invoke(IPC_CHANNELS.TIMER_START_POMODORO, phase);
  },
  skipPomodoro: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.TIMER_SKIP_POMODORO);
  },
  onTimerTick: (callback: (timer: ActiveTimerState) => void) => {
    const handler = (_event: any, timer: ActiveTimerState) => callback(timer);
    ipcRenderer.on(IPC_CHANNELS.TIMER_TICK, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.TIMER_TICK, handler);
    };
  },
  onTimerCompleted: (callback: (timer: ActiveTimerState) => void) => {
    const handler = (_event: any, timer: ActiveTimerState) => callback(timer);
    ipcRenderer.on(IPC_CHANNELS.TIMER_COMPLETED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.TIMER_COMPLETED, handler);
    };
  },

  // Reminders
  snoozeWater: (minutes?: number) => {
    return ipcRenderer.invoke(IPC_CHANNELS.REMINDER_WATER_SNOOZE, minutes);
  },
  completeWater: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.REMINDER_WATER_COMPLETE);
  },
  dismissWater: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.REMINDER_WATER_DISMISS);
  },
  snoozeBreak: (minutes?: number) => {
    return ipcRenderer.invoke(IPC_CHANNELS.REMINDER_BREAK_SNOOZE, minutes);
  },
  startBreakTimer: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.REMINDER_BREAK_START_TIMER);
  },
  dismissBreak: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.REMINDER_BREAK_DISMISS);
  },
  onReminderTriggered: (callback: (event: ReminderNotificationEvent) => void) => {
    const handler = (_event: any, ev: ReminderNotificationEvent) => callback(ev);
    ipcRenderer.on(IPC_CHANNELS.REMINDER_TRIGGERED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.REMINDER_TRIGGERED, handler);
    };
  },
  onAlertEvent: (callback: (event: ReminderNotificationEvent) => void) => {
    const handler = (_event: any, ev: ReminderNotificationEvent) => callback(ev);
    ipcRenderer.on('alert:event', handler);
    return () => {
      ipcRenderer.removeListener('alert:event', handler);
    };
  },

  // Pet
  setPetState: (state: PetAnimationState) => {
    return ipcRenderer.invoke(IPC_CHANNELS.PET_SET_STATE, state);
  },
  triggerPetReaction: (reaction: PetAnimationState) => {
    return ipcRenderer.invoke(IPC_CHANNELS.PET_REACT, reaction);
  },
  setPetChatExpanded: (expanded: boolean) => {
    return ipcRenderer.invoke(IPC_CHANNELS.PET_SET_CHAT_EXPANDED, expanded);
  },
  onPetStateChange: (callback: (state: PetAnimationState) => void) => {
    const handler = (_event: any, state: PetAnimationState) => callback(state);
    ipcRenderer.on(IPC_CHANNELS.PET_SET_STATE, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.PET_SET_STATE, handler);
    };
  },
  onGazeUpdate: (callback: (gaze: { x: number; y: number }) => void) => {
    const handler = (_event: any, gaze: { x: number; y: number }) => callback(gaze);
    ipcRenderer.on(IPC_CHANNELS.PET_GAZE_UPDATE, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.PET_GAZE_UPDATE, handler);
    };
  },

  // AI Main Process Proxy (Local Ollama & Cloud)
  queryAi: (prompt: string, history: any[]) => {
    return ipcRenderer.invoke(IPC_CHANNELS.AI_QUERY, prompt, history);
  },
  queryAiStream: (requestId: string, prompt: string, history: any[]) => {
    return ipcRenderer.invoke(IPC_CHANNELS.AI_QUERY_STREAM, requestId, prompt, history);
  },
  onAiStreamChunk: (callback: (payload: { id: string; chunk: string }) => void) => {
    const handler = (_event: any, payload: { id: string; chunk: string }) => callback(payload);
    ipcRenderer.on(IPC_CHANNELS.AI_STREAM_CHUNK, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.AI_STREAM_CHUNK, handler);
    };
  },
  onAiStreamEnd: (callback: (payload: { id: string; fullText: string; model?: string; error?: string }) => void) => {
    const handler = (_event: any, payload: { id: string; fullText: string; model?: string; error?: string }) => callback(payload);
    ipcRenderer.on(IPC_CHANNELS.AI_STREAM_END, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.AI_STREAM_END, handler);
    };
  },
  getOllamaModels: (endpointUrl?: string) => {
    return ipcRenderer.invoke(IPC_CHANNELS.OLLAMA_GET_MODELS, endpointUrl);
  },

  // Voice
  requestMicrophone: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.VOICE_REQUEST_MIC);
  },
  onTalkHotkey: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on(IPC_CHANNELS.VOICE_TALK, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.VOICE_TALK, handler);
    };
  },

  // System
  onSystemActivity: (callback: (activity: SystemActivityEvent) => void) => {
    const handler = (_event: any, activity: SystemActivityEvent) => callback(activity);
    ipcRenderer.on(IPC_CHANNELS.SYSTEM_ACTIVITY_CHANGED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.SYSTEM_ACTIVITY_CHANGED, handler);
    };
  },
  showNotification: (title: string, body: string) => {
    return ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_SHOW_NOTIFICATION, title, body);
  },
  getPlatform: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_GET_PLATFORM);
  },
  getSystemMetrics: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_GET_METRICS);
  },
  quitApp: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_QUIT);
  },
  onPrepareQuit: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on(IPC_CHANNELS.SYSTEM_PREPARE_QUIT, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.SYSTEM_PREPARE_QUIT, handler);
    };
  },

  // Git Companion
  getGitStatus: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.GIT_GET_STATUS);
  },
  simulateGitEvent: (type: 'commit' | 'push' | 'fatigue_warning') => {
    return ipcRenderer.invoke(IPC_CHANNELS.GIT_SIMULATE, type);
  },
  onGitEvent: (callback: (event: any) => void) => {
    const handler = (_event: any, ev: any) => callback(ev);
    ipcRenderer.on(IPC_CHANNELS.GIT_EVENT, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.GIT_EVENT, handler);
    };
  },
};

contextBridge.exposeInMainWorld('mochiApi', mochiApi);
