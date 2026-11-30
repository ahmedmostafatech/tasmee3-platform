# DESIGN - one system, two themes

Principle: the child sees almost no text and big friendly targets; the teacher sees clean, calm tools. Same components and tokens, switched by `data-theme="kid"|"staff"` on the root element.

## Tokens
Kid theme: bg #FFF8EE, surface #FFFFFF, ink #2B2A4C, primary coral #FF6B57 (pressed #E5472E), teal #19B5A5, sun #FFC93C, violet #7C5CFF, success #34C77B, gentle-error #FF8FA3 (never harsh red). Radius 24px, thick soft bottom shadow (0 6px 0 rgba(0,0,0,.1)), min tap target 64px, base font 22px, headings 36-56px. Font: Baloo Bhaijaan 2 (@fontsource), Arabic + Latin.
Staff theme (light): bg #F6F7FB, surface #FFFFFF, ink #1F2340, border #E5E7EB, primary indigo #4F46E5, accent teal #0EA5A4, success #16A34A, warning #F59E0B, danger #DC2626. Radius 12px, subtle shadow, base font 16px. Font: Cairo (@fontsource). Dark mode (staff only): bg #0F1226, surface #181B34, ink #E8E9F5.
Check every color pair for WCAG AA (4.5:1 text, 3:1 large text/UI); darken shades that fail.

## Kid screens
- Entry `/`: two huge cards (student / teacher) with mascot (owl SVG).
- Login: step 1 class code (big keypad-style input), step 2 grid of avatar+first name cards, step 3 picture-password pad (3x3 emoji grid, tap 3). Wrong -> mascot shakes head kindly; lockout message is friendly ("استنى شوية وجرّب تاني").
- Home: avatar + streak flame + big lesson cards (emoji, title, star progress). One primary action per card. Optional "راجع كلماتك" card for due words.
- Play: top progress dots; centre: emoji/picture, big audio button; letter boxes; tiles/keyboard at the bottom thumb zone; hint lightbulb. Correct -> pop + confetti + chime; wrong -> soft wiggle, no sound or very gentle. Mute toggle. No timers.
- Done: stars, one sentence of praise, two buttons (again / home).
- Voice: every instruction can be tapped to be read aloud. Icons+emoji over text.

## Staff screens
- Layout: right-side sidebar (RTL) on desktop, bottom tab bar on mobile, max 5 items. Teacher nav: الرئيسية، فصولي، دروسي، النتائج، الإعدادات. Admin nav groups: نظرة عامة، المدرسين، الفصول والطلاب، المحتوى، السجل، الإعدادات، الصحة.
- Teacher home: today's activity, quick actions (new class, add students, new lesson, assign).
- Class page tabs: Students (table + add by paste + print cards), Assignments, Results (heatmap student x word, weakest words, CSV).
- Lesson editor: inline word table, bulk paste `word | hint | emoji`, drag reorder, emoji picker, image/audio upload, live preview of the student view.
- Admin: KPI cards + sparkline charts, searchable tables (TanStack Table), side panels for details, destructive actions behind typed confirmation, every action visible in the audit log.
- Every list has empty, loading (skeleton) and error states with a clear next step.

## Libraries
Radix primitives (shadcn style), lucide-react (staff icons), recharts, @tanstack/react-table, dnd-kit, date-fns (ar locale), sonner (toasts), framer-motion (kid animations, honor reduced motion), canvas-confetti. Sounds: tiny local files + WebAudio, mute persisted.
