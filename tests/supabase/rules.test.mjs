// Rule tests for the Supabase backend, run against the local stack:
//   npx supabase start && npx supabase db reset
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... DB_CONTAINER=supabase_db_sala-quiz-live node --test --test-force-exit tests/supabase/rules.test.mjs
// Every rule the old FastAPI backend enforced is checked here through the public API.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(new URL("../../frontend/package.json", import.meta.url));
const { createClient } = require("@supabase/supabase-js");

const URL_ = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const KEY = process.env.SUPABASE_ANON_KEY;
const DB = process.env.DB_CONTAINER ?? "supabase_db_sala-quiz-live";
assert.ok(KEY, "SUPABASE_ANON_KEY is required");

const sql = (q) => execFileSync("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-tA", "-c", q]).toString().trim();
const client = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const run = Date.now();
const OWNER = `owner-${run}@test.local`;
const OTHER = `other-${run}@test.local`;
const PASSWORD = "test-password-123";

async function rpc(c, fn, args) {
  const { data, error } = await c.rpc(fn, args);
  if (error) {
    const e = new Error(error.message);
    e.status = Number(error.hint) || 500;
    throw e;
  }
  return data;
}
const rejects = async (p, status, msg) => {
  await assert.rejects(p, (e) => {
    assert.equal(e.status, status, `expected ${status}, got ${e.status}: ${e.message}`);
    if (msg) assert.match(e.message, msg);
    return true;
  });
};

const anon = client();
const owner = client();
const other = client();
const phone1 = client();
const phone2 = client();
let quizId;

let previousOwners = "{}";

test("setup: owner e-mail, accounts, anonymous phones", async () => {
  previousOwners = sql("select owner_emails from public.app_config");
  sql(`update public.app_config set owner_emails = array['${OWNER}']`);
  for (const [c, email] of [[owner, OWNER], [other, OTHER]]) {
    const { error } = await c.auth.signUp({ email, password: PASSWORD });
    assert.ifError(error);
  }
  for (const p of [phone1, phone2]) assert.ifError((await p.auth.signInAnonymously()).error);
  assert.equal((await rpc(owner, "my_profile")).role, "admin");
  assert.equal((await rpc(other, "my_profile")).role, "member");
  assert.equal(sql("select count(*) from public.profiles where user_id in (select id from auth.users where is_anonymous)"), "0");
});

test("public: settings readable, live state idle, private tables hidden", async () => {
  sql("update public.sessions set status = 'ended' where status <> 'ended'");
  const { data: s } = await anon.from("settings").select("*").single();
  assert.equal(s.site_title, "Programma di manutenzione delle sale del regno");
  assert.equal((await rpc(anon, "live_state")).status, "idle");
  for (const t of ["quizzes", "sessions", "answers", "profiles", "media", "app_config"]) {
    const { data } = await phone1.from(t).select("*");
    assert.deepEqual(data ?? [], [], `phone must not read ${t}`);
  }
  const { data: upd } = await anon.from("settings").update({ site_title: "hacked" }).eq("id", 1).select();
  assert.deepEqual(upd ?? [], []);
  await rejects(rpc(phone1, "list_users"), 403);
  await rejects(rpc(other, "live_start", { p_quiz: "00000000-0000-0000-0000-000000000000" }), 403);
  const { error } = await anon.rpc("_close", { p_session: "00000000-0000-0000-0000-000000000000" });
  assert.ok(error, "internal helpers must not be callable");
});

