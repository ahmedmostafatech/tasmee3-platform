import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LessonEditorPage } from './LessonEditorPage';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(), from: vi.fn(), getUser: vi.fn(), playWord: vi.fn(), stopAudio: vi.fn(),
  upload: vi.fn(), success: vi.fn(), error: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpc, from: mocks.from, auth: { getUser: mocks.getUser } } }));
vi.mock('@/features/play/audio', () => ({ playWord: mocks.playWord, stopAudio: mocks.stopAudio }));
vi.mock('@/features/practice/media', () => ({
  mediaUrl: (path?: string) => path || undefined,
  validateMediaReference: (path: string) => !path.startsWith('javascript:'),
  uploadWordMedia: mocks.upload,
}));

function openEditor(path = '/teacher/lessons/new') {
  return render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/teacher/lessons/:id" element={<LessonEditorPage />} />
    <Route path="/teacher/lessons" element={<p>Saved lesson list</p>} />
  </Routes></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ data: 'saved-lesson', error: null });
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'teacher-id' } }, error: null });
  mocks.playWord.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('teacher lesson controls', () => {
  it('saves optional visual and hint fields empty and persists selected help controls', async () => {
    openEditor();
    fireEvent.change(screen.getByLabelText('عنوان الدرس'), { target: { value: 'درس بدون صور' } });
    fireEvent.change(screen.getByLabelText('التلميح 1'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('التلميح 2'), { target: { value: '' } });
    fireEvent.click(screen.getByLabelText('حروف أختارها بالإضافة لحروف الإجابة'));
    fireEvent.change(screen.getByLabelText('اكتبي الحروف الإضافية'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByLabelText('تشغيل نطق الكلمات', { exact: false }));
    fireEvent.click(screen.getByRole('button', { name: 'حفظ الدرس والكلمات' }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledOnce());
    expect(mocks.rpc).toHaveBeenCalledWith('save_lesson', expect.objectContaining({
      p_lesson_id: null, p_description: '',
      p_settings: expect.objectContaining({ letter_mode: 'custom', custom_letters: 'abc', allow_audio: false }),
      p_words: [expect.objectContaining({ text: 'كتاب', hint: '', emoji: '', image_path: null, audio_path: null }),
        expect.objectContaining({ text: 'شمس', hint: '', emoji: '', image_path: null, audio_path: null })],
    }));
    await screen.findByText('Saved lesson list');
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('keeps existing word identifiers when editing and makes no delete-and-reinsert calls', async () => {
    mocks.from.mockImplementation((table: string) => ({ select: () => ({ eq: () => table === 'lessons'
      ? { single: async () => ({ data: { title: 'Existing lesson', description: '', practice_settings: { allow_hints: false } }, error: null }) }
      : { eq: () => ({ order: async () => ({ data: [{ id: 'existing-word-id', text: 'cat', lang: 'en', hint: '', emoji: '', pos: 0 }], error: null }) }) },
    }) }));
    openEditor('/teacher/lessons/existing-lesson');
    await screen.findByDisplayValue('cat');
    fireEvent.change(screen.getByLabelText('الكلمة 1', { exact: true }), { target: { value: 'cats' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ الدرس والكلمات' }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalled());
    expect(mocks.rpc).toHaveBeenCalledWith('save_lesson', expect.objectContaining({
      p_lesson_id: 'existing-lesson', p_settings: expect.objectContaining({ allow_hints: false }),
      p_words: [expect.objectContaining({ id: 'existing-word-id', text: 'cats' })],
    }));
    expect(mocks.from.mock.calls).toEqual([['lessons'], ['words']]);
  });

  it('previews supplied pronunciation and rejects unsafe media before saving', async () => {
    openEditor();
    fireEvent.change(screen.getByLabelText('رابط الصوت 1'), { target: { value: 'https://example.invalid/cat.mp3' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'تجربة النطق' })[0]);
    expect(mocks.playWord).toHaveBeenCalledWith('كتاب', 'ar', 'https://example.invalid/cat.mp3');
    fireEvent.change(screen.getByLabelText('عنوان الدرس'), { target: { value: 'Unsafe URL' } });
    fireEvent.change(screen.getByLabelText('رابط الصورة 1'), { target: { value: 'javascript:bad' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ الدرس والكلمات' }));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
