import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useStudent } from '../StudentContext';
import { avatarEmoji, mediaUrl } from '../api';
import { practiceStreak, starsFor } from '@/features/play/engine';
import { speak } from '@/features/play/audio';

export function StudentHomePage() {
  const { dashboard, muted } = useStudent();
  const [audioError, setAudioError] = useState('');
  if (!dashboard) return null;
  const { student, assignments, attempts, dueWordIds } = dashboard;
  const review = assignments.find(assignment => assignment.lesson.words.some(word => dueWordIds.includes(word.id)));
  return <main>
    <section className="student-welcome">
      <span className="student-mascot" aria-hidden="true">{avatarEmoji[student.avatar] ?? '🦉'}</span>
      <h1>أهلًا يا {student.display_name.split(/\s+/)[0]}!</h1>
      <p>🔥 {practiceStreak(attempts)} يوم تدريب</p>
      <button className="kid-button kid-quiet" disabled={muted} onClick={() => {
        setAudioError('');
        void speak('اختار درس ويلا نلعب').catch(error => setAudioError(error instanceof Error ? error.message : 'تعذر تشغيل الصوت.'));
      }}>🔊 اختار درس ويلا نلعب</button>
      {audioError && <p role="status" className="gentle-message">{audioError}</p>}
    </section>
    {review && <Link className="kid-card review-card" to={`/student/play/${review.id}?review=1`}>
      <span aria-hidden="true">🌱</span><h2>راجع كلماتك</h2><p>نفتكر اللي اتعلّمناه سوا</p>
    </Link>}
    <section className="lesson-grid" aria-label="دروسي">
      {assignments.map(assignment => {
        const latest = assignment.lesson.words.map(word => attempts.find(attempt => attempt.assignment_id === assignment.id && attempt.word_id === word.id));
        const stars = latest.length && latest.every(Boolean) ? starsFor(latest.filter(item => item !== undefined)) : 0;
        return <Link key={assignment.id} to={`/student/play/${assignment.id}`} className="kid-card lesson-card">
          {mediaUrl(assignment.lesson.words[0]?.image_path)
            ? <img src={mediaUrl(assignment.lesson.words[0]?.image_path)} alt="صورة الدرس" className="mx-auto h-20 w-20 rounded-xl object-contain" referrerPolicy="no-referrer" />
            : <span className="lesson-emoji" aria-hidden="true">{assignment.lesson.words[0]?.emoji || '📚'}</span>}
          <h2>{assignment.lesson.title}</h2><p>{assignment.lesson.words.length} كلمة</p>
          <p aria-label={`${stars} نجوم من 3`}>{'⭐'.repeat(stars)}{'☆'.repeat(3 - stars)}</p>
          <span className="kid-button">يلا نلعب</span>
        </Link>;
      })}
    </section>
    {!assignments.length && <div className="kid-card"><span aria-hidden="true">🦉</span><h2>دروسك لسه بتتجهّز</h2><p>اسأل المعلّم عن أول درس ليك</p></div>}
  </main>;
}
