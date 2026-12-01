import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ClassroomLiveSnapshot } from './progress';

const { loadClassroomLive } = vi.hoisted(() => ({ loadClassroomLive: vi.fn() }));
vi.mock('./api', () => ({ loadClassroomLive }));
vi.mock('@/features/student/api', () => ({ avatarEmoji: { cat: '🐱' } }));
import { ClassroomLivePanel } from './ClassroomLivePanel';

const snapshot: ClassroomLiveSnapshot = {
  students: [{ id: 'one', display_name: 'نور', avatar: 'cat' }, { id: 'two', display_name: 'مريم', avatar: 'owl' }],
  assignments: [{ id: 'assignment', title: 'حيوانات', total_words: 3 }],
  progress: [{
    student_id: 'one', assignment_id: 'assignment', session_id: 'session', word_id: 'word', word_index: 1,
    total_words: 3, completed_words: 1, status: 'answering', hints_used: 2, mistakes: 1,
    help_counts: { letter_hint: 2, listen: 3, slow_listen: 1, microphone: 0 },
    updated_at: '2026-12-01T12:00:00Z', word_text: 'cat',
  }],
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T12:00:10Z'));
  loadClassroomLive.mockReset();
  loadClassroomLive.mockResolvedValue(snapshot);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('shows the whole roster, current word and help types without an answer feed', async () => {
  render(<ClassroomLivePanel classId="class" />);
  await act(async () => undefined);
  expect(loadClassroomLive).toHaveBeenCalledWith('class');
  expect(screen.getByText('cat')).toBeInTheDocument();
  expect(screen.getByText('لم يبدأ بعد')).toBeInTheDocument();
  expect(screen.getByLabelText('تقدم نور')).toHaveAttribute('value', '1');
  const helpCount = screen.getAllByText('💡 تلميح حرف')[0].parentElement!;
  expect(within(helpCount).getByText('2')).toBeInTheDocument();
  expect(screen.getByText('يحل الآن')).toBeInTheDocument();
});

it('labels retained data as old after failures and expires missing heartbeats', async () => {
  render(<ClassroomLivePanel classId="class" />);
  await act(async () => undefined);
  loadClassroomLive.mockRejectedValue(new Error('offline'));
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(screen.getByRole('alert')).toHaveTextContent('تعذّر تحميل المتابعة المباشرة');
  expect(screen.getByRole('status')).toHaveTextContent('البيانات المعروضة قديمة');
  expect(screen.getByText('التحديث متوقف')).toBeInTheDocument();
});
