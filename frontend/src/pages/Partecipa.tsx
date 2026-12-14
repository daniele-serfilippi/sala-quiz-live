import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { CheckCircle2, Hourglass, Tv, PartyPopper, Wifi, WifiOff, Lock } from "lucide-react";
import { BrandLogo } from "@/components/quiz/Brand";
import { OPTION_STYLES, OptionShape } from "@/components/quiz/options";
import { QuestionMedia } from "@/components/quiz/QuestionMedia";
import { Toaster } from "@/components/ui/sonner";
import { ApiError, errorMessage, submitAnswer } from "@/lib/api";
import { DEVICE_QUERY_KEY, resetDeviceId, useDeviceId, useLiveState, useRemainingSeconds } from "@/lib/live";
import { LETTERS, type AnswerIn, type Letter, type LiveState } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Text size chosen on this phone (kept only on the device). Applied with CSS zoom on the quiz area,
 * so text, buttons and images grow together and still wrap within the screen width. */
const TEXT_SIZES = [
  { id: "normal", zoom: 1, label: "Testo normale", glyph: "text-sm" },
  { id: "large", zoom: 1.2, label: "Testo grande", glyph: "text-lg" },
  { id: "xlarge", zoom: 1.4, label: "Testo molto grande", glyph: "text-2xl" },
] as const;
type TextSizeId = (typeof TEXT_SIZES)[number]["id"];
const TEXT_SIZE_KEY = "sala-text-size";

function useTextSize(): [TextSizeId, (id: TextSizeId) => void] {
  const [size, setSize] = useState<TextSizeId>(() => {
    const saved = localStorage.getItem(TEXT_SIZE_KEY);
    return TEXT_SIZES.some((t) => t.id === saved) ? (saved as TextSizeId) : "normal";
  });
  const change = (id: TextSizeId) => {
    localStorage.setItem(TEXT_SIZE_KEY, id);
    setSize(id);
  };
  return [size, change];
}

function TextSizePicker({ value, onChange }: { value: TextSizeId; onChange: (id: TextSizeId) => void }) {
  return (
    <div className="flex items-center justify-end gap-2" data-testid="text-size-picker">
      <span className="text-xs font-semibold text-slate-500">Dimensione testo</span>
      <div className="flex items-center rounded-full bg-white border border-slate-200 p-1 shadow-sm" role="group" aria-label="Dimensione del testo">
        {TEXT_SIZES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            aria-pressed={value === t.id}
            aria-label={t.label}
            className={cn(
              "grid h-10 w-11 place-items-center rounded-full font-black leading-none transition-[background-color,color,transform] duration-150 active:scale-90",
              t.glyph,
              value === t.id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
            )}
            data-testid={`text-size-${t.id}`}
          >
            A
          </button>
        ))}
      </div>
    </div>
  );
}

function StatusMessage({ icon: Icon, title, text, tone = "sky", testid }: {
  icon: typeof Hourglass; title: string; text: string; tone?: "sky" | "green" | "amber"; testid: string;
}) {
  const tones = { sky: "bg-sky-100 text-sky-700", green: "bg-green-100 text-green-700", amber: "bg-amber-100 text-amber-700" };
  return (
    <motion.div
      key={testid}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="flex flex-col items-center text-center gap-4 px-6"
      data-testid={testid}
    >
      <span className={cn("grid h-20 w-20 place-items-center rounded-full", tones[tone])}>
        <Icon className="h-10 w-10" />
      </span>
      <h2 className="text-2xl font-black text-slate-900">{title}</h2>
      <p className="text-slate-500 max-w-xs">{text}</p>
    </motion.div>
  );
}

