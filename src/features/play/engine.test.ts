import { describe, expect, it } from 'vitest';
import { answerLetters, makeTiles, normalizeAnswer, practiceStreak, starsFor } from './engine';

describe('Arabic comparison', () => {
  it.each([['أَسَـد', 'اسد'], ['إبرة', 'ابره'], ['آية', 'ايه'], ['مَدْرَسَة', 'مدرسه'], ['فتى', 'فتي']])('%s equals %s', (input, expected) => {
    expect(normalizeAnswer(input, 'ar')).toBe(expected);
  });
  it('preserves distinctions in strict Arabic', () => {
    expect(normalizeAnswer('أَسَـد', 'ar', true)).toBe('أَسَـد');
    expect(normalizeAnswer('مدرسة', 'ar', true)).not.toBe(normalizeAnswer('مدرسه', 'ar', true));
  });
  it('accepts English case and trims boundary spaces', () => {
    expect(normalizeAnswer(' Cat ', 'en')).toBe('cat');
  });
  it('keeps strict combining marks together on letter tiles', () => {
    expect(answerLetters('أَسَد', 'ar', true)).toEqual(['أَ', 'سَ', 'د']);
    expect(answerLetters('أَسَد', 'ar')).toEqual(['أ', 'س', 'د']);
  });
  it('retains duplicate letters and adds exactly three distractors', () => {
    const tiles = makeTiles('apple', 'en', false);
    expect(tiles).toHaveLength(8);
    expect(tiles.filter(letter => letter === 'p').length).toBeGreaterThanOrEqual(2);
  });
});

describe('rewards', () => {
  const clean = { correct: true, mistakes: 0, hints: 0 };
  it('awards stars only for genuine first-try unhinted answers', () => {
    expect(starsFor([])).toBe(0);
    expect(starsFor([clean])).toBe(3);
    expect(starsFor([clean, clean, { ...clean, hints: 1 }])).toBe(2);
    expect(starsFor([clean, { ...clean, mistakes: 1 }])).toBe(1);
    expect(starsFor([{ ...clean, correct: false }])).toBe(1);
  });
  it('counts consecutive calendar days across month boundaries and duplicates', () => {
    const attempts = ['2026-11-30T10:00:00', '2026-11-30T12:00:00', '2026-11-29T10:00:00', '2026-11-27T10:00:00'].map(created_at => ({ created_at }));
    expect(practiceStreak(attempts, new Date('2026-11-30T16:00:00'))).toBe(2);
    expect(practiceStreak(attempts, new Date('2026-12-01T10:00:00'))).toBe(2);
    expect(practiceStreak(attempts, new Date('2026-12-02T10:00:00'))).toBe(0);
  });
});
