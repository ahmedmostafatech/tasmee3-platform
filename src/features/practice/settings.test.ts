import { describe, expect, it } from 'vitest';
import { DEFAULT_PRACTICE_SETTINGS, normalizePracticeSettings } from './settings';

describe('practice settings compatibility', () => {
  it('retains defaults for lessons saved before controls existed', () => {
    expect(normalizePracticeSettings()).toEqual(DEFAULT_PRACTICE_SETTINGS);
    expect(normalizePracticeSettings(null)).toEqual(DEFAULT_PRACTICE_SETTINGS);
    expect(normalizePracticeSettings({})).toEqual(DEFAULT_PRACTICE_SETTINGS);
  });
  it('preserves explicit disabled supports and bounds malformed numeric settings', () => {
    expect(normalizePracticeSettings({ allow_audio: false, allow_hints: false, exam_attempts: 99, hint_limit: -1 }))
      .toMatchObject({ allow_audio: false, allow_hints: false, exam_attempts: 5, hint_limit: 0 });
    expect(normalizePracticeSettings({ allow_audio: 'false', exam_attempts: NaN })).toMatchObject({ allow_audio: true, exam_attempts: 2 });
  });
});