export default function Partecipa() {
  const deviceId = useDeviceId();
  const [textSize, setTextSize] = useTextSize();
  const zoom = TEXT_SIZES.find((t) => t.id === textSize)?.zoom ?? 1;
  const qc = useQueryClient();
  const live = useLiveState(deviceId);
  const state = live.data;
  const seconds = useRemainingSeconds(state, live.dataUpdatedAt);
  // Local memory of this phone's own pick, only to show "you chose B". Never sent anywhere else.
  const [picks, setPicks] = useState<Record<string, Letter>>({});
  const key = state?.session_id ? `${state.session_id}:${state.index}` : "";
  const myPick = key ? picks[key] : undefined;

  const answer = useMutation({
    mutationFn: (body: AnswerIn) => submitAnswer(body.session_id, body.index, body.choice),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["live", "device", deviceId] }),
    onError: (err) => {
      setPicks((p) => {
        const next = { ...p };
        delete next[key];
        return next;
      });
      if (err instanceof ApiError && err.status === 403) {
        // the anonymous identity is no longer valid: get a new one
        void resetDeviceId().then(() => qc.invalidateQueries({ queryKey: DEVICE_QUERY_KEY }));
      }
      toast.error(errorMessage(err, "Risposta non inviata, riprova"));
      qc.invalidateQueries({ queryKey: ["live", "device", deviceId] });
    },
  });

  const offline = live.isError;
  const status = state?.status ?? "idle";
  const answered = Boolean(state?.has_answered || myPick);
  const canAnswer = Boolean(deviceId) && !offline && status === "open" && seconds > 0 && !answered && !answer.isPending;

  const send = (choice: Letter) => {
    if (!state?.session_id || !deviceId || !canAnswer) return;
    if (navigator.vibrate) navigator.vibrate(40);
    setPicks((p) => ({ ...p, [key]: choice }));
    answer.mutate({ session_id: state.session_id, index: state.index, device_id: deviceId, choice });
  };

  const showPad = status === "question" || status === "open";

  return (
    <div className="min-h-dvh bg-gradient-to-b from-sky-50 to-amber-50/60 select-none">
      <div className="min-h-dvh flex flex-col max-w-md mx-auto p-4 gap-4">
        <header className="flex items-center justify-between gap-2 rounded-2xl bg-white/90 backdrop-blur border border-slate-200 px-4 py-3 shadow-sm">
          <BrandLogo size="sm" className="min-w-0 flex-1" />
          <div className="flex shrink-0 items-center gap-2" data-testid="participant-status">
            {offline ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 text-red-700 px-3 py-1 text-xs font-bold"><WifiOff className="h-3.5 w-3.5" />Offline</span>
            ) : status === "open" ? (
              <span className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-mono font-black text-lg", seconds <= 5 ? "bg-red-500 text-white animate-pulse" : "bg-amber-300 text-amber-950")} data-testid="participant-timer">
                {seconds}s
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-green-100 text-green-700 px-3 py-1 text-xs font-bold"><Wifi className="h-3.5 w-3.5" />Collegato</span>
            )}
          </div>
        </header>

        <TextSizePicker value={textSize} onChange={setTextSize} />

        {showPad && state && (
          <div className="text-center" data-testid="participant-question-number">
            <span className="inline-block rounded-full bg-white border border-slate-200 px-4 py-1 text-sm font-bold text-slate-700 shadow-sm">
              Domanda {state.index + 1} / {state.total}
            </span>
            <p className="mt-2 text-sm font-semibold text-slate-500" data-testid="participant-hint">
              {status === "question" && "Leggi la domanda: tra poco potrai rispondere"}
              {status === "open" && !answered && seconds > 0 && "Tocca la tua risposta"}
              {status === "open" && answered && "Risposta inviata! Attendi i risultati"}
              {status === "open" && !answered && seconds === 0 && "Tempo scaduto"}
            </p>
          </div>
        )}

        <main className="flex-1 flex flex-col justify-center" style={{ zoom }} data-testid="participant-main">
          <AnimatePresence mode="wait">
            {showPad && state?.question ? (
              <motion.div key={`pad-${key}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-3">
                <section className="rounded-3xl bg-white border border-slate-200 p-4 shadow-sm space-y-3" data-testid="participant-question-card">
                  <h1 className={cn("font-black leading-snug text-slate-900", state.question.text.length > 90 ? "text-lg" : "text-xl")} data-testid="participant-question-text">
                    {state.question.text}
                  </h1>
                  {state.question.media && (
                    <div className="flex justify-center" data-testid="participant-question-media">
                      <QuestionMedia media={state.question.media} className="max-h-[28dvh] rounded-2xl" />
                    </div>
                  )}
                </section>
                {LETTERS.map((L, i) => {
                  const s = OPTION_STYLES[L];
                  const chosen = myPick === L;
                  const dim = answered && !chosen;
                  return (
                    <button
                      key={L}
                      type="button"
                      onClick={() => send(L)}
                      disabled={!canAnswer}
                      aria-label={`Risposta ${L}: ${state.question!.options[i]}`}
                      data-testid={`btn-option-${L.toLowerCase()}`}
                      className={cn(
                        "relative flex items-center rounded-2xl min-h-16 text-left shadow-md transition-[transform,opacity,box-shadow] duration-150 active:scale-[0.97] disabled:cursor-not-allowed",
                        zoom > 1 ? "gap-2 px-2.5 py-2.5" : "gap-3 px-3 py-3",
                        s.button,
                        status === "question" && "opacity-50",
                        dim && "opacity-30",
                        chosen && "ring-4 ring-white ring-offset-2 ring-offset-slate-900/20 shadow-xl",
                      )}
                    >
                      <span className={cn("grid shrink-0 place-items-center rounded-xl bg-black/15 font-heading font-black", zoom > 1 ? "h-8 w-8 text-lg" : "h-11 w-11 text-2xl")}>{L}</span>
                      <span className="flex-1 min-w-0 font-bold text-[15px] leading-snug" data-testid={`participant-option-text-${L.toLowerCase()}`}>{state.question!.options[i]}</span>
                      {chosen && <CheckCircle2 className="h-7 w-7 shrink-0" data-testid="participant-chosen-mark" />}
                      {status === "question" && <Lock className="h-5 w-5 shrink-0 opacity-80" />}
                      {!chosen && status !== "question" && zoom === 1 && <OptionShape letter={L} className="h-5 w-5 shrink-0 opacity-50" />}
                    </button>
                  );
                })}
              </motion.div>
            ) : state?.status === "results" && state.question && !offline ? (
              <ResultCard key={`res-${key}`} state={state} myPick={myPick} />
            ) : (
              <IdleMessage state={state} offline={offline} />
            )}
          </AnimatePresence>
        </main>

        <footer className="text-center text-xs text-slate-400 pb-2">
          Partecipazione anonima · nessun dato personale
        </footer>
      </div>
      <Toaster richColors />
    </div>
  );
}

/** After a question closes: correct answer and the group's result, so the phone works even if the TV is hard to see.
 * "Your answer" comes only from this phone's own memory and is never sent anywhere. */
function ResultCard({ state, myPick }: { state: LiveState; myPick?: Letter }) {
  const q = state.question!;
  const correct = q.correct;
  const r = state.result;
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-3" data-testid="participant-results">
      <section className="rounded-3xl bg-white border border-slate-200 p-4 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Domanda {state.index + 1} chiusa</p>
        <h1 className="mt-1 text-lg font-black leading-snug text-slate-900">{q.text}</h1>
      </section>
      {correct && (
        <section className="rounded-3xl bg-green-50 border-2 border-green-400 p-4 shadow-sm" data-testid="participant-correct-answer">
          <p className="flex items-center gap-2 text-sm font-bold text-green-800"><CheckCircle2 className="h-5 w-5" /> Risposta corretta</p>
          <div className="mt-2 flex items-start gap-3">
            <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl font-heading font-black text-xl", OPTION_STYLES[correct].button)}>{correct}</span>
            <p className="font-bold text-slate-900 leading-snug">{q.options[LETTERS.indexOf(correct)]}</p>
          </div>
        </section>
      )}
      {r && (
        <section className="rounded-3xl bg-white border border-slate-200 p-4 shadow-sm" data-testid="participant-group-result">
          <p className="text-sm font-semibold text-slate-600">Il gruppo ha risposto correttamente al</p>
          <p className="font-heading text-4xl font-black text-green-600" data-testid="participant-group-correct-pct">{Math.round(r.correct_pct)}%</p>
          <p className="text-xs text-slate-500">{r.total} {r.total === 1 ? "risposta" : "risposte"} in tutto</p>
        </section>
      )}
      {myPick && correct && (
        <p className="text-center text-sm font-semibold text-slate-600" data-testid="participant-my-pick">
          La tua risposta: <b>{myPick}</b> {myPick === correct ? "— corretta! 🎉" : "— la prossima andrà meglio!"}
        </p>
      )}
      <p className="text-center text-xs text-slate-400">Tra poco la prossima domanda</p>
    </motion.div>
  );
}

function IdleMessage({ state, offline }: { state: LiveState | undefined; offline: boolean }) {
  if (offline)
    return <StatusMessage icon={WifiOff} tone="amber" title="Connessione assente" text="Controlla la connessione: la pagina si ricollegherà da sola." testid="participant-offline" />;
  if (!state || state.status === "idle")
    return <StatusMessage icon={Hourglass} title="Benvenuto!" text="Il quiz non è ancora iniziato. Tieni aperta questa pagina: le domande arriveranno da sole." testid="participant-waiting" />;
  if (state.status === "results")
    return <StatusMessage icon={Tv} tone="sky" title="Domanda chiusa" text="Guarda lo schermo principale per i risultati del gruppo. Tra poco la prossima domanda!" testid="participant-results-wait" />;
  return <StatusMessage icon={PartyPopper} tone="green" title="Grazie di aver partecipato!" text="L'esercitazione è terminata. Ottimo lavoro a tutti!" testid="participant-finished" />;
}
