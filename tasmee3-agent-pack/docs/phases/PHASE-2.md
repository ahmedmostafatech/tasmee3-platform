# PHASE 2 - Teacher app
Goal: a teacher can run a class end to end without help.
Tasks
1. Teacher shell (sidebar/bottom tabs), home dashboard (quick actions, empty states).
2. Classes: create/rename/archive, code display + regenerate, join toggle, roster visibility toggle, strict-Arabic toggle.
3. Roster: paste names or upload CSV -> `teacher-roster-create` -> one-time secrets screen -> printable login cards (A4 grid with name, avatar, class code, picture password; print CSS). Reset secret, archive student.
4. Lessons: library, editor with inline word table, bulk paste `word | hint | emoji`, language auto-detect (Arabic letters -> ar), drag reorder, emoji picker, image upload (client resize <= 1 MB, bucket `word-media` + storage policies + tests), audio upload/record (MediaRecorder, <= 500 KB), live student-view preview.
5. Templates: read published admin templates, "copy to my lessons".
6. Assignments: assign lesson to class (mode, input_style, due date), activate/deactivate, list with progress counts.
7. i18n strings, loading/error/empty states everywhere, responsive down to 360 px.
Acceptance
- [ ] Playwright: create class -> add 5 students -> create lesson (AR + EN words) -> assign.  - [ ] Teacher B cannot see Teacher A data (UI + API test).  - [ ] Storage policies tested (cannot write to another folder, rejects SVG/oversize).  - [ ] Printed cards render correctly (screenshot).  - [ ] Report.
