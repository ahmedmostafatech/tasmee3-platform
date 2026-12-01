import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from '@/components/ui';
import type { StudentLoginCard } from '../rosterApi';
import './student-login-cards.css';

export function useStudentCardsPrinter(classId: string | undefined, className: string, classCode: string) {
  const [cards, setCards] = useState<StudentLoginCard[]>([]);
  const link = new URL('/student/login', window.location.origin);
  link.searchParams.set('classCode', classCode);

  useEffect(() => {
    setCards([]);
    const clear = () => {
      document.body.classList.remove('printing-student-cards');
      setCards([]);
    };
    window.addEventListener('afterprint', clear);
    return () => {
      window.removeEventListener('afterprint', clear);
      document.body.classList.remove('printing-student-cards');
    };
  }, [classId]);

  useEffect(() => {
    if (!cards.length) return;
    document.body.classList.add('printing-student-cards');
    try { window.print(); }
    catch {
      document.body.classList.remove('printing-student-cards');
      setCards([]);
      toast.error('تعذّر فتح الطباعة. جرّبي الطباعة من قائمة المتصفح.');
    }
  }, [cards]);

  const printCards = (students: StudentLoginCard[]) => {
    if (students.length) setCards(students.map(student => ({ ...student })));
  };

  const printPortal = cards.length ? createPortal(
    <section className="student-login-print" dir="rtl" aria-label="بطاقات دخول الطلاب للطباعة">
      <h1>بطاقات دخول الطلاب — {className}</h1>
      <p className="student-login-print-intro">قصّي البطاقات ووزّعي كل بطاقة على صاحبها.</p>
      <div className="student-login-print-grid">{cards.map(student => <article className="student-login-print-card" key={student.id}>
        <h2>{student.name}</h2>
        <p>الفصل: {className}</p>
        <p>كود الفصل: <b dir="ltr">{classCode}</b></p>
        <p>كود دخول الطالب</p>
        <strong dir="ltr" className="student-login-print-pin">{student.loginPin}</strong>
        <p className="student-login-print-link" dir="ltr">{link.toString()}</p>
        <p className="student-login-print-instructions">افتح رابط الفصل، اختار اسمك، واكتب كود الدخول.</p>
      </article>)}</div>
    </section>, document.body,
  ) : null;
  return { printCards, printPortal };
}
