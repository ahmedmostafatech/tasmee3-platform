import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Assignment, StudentDashboard } from '../student/types';
import type { PracticeSettings } from '../practice/settings';
import PlayPage from './PlayPage';

const mocks = vi.hoisted(() => ({ context: vi.fn(), report: vi.fn(), save: vi.fn(), play: vi.fn(), speak: vi.fn() }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'student-user' } }) }));
vi.mock('../student/StudentContext', () => ({ useStudent: () => mocks.context() }));
vi.mock('../student/api', () => ({ mediaUrl: (value: string | null) => value ?? undefined }));
vi.mock('@/features/live/useStudentProgress', () => ({ useStudentProgress: () => ({ report: mocks.report, error: false }) }));
vi.mock('./audio', () => ({ playWord: mocks.play, speak: mocks.speak, stopAudio: vi.fn(), chime: vi.fn() }));
vi.mock('./useMicrophonePolicy', () => ({ useMicrophonePolicy: () => true }));
vi.mock('./useMicrophone', () => ({ useMicrophone: (_lang: string, _answer: unknown, enabled: boolean) => ({ supported: enabled, listening: false, start: vi.fn(), stop: vi.fn() }) }));

function play(settings: Partial<PracticeSettings> = {}, mode: Assignment['mode'] = 'guided') {
  const assignment: Assignment = {
    id: 'assignment', mode, input_style: 'keyboard', lesson: {
      title: 'كلمات', practice_settings: { auto_play_audio: false, ...settings },
      words: [{ id: 'word', text: 'cat', lang: 'en', hint: 'حيوان أليف', emoji: '', image_path: null, audio_path: null, pos: 0 }],
    },
  };
  mocks.context.mockReturnValue({ dashboard: { assignments: [assignment], dueWordIds: [], strictArabic: false }, save: mocks.save, muted: false, pending: 0, syncError: false });
  return render(<MemoryRouter initialEntries={['/play/assignment']}><Routes><Route path="/play/:assignmentId" element={<PlayPage />} /></Routes></MemoryRouter>);
}

describe('lesson practice settings', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.save.mockResolvedValue(undefined);
    mocks.play.mockResolvedValue(undefined);
    mocks.speak.mockResolvedValue(undefined);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });

  it('hides disabled assistance, optional hints and absent images without an emoji fallback', () => {
    play({ allow_audio: false, allow_hints: false, allow_microphone: false, show_word_hint: false });
    expect(screen.queryByRole('button', { name: /اسمع/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ساعدني/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /تقولها/ })).not.toBeInTheDocument();
    expect(screen.queryByText('حيوان أليف')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByText('🦉')).not.toBeInTheDocument();
    expect(mocks.play).not.toHaveBeenCalled();
  });

  it('enforces the per-word letter hint limit and reports the help type', () => {
    play({ hint_limit: 1 });
    const hint = screen.getByRole('button', { name: /ساعدني/ });
    fireEvent.click(hint);
    expect(screen.getByLabelText('إجابتك', { exact: true })).toHaveValue('c');
    expect(hint).toBeDisabled();
    expect(mocks.report).toHaveBeenLastCalledWith(expect.objectContaining({ hintsUsed: 1, helpCounts: { letter_hint: 1, listen: 0, slow_listen: 0, microphone: 0 } }));
  });

  it('honors the configured exam attempt count and reports completion', async () => {
    play({ exam_attempts: 1 }, 'exam');
    fireEvent.change(screen.getByLabelText('إجابتك', { exact: true }), { target: { value: 'dog' } });
    fireEvent.click(screen.getByRole('button', { name: 'خلصت الكلمة' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ correct: false, mistakes: 1, typed: 'dog' })));
    expect(await screen.findByRole('button', { name: /الكلمة اللي بعدها/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /الكلمة اللي بعدها/ }));
    expect(mocks.report).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'completed', completedWords: 1 }));
  });

  it('keeps a manual replay available after an autoplay failure and counts listens separately', async () => {
    mocks.play.mockRejectedValueOnce(new Error('اضغط اسمع الكلمة لتشغيل الصوت.')).mockResolvedValue(undefined);
    play({ auto_play_audio: true, allow_slow_audio: false });
    expect(await screen.findByText('اضغط اسمع الكلمة لتشغيل الصوت.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '🔊 اسمع الكلمة' }));
    expect(mocks.play).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: /اسمع بالراحة/ })).not.toBeInTheDocument();
    expect(mocks.report).toHaveBeenLastCalledWith(expect.objectContaining({ hintsUsed: 0, helpCounts: { letter_hint: 0, listen: 1, slow_listen: 0, microphone: 0 } }));
  });
});

