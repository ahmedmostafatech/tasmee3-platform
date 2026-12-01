# Teacher practice controls and live monitoring

## Using the controls

Open **Teacher → Lessons → New lesson / Edit**. Description, hint, emoji, image and recording are optional. Each word still needs its spelling. An image may be an HTTPS URL or an uploaded JPG, PNG or WebP. Voice may be an HTTPS audio URL, an uploaded audio file, or a recording made with the teacher's microphone. Uploads are limited to 5 MB; microphone recordings stop after 60 seconds. The teacher can preview and remove each image or recording before saving.

Lesson controls include:

- All letters, just the shuffled word letters, or selected additional letters. Required answer letters are always included, including repeated letters. Explicit **All letters** uses the full alphabet, even for assignments previously configured as tiles. Older lessons without an explicit letter setting retain their previous input style.
- Pronunciation on/off, slow replay and automatic playback.
- Letter hints on/off and a per-word hint limit (zero means unlimited).
- Optional display of the word's hint/meaning.
- Microphone answers on/off, subject to the platform microphone setting and browser support.
- Between one and five attempts for each word in exam mode.

Settings apply to the lesson and are included when the student's dashboard loads. Reopen/refresh the student's lesson after changing settings. The options are teaching controls; they do not turn a browser into a locked assessment environment.

## Live class view

Open a class and choose **متابعة مباشرة**. Select the assigned lesson to see every student, their current word, completed word count, mistakes, and separate counters for letter hints, listening, slow listening and microphone use. Counters are cumulative within that practice run. Autoplay is not counted as a student-requested replay.

The visible teacher panel refreshes every three seconds. A student session sends changes immediately and a heartbeat every 15 seconds. After 45 seconds without a report it is labeled stale. Leaving and completing are separate states. When disconnected, the panel retains the last successful result and labels it as old; it does not invent live activity. Pending attempt delivery still uses the existing offline queue; monitoring is best effort and does not block practice.

The database derives the student identity from the authenticated session. A teacher can monitor only their classes; an administrator needs the existing active MFA session. Student answer text is not included in monitoring reports. These counters are observational client telemetry; the existing attempt RPC remains responsible for computing answer correctness.

## Word history

Saving a lesson uses the transactional `save_lesson` RPC. Metadata and unchanged words retain their IDs. Removing a word archives it. Changing its spelling or language archives the old version and creates a new ID, preserving the original wording and results of past attempts. Older offline attempts may still be delivered for the archived word under the existing attempt authorization rules.

## Audio behavior and limitations

Teacher recordings take priority over speech synthesis. The player supports normal/slow recording playback, waits for browser voice loading, chooses a voice for the word's language, resumes a suspended speech queue, cancels obsolete audio, and reports playback failures. Failed recordings fall back to speech when a matching voice is available.

Built-in pronunciation depends on the device providing Arabic/English speech voices. Browsers can block automatic audio until the learner taps a playback button. The interface now shows a retry message instead of failing silently. Recording the teacher's own pronunciation avoids dependence on a device speech voice, but cannot override a muted device or browser playback restrictions. A physical-device listening check is still required.

## Deployment

1. Apply migrations through `0008_teacher_practice_controls.sql` to local/staging Supabase and run `supabase test db`.
2. After staging verification, apply the migration to the intended hosted project using the existing migration workflow. If earlier migrations were manually run in SQL Editor, reconcile the remote migration history first; do not blindly replay the initial schema migration.
3. Build and deploy the frontend after the database migration. This update requires no new Edge Function, secret or pepper rotation. The existing `word-media` bucket is updated to 5 MB and includes Safari-compatible MP4 audio.
4. As a teacher, edit a lesson with and without media, record and replay one word, assign the lesson and verify student controls. Open the class monitor while a student uses a hint, replays audio, changes words and finishes. Test loss/recovery of connectivity and ensure a second teacher cannot inspect the class.

No hosted migration or deployment is performed by writing these files.
