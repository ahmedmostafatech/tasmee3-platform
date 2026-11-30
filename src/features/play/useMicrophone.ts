import { useEffect, useRef, useState } from 'react';

interface Recognition {
  lang: string;
  interimResults: boolean;
  processLocally?: boolean;
  onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}
type RecognitionConstructor = new () => Recognition;

export function useMicrophone(lang: 'ar' | 'en', onAnswer: (text: string) => void, enabled = true) {
  const [listening, setListening] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const callback = useRef(onAnswer);
  callback.current = onAnswer;
  const browser = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  // Never send a child's microphone recording to a remote recognition service.
  const supported = enabled && !!Constructor && 'processLocally' in Constructor.prototype;
  const stop = () => {
    const active = recognition.current;
    if (active) { active.onresult = null; active.abort(); }
    recognition.current = null;
    setListening(false);
  };
  useEffect(() => {
    if (!enabled) {
      const active = recognition.current;
      if (active) { active.onresult = null; active.abort(); }
      recognition.current = null;
      setListening(false);
    }
  }, [enabled]);
  useEffect(() => {
    const stopWhenHidden = () => {
      if (document.hidden) {
        const active = recognition.current;
        if (active) { active.onresult = null; active.abort(); }
        recognition.current = null;
        setListening(false);
      }
    };
    document.addEventListener('visibilitychange', stopWhenHidden);
    return () => {
      document.removeEventListener('visibilitychange', stopWhenHidden);
      const active = recognition.current;
      if (active) { active.onresult = null; active.onerror = null; active.onend = null; active.abort(); }
    };
  }, []);
  const start = () => {
    if (!Constructor || !supported || listening) return;
    const active = new Constructor();
    active.lang = lang === 'ar' ? 'ar-EG' : 'en-US';
    active.processLocally = true;
    active.interimResults = false;
    active.onresult = event => { callback.current(event.results[0][0].transcript); };
    active.onerror = () => { setUnavailable(true); setListening(false); };
    active.onend = () => { setListening(false); recognition.current = null; };
    recognition.current = active;
    try { active.start(); setListening(true); } catch { setUnavailable(true); }
  };
  return { supported: supported && !unavailable, listening, start, stop };
}
