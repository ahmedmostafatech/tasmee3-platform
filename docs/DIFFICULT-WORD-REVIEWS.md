# Difficult-word reviews and parent reports

Date: December 1, 2026

The product specification in this checkout is `tasmee3-agent-pack/docs/SPEC.md`; there is no root `docs/SPEC.md`.

## Student workflow

- Each assigned lesson with unresolved difficulties shows **إعادة تدريب الكلمات الصعبة** and a word count.
- The lesson completion screen also offers this action when there are difficult words, including mistakes made in the just-completed round.
- `/student/play/:assignmentId?difficult=1` practices only difficult words from that active assignment. A direct visit with no difficulties explains that no review is needed.
- The selected words remain fixed for the round. Saving a successful answer cannot remove the current word or skip subsequent words. Existing lesson mode, help settings, distractors and attempt saving apply.
- A word is difficult when its **latest attempt in that assignment** is incorrect, has at least one mistake, or uses a hint. A subsequent correct attempt with zero mistakes and zero hints clears it. Unattempted words are not difficult. Archived words and inactive assignments are excluded.
- Server selection uses full attempt history, with `(created_at DESC, id DESC)` as its deterministic ordering. RPC reads are paginated to avoid silently truncating the set at the PostgREST row limit.
- Cached dashboards from before this feature fall back to their available attempt history. New answers update the local difficult-word set immediately, including offline work.
- Queued answers carry a local creation timestamp and sync in chronological order. If an attempt fails, later attempts for the same assignment/word remain queued while other words can sync.

## Teacher workflow

1. Open class results and select a student, or open `/teacher/results/:classId/students/:studentId`.
2. Select **إعادة تدريب الكلمات الصعبة**. The server selects the student's current difficulties across active assignments and stores a personal request.
3. The response states the word and assignment counts, or explains that there are no current difficulties. Archived students cannot receive requests.
4. The student sees the teacher review cue next time their dashboard loads (refresh or sign-in). Requests do not change the lesson for classmates.
5. Each new clean answer removes the corresponding requested word; the final one removes the request. Another teacher request refreshes the snapshot without creating duplicate tasks.

Teacher requests deliberately use the full current history, independently of the date filter used to display results. The UI explains this distinction. No immediate polling or message delivery is introduced.

## Parent report

The same student result detail includes a read-only preview and **نسخ تقرير ولي الأمر** / **مشاركة تقرير ولي الأمر** actions.

The Arabic summary includes the student and class names, applied UTC date range, practiced word and attempt counts, correct-answer accuracy, time spent, up to five words needing review based on their latest displayed attempt, and a short home-practice suggestion. Empty periods and truncated result sets are explicitly described.

The report uses only the selected student's results for the applied period. It contains no login codes, internal identifiers, submitted answers or application URLs. Sharing invokes the device share sheet only after the user clicks. Unsupported/failed sharing falls back to clipboard copying; unavailable clipboard access selects the visible report for manual copying. Cancelling the share sheet does not copy or report success.

## Database and deployment

Apply `supabase/migrations/0010_difficult_word_reviews.sql` after the existing migrations and **before deploying this frontend**. New RPCs/table reads are required by the student dashboard. There are no new dependencies, Edge Functions or secrets.

- `student_difficult_words()` reads the authenticated active student's own difficult words.
- `request_difficult_word_review(p_student_id)` requires the active teacher who owns the student's class, returns `{ words, assignments }`, and writes an audit event.
- `difficult_word_reviews` stores one request per student/assignment. RLS permits only that active student or the owning active teacher to read it. Direct client inserts, updates and deletes are forbidden.
- A trigger on accepted attempts removes cleanly completed request words. Existing `submit_attempt` authorization and idempotency remain in force.

The user confirmed that these migrations and the frontend were deployed to hosted Supabase and production. Future verification follows the root `AGENTS.md`: software and browser tests, direct hosted Supabase deployment, and `--use-api` for Edge Functions when needed. Docker and local pgTAP are not part of this project's workflow. The included pgTAP file remains supplemental coverage, not a prerequisite for this workflow. Hosted deployment was user-confirmed; the agent did not independently execute a production acceptance check.

See `docs/reports/DIFFICULT-WORD-REVIEWS.md` for verification results.
