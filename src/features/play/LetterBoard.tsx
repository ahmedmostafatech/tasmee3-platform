import { useMemo } from 'react';
import type { Word } from '../student/types';
import { answerLetters, makeTiles, shuffle } from './engine';

export function LetterBoard({ word, style, letterMode, customLetters = '', strict, disabled, used, onLetter, onDelete }: {
  word: Word; style: 'tiles' | 'keyboard'; letterMode?: 'all' | 'word' | 'custom'; customLetters?: string;
  strict: boolean; disabled: boolean; used: number[]; onLetter: (letter: string, index?: number) => void; onDelete: () => void;
}) {
  const tiles = useMemo(() => {
    const answer = answerLetters(word.text, word.lang, strict);
    if (letterMode === 'word') return shuffle(answer);
    if (letterMode === 'custom') {
      const selected = [...new Set(answerLetters(customLetters, word.lang, strict))];
      return shuffle([...answer, ...selected.filter(letter => !answer.includes(letter))]);
    }
    return makeTiles(word.text, word.lang, strict);
  }, [word.text, word.lang, strict, letterMode, customLetters]);
  const keyboard = useMemo(() => [...new Set([
    ...(word.lang === 'ar' ? 'ضصثقفغعهخحجدذشسيبلاتنمكطئءؤرلاىةوزظأإآ' : 'qwertyuiopasdfghjklzxcvbnm'),
    ...answerLetters(word.text, word.lang, strict),
  ])], [word.lang, word.text, strict]);
  const usesTiles = letterMode ? letterMode !== 'all' : style === 'tiles';
  const letters = usesTiles ? tiles : keyboard;
  return <div className="letter-board" dir={word.lang === 'ar' ? 'rtl' : 'ltr'} aria-label={usesTiles ? 'حروف الكلمة' : 'لوحة الحروف'}>
    {letters.map((letter, index) => <button key={`${letter}-${index}`} className="kid-button kid-quiet"
      aria-label={letter === ' ' ? 'مسافة' : `حرف ${letter}`}
      disabled={disabled || (usesTiles && used.includes(index))}
      onClick={() => onLetter(letter, usesTiles ? index : undefined)}>{letter === ' ' ? '␣' : letter}</button>)}
    {!usesTiles && <button className="kid-button kid-quiet" disabled={disabled} onClick={() => onLetter(' ')}>مسافة</button>}
    <button className="kid-button kid-quiet" disabled={disabled} onClick={onDelete} aria-label="امسح حرف">⌫</button>
  </div>;
}
