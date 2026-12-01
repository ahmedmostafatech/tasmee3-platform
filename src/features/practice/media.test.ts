import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/supabase', () => ({ supabase: {
  storage: { from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: `https://project.supabase.co/media/${path}` } }) }) },
} }));
import { mediaUrl, validateMediaReference } from './media';

describe('word media references', () => {
  it('resolves uploaded files and secure image or audio URLs', () => {
    expect(mediaUrl('teacher/voice.webm')).toBe('https://project.supabase.co/media/teacher/voice.webm');
    expect(mediaUrl('https://school.example/voice.mp3?version=2')).toBe('https://school.example/voice.mp3?version=2');
    expect(validateMediaReference('https://school.example/image.webp')).toBe(true);
    expect(validateMediaReference('')).toBe(true);
  });
  it.each(['javascript:alert(1)', 'data:image/svg+xml,unsafe', '//foreign.example/a', '../private', 'https://user:pass@school.example/a'])('rejects unsafe media reference %s', value => {
    expect(validateMediaReference(value)).toBe(false);
  });
  it('does not turn a non-HTTPS scheme into a storage request', () => {
    expect(mediaUrl('http://school.example/a')).toBeUndefined();
    expect(mediaUrl('javascript:alert(1)')).toBeUndefined();
  });
});
