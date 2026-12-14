# Sala Quiz Live

Anonymous live A/B/C/D quiz for the weekly Kingdom Hall maintenance exercises: the admin runs the
quiz, a TV shows questions and group results, and everyone answers from their phone by scanning a QR code.

- **Frontend:** React 19 + Vite + Tailwind, published on **GitHub Pages**.
- **Backend:** **Supabase** (free plan): Postgres with row-level security, Auth, Storage and Realtime.
  There is no application server: every rule lives in the database (`supabase/migrations`).

## Pages

| Path | Who | What |
|---|---|---|
| `/` | everyone | home with links |
| `/partecipa` | phones (QR target) | anonymous A/B/C/D answers, text-size picker |
| `/schermo` | TV/projector | question, countdown, live answer count, results, final summary |
| `/qr` | admin | printable QR code |
| `/admin` | admins | live control, quiz editor, QR, title & images, administrators |
| `/sign-in`, `/sign-up` | admins | email + password login |

## How it works

- **Server-owned clock.** The database's `now()` decides when answers close; a question whose timer
  has run out is closed by the next `live_state()` call (the TV, admin and phones all make one at that moment).
- **Correct answers stay hidden** until the question closes: phones and the TV only read the state
  through `live_state()`, never the tables.
- **Anonymous phones.** Each phone gets a Supabase anonymous sign-in: an id that only lives on that
  device and lets the database accept one answer per phone per question (max 150 per question).
- **Realtime.** Every state change bumps the public `live_signal` row; clients subscribed to it
  re-read the state at once. Phones also refresh every 10 s as a safety net; TV and admin every 2 s
  (they show the live answer count).
- **Admins.** The e-mail(s) in `app_config.owner_emails` become admin on first verified sign-in and
  can never be demoted; they promote other accounts from the "Amministratori" tab.

## Run locally

Requires Docker and Node 22.

```bash
npx supabase start                    # local Postgres/Auth/Storage/Realtime, applies migrations
npx supabase status                   # prints API URL and anon key
cp frontend/.env.example frontend/.env.local   # paste the anon key
docker exec -i supabase_db_sala-quiz-live psql -U postgres \
  -c "update public.app_config set owner_emails = array['you@example.com']"
cd frontend && yarn install && yarn dev   # http://localhost:3000, then sign up at /sign-up
```

Tests (database rules through the real API, against the local stack):

```bash
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=<anon key> \
  node --test --test-force-exit tests/supabase/rules.test.mjs
```

A database change is a new file in `supabase/migrations/`; `npx supabase db reset` re-applies them locally.

## Deploy

GitHub Actions (`.github/workflows/`):

- `deploy.yml`: on push to `main`, pushes new migrations to Supabase, builds the frontend and publishes it on Pages.
- `test.yml`: on pull requests, runs the rule tests against a fresh local Supabase, plus typecheck and build.
- `keepalive.yml`: every 3 days, keeps the free Supabase project from pausing.

Repository settings: variables `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_PROJECT_REF`,
`SUPABASE_POOLER_HOST`; secret `SUPABASE_DB_PASSWORD`. Pages source: "GitHub Actions".

Admins: owner emails live only in the database (`update public.app_config set owner_emails = ...`
in the Supabase SQL editor), never in this public repo. An owner email becomes admin on sign-in;
the owner can promote other signed-up users from the "Utenti" tab.

## Free-plan limits to keep in mind

- 5 GB/month of file downloads: prefer photos, keep videos short (each phone downloads them).
- 500 MB database, 1 GB files, 200 simultaneous realtime connections.
- Supabase pauses a project after 7 days idle (the keep-alive workflow prevents it, as long as
  GitHub keeps scheduled workflows enabled: it turns them off after 60 days without commits).
