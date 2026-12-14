-- sala-quiz-live: schema, access rules and live-quiz logic.
-- Ported from the FastAPI backend (backend/routers/*.py). The database owns the clock (now())
-- and every rule: phones and the TV screen only ever call the SECURITY DEFINER functions below.

-- ---------------------------------------------------------------------------
-- Config, profiles and roles
-- ---------------------------------------------------------------------------

-- Main administrator e-mail(s). Set per environment (not committed):
--   update public.app_config set owner_emails = array['you@example.com'];
create table public.app_config (
  id int primary key default 1 check (id = 1),
  owner_emails text[] not null default '{}'
);
insert into public.app_config default values;
alter table public.app_config enable row level security;  -- no policies: functions only

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.is_owner_email(p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(lower(p_email) = any (select lower(unnest(owner_emails)) from public.app_config), false);
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and role = 'admin');
$$;

-- Every real (non-anonymous) account gets a profile; an owner e-mail becomes admin once verified.
create or replace function public.sync_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  insert into public.profiles (user_id, email) values (new.id, coalesce(new.email, ''))
  on conflict (user_id) do update set email = excluded.email;
  if new.email_confirmed_at is not null and public.is_owner_email(new.email) then
    update public.profiles set role = 'admin' where user_id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_changed
  after insert or update of email, email_confirmed_at, is_anonymous on auth.users
  for each row execute function public.sync_profile();

-- Changing owner_emails promotes matching verified accounts right away.
create or replace function public.sync_owners()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles p set role = 'admin'
  from auth.users u
  where u.id = p.user_id and u.email_confirmed_at is not null and public.is_owner_email(u.email);
  return null;
end $$;

create trigger on_owner_emails_changed
  after insert or update on public.app_config
  for each statement execute function public.sync_owners();

create or replace function public.require_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Accesso riservato agli amministratori' using hint = '403';
  end if;
end $$;

create or replace function public.my_profile()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id', auth.uid(), 'email', coalesce(p.email, ''), 'role', coalesce(p.role, 'member'))
  from (select 1) x left join public.profiles p on p.user_id = auth.uid();
$$;

create or replace function public.list_users()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'roles', jsonb_build_array('admin', 'member'),
    'users', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', user_id, 'email', email, 'role', role,
                                          'is_owner', public.is_owner_email(email)) order by created_at)
      from public.profiles), '[]'::jsonb));
end $$;

create or replace function public.set_role(p_user uuid, p_role text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t public.profiles;
begin
  perform public.require_admin();
  if p_role not in ('admin', 'member') then
    raise exception 'Non consentito' using hint = '403';
  end if;
  select * into t from public.profiles where user_id = p_user for update;
  if not found then
    raise exception 'Utente non trovato' using hint = '404';
  end if;
  if p_role <> 'admin' and public.is_owner_email(t.email) then
    raise exception 'L''amministratore principale non può essere rimosso' using hint = '403';
  end if;
  if t.role = 'admin' and p_role <> 'admin'
     and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'Deve restare almeno un amministratore' using hint = '409';
  end if;
  update public.profiles set role = p_role where user_id = p_user;
  return jsonb_build_object('user_id', t.user_id, 'email', t.email, 'role', p_role,
                            'is_owner', public.is_owner_email(t.email));
end $$;

-- ---------------------------------------------------------------------------
-- Quizzes (questions kept as a JSON array, as in the original Mongo documents)
-- ---------------------------------------------------------------------------

create or replace function public.question_valid(q jsonb)
returns boolean language sql immutable as $$
  select jsonb_typeof(q) = 'object'
    and jsonb_typeof(q -> 'id') = 'string'
    and jsonb_typeof(q -> 'text') = 'string'
    and char_length(btrim(q ->> 'text')) between 1 and 600
    and jsonb_typeof(q -> 'options') = 'array'
    and jsonb_array_length(q -> 'options') = 4
    and (select bool_and(jsonb_typeof(o) = 'string' and char_length(o #>> '{}') <= 300)
         from jsonb_array_elements(q -> 'options') o)
    and q ->> 'correct' in ('A', 'B', 'C', 'D')
    and (q -> 'duration' is null or (jsonb_typeof(q -> 'duration') = 'number'
         and (q ->> 'duration')::numeric between 10 and 180))
    and (q -> 'media' is null or jsonb_typeof(q -> 'media') = 'null'
         or (jsonb_typeof(q -> 'media' -> 'id') = 'string' and q -> 'media' ->> 'kind' in ('image', 'video')));
$$;

create or replace function public.questions_valid(qs jsonb)
returns boolean language sql immutable as $$
  select jsonb_typeof(qs) = 'array' and jsonb_array_length(qs) <= 50
    and coalesce((select bool_and(public.question_valid(q)) from jsonb_array_elements(qs) q), true);
$$;

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  questions jsonb not null default '[]'::jsonb check (public.questions_valid(questions)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quizzes_updated_desc on public.quizzes (updated_at desc);
alter table public.quizzes enable row level security;
create policy quizzes_admin_all on public.quizzes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.title := btrim(new.title);
  return new;
end $$;
create trigger quizzes_touch before insert or update on public.quizzes
  for each row execute function public.touch_updated_at();

-- Normalise an incoming question: fresh or kept id, trimmed text, default duration.
create or replace function public.clean_question(q jsonb, p_id text)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', p_id,
    'text', btrim(q ->> 'text'),
    'options', q -> 'options',
    'correct', q ->> 'correct',
    'media', case when jsonb_typeof(q -> 'media') = 'object'
                  then jsonb_build_object('id', q -> 'media' ->> 'id', 'kind', q -> 'media' ->> 'kind') end,
    'duration', coalesce((q ->> 'duration')::int, 30));
$$;

create or replace function public.get_quiz_or_404(p_quiz uuid)
returns public.quizzes language plpgsql security definer set search_path = '' as $$
declare
  r public.quizzes;
begin
  select * into r from public.quizzes where id = p_quiz for update;
  if not found then
    raise exception 'Quiz non trovato' using hint = '404';
  end if;
  return r;
end $$;

create or replace function public.add_question(p_quiz uuid, p_question jsonb)
returns public.quizzes language plpgsql security definer set search_path = '' as $$
declare
  r public.quizzes;
begin
  perform public.require_admin();
  r := public.get_quiz_or_404(p_quiz);
  if jsonb_array_length(r.questions) >= 50 then
    raise exception 'Massimo 50 domande per quiz' using hint = '400';
  end if;
  update public.quizzes
    set questions = questions || jsonb_build_array(public.clean_question(p_question, gen_random_uuid()::text))
    where id = p_quiz returning * into r;
  return r;
end $$;

create or replace function public.update_question(p_quiz uuid, p_question_id text, p_question jsonb)
returns public.quizzes language plpgsql security definer set search_path = '' as $$
declare
  r public.quizzes;
begin
  perform public.require_admin();
  r := public.get_quiz_or_404(p_quiz);
  if not exists (select 1 from jsonb_array_elements(r.questions) q where q ->> 'id' = p_question_id) then
    raise exception 'Domanda non trovata' using hint = '404';
  end if;
  update public.quizzes set questions = (
      select jsonb_agg(case when q ->> 'id' = p_question_id
                            then public.clean_question(p_question, p_question_id) else q end order by n)
      from jsonb_array_elements(r.questions) with ordinality as t(q, n))
    where id = p_quiz returning * into r;
  return r;
end $$;

create or replace function public.delete_question(p_quiz uuid, p_question_id text)
returns public.quizzes language plpgsql security definer set search_path = '' as $$
declare
  r public.quizzes;
begin
  perform public.require_admin();
  r := public.get_quiz_or_404(p_quiz);
  update public.quizzes set questions = coalesce((
      select jsonb_agg(q order by n) from jsonb_array_elements(r.questions) with ordinality as t(q, n)
      where q ->> 'id' <> p_question_id), '[]'::jsonb)
    where id = p_quiz returning * into r;
  return r;
end $$;

create or replace function public.move_question(p_quiz uuid, p_question_id text, p_direction int)
returns public.quizzes language plpgsql security definer set search_path = '' as $$
declare
  r public.quizzes;
  i int;
  j int;
  qs jsonb;
begin
  perform public.require_admin();
  r := public.get_quiz_or_404(p_quiz);
  select n - 1 into i from jsonb_array_elements(r.questions) with ordinality as t(q, n)
    where q ->> 'id' = p_question_id;
  if i is null then
    raise exception 'Domanda non trovata' using hint = '404';
  end if;
  j := i + case when p_direction > 0 then 1 else -1 end;
  if j >= 0 and j < jsonb_array_length(r.questions) then
    qs := jsonb_set(jsonb_set(r.questions, array[i::text], r.questions -> j), array[j::text], r.questions -> i);
    update public.quizzes set questions = qs where id = p_quiz returning * into r;
  end if;
  return r;
end $$;

create or replace function public.duplicate_quiz(p_quiz uuid)
returns public.quizzes language plpgsql security definer set search_path = '' as $$
declare
  src public.quizzes;
  r public.quizzes;
begin
  perform public.require_admin();
  src := public.get_quiz_or_404(p_quiz);
  insert into public.quizzes (title, questions)
  values (left(src.title || ' (copia)', 120),
          coalesce((select jsonb_agg(public.clean_question(q, gen_random_uuid()::text) order by n)
                    from jsonb_array_elements(src.questions) with ordinality as t(q, n)), '[]'::jsonb))
  returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------------------
-- Media (files live in the public "media" storage bucket, object name = media id)
-- ---------------------------------------------------------------------------

create table public.media (
  id uuid primary key,
  kind text not null check (kind in ('image', 'video')),
  content_type text not null check (content_type in
    ('image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime')),
  original_filename text not null default '',
  size bigint not null check (size > 0 and size <= case when kind = 'video' then 41943040 else 10485760 end),
  owner_id uuid default auth.uid(),
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  check ((kind = 'video') = (content_type like 'video/%'))
);
create index media_active_created on public.media (is_deleted, created_at desc);
alter table public.media enable row level security;
create policy media_admin_all on public.media for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 41943040,
        array['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']);

create policy media_objects_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());
create policy media_objects_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_admin());
create policy media_objects_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());
create policy media_objects_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_admin());

-- ---------------------------------------------------------------------------
-- Site settings (public read, admin write)
-- ---------------------------------------------------------------------------

create table public.settings (
  id int primary key default 1 check (id = 1),
  logo_media_id uuid,
  banner_media_id uuid,
  site_title text not null default 'Programma di manutenzione delle sale del regno'
    check (char_length(btrim(site_title)) between 1 and 80)
);
insert into public.settings default values;
alter table public.settings enable row level security;
create policy settings_public_read on public.settings for select to anon, authenticated using (true);
create policy settings_admin_update on public.settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.check_settings_media()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.logo_media_id is not null and not exists (select 1 from public.media
        where id = new.logo_media_id and not is_deleted and kind = 'image'))
     or (new.banner_media_id is not null and not exists (select 1 from public.media
        where id = new.banner_media_id and not is_deleted and kind = 'image')) then
    raise exception 'Immagine non valida' using hint = '400';
  end if;
  new.site_title := btrim(new.site_title);
  return new;
end $$;
create trigger settings_check before update on public.settings
  for each row execute function public.check_settings_media();

-- ---------------------------------------------------------------------------
-- Live sessions
-- ---------------------------------------------------------------------------

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid,
  quiz_title text not null,
  questions jsonb not null,  -- snapshot, including correct answers: never readable by phones
  status text not null check (status in ('question', 'open', 'results', 'finished', 'ended')),
  idx int not null default 0,
  timer_ends_at timestamptz,
  results jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create index sessions_status_started on public.sessions (status, started_at desc);
alter table public.sessions enable row level security;  -- no policies: functions only

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  idx int not null,
  device_id uuid not null,
  choice text not null check (choice in ('A', 'B', 'C', 'D')),
  created_at timestamptz not null default now(),
  constraint one_answer_per_device unique (session_id, idx, device_id)
);
create index answers_session_idx on public.answers (session_id, idx);
alter table public.answers enable row level security;  -- no policies: functions only

-- One public row that changes on every state change. Clients subscribe to it (Realtime)
-- and then fetch live_state(). It carries no quiz data.
create table public.live_signal (
  id int primary key default 1 check (id = 1),
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.live_signal default values;
alter table public.live_signal enable row level security;
create policy live_signal_public_read on public.live_signal for select to anon, authenticated using (true);
alter publication supabase_realtime add table public.live_signal;

create or replace function public._bump()
returns void language sql security definer set search_path = '' as $$
  update public.live_signal set version = version + 1, updated_at = now() where id = 1;
$$;

create or replace function public._current()
returns public.sessions language sql stable security definer set search_path = '' as $$
  select * from public.sessions where status <> 'ended' order by started_at desc limit 1;
$$;

create or replace function public._duration(s public.sessions)
returns int language sql immutable as $$
  select coalesce((s.questions -> s.idx ->> 'duration')::int, 30);
$$;

create or replace function public._compute_result(s public.sessions, p_idx int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c jsonb;
  total int;
  correct text := s.questions -> p_idx ->> 'correct';
  cc int;
  cpct numeric;
begin
  select jsonb_build_object(
           'A', count(*) filter (where choice = 'A'), 'B', count(*) filter (where choice = 'B'),
           'C', count(*) filter (where choice = 'C'), 'D', count(*) filter (where choice = 'D')),
         count(*)
    into c, total
    from public.answers where session_id = s.id and idx = p_idx;
  cc := (c ->> correct)::int;
  cpct := case when total > 0 then round(cc * 100.0 / total, 1) else 0 end;
  return jsonb_build_object('index', p_idx, 'total', total, 'counts', c, 'correct', correct,
                            'correct_count', cc, 'correct_pct', cpct,
                            'wrong_pct', case when total > 0 then round(100 - cpct, 1) else 0 end);
end $$;

-- Lock answers and store results for the current question (no-op unless it is still open).
create or replace function public._close(p_session uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions;
begin
  select * into s from public.sessions where id = p_session and status = 'open' for update;
  if not found then
    return;
  end if;
  update public.sessions
    set status = 'results',
        results = results || jsonb_build_object(s.idx::text, public._compute_result(s, s.idx)),
        timer_ends_at = now()
    where id = s.id;
  perform public._bump();
end $$;

-- The server-owned clock: whoever reads the state after the deadline closes the question.
create or replace function public._refresh()
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions := public._current();
begin
  if s.id is not null and s.status = 'open' and s.timer_ends_at <= now() then
    perform public._close(s.id);
    s := public._current();
  end if;
  return s;
end $$;

create or replace function public._summary(s public.sessions)
returns jsonb language sql stable as $$
  with r as (select value as res from jsonb_each(s.results) order by key::int),
       t as (select coalesce(sum((res ->> 'total')::int), 0) as total,
                    coalesce(sum((res ->> 'correct_count')::int), 0) as correct from r),
       p as (select case when total > 0 then round(correct * 100.0 / total, 1) else 0 end as cpct, total from t)
  select jsonb_build_object(
    'questions_completed', (select count(*) from r),
    'total_questions', jsonb_array_length(s.questions),
    'total_answers', p.total,
    'correct_pct', p.cpct,
    'wrong_pct', case when p.total > 0 then round(100 - p.cpct, 1) else 0 end,
    'results', coalesce((select jsonb_agg(res order by (res ->> 'index')::int) from r), '[]'::jsonb))
  from p;
$$;

create or replace function public._state(s public.sessions)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  st jsonb;
  q jsonb;
begin
  if s.id is null then
    return jsonb_build_object('session_id', null, 'status', 'idle', 'quiz_title', '', 'index', 0, 'total', 0,
      'duration', 30, 'remaining_ms', 0, 'answer_count', 0, 'has_answered', false,
      'question', null, 'result', null, 'summary', null);
  end if;
  st := jsonb_build_object('session_id', s.id, 'status', s.status, 'quiz_title', s.quiz_title,
    'index', s.idx, 'total', jsonb_array_length(s.questions), 'duration', public._duration(s),
    'remaining_ms', 0, 'answer_count', 0, 'has_answered', false,
    'question', null, 'result', null, 'summary', null);
  if s.status in ('question', 'open', 'results') then
    q := s.questions -> s.idx;
    st := st || jsonb_build_object(
      'question', jsonb_build_object('text', q -> 'text', 'options', q -> 'options', 'media', q -> 'media',
        'correct', case when s.status = 'results' then q -> 'correct' else 'null'::jsonb end),
      'answer_count', (select count(*) from public.answers where session_id = s.id and idx = s.idx),
      'has_answered', auth.uid() is not null and exists (select 1 from public.answers
                        where session_id = s.id and idx = s.idx and device_id = auth.uid()));
  end if;
  if s.status = 'open' then
    st := st || jsonb_build_object('remaining_ms',
      greatest(0, floor(extract(epoch from (s.timer_ends_at - now())) * 1000))::int);
  end if;
  if s.status = 'results' then
    st := st || jsonb_build_object('result', s.results -> s.idx::text);
  end if;
  if s.status = 'finished' then
    st := st || jsonb_build_object('summary', public._summary(s));
  end if;
  return st;
end $$;

-- ---- public ----

create or replace function public.live_state()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return public._state(public._refresh());
end $$;

create or replace function public.submit_answer(p_session uuid, p_index int, p_choice text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions;
begin
  if auth.uid() is null then
    raise exception 'Codice del dispositivo non valido: ricarica la pagina' using hint = '403';
  end if;
  if p_choice not in ('A', 'B', 'C', 'D') then
    raise exception 'Risposta non valida' using hint = '422';
  end if;
  s := public._refresh();
  if s.id is null or s.id <> p_session or s.idx <> p_index then
    raise exception 'Questa domanda non è più attiva' using hint = '409';
  end if;
  if s.status <> 'open' or s.timer_ends_at <= now() then
    raise exception 'Le risposte sono chiuse' using hint = '409';
  end if;
  if (select count(*) from public.answers where session_id = s.id and idx = s.idx) >= 150 then
    raise exception 'Troppe risposte per questa domanda' using hint = '429';
  end if;
  begin
    insert into public.answers (session_id, idx, device_id, choice) values (s.id, s.idx, auth.uid(), p_choice);
  exception when unique_violation then
    raise exception 'Hai già risposto a questa domanda' using hint = '409';
  end;
  return jsonb_build_object('ok', true);
end $$;

-- ---- admin controls ----

create or replace function public._require_current()
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions := public._refresh();
begin
  if s.id is null then
    raise exception 'Nessuna sessione attiva' using hint = '409';
  end if;
  return s;
end $$;

create or replace function public.live_start(p_quiz uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  quiz public.quizzes;
  s public.sessions;
begin
  perform public.require_admin();
  select * into quiz from public.quizzes where id = p_quiz;
  if not found then
    raise exception 'Quiz non trovato' using hint = '404';
  end if;
  if jsonb_array_length(quiz.questions) = 0 then
    raise exception 'Il quiz non contiene domande' using hint = '400';
  end if;
  update public.sessions set status = 'ended', ended_at = now() where status <> 'ended';
  insert into public.sessions (quiz_id, quiz_title, questions, status, idx)
    values (quiz.id, quiz.title, quiz.questions, 'question', 0) returning * into s;
  perform public._bump();
  return public._state(s);
end $$;

create or replace function public.live_timer()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions;
begin
  perform public.require_admin();
  s := public._require_current();
  if s.status <> 'question' then
    raise exception 'Il timer può partire solo su una domanda non ancora aperta' using hint = '409';
  end if;
  update public.sessions set status = 'open', timer_ends_at = now() + make_interval(secs => public._duration(s))
    where id = s.id and status = 'question' returning * into s;
  perform public._bump();
  return public._state(s);
end $$;

create or replace function public.live_close()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions;
begin
  perform public.require_admin();
  s := public._require_current();
  if s.status = 'open' then
    perform public._close(s.id);
  end if;
  return public._state(public._current());
end $$;

create or replace function public.live_next()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions;
begin
  perform public.require_admin();
  s := public._require_current();
  if s.status = 'open' then
    raise exception 'Chiudi prima la domanda in corso' using hint = '409';
  end if;
  if s.status = 'finished' then
    return public._state(s);
  end if;
  if s.idx + 1 >= jsonb_array_length(s.questions) then
    update public.sessions set status = 'finished' where id = s.id returning * into s;
  else
    update public.sessions set status = 'question', idx = s.idx + 1, timer_ends_at = null
      where id = s.id returning * into s;
  end if;
  perform public._bump();
  return public._state(s);
end $$;

create or replace function public.live_finish()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions;
begin
  perform public.require_admin();
  s := public._require_current();
  if s.status = 'open' then
    perform public._close(s.id);
  end if;
  update public.sessions set status = 'finished' where id = s.id returning * into s;
  perform public._bump();
  return public._state(s);
end $$;

create or replace function public.live_end()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.sessions set status = 'ended', ended_at = now() where status <> 'ended';
  perform public._bump();
  return public._state(null::public.sessions);
end $$;

-- ---------------------------------------------------------------------------
-- Function permissions: internal helpers are not callable from the API
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.live_state() to anon, authenticated;
grant execute on function public.submit_answer(uuid, int, text) to anon, authenticated;  -- refuses anon itself (403)
grant execute on function public.is_admin() to authenticated;
grant execute on function public.my_profile() to authenticated;
grant execute on function public.list_users() to authenticated;
grant execute on function public.set_role(uuid, text) to authenticated;
grant execute on function public.add_question(uuid, jsonb) to authenticated;
grant execute on function public.update_question(uuid, text, jsonb) to authenticated;
grant execute on function public.delete_question(uuid, text) to authenticated;
grant execute on function public.move_question(uuid, text, int) to authenticated;
grant execute on function public.duplicate_quiz(uuid) to authenticated;
grant execute on function public.live_start(uuid) to authenticated;
grant execute on function public.live_timer() to authenticated;
grant execute on function public.live_close() to authenticated;
grant execute on function public.live_next() to authenticated;
grant execute on function public.live_finish() to authenticated;
grant execute on function public.live_end() to authenticated;
-- Used inside RLS policies and CHECK constraints, evaluated as the calling role.
grant execute on function public.question_valid(jsonb) to authenticated;
grant execute on function public.questions_valid(jsonb) to authenticated;
grant execute on function public.touch_updated_at() to authenticated;
grant execute on function public.check_settings_media() to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
