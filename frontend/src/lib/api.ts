// Typed data layer over Supabase. Every function mirrors one former FastAPI route; the rules
// themselves live in the database (supabase/migrations), so these are thin wrappers.
import type { PostgrestError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { LiveState, Me, MediaRecord, QuestionIn, Quiz, Settings, UserRow, UsersList } from "@/lib/types";

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(`request failed with ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

// Database functions raise Italian messages with the HTTP-like status in the hint ("409", "403"...).
function toApiError(error: Pick<PostgrestError, "message" | "hint" | "code">): ApiError {
  const byCode: Record<string, number> = { "42501": 403, "23514": 422, "22P02": 422, "23502": 422 };
  const status = Number(error.hint) || byCode[error.code] || 500;
  const detail = Number(error.hint) ? error.message : undefined;
  return new ApiError(status, { detail });
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw toApiError(error);
  return data as T;
}

function unwrap<T>({ data, error }: { data: T | null; error: PostgrestError | null }): T {
  if (error) throw toApiError(error);
  return data as T;
}

// ---- live ----
export const getLiveState = () => rpc<LiveState>("live_state");
export const submitAnswer = (session_id: string, index: number, choice: string) =>
  rpc<{ ok: boolean }>("submit_answer", { p_session: session_id, p_index: index, p_choice: choice });

export type LiveAction = "start" | "timer" | "close" | "next" | "finish" | "end";
export const liveAction = (action: LiveAction, quizId?: string) =>
  rpc<LiveState>(`live_${action}`, action === "start" ? { p_quiz: quizId } : undefined);

// ---- quizzes ----
export const listQuizzes = async () =>
  unwrap<Quiz[]>(await supabase.from("quizzes").select("*").order("updated_at", { ascending: false }));
export const createQuiz = async (title: string) =>
  unwrap<Quiz>(await supabase.from("quizzes").insert({ title }).select().single());
export const renameQuiz = async (id: string, title: string) =>
  unwrap<Quiz>(await supabase.from("quizzes").update({ title }).eq("id", id).select().single());
export const deleteQuiz = async (id: string) => {
  unwrap(await supabase.from("quizzes").delete().eq("id", id));
  return { ok: true };
};
export const duplicateQuiz = (id: string) => rpc<Quiz>("duplicate_quiz", { p_quiz: id });
export const addQuestion = (quizId: string, q: QuestionIn) =>
  rpc<Quiz>("add_question", { p_quiz: quizId, p_question: q });
export const updateQuestion = (quizId: string, id: string, q: QuestionIn) =>
  rpc<Quiz>("update_question", { p_quiz: quizId, p_question_id: id, p_question: q });
export const deleteQuestion = (quizId: string, id: string) =>
  rpc<Quiz>("delete_question", { p_quiz: quizId, p_question_id: id });
export const moveQuestion = (quizId: string, id: string, direction: number) =>
  rpc<Quiz>("move_question", { p_quiz: quizId, p_question_id: id, p_direction: direction });

// ---- settings ----
export const getSettings = async () =>
  unwrap<Settings>(await supabase.from("settings").select("logo_media_id, banner_media_id, site_title").eq("id", 1).single());
export const saveSettings = async (body: Settings) =>
  unwrap<Settings>(await supabase.from("settings").update(body).eq("id", 1)
    .select("logo_media_id, banner_media_id, site_title").single());

// ---- media (files in the public "media" bucket, object name = media id) ----
const MIME_TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime",
};
const MAX_IMAGE = 10 * 1024 * 1024;
const MAX_VIDEO = 40 * 1024 * 1024;

export const mediaUrl = (id: string) => supabase.storage.from("media").getPublicUrl(id).data.publicUrl;

export const listMedia = async () =>
  unwrap<MediaRecord[]>(await supabase.from("media")
    .select("id, kind, content_type, original_filename, size, created_at")
    .eq("is_deleted", false).order("created_at", { ascending: false }));

export async function uploadMedia(file: File): Promise<MediaRecord> {
  const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "";
  const content_type = MIME_TYPES[ext];
  if (!content_type) throw new ApiError(415, { detail: "Formato non supportato (usa JPG, PNG, GIF, WEBP, MP4, WEBM o MOV)" });
  const kind = content_type.startsWith("video/") ? "video" : "image";
  if (file.size > (kind === "video" ? MAX_VIDEO : MAX_IMAGE))
    throw new ApiError(413, { detail: "File troppo grande (max 10 MB immagini, 40 MB video)" });
  const id = crypto.randomUUID();
  const up = await supabase.storage.from("media").upload(id, file, { contentType: content_type, cacheControl: "600" });
  if (up.error) throw new ApiError(502, { detail: "Archivio file non disponibile, riprova tra poco" });
  const row = await supabase.from("media")
    .insert({ id, kind, content_type, original_filename: file.name, size: file.size })
    .select("id, kind, content_type, original_filename, size, created_at").single();
  if (row.error) {
    await supabase.storage.from("media").remove([id]);
    throw toApiError(row.error);
  }
  return row.data as MediaRecord;
}

export async function deleteMedia(id: string) {
  const rm = await supabase.storage.from("media").remove([id]);
  if (rm.error) throw new ApiError(502, { detail: "Archivio file non disponibile, riprova tra poco" });
  const res = unwrap(await supabase.from("media").update({ is_deleted: true }).eq("id", id).select("id"));
  if (!(res as unknown[]).length) throw new ApiError(404, { detail: "File non trovato" });
  return { ok: true };
}

// ---- users ----
export const getMe = () => rpc<Me>("my_profile");
export const listUsers = () => rpc<UsersList>("list_users");
export const setRole = (id: string, role: string) => rpc<UserRow>("set_role", { p_user: id, p_role: role });

export function errorMessage(err: unknown, fallback = "Si è verificato un errore"): string {
  if (err instanceof ApiError) {
    const detail = (err.body as { detail?: unknown } | null)?.detail;
    if (typeof detail === "string") return detail;
    if (err.status === 422) return "Dati non validi: controlla i campi";
  }
  return fallback;
}
