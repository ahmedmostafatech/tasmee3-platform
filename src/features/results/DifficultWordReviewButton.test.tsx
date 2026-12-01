import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DifficultWordReviewButton } from './DifficultWordReviewButton';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('./difficultReview', () => ({ requestDifficultWordReview: request }));
beforeEach(() => request.mockReset());
afterEach(cleanup);

it('requests a personal review and displays the authoritative word count', async () => {
  let resolve!: (value: { words: number; assignments: number }) => void;
  request.mockReturnValue(new Promise(value => { resolve = value; }));
  render(<DifficultWordReviewButton studentId="student" archived={false} />);
  const button = screen.getByRole('button', { name: 'إعادة تدريب الكلمات الصعبة' });
  fireEvent.click(button); fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(request).toHaveBeenCalledExactlyOnceWith('student');
  resolve({ words: 3, assignments: 2 });
  expect(await screen.findByRole('status')).toHaveTextContent('3 كلمة في 2 درس');
  expect(screen.getByRole('button')).toBeDisabled();
});

it('explains an empty history and allows checking again', async () => {
  request.mockResolvedValue({ words: 0, assignments: 0 });
  render(<DifficultWordReviewButton studentId="student" archived={false} />);
  fireEvent.click(screen.getByRole('button'));
  expect(await screen.findByRole('status')).toHaveTextContent('لا توجد كلمات صعبة');
  expect(screen.getByRole('button')).toBeEnabled();
});

it('offers a retry after a failed request and never claims success', async () => {
  request.mockRejectedValueOnce(new Error('تعذر إرسال التدريب')).mockResolvedValue({ words: 1, assignments: 1 });
  render(<DifficultWordReviewButton studentId="student" archived={false} />);
  fireEvent.click(screen.getByRole('button'));
  expect(await screen.findByRole('alert')).toHaveTextContent('تعذر إرسال التدريب');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button'));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(await screen.findByRole('status')).toHaveTextContent('1 كلمة');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('does not request training for an archived student', () => {
  render(<DifficultWordReviewButton studentId="student" archived />);
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('button')).toBeDisabled();
  expect(request).not.toHaveBeenCalled();
  expect(screen.getByText(/الطالب مؤرشف/)).toBeVisible();
});
