export type LetterMode = 'all' | 'word' | 'custom';

export interface PracticeSettings {
  letter_mode: LetterMode;
  custom_letters: string;
  allow_audio: boolean;
  allow_slow_audio: boolean;
  auto_play_audio: boolean;
  allow_hints: boolean;
  hint_limit: number;
  allow_microphone: boolean;
  show_word_hint: boolean;
  exam_attempts: number;
}

export const DEFAULT_PRACTICE_SETTINGS: PracticeSettings = {
  letter_mode: 'all',
  custom_letters: '',
  allow_audio: true,
  allow_slow_audio: true,
  auto_play_audio: true,
  allow_hints: true,
  hint_limit: 0,
  allow_microphone: true,
  show_word_hint: true,
  exam_attempts: 2,
};

export function normalizePracticeSettings(value?: unknown): PracticeSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_PRACTICE_SETTINGS };
  const raw = value as Partial<Record<keyof PracticeSettings, unknown>>;
  const validMode = raw.letter_mode === 'word' || raw.letter_mode === 'custom' ? raw.letter_mode : 'all';
  const numberInRange = (item: unknown, fallback: number, min: number, max: number) =>
    typeof item === 'number' && Number.isInteger(item) ? Math.max(min, Math.min(max, item)) : fallback;
  return {
    letter_mode: validMode,
    custom_letters: typeof raw.custom_letters === 'string' ? [...raw.custom_letters].slice(0, 80).join('') : '',
    allow_audio: typeof raw.allow_audio === 'boolean' ? raw.allow_audio : true,
    allow_slow_audio: typeof raw.allow_slow_audio === 'boolean' ? raw.allow_slow_audio : true,
    auto_play_audio: typeof raw.auto_play_audio === 'boolean' ? raw.auto_play_audio : true,
    allow_hints: typeof raw.allow_hints === 'boolean' ? raw.allow_hints : true,
    hint_limit: numberInRange(raw.hint_limit, 0, 0, 80),
    allow_microphone: typeof raw.allow_microphone === 'boolean' ? raw.allow_microphone : true,
    show_word_hint: typeof raw.show_word_hint === 'boolean' ? raw.show_word_hint : true,
    exam_attempts: numberInRange(raw.exam_attempts, 2, 1, 5),
  };
}