test("quiz editing: create, questions, validation, move, duplicate, delete", async () => {
  const { data: q, error } = await owner.from("quizzes").insert({ title: "  Test quiz  " }).select().single();
  assert.ifError(error);
  assert.equal(q.title, "Test quiz");
  quizId = q.id;
  const base = { text: "Domanda 1", options: ["a", "b", "c", "d"], correct: "B", media: null, duration: 45 };
  let quiz = await rpc(owner, "add_question", { p_quiz: quizId, p_question: base });
  quiz = await rpc(owner, "add_question", { p_quiz: quizId, p_question: { ...base, text: "Domanda 2", correct: "C", duration: undefined } });
  assert.equal(quiz.questions.length, 2);
  await assert.rejects(rpc(owner, "add_question", { p_quiz: quizId, p_question: { ...base, options: ["a"] } }));
  await assert.rejects(rpc(owner, "add_question", { p_quiz: quizId, p_question: { ...base, correct: "E" } }));
  await assert.rejects(rpc(owner, "add_question", { p_quiz: quizId, p_question: { ...base, duration: 5 } }));
  const [first, second] = quiz.questions;
  quiz = await rpc(owner, "move_question", { p_quiz: quizId, p_question_id: second.id, p_direction: -1 });
  assert.deepEqual(quiz.questions.map((x) => x.text), ["Domanda 2", "Domanda 1"]);
  quiz = await rpc(owner, "update_question", { p_quiz: quizId, p_question_id: first.id, p_question: { ...base, text: "Domanda 1 bis" } });
  assert.equal(quiz.questions[1].text, "Domanda 1 bis");
  assert.equal(quiz.questions[1].id, first.id);
  const dup = await rpc(owner, "duplicate_quiz", { p_quiz: quizId });
  assert.equal(dup.title, "Test quiz (copia)");
  assert.notEqual(dup.questions[0].id, quiz.questions[0].id);
  const d = await rpc(owner, "delete_question", { p_quiz: dup.id, p_question_id: dup.questions[0].id });
  assert.equal(d.questions.length, 1);
  assert.ifError((await owner.from("quizzes").delete().eq("id", dup.id)).error);
  await rejects(rpc(owner, "duplicate_quiz", { p_quiz: dup.id }), 404);
  const { data: mine } = await other.from("quizzes").select("*");
  assert.deepEqual(mine, [], "members must not see quizzes");
});

test("live flow: hidden answer, open/closed, duplicates, results, expiry, summary", async () => {
  let st = await rpc(owner, "live_start", { p_quiz: quizId });
  assert.equal(st.status, "question");
  assert.equal(st.duration, 30); // "Domanda 2" kept the default
  let ph = await rpc(phone1, "live_state");
  assert.equal(ph.question.correct, null);
  await rejects(rpc(phone1, "submit_answer", { p_session: st.session_id, p_index: 0, p_choice: "A" }), 409, /chiuse/);

  st = await rpc(owner, "live_timer");
  assert.equal(st.status, "open");
  assert.ok(st.remaining_ms > 25000 && st.remaining_ms <= 30000);
  await rejects(rpc(owner, "live_timer"), 409);
  await rejects(rpc(owner, "live_next"), 409, /Chiudi/);
  await rpc(phone1, "submit_answer", { p_session: st.session_id, p_index: 0, p_choice: "C" });
  await rejects(rpc(phone1, "submit_answer", { p_session: st.session_id, p_index: 0, p_choice: "B" }), 409, /già/);
  await rpc(phone2, "submit_answer", { p_session: st.session_id, p_index: 0, p_choice: "A" });
  await rejects(rpc(anon, "submit_answer", { p_session: st.session_id, p_index: 0, p_choice: "A" }), 403);
  await rejects(rpc(phone2, "submit_answer", { p_session: st.session_id, p_index: 1, p_choice: "A" }), 409, /più attiva/);
  ph = await rpc(phone1, "live_state");
  assert.equal(ph.has_answered, true);
  assert.equal(ph.answer_count, 2);
  assert.equal(ph.question.correct, null, "correct answer hidden while open");
  assert.equal((await rpc(anon, "live_state")).has_answered, false);

  st = await rpc(owner, "live_close");
  assert.equal(st.status, "results");
  assert.deepEqual(st.result.counts, { A: 1, B: 0, C: 1, D: 0 });
  assert.equal(st.result.correct, "C");
  assert.equal(st.result.correct_pct, 50);
  assert.equal((await rpc(phone2, "live_state")).question.correct, "C");

  st = await rpc(owner, "live_next");
  assert.equal(st.index, 1);
  assert.equal(st.duration, 45);
  st = await rpc(owner, "live_timer");
  sql(`update public.sessions set timer_ends_at = now() - interval '1 second' where id = '${st.session_id}'`);
  await rejects(rpc(phone1, "submit_answer", { p_session: st.session_id, p_index: 1, p_choice: "B" }), 409, /chiuse/);
  ph = await rpc(phone1, "live_state");
  assert.equal(ph.status, "results", "expired question closes on read");
  assert.equal(ph.result.total, 0);

  st = await rpc(owner, "live_next");
  assert.equal(st.status, "finished");
  assert.equal(st.summary.questions_completed, 2);
  assert.equal(st.summary.total_answers, 2);
  assert.equal(st.summary.correct_pct, 50);
  st = await rpc(owner, "live_end");
  assert.equal(st.status, "idle");
  assert.equal((await rpc(phone1, "live_state")).status, "idle");
});

