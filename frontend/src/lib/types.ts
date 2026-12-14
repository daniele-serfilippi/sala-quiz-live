// Hand-written mirrors of backend/models/quiz.py — keep in sync.
export type Letter = "A" | "B" | "C" | "D";
export const LETTERS: Letter[] = ["A", "B", "C", "D"];

export interface MediaRef {
  id: string;
  kind: "image" | "video";
}

export interface QuestionIn {
  text: string;
  options: string[];
  correct: Letter;
  media: MediaRef | null;
  /** Seconds the answers stay open for this question (10–180, default 30). */
  duration: number;
}

export interface Question extends QuestionIn {
  id: string;
}

export interface Quiz {
  id: string;
  title: string;
  questions: Question[];
  created_at: string;
  updated_at: string;
}

export type LiveStatus = "idle" | "question" | "open" | "results" | "finished";

export interface QuestionResult {
  index: number;
  total: number;
  counts: Record<string, number>;
  correct: Letter;
  correct_count: number;
  correct_pct: number;
  wrong_pct: number;
}

export interface Summary {
  questions_completed: number;
  total_questions: number;
  total_answers: number;
  correct_pct: number;
  wrong_pct: number;
  results: QuestionResult[];
}

export interface LiveQuestion {
  text: string;
  options: string[];
  media: MediaRef | null;
  correct: Letter | null;
}

export interface LiveState {
  session_id: string | null;
  status: LiveStatus;
  quiz_title: string;
  index: number;
  total: number;
  duration: number;
  remaining_ms: number;
  answer_count: number;
  has_answered: boolean;
  question: LiveQuestion | null;
  result: QuestionResult | null;
  summary: Summary | null;
}

export interface AnswerIn {
  session_id: string;
  index: number;
  device_id: string;
  choice: Letter;
}

export interface MediaRecord {
  id: string;
  kind: "image" | "video";
  content_type: string;
  original_filename: string;
  size: number;
  created_at: string;
}

export interface Settings {
  logo_media_id: string | null;
  banner_media_id: string | null;
  site_title: string;
}

export interface Me {
  user_id: string;
  email: string;
  role: string;
}

export interface UserRow {
  user_id: string;
  email: string;
  role: string;
  /** Main administrator: cannot be demoted. */
  is_owner: boolean;
}

export interface DeviceToken {
  device_id: string;
}

export interface UsersList {
  roles: string[];
  users: UserRow[];
}
