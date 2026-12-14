# Programma di manutenzione delle sale del regno (site title editable)
Anonymous live A/B/C/D quiz for weekly Kingdom Hall maintenance exercises.

## Pages
- `/` home (links), `/partecipa` participant (permanent QR target, only A/B/C/D buttons), `/schermo` TV/projector,
  `/qr` printable QR, `/admin` (Clerk-protected), `/sign-in`, `/sign-up`.

## Auth & roles
- Emergent-managed Clerk (email+password or Google). Roles in `users` collection: `admin` | `member`.
- The initial admin email (configured in backend) becomes admin on first sign-in; other users start as `member`
  and an admin promotes them in the "Amministratori" tab. At least one admin always remains.
- Participants are anonymous: random device_id in localStorage, no personal data.

## Data (Mongo)
- quizzes {id, title, questions[{id,text,options[4],correct,media?}]} — hard delete only via admin button + confirm dialog.
- sessions {id, quiz snapshot, index, status: question|open|results|finished|ended, timer_ends_at, results{}}
- answers {session_id, index, device_id, choice} unique (session_id,index,device_id)
- media (Emergent Object Storage, soft delete), settings {logo_media_id, banner_media_id, site_title (admin-editable, default "Programma di manutenzione delle sale del regno")}, meta (one-time seed flag)

## Live flow (server authoritative)
start(quiz) → question → timer (30s, server timer_ends_at) → open → close/expiry → results (aggregate %) →
next … → finish (group summary) → end (idle). Answers rejected when not open, expired, or duplicate (409).
Correct answer is hidden (null) in public state until results. Clients poll /api/live/state.

## Update — tempo per domanda, duplica quiz, miniatura nei risultati
- Question.duration (int seconds, 10–180, default 30; TS `QuestionIn.duration`). Admin picks 30/45/60/90/120 in QuestionDialog (testids `question-duration-<n>`); card badge `question-duration-badge-<i>`. Live timer uses the current question's duration (`_duration(s)` in routers/live.py; old questions without the field = 30). `LiveState.duration` reflects the current question.
- POST /api/quizzes/{id}/duplicate (admin) → new quiz "<title> (copia)" with fresh question ids, same texts/answers/media/durations. Button `quiz-duplicate-button`, selects the copy.
- /schermo results view shows a small media preview (`screen-results-media-thumb`) next to the question when it has an image/video.

## Update — security fixes (audit SEC-001, SEC-003, SEC-004)
- Participants get a server-signed anonymous id: POST /api/live/device -> {device_id: "<hex>.<hmac>"} (secret in db.meta `participant_secret`). Frontend `useDeviceId()` in lib/live.ts stores it in localStorage `sala-device-token`; unsigned old ids are replaced; a 403 on answer resets it.
- POST /api/live/answer: 403 if id not signed; 429 if one network (IP = 3rd-from-right X-Forwarded-For) exceeds 40 answers/5s or 150 answers per question; device issuance limited to 150 per IP per 10 min (lib/participants.py, in-memory).
- GET /api/media/{id}/file returns 404 for soft-deleted media; cache 10 min.
- Owner = ADMIN_EMAIL: cannot be demoted (PATCH /api/users/{id}/role -> 403). UserRow.is_owner; role select disabled + badge `user-owner-badge-<id>`.
- Not applied by owner's choice: CORS allowlist (SEC-002), .gitignore for .env (SEC-005).

## Update — question & answers on phones
- /partecipa now shows the question text (`participant-question-text`), its image/video (`participant-question-media`, max 28dvh) and the 4 answers as full-width rows with letter + text (`btn-option-x`, `participant-option-text-x`). Buttons stay locked until the timer opens.
- After a question closes, phones show `participant-results`: question, correct answer (`participant-correct-answer`), group % correct (`participant-group-correct-pct`), and — only from local memory, never sent — "La tua risposta" (`participant-my-pick`). Fallback wait message testid `participant-results-wait`.

## Update — text size on phones
- /partecipa has a "Dimensione testo" picker (testids `text-size-normal|large|xlarge`, aria-pressed) under the header. Choice saved in localStorage `sala-text-size`; applied as CSS zoom 1 / 1.2 / 1.4 on the quiz area (`participant-main`), so question, image, answers and results grow together. When enlarged, the answer's shape icon is hidden and the letter badge is smaller to keep lines wide.

## Update — moved to GitHub Pages + Supabase (Dec 2026)
- No FastAPI/Mongo/Clerk/Emergent storage any more. Frontend on GitHub Pages (base `/sala-quiz-live/`, `404.html` = SPA fallback); data, rules, auth, files and realtime on Supabase. Schema and all logic: `supabase/migrations/`.
- Former routes are Postgres functions (`live_state`, `submit_answer`, `live_start|timer|close|next|finish|end`, `add|update|delete|move_question`, `duplicate_quiz`, `list_users`, `set_role`, `my_profile`); quizzes/media/settings are tables with RLS (admin-only writes, settings public read). Frontend wrappers in `frontend/src/lib/api.ts`; errors carry the old HTTP status in the Postgres `hint`.
- Server clock unchanged: expired questions close on the next `live_state()` read; clients refetch exactly when their countdown ends.
- Phones: Supabase anonymous sign-in replaces the HMAC device id and in-memory IP limiter (one answer per device per question, max 150 per question; anonymous sign-ins per IP set in Supabase auth rate limits).
- Live sync: Realtime on the public `live_signal` row (version only) + refetch fallback (phones 10 s, TV/admin 2 s) instead of 1 s polling.
- Admin auth: Supabase email + password (`/sign-in`, `/sign-up`). Owner = `app_config.owner_emails` (set per environment, not in git): admin on first verified sign-in, cannot be demoted.
- Media: public Storage bucket `media`, object name = media id; delete removes the object (URL stops working) and soft-deletes the row.
