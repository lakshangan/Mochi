import type { ChatSuggestedAction, NoteItem, TaskItem } from '../../shared/types';

const newId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

/**
 * Carries out a chat action. Goes through the main process, so it behaves the same from the
 * orb and the assistant window, and both see the change.
 */
export async function runAction(action: ChatSuggestedAction): Promise<void> {
  const api = window.mochiApi;
  if (!api) return;
  const p = action.payload ?? {};

  switch (action.type) {
    case 'start_timer':
      await api.startTimer(p.seconds, p.label);
      return;
    case 'start_pomodoro':
      await api.startPomodoro(p.phase);
      return;
    case 'pause_timer':
      await api.pauseTimer();
      return;
    case 'resume_timer':
      await api.resumeTimer();
      return;
    case 'reset_timer':
      await api.resetTimer();
      return;
    case 'log_water':
      await api.completeWater();
      return;
    case 'set_water_reminder':
    case 'set_break_reminder': {
      const key = action.type === 'set_water_reminder' ? 'waterReminders' : 'breakReminders';
      const { settings } = await api.getInitialState();
      await api.saveSettings({
        [key]: {
          ...settings[key],
          enabled: true,
          intervalMinutes: p.intervalMinutes,
          nextDue: Date.now() + p.intervalMinutes * 60_000,
        },
      });
      return;
    }
    case 'create_task': {
      const { tasks } = await api.getInitialState();
      const task: TaskItem = {
        id: newId('task'),
        title: p.title,
        completed: false,
        createdAt: Date.now(),
        priority: p.priority ?? 'medium',
      };
      await api.saveTasks([task, ...tasks]);
      return;
    }
    case 'clear_completed_tasks': {
      const { tasks } = await api.getInitialState();
      await api.saveTasks(tasks.filter((t) => !t.completed));
      return;
    }
    case 'add_note': {
      const { notes } = await api.getInitialState();
      const now = Date.now();
      const note: NoteItem = { id: newId('note'), title: p.title || 'Quick Note', content: p.content, createdAt: now, updatedAt: now, color: '#4facfe' };
      await api.saveNotes([note, ...notes]);
      return;
    }
    case 'pet_mood':
      await api.setPetState(p.state);
      return;
    case 'view_tab':
      return; // navigation is up to the window showing the chat
  }
}

/** The assistant tab where the result of an action can be seen. */
export function tabForAction(action: ChatSuggestedAction): string | null {
  switch (action.type) {
    case 'start_timer':
    case 'start_pomodoro':
    case 'pause_timer':
    case 'resume_timer':
    case 'reset_timer':
      return 'timer';
    case 'set_water_reminder':
    case 'set_break_reminder':
    case 'log_water':
      return 'reminders';
    case 'create_task':
    case 'clear_completed_tasks':
      return 'tasks';
    case 'add_note':
      return 'notes';
    case 'view_tab':
      return action.payload?.tab ?? null;
    default:
      return null;
  }
}