describe('difficult word rounds', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.save.mockResolvedValue(undefined);
    mocks.play.mockResolvedValue(undefined);
    mocks.speak.mockResolvedValue(undefined);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });

  function setup(difficult = true) {
    const assignment: Assignment = { id: 'assignment', mode: 'guided', input_style: 'keyboard', lesson: {
      title: 'كلمات', practice_settings: { auto_play_audio: false }, words: [
        { id: 'cat', text: 'cat', lang: 'en', hint: 'قطة', emoji: '', image_path: null, audio_path: null, pos: 0 },
        { id: 'dog', text: 'dog', lang: 'en', hint: 'كلب', emoji: '', image_path: null, audio_path: null, pos: 1 },
      ],
    } };
    const dashboard: StudentDashboard = { student: { id: 'student', auth_user_id: 'user', class_id: 'class', display_name: 'نور', avatar: 'owl' },
      assignments: [assignment], attempts: [], dueWordIds: [], strictArabic: false,
      difficultWords: difficult ? [{ assignment_id: assignment.id, word_id: 'dog' }] : [],
    };
    const context = { dashboard, save: mocks.save, muted: false, pending: 0, syncError: false };
    mocks.context.mockReturnValue(context);
    const tree = () => <MemoryRouter initialEntries={['/play/assignment?difficult=1']}><Routes><Route path="/play/:assignmentId" element={<PlayPage />} /></Routes></MemoryRouter>;
    return { ...render(tree()), context, tree };
  }

  it('plays only the selected difficult words and keeps the current round after a clean save', async () => {
    const { context, rerender, tree } = setup();
    expect(screen.getByText('كلب')).toBeVisible();
    expect(screen.queryByText('قطة')).not.toBeInTheDocument();
    expect(screen.getByLabelText('الكلمة 1 من 1')).toBeVisible();
    fireEvent.change(screen.getByLabelText('إجابتك', { exact: true }), { target: { value: 'dog' } });
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ wordId: 'dog', correct: true })));
    context.dashboard = { ...context.dashboard, difficultWords: [] };
    rerender(tree());
    fireEvent.click(await screen.findByRole('button', { name: /الكلمة اللي بعدها/ }));
    expect(screen.getByRole('heading', { name: /عاش يا بطل/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'إعادة تدريب الكلمات الصعبة' })).not.toBeInTheDocument();
  });

  it('offers another difficult-word round for a correct answer needing a hint', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /ساعدني/ }));
    fireEvent.change(screen.getByLabelText('إجابتك', { exact: true }), { target: { value: 'dog' } });
    fireEvent.click(await screen.findByRole('button', { name: /الكلمة اللي بعدها/ }));
    fireEvent.click(screen.getByRole('button', { name: 'إعادة تدريب الكلمات الصعبة' }));
    expect(screen.getByText('كلب')).toBeVisible();
    expect(screen.queryByText('قطة')).not.toBeInTheDocument();
    expect(screen.getByLabelText('الكلمة 1 من 1')).toBeVisible();
  });

  it('shows a friendly empty state for a direct review link with no difficult words', () => {
    setup(false);
    expect(screen.getByText(/مفيش كلمات صعبة محتاجة مراجعة/)).toBeVisible();
    expect(screen.queryByLabelText('إجابتك', { exact: true })).not.toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
