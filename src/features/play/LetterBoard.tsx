import { useMemo } from 'react';
import type { Word } from '../student/types';
import { answerLetters, makeTiles } from './engine';

export function LetterBoard({ word, style, strict, disabled, used, onLetter, onDelete }: {
  word: Word; style: 'tiles' | 'keyboard'; strict: boolean; disabled: boolean;
  used: number[]; onLetter: (letter: string, index?: number) => void; onDelete: () => void;
}) {
  const tiles = useMemo(() => makeTiles(word.text, word.lang, strict), [word.text, word.lang, strict]);
  const keyboard = useMemo(() => [...new Set([
    ...(word.lang === 'ar' ? 'ضصثقفغعهخحجدشسيبلاتنمكطئءؤرلاىةوزظأإآ' : 'qwertyuiopasdfghjklzxcvbnm'),
    ...answerLetters(word.text, word.lang, strict),
  ])], [word.lang, word.text, strict]);
  const letters = style === 'tiles' ? tiles : keyboard;
  return <div className="letter-board" dir={word.lang === 'ar' ? 'rtl' : 'ltr'} aria-label={style === 'tiles' ? 'حروف الكلمة' : 'لوحة الحروف'}>
    {letters.map((letter, index) => <button key={`${letter}-${index}`} className="kid-button kid-quiet"
      aria-label={letter === ' ' ? 'مسافة' : `حرف ${letter}`}
      disabled={disabled || (style === 'tiles' && used.includes(index))}
      onClick={() => onLetter(letter, style === 'tiles' ? index : undefined)}>{letter === ' ' ? '␣' : letter}</button>)}
    {style === 'keyboard' && <button className="kid-button kid-quiet" disabled={disabled} onClick={() => onLetter(' ')}>مسافة</button>}
    <button className="kid-button kid-quiet" disabled={disabled} onClick={onDelete} aria-label="امسح حرف">⌫</button>
  </div>;
}
