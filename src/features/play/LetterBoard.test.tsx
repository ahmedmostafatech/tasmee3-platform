import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Word } from '../student/types';
import { LetterBoard } from './LetterBoard';

const word: Word = { id: 'word', text: 'letter', lang: 'en', hint: '', emoji: '', image_path: null, audio_path: null, pos: 0 };
const props = { word, style: 'keyboard' as const, strict: false, disabled: false, used: [], onLetter: vi.fn(), onDelete: vi.fn() };

describe('configurable letter boards', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  it('keeps repeated answer letters and has no distractors in word mode', () => {
    render(<LetterBoard {...props} letterMode="word" />);
    expect(screen.getAllByRole('button', { name: 'حرف t' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /^حرف / })).toHaveLength(6);
    expect(screen.queryByRole('button', { name: 'حرف z' })).not.toBeInTheDocument();
  });
  it('includes configured distractors and every answer letter in custom mode', () => {
    render(<LetterBoard {...props} letterMode="custom" customLetters="xyz" />);
    expect(screen.getByRole('button', { name: 'حرف x' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'حرف t' })).toHaveLength(2);
    const tile = screen.getByRole('button', { name: 'حرف l' });
    fireEvent.click(tile);
    expect(props.onLetter).toHaveBeenCalledWith('l', expect.any(Number));
  });
  it('keeps the complete keyboard in the default all mode', () => {
    render(<LetterBoard {...props} />);
    expect(screen.getByRole('button', { name: 'حرف z' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'حرف l' }));
    expect(props.onLetter).toHaveBeenCalledWith('l', undefined);
  });
  it('uses the full alphabet when all is explicitly selected for a legacy tiles assignment', () => {
    render(<LetterBoard {...props} style="tiles" letterMode="all" />);
    expect(screen.getAllByRole('button', { name: /^حرف / })).toHaveLength(26);
    expect(screen.getByRole('button', { name: 'حرف z' })).toBeInTheDocument();
  });
  it('preserves legacy tiles when there is no explicit setting', () => {
    render(<LetterBoard {...props} style="tiles" />);
    expect(screen.getAllByRole('button', { name: /^حرف / })).toHaveLength(9);
  });
});