test("realtime: phones are notified of state changes", async () => {
  // Right after the stack starts, Realtime can report SUBSCRIBED a few seconds before it streams
  // changes, so keep making state changes until one arrives (the app re-reads on connect anyway).
  let received = false;
  let subscribed = false;
  const ch = phone1.channel("t")
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "live_signal" }, () => { received = true; })
    .subscribe((status) => { if (status === "SUBSCRIBED") subscribed = true; });
  try {
    const deadline = Date.now() + 25000;
    while (!subscribed && Date.now() < deadline) await new Promise((r) => setTimeout(r, 200));
    assert.ok(subscribed, "realtime channel never subscribed");
    while (!received && Date.now() < deadline) {
      await rpc(owner, "live_start", { p_quiz: quizId });
      for (let i = 0; i < 10 && !received; i++) await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(received, "no realtime message within 25 s");
  } finally {
    await phone1.removeChannel(ch);
    await rpc(owner, "live_end");
  }
});

test("roles: owner protected, last admin kept, members promotable", async () => {
  const { users } = await rpc(owner, "list_users");
  const o = users.find((u) => u.email === OWNER);
  const m = users.find((u) => u.email === OTHER);
  assert.equal(o.is_owner, true);
  await rejects(rpc(owner, "set_role", { p_user: o.user_id, p_role: "member" }), 403, /principale/);
  await rejects(rpc(other, "set_role", { p_user: m.user_id, p_role: "admin" }), 403);
  assert.equal((await rpc(owner, "set_role", { p_user: m.user_id, p_role: "admin" })).role, "admin");
  assert.equal((await rpc(other, "my_profile")).role, "admin");
  assert.equal((await rpc(other, "set_role", { p_user: m.user_id, p_role: "member" })).role, "member");
  await rejects(rpc(other, "list_users"), 403);
});

test("media + settings: admin-only upload, public file, delete removes it", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const id = crypto.randomUUID();
  const denied = await phone1.storage.from("media").upload(id, png, { contentType: "image/png" });
  assert.ok(denied.error, "phones cannot upload");
  const up = await owner.storage.from("media").upload(id, png, { contentType: "image/png" });
  assert.ifError(up.error);
  assert.ifError((await owner.from("media").insert({ id, kind: "image", content_type: "image/png", original_filename: "x.png", size: png.length })).error);
  const url = anon.storage.from("media").getPublicUrl(id).data.publicUrl;
  const r = await fetch(url);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/png");
  assert.equal(Buffer.from(await r.arrayBuffer()).length, png.length);

  const { data: s, error } = await owner.from("settings").update({ logo_media_id: id, site_title: " Titolo " }).eq("id", 1).select().single();
  assert.ifError(error);
  assert.equal(s.site_title, "Titolo");
  const bad = await owner.from("settings").update({ banner_media_id: crypto.randomUUID() }).eq("id", 1);
  assert.match(bad.error?.message ?? "", /Immagine non valida/);
  await owner.from("settings").update({ logo_media_id: null, site_title: "Programma di manutenzione delle sale del regno" }).eq("id", 1);

  assert.ifError((await owner.storage.from("media").remove([id])).error);
  assert.ifError((await owner.from("media").update({ is_deleted: true }).eq("id", id)).error);
  assert.notEqual((await fetch(url + "?after-delete")).status, 200);
  const big = await owner.from("media").insert({ id: crypto.randomUUID(), kind: "image", content_type: "image/png", size: 11 * 1024 * 1024 });
  assert.ok(big.error, "images over 10 MB are refused");
});

test("cleanup", async () => {
  await owner.from("quizzes").delete().eq("id", quizId);
  sql(`delete from public.sessions where quiz_id = '${quizId}'`);
  const phoneIds = [];
  for (const p of [phone1, phone2]) phoneIds.push((await p.auth.getUser()).data.user.id);
  sql(`delete from auth.users where id in ('${phoneIds.join("','")}')`);
  sql(`delete from auth.users where email like '%-${run}@test.local'`);
  sql(`update public.app_config set owner_emails = '${previousOwners}'`);
});
