import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playWord, speak, stopAudio } from './audio';

class Utterance {
  lang = '';
  rate = 1;
  voice: SpeechSynthesisVoice | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}

class Recording {
  static instances: Recording[] = [];
  static stalled = false;
  playbackRate = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onplaying: (() => void) | null = null;
  onwaiting: (() => void) | null = null;
  onstalled: (() => void) | null = null;
  pause = vi.fn();
  play = vi.fn(() => Recording.stalled ? new Promise<void>(() => undefined) : Promise.resolve());
  constructor(public src: string) { Recording.instances.push(this); }
}

describe('word audio lifecycle', () => {
  let synthesis: EventTarget & { getVoices: ReturnType<typeof vi.fn>; speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn>; resume: ReturnType<typeof vi.fn> };
  const voice = { lang: 'ar-EG', localService: true } as SpeechSynthesisVoice;
  const englishVoice = { lang: 'en-US', localService: true } as SpeechSynthesisVoice;
  beforeEach(() => {
    vi.useFakeTimers();
    synthesis = Object.assign(new EventTarget(), { getVoices: vi.fn(() => [voice, englishVoice]), speak: vi.fn(), cancel: vi.fn(), resume: vi.fn() });
    vi.stubGlobal('speechSynthesis', synthesis);
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    vi.stubGlobal('Audio', Recording);
    Recording.instances = [];
    Recording.stalled = false;
  });
  afterEach(() => { stopAudio(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('waits for browser voices, selects the language, and completes the speech', async () => {
    synthesis.getVoices.mockReturnValue([]);
    const playing = speak('كلمة', 'ar', true);
    expect(synthesis.speak).not.toHaveBeenCalled();
    synthesis.getVoices.mockReturnValue([voice]);
    synthesis.dispatchEvent(new Event('voiceschanged'));
    await Promise.resolve();
    const utterance = synthesis.speak.mock.calls[0][0] as Utterance;
    expect(utterance).toMatchObject({ lang: 'ar-EG', rate: 0.6, voice });
    utterance.onend?.();
    await expect(playing).resolves.toBeUndefined();
  });

  it('reports a missing voice with a useful retry message', async () => {
    synthesis.getVoices.mockReturnValue([]);
    const playing = speak('cat', 'en');
    const rejected = expect(playing).rejects.toThrow('متصفحًا آخر');
    await vi.advanceTimersByTimeAsync(1200);
    await rejected;
  });

  it('does not pronounce Arabic using an English voice', async () => {
    synthesis.getVoices.mockReturnValue([englishVoice]);
    await expect(speak('كلمة', 'ar')).rejects.toThrow('الصوت العربي');
    expect(synthesis.speak).not.toHaveBeenCalled();
  });

  it('falls back when a recording remains stalled', async () => {
    Recording.stalled = true;
    const playing = playWord('cat', 'en', '/stalled.webm');
    await vi.advanceTimersByTimeAsync(15000);
    expect(synthesis.speak).toHaveBeenCalledTimes(1);
    expect(synthesis.resume).toHaveBeenCalled();
    (synthesis.speak.mock.calls[0][0] as Utterance).onend?.();
    await playing;
  });

  it('does not truncate a healthy long recording after fifteen seconds', async () => {
    const playing = playWord('cat', 'en', '/long-recording.webm');
    const recording = Recording.instances[0];
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(60000);
    expect(recording.pause).not.toHaveBeenCalled();
    expect(synthesis.speak).not.toHaveBeenCalled();
    recording.onended?.();
    await playing;
  });

  it('rearms the timeout during buffering and clears handlers after fallback', async () => {
    const playing = playWord('cat', 'en', '/buffered.webm');
    const recording = Recording.instances[0];
    await Promise.resolve();
    recording.onwaiting?.();
    await vi.advanceTimersByTimeAsync(15000);
    expect(synthesis.speak).toHaveBeenCalledTimes(1);
    expect(recording.onplaying).toBeNull();
    expect(recording.onwaiting).toBeNull();
    expect(recording.onstalled).toBeNull();
    (synthesis.speak.mock.calls[0][0] as Utterance).onend?.();
    await playing;
  });

  it('does not start delayed speech after cancellation or the next word', async () => {
    synthesis.getVoices.mockReturnValue([]);
    const old = speak('old', 'en');
    stopAudio();
    synthesis.getVoices.mockReturnValue([voice]);
    synthesis.dispatchEvent(new Event('voiceschanged'));
    await old;
    expect(synthesis.speak).not.toHaveBeenCalled();
  });

  it('surfaces a speech error but treats intentional cancellation as completion', async () => {
    const playing = speak('cat', 'en');
    const rejected = expect(playing).rejects.toThrow('اسمع الكلمة');
    await Promise.resolve();
    (synthesis.speak.mock.calls[0][0] as Utterance).onerror?.({ error: 'not-allowed' });
    await rejected;
    const next = speak('dog', 'en');
    await Promise.resolve();
    stopAudio();
    await expect(next).resolves.toBeUndefined();
  });

  it('plays a recording slowly and falls back to speech only once on failure', async () => {
    const playing = playWord('cat', 'en', '/cat.webm', true);
    const recording = Recording.instances[0];
    expect(recording.playbackRate).toBe(0.65);
    recording.onerror?.();
    recording.onerror?.();
    await Promise.resolve();
    expect(synthesis.speak).toHaveBeenCalledTimes(1);
    (synthesis.speak.mock.calls[0][0] as Utterance).onend?.();
    await playing;
  });

  it('pauses a cancelled recording and ignores its old error callback', async () => {
    const playing = playWord('cat', 'en', '/cat.webm');
    const recording = Recording.instances[0];
    const lateError = recording.onerror;
    stopAudio();
    lateError?.();
    await playing;
    expect(recording.pause).toHaveBeenCalled();
    expect(synthesis.speak).not.toHaveBeenCalled();
  });
});
