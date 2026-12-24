export type PetAnimationState =
  | 'idle'
  | 'blink'
  | 'curious'
  | 'happy'
  | 'smile'
  | 'sad'
  | 'angry'
  | 'hydrated'
  | 'fire'
  | 'walking'
  | 'sleeping'
  | 'waking'
  | 'thinking'
  | 'working'
  | 'reminding'
  | 'celebrating'
  | 'dragging'
  | 'typing'
  | 'listening'
  | 'coding'
  | 'focused'
  | 'beaten'
  | 'party';

export type PomodoroPhase = 'focus' | 'short-break' | 'long-break' | 'idle';

export type AppActivityCategory =
  | 'development'
  | 'design'
  | 'browser'
  | 'communication'
  | 'productivity'
  | 'entertainment'
  | 'idle'
  | 'system';

export interface SystemActivityEvent {
  appName: string;
  category: AppActivityCategory;
  state: PetAnimationState;
  title: string;
  subtitle: string;
  timestamp: number;
  isTyping?: boolean;
  typingBurst?: boolean;
}

export interface PetPosition {
  x: number;
  y: number;
}

export interface WaterReminderSettings {
  enabled: boolean;
  intervalMinutes: number; // default 45 min
  lastCompleted?: number;
  nextDue?: number;
  fullScreenAlert?: boolean; // prominent full-screen alert if user turns it on
  loggedCount?: number; // total times logged drinking water
  todayCount?: number; // times logged today
  lastLoggedDate?: string; // YYYY-MM-DD for daily intake tracking
}

export interface BreakReminderSettings {
  enabled: boolean;
  intervalMinutes: number; // default 60 min
  breakDurationMinutes: number; // default 5 min
  lastCompleted?: number;
  nextDue?: number;
  fullScreenAlert?: boolean; // prominent full-screen alert if user turns it on
}

export interface PomodoroSettings {
  focusMinutes: number; // default 25
  shortBreakMinutes: number; // default 5
  longBreakMinutes: number; // default 15
  autoTransition: boolean;
  completedSessions: number;
}

export interface AiSettings {
  provider: 'offline-local' | 'ollama' | 'openai' | 'anthropic' | 'custom';
  apiKey?: string;
  encryptedApiKey?: string;
  apiEndpoint?: string;
  model?: string;
  temperature?: number;
}

export interface VoiceSettings {
  muted: boolean; // Mochi stays silent; replies are still shown as text
  voiceURI?: string; // system voice; undefined picks the best installed one
  rate: number; // 0.7 - 1.5
  handsFree: boolean; // listen again after each spoken reply
  speakReminders: boolean; // read reminders and finished timers aloud
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  muted: false,
  rate: 1,
  handsFree: false,
  speakReminders: true,
};

export type SoundscapePreset = 'rain' | 'cafe' | 'forest' | 'binaural' | 'off';

export interface PetGamificationState {
  xp: number;
  level: number;
  title: string;
  pettingCount: number;
  treatsFed: number;
  streakDays: number;
}

export interface GitCommitEvent {
  hash: string;
  shortHash: string;
  author: string;
  message: string;
  timestamp: number;
}

export interface GitStatusState {
  isRepo: boolean;
  repoPath: string;
  currentBranch: string;
  commitsToday: number;
  continuousCodingMinutes: number;
  longestStreakDays: number;
  currentStreakDays: number;
  lastCommit?: GitCommitEvent;
  fatigueWarningActive: boolean;
}

export interface GitCompanionEvent {
  type: 'commit' | 'push' | 'fatigue_warning' | 'streak_update';
  message: string;
  data?: any;
}

export interface AppSettings {
  userName?: string; // personalized user name (e.g. "Alex")
  hasSeenWelcome?: boolean; // whether first-time cinematic welcome was completed
  petSize: number; // 70 - 240 px (default 115)
  opacity: number; // 0.3 - 1.0 (default 0.98)
  animationIntensity: 'subtle' | 'normal' | 'vibrant';
  alwaysOnTop: boolean;
  autoWander: boolean;
  wanderIntervalSeconds: number; // default 45
  movementSpeed: number; // 0.5 - 2.0 (default 1.0)
  reducedMotion: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0.0 - 1.0 (default 0.7)
  launchAtLogin: boolean;
  activityAwareness: boolean;
  waterReminders: WaterReminderSettings;
  breakReminders: BreakReminderSettings;
  pomodoro: PomodoroSettings;
  ai: AiSettings;
  voice?: VoiceSettings;
  theme: 'neon-dark' | 'glass-midnight' | 'deep-space' | 'matcha-zen' | 'sunset-glow';
  customOrbMatrix?: number[][]; // 11x11 custom dot matrix face (RAM-efficient, purely offline)
  useCustomOrbMatrix?: boolean;
  soundscapePreset?: SoundscapePreset;
  soundscapeVolume?: number;
  gitTrackingEnabled?: boolean;
  fatigueAlertMinutes?: number; // default 90
  gamification?: PetGamificationState;
}

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  createdAt: number;
  completedAt?: number;
  priority: 'low' | 'medium' | 'high';
  dueDate?: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  color?: string;
}

export interface ActiveTimerState {
  mode: 'countdown' | 'pomodoro' | 'none';
  pomodoroPhase: PomodoroPhase;
  status: 'running' | 'paused' | 'stopped' | 'completed';
  targetEndTime: number | null; // epoch ms (used for accurate clock & recovery)
  pausedRemainingSeconds: number; // stored when paused
  totalDurationSeconds: number;
  remainingSeconds: number;
  label: string;
  startedAt: number | null;
}

export interface ReminderNotificationEvent {
  type: 'water' | 'break';
  title: string;
  message: string;
  timestamp: number;
  dueAt: number;
  fullScreenAlert?: boolean;
}

export type ChatActionType =
  | 'start_timer'
  | 'start_pomodoro'
  | 'pause_timer'
  | 'resume_timer'
  | 'reset_timer'
  | 'set_water_reminder'
  | 'set_break_reminder'
  | 'log_water'
  | 'create_task'
  | 'clear_completed_tasks'
  | 'add_note'
  | 'pet_mood'
  | 'view_tab';

export interface ChatSuggestedAction {
  type: ChatActionType;
  label: string;
  payload?: any;
  autoExecuted?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'mochi' | 'system';
  text: string;
  timestamp: number;
  suggestedAction?: ChatSuggestedAction;
}

export interface ParsedCommandResult {
  action:
    | 'timer_start'
    | 'timer_pause'
    | 'timer_resume'
    | 'timer_reset'
    | 'pomodoro_start'
    | 'water_reminder_set'
    | 'break_reminder_set'
    | 'task_add'
    | 'task_list'
    | 'task_clear_completed'
    | 'note_add'
    | 'pet_state'
    | 'help'
    | 'unknown';
  payload?: any;
  feedback: string;
  confidence: number;
}

export interface MochiFullState {
  settings: AppSettings;
  position: PetPosition;
  tasks: TaskItem[];
  notes: NoteItem[];
  timer: ActiveTimerState;
  activeReminder: ReminderNotificationEvent | null;
  petState: PetAnimationState;
  gitStatus?: GitStatusState;
  gamification?: PetGamificationState;
}

export interface SystemPerformanceMetrics {
  totalRamMB: number;
  mainProcessRamMB: number;
  rendererRamMB: number;
  gpuRamMB: number;
  cpuPercent: number;
  fps: number;
  uptimeSeconds: number;
  leakWatchdogStatus: 'clean' | 'nominal';
}
