import { describe, it, expect } from 'vitest';
import { normalizeCommand, takeSentences, toSpeakable, wordsToNumbers } from '../src/shared/speech-text';
import { answerFromFacts, evaluateArithmetic, CompanionContext } from '../src/shared/companion-facts';
import { resolveCommand } from '../src/shared/command-parser';

const NOW = new Date(2026, 11, 24, 14, 30, 0);

describe('speech text', () => {
  it('converts number words', () => {
    expect(wordsToNumbers('twenty five minutes')).toBe('25 minutes');
    expect(wordsToNumbers('forty-two and ten')).toBe('42 and 10');
    expect(wordsToNumbers('someone often')).toBe('someone often');
  });

  it('strips the wake name, politeness and punctuation', () => {
    expect(normalizeCommand('Hey Mochi, could you please pause the timer.')).toBe('pause the timer');
    expect(normalizeCommand('Hey emoji, start a timer for half an hour')).toBe('start a timer for 30 minutes');
    expect(normalizeCommand('Mochi')).toBe('Mochi');
  });

  it('leaves numbers in task text alone', () => {
    expect(normalizeCommand('Add a task to buy two apples.')).toBe('add task to buy two apples');
  });

  it('removes what a voice should not read', () => {
    expect(toSpeakable('**Hey!** ✨ See [docs](https://a.b) `now` 👩‍💻')).toBe('Hey! See docs now');
    expect(toSpeakable('🎉')).toBe('');
  });

  it('splits streaming text into sentences', () => {
    expect(takeSentences('Hi there! How are')).toEqual({ sentences: ['Hi there!'], rest: 'How are' });
    expect(takeSentences('Use tea, e.g. green. Ok')).toEqual({ sentences: ['Use tea, e.g. green.'], rest: 'Ok' });
    expect(takeSentences('It is 3.5 now')).toEqual({ sentences: [], rest: 'It is 3.5 now' });
  });
});

describe('resolveCommand', () => {
  const act = (t: string) => resolveCommand(t, NOW);

  it('handles transcribed commands', () => {
    expect(act('Start a twenty five minute timer.').payload.seconds).toBe(1500);
    expect(act('Start a 25-minute focus session.').action).toBe('pomodoro_start');
    expect(act('Pause the timer.').action).toBe('timer_pause');
    expect(act('add a task to water the plants').payload.title).toBe('water the plants');
    expect(act('Add a note: break the timer work into steps').action).toBe('note_add');
    expect(act('And a task to finish the quarterly report.').payload.title).toBe('finish the quarterly report');
  });

  it('sets custom reminders by duration and clock time', () => {
    expect(act('Hey Mochi, remind me to call mom in ten minutes.').payload).toEqual({ seconds: 600, label: 'call mom' });
    expect(act('remind me in 1 hour 30 minutes to stretch').payload).toEqual({ seconds: 5400, label: 'stretch' });
    expect(act('remind me to leave at 5pm').payload).toEqual({ seconds: 9000, label: 'leave' });
    expect(act('remind me to leave at 2').payload.seconds).toBe(11.5 * 3600);
    expect(act('remind me to buy milk').action).toBe('task_add');
  });

  it('keeps water reminders working', () => {
    expect(act('Remind me to drink water every 30 minutes').payload).toEqual({ intervalMinutes: 30 });
  });

  it('does not hijack conversation', () => {
    for (const t of [
      'How does a firewall work?',
      'What should I look for in a laptop?',
      'I have 3 kids and a dog',
      'I love drinking coffee with friends',
      'I need to work on my thesis today',
      'help me brainstorm names for a cat',
    ]) {
      expect(act(t).action, t).toBe('unknown');
    }
  });
});

describe('facts', () => {
  const context = {
    settings: {
      waterReminders: { enabled: true, intervalMinutes: 45, nextDue: NOW.getTime() + 20 * 60000, todayCount: 2, lastLoggedDate: NOW.toISOString().slice(0, 10) },
      breakReminders: { enabled: false, intervalMinutes: 60, breakDurationMinutes: 5 },
    },
    tasks: [
      { id: '1', title: 'Write report', completed: false, createdAt: 0, priority: 'high' },
      { id: '2', title: 'Done thing', completed: true, createdAt: 0, priority: 'low' },
    ],
    timer: { status: 'running', mode: 'pomodoro', remainingSeconds: 754, label: 'Focus Session' },
  } as unknown as CompanionContext;
  const ask = (q: string) => answerFromFacts(q, context, NOW);

  it('does arithmetic without eval', () => {
    expect(evaluateArithmetic('2+3*(4-1)')).toBe(11);
    expect(evaluateArithmetic('1/0')).toBeNull();
    expect(evaluateArithmetic('2+')).toBeNull();
    expect(ask('What is 15% of 200?')).toBe("That's 30.");
    expect(ask('what is twelve times eight')).toBe("That's 96.");
    expect(ask('1,200 divided by 4')).toBe("That's 300.");
  });

  it('answers from live state', () => {
    expect(ask('What time is it?')).toBe("It's 2:30 PM.");
    expect(ask("What's the date today?")).toContain('December 24, 2026');
    expect(ask('How long is left on my timer?')).toBe('You have 12 minutes left on your Focus Session.');
    expect(ask('What are my tasks?')).toBe('You have 1 open task: Write report.');
    expect(ask('How much water did I drink today?')).toBe("You've logged 2 drinks today.");
    expect(ask('When is my next reminder?')).toBe('Coming up: water in 20 minutes.');
  });

  it('leaves other questions to the model', () => {
    for (const q of ['Why is the sky blue?', 'How much water should I drink?', 'what is a time complexity', 'Tell me a joke']) {
      expect(ask(q), q).toBeNull();
    }
  });
});
