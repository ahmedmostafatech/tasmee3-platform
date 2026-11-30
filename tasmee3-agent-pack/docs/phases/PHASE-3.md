# PHASE 3 - Student app and play engine
Goal: a 6-year-old can log in and practice alone. This is the most important UX in the product.
Tasks
1. Edge Function `student-auth` (login + roster picker data), lockout, per-IP rate limit, tests. Student login UI per docs/DESIGN.md (class code -> avatar/name grid -> picture password).
2. Student home: avatar, streak, big lesson cards with stars, "review due words" card (from mastery).
3. Play engine per docs/SPEC.md section 9: tiles + keyboard components (AR/EN), guided/exam/pick modes, hint, audio (teacher recording > TTS), slow audio, optional mic mode via Web Speech API with graceful fallback, mute toggle.
4. `submit_attempt` integration, IndexedDB offline queue with retry, optimistic progress.
5. Rewards: stars, streak, confetti/chime (reduced-motion + mute aware), friendly mascot messages (Egyptian Arabic, short).
6. Safety/UX: idle sign-out 30 min, no external links, no free text inputs except typing the answer, big touch targets, works in portrait and landscape, tested on a real mid-range Android phone and an iPad.
7. Performance: initial JS <= 250 KB gzip, play route lazy-loaded, LCP < 2.5 s (Lighthouse mobile).
Acceptance
- [ ] Playwright: full student journey (login -> play -> results saved).  - [ ] Lockout after 5 wrong secrets works; error messages are generic.  - [ ] A student token cannot call teacher/admin endpoints (tests).  - [ ] Arabic normalization unit tests (أ/ا, ة/ه, ى/ي, tashkeel).  - [ ] Offline attempt is queued and synced after reconnect (test).  - [ ] Real-device screenshots in the report.
