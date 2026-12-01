import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StudentDashboard } from '../types';
import { StudentHomePage } from './StudentHomePage';

const context = vi.hoisted(() => vi.fn());
vi.mock('../StudentContext', () => ({ useStudent: () => context() }));
vi.mock('../api', () => ({ avatarEmoji: { owl: '🦉' }, mediaUrl: () => undefined }));
vi.mock('@/features/play/audio', () => ({ speak: vi.fn().mockResolvedValue(undefined) }));

function home(difficult: boolean, requested = false) {
  const dashboard: StudentDashboard = {
    student: { id: 'student', auth_user_id: 'user', class_id: 'class', display_name: 'نور', avatar: 'owl' },
    assignments: [{ id: 'assignment', mode: 'guided', input_style: 'keyboard', lesson: { title: 'حيوانات', words: [
      { id: 'word', text: 'cat', lang: 'en', hint: '', emoji: '', image_path: null, audio_path: null, pos: 0 },
    ] } }], attempts: [], dueWordIds: [], strictArabic: false,
    difficultWords: difficult ? [{ assignment_id: 'assignment', word_id: 'word' }] : [],
    reviewRequests: requested ? [{ assignment_id: 'assignment', word_ids: ['word'], requested_at: '2026-01-01T00:00:00Z' }] : [],
  };
  context.mockReturnValue({ dashboard, muted: false });
  return render(<MemoryRouter><StudentHomePage /></MemoryRouter>);
}

describe('student difficult-word entry point', () => {
  afterEach(cleanup);

  it('keeps the normal lesson link and shows a separate teacher-requested review link', () => {
    home(true, true);
    const review = screen.getByRole('link', { name: 'إعادة تدريب الكلمات الصعبة' });
    expect(review).toHaveAttribute('href', '/student/play/assignment?difficult=1');
    expect(screen.getByRole('link', { name: /حيوانات/ })).toHaveAttribute('href', '/student/play/assignment');
    expect(review.parentElement?.closest('a')).toBeNull();
    expect(screen.getByText(/المعلّمة اختارت لك/)).toBeVisible();
    expect(screen.getByText('1 كلمة نراجعها سوا')).toBeVisible();
  });

  it('hides review actions for a student with no difficult words', () => {
    home(false);
    expect(screen.queryByRole('link', { name: 'إعادة تدريب الكلمات الصعبة' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /حيوانات/ })).toBeVisible();
  });
});
