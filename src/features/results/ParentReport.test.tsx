import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ParentReport } from './ParentReport';
import type { ParentReportInput } from './parentReportText';

const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const shareDescriptor = Object.getOwnPropertyDescriptor(navigator, 'share');
const writeText = vi.fn<(...args: string[]) => Promise<void>>();
const share = vi.fn<(data: ShareData) => Promise<void>>();
const props: ParentReportInput = {
  student: { id: 'student-1', display_name: 'نور' }, className: 'الفصل الأول',
  words: [{ id: 'word-1', text: 'كتاب', lang: 'ar', lesson_id: 'lesson-1' }],
  attempts: [{ id: 1, student_id: 'student-1', word_id: 'word-1', assignment_id: 'assignment-1', mode: 'guided',
    typed: 'كتاب', correct: true, mistakes: 1, hints: 0, ms: 2_000, created_at: '2026-11-29T10:00:00Z' }],
  range: { from: '2026-11-29', to: '2026-11-30' },
};

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  share.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  Object.defineProperty(navigator, 'share', { configurable: true, value: share });
});
afterEach(() => {
  cleanup();
  if (clipboardDescriptor) Object.defineProperty(navigator, 'clipboard', clipboardDescriptor);
  else Reflect.deleteProperty(navigator, 'clipboard');
  if (shareDescriptor) Object.defineProperty(navigator, 'share', shareDescriptor);
  else Reflect.deleteProperty(navigator, 'share');
});

describe('parent report copy and share', () => {
  it('previews and copies the exact report text', async () => {
    render(<ParentReport {...props} />);
    const report = screen.getByRole('textbox', { name: 'نص تقرير ولي الأمر' }) as HTMLTextAreaElement;
    expect(report).toHaveAttribute('readonly');
    fireEvent.click(screen.getByRole('button', { name: 'نسخ تقرير ولي الأمر' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(report.value));
    expect(await screen.findByText('تم نسخ تقرير ولي الأمر.')).toBeInTheDocument();
  });

  it('shares text only, with no authentication-dependent URL', async () => {
    render(<ParentReport {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'مشاركة تقرير ولي الأمر' }));
    await waitFor(() => expect(share).toHaveBeenCalledWith({
      title: 'تقرير تسميع لولي الأمر', text: (screen.getByRole('textbox') as HTMLTextAreaElement).value,
    }));
    expect(await screen.findByText('تمت مشاركة تقرير ولي الأمر.')).toBeInTheDocument();
    expect(writeText).not.toHaveBeenCalled();
  });

  it('falls back to copying when the browser cannot share', async () => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    render(<ParentReport {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'مشاركة تقرير ولي الأمر' }));
    expect(await screen.findByText('المشاركة غير متاحة حاليًا؛ تم نسخ التقرير، ويمكنك لصقه في رسالة لولي الأمر.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledOnce();
  });

  it('provides a manual selection fallback when clipboard permission is denied', async () => {
    writeText.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
    render(<ParentReport {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'نسخ تقرير ولي الأمر' }));
    expect(await screen.findByText('حدّدي نص التقرير وانسخيه يدويًا لمشاركته مع ولي الأمر.')).toBeInTheDocument();
    const report = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(report).toHaveFocus();
    expect(report.selectionStart).toBe(0);
    expect(report.selectionEnd).toBe(report.value.length);
  });

  it('provides manual copying when neither share nor clipboard is available', async () => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    render(<ParentReport {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'مشاركة تقرير ولي الأمر' }));
    expect(await screen.findByText('حدّدي نص التقرير وانسخيه يدويًا لمشاركته مع ولي الأمر.')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveFocus();
  });

  it('does not copy or claim success when sharing is cancelled', async () => {
    share.mockRejectedValue(new DOMException('Cancelled', 'AbortError'));
    render(<ParentReport {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'مشاركة تقرير ولي الأمر' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'مشاركة تقرير ولي الأمر' })).not.toBeDisabled());
    expect(share).toHaveBeenCalledOnce();
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('falls back after a native share error and allows another action', async () => {
    share.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
    render(<ParentReport {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'مشاركة تقرير ولي الأمر' }));
    expect(await screen.findByText('المشاركة غير متاحة حاليًا؛ تم نسخ التقرير، ويمكنك لصقه في رسالة لولي الأمر.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'نسخ تقرير ولي الأمر' })).not.toBeDisabled();
  });

  it('refreshes the preview and clears stale feedback for a different student', async () => {
    const { rerender } = render(<ParentReport {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'نسخ تقرير ولي الأمر' }));
    await screen.findByText('تم نسخ تقرير ولي الأمر.');
    rerender(<ParentReport {...props} student={{ id: 'student-2', display_name: 'آدم' }} />);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toContain('الطالب: آدم');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
