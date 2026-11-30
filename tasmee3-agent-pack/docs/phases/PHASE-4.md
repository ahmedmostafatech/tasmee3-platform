# PHASE 4 - Results, analytics and the super-admin dashboard
Goal: teachers understand their class at a glance; the owner can see and manage everything.
Teacher results
1. Class overview (participation, accuracy, time), student detail, student x word heatmap, weakest words, common wrong letters, trends over time. CSV export (formula-injection safe). Printable PDF report via print CSS.
Admin dashboard (/admin)
2. Overview: KPI cards (teachers, classes, students, attempts today/7d, DAU/WAU, lockouts/failed logins), attempts-per-day chart, top active classes. Admin-only RPCs/views.
3. Teachers: invite/resend, approve, suspend, delete, send password reset; see their classes and activity.
4. Classes and students: searchable tables, read-only detail panels, archive/delete, erase one student's data (privacy request) with typed confirmation.
5. Content: template library CRUD + publish/unpublish (the "Family words" lesson ships as the first template), global emoji/word moderation view.
6. Audit log viewer with filters (actor, action, date), CSV export.
7. Settings: feature flags (join open, mic mode, maintenance banner), retention days, support contact text shown to teachers.
8. Health: DB size, row counts, recent function errors (via logs/RPC or Management API if available), link to uptime monitor.
Rules: every admin mutation goes through an Edge Function or SECURITY DEFINER RPC that writes audit_log; destructive actions need typed confirmation; admin requires aal2.
Acceptance
- [ ] Playwright: admin flows + non-admin gets 403/redirect on every /admin API.  - [ ] Audit entries exist for each admin mutation (test).  - [ ] KPI numbers match a SQL cross-check (test).  - [ ] Teacher results match raw attempts on a seeded dataset.  - [ ] Report with screenshots of every admin page.
