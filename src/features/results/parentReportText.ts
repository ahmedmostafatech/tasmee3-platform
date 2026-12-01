import { calculateTotals, formatDuration } from './analytics';
import type { ResultAttempt, ResultStudent, ResultWord } from './types';

export interface ParentReportInput {
  student: Pick<ResultStudent, 'id' | 'display_name'>;
  className: string;
  words: ResultWord[];
  attempts: ResultAttempt[];
  range: { from: string; to: string };
  truncated?: boolean;
}

const singleLine = (text: string) => text.replace(/\s+/g, ' ').trim();

export function createParentReport({ student, className, words, attempts, range, truncated = false }: ParentReportInput): string {
  const start = Date.parse(`${range.from}T00:00:00Z`);
  const end = Date.parse(`${range.to}T00:00:00Z`) + 86_400_000;
  const rows = attempts.filter(attempt => attempt.student_id === student.id
    && Date.parse(attempt.created_at) >= start && Date.parse(attempt.created_at) < end);
  const lines = [
    'تقرير تسميع لولي الأمر',
    `الطالب: ${singleLine(student.display_name)}`,
    `الفصل: ${singleLine(className)}`,
    `الفترة: من ${range.from} إلى ${range.to} (UTC)`,
  ];
  if (truncated) lines.push('تنبيه: التقرير مبني على المحاولات المعروضة فقط، وقد لا يشمل كل نشاط الطالب خلال الفترة.');
  if (!rows.length) {
    lines.push(truncated ? 'لا توجد محاولات لهذا الطالب ضمن البيانات المعروضة. جرّبي تقليل الفترة لعرض تفاصيله كاملة.'
      : 'لا توجد محاولات مسجلة للطالب خلال هذه الفترة.');
    return lines.join('\n');
  }

  const totals = calculateTotals(rows);
  const latest = new Map<string, ResultAttempt>();
  for (const attempt of rows) {
    const previous = latest.get(attempt.word_id);
    if (!previous || Date.parse(attempt.created_at) > Date.parse(previous.created_at)
      || (Date.parse(attempt.created_at) === Date.parse(previous.created_at)
        && String(attempt.id).localeCompare(String(previous.id), undefined, { numeric: true }) > 0)) {
      latest.set(attempt.word_id, attempt);
    }
  }
  const wordMap = new Map(words.map(word => [word.id, word.text]));
  const difficult = [...latest.values()].filter(attempt => !attempt.correct || attempt.mistakes > 0 || attempt.hints > 0)
    .sort((a, b) => Number(a.correct) - Number(b.correct) || b.mistakes - a.mistakes || b.hints - a.hints);
  const difficultNames = [...new Set(difficult.map(attempt => wordMap.get(attempt.word_id))
    .filter((word): word is string => Boolean(word)).map(singleLine))];
  lines.push(`التدريب: ${latest.size} كلمة، ${totals.attempts} محاولة.`);
  lines.push(`الإجابات الصحيحة: ${totals.correct} من ${totals.attempts} (الدقة: ${totals.accuracy}%).`);
  lines.push(`وقت التدريب: ${formatDuration(totals.totalMs)}.`);
  if (difficult.length) {
    lines.push(difficultNames.length
      ? `كلمات تحتاج مراجعة حسب آخر محاولة: ${difficultNames.slice(0, 5).join('، ')}${difficultNames.length > 5 ? ` (+${difficultNames.length - 5} كلمات أخرى)` : ''}.`
      : `تحتاج ${difficult.length} كلمة إلى مراجعة حسب آخر محاولة؛ تفاصيل الكلمات غير متاحة.`);
    lines.push('اقتراح للمنزل: 5 دقائق للاستماع لهذه الكلمات وكتابتها بهدوء مع التشجيع.');
  } else {
    lines.push('أحسنت! آخر محاولة لكل كلمة كانت صحيحة دون أخطاء أو تلميحات.');
    lines.push('اقتراح للمنزل: استمروا في تدريب قصير ومنتظم مع التشجيع.');
  }
  return lines.join('\n');
}
