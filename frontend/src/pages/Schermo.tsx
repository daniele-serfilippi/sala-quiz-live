import { useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { Maximize, Users, Sparkles, Heart } from "lucide-react";
import { BrandLogo } from "@/components/quiz/Brand";
import { CountdownRing } from "@/components/quiz/Countdown";
import { ResultsChart } from "@/components/quiz/ResultsChart";
import { Confetti } from "@/components/quiz/Confetti";
import { QuestionMedia } from "@/components/quiz/QuestionMedia";
import { OPTION_STYLES, OptionShape } from "@/components/quiz/options";
import { participateUrl, useLiveState, useRemainingSeconds } from "@/lib/live";
import { LETTERS, type LiveState, type MediaRef } from "@/lib/types";
import { mediaUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

const ENCOURAGEMENTS = [
  "Bravissimi tutti! Ogni domanda ci aiuta a prenderci cura insieme della nostra Sala del Regno.",
  "Ottimo lavoro di squadra! Grazie a ciascuno per l'attenzione e la collaborazione.",
  "Che bella partecipazione! Continuiamo così, settimana dopo settimana.",
];

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}

export default function Schermo() {
  const live = useLiveState();
  const state = live.data;
  const seconds = useRemainingSeconds(state, live.dataUpdatedAt);
  const status = state?.status ?? "idle";

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100 flex flex-col relative overflow-hidden">
      <div className="pointer-events-none absolute -top-40 -left-40 h-[32rem] w-[32rem] rounded-full bg-sky-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-[32rem] w-[32rem] rounded-full bg-amber-400/10 blur-3xl" />

      <header className="relative z-10 flex items-center justify-between gap-6 px-6 lg:px-10 py-5 border-b border-slate-800/80">
        <BrandLogo size="md" dark />
        <div className="flex items-center gap-4">
          {state && status !== "idle" && status !== "finished" && (
            <>
              <span className="rounded-2xl bg-slate-800 px-5 py-2 font-heading font-black text-2xl lg:text-3xl" data-testid="screen-question-number">
                {state.index + 1}/{state.total}
              </span>
              <span className="inline-flex items-center gap-2 rounded-2xl bg-sky-500/15 text-sky-200 px-5 py-2 font-heading font-bold text-xl lg:text-2xl" data-testid="screen-answer-count">
                <Users className="h-6 w-6" /> {state.answer_count}
              </span>
            </>
          )}
          <button onClick={toggleFullscreen} className="rounded-xl p-2.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors" aria-label="Schermo intero" data-testid="screen-fullscreen-button">
            <Maximize className="h-6 w-6" />
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col px-6 lg:px-10 py-6 lg:py-8">
        <AnimatePresence mode="wait">
          {status === "idle" || !state ? (
            <IdleView key="idle" offline={live.isError} />
          ) : status === "finished" ? (
            <FinalView key="final" state={state} />
          ) : status === "results" ? (
            <ResultsView key={`r-${state.session_id}-${state.index}`} state={state} />
          ) : (
            <QuestionView key={`q-${state.session_id}-${state.index}`} state={state} seconds={seconds} />
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function IdleView({ offline }: { offline: boolean }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex-1 grid lg:grid-cols-2 gap-10 items-center max-w-6xl mx-auto w-full" data-testid="screen-idle">
      <div className="space-y-6">
        <p className="uppercase tracking-[0.25em] text-amber-300 font-bold text-lg">Programma di manutenzione delle sale del regno</p>
        <h1 className="text-5xl lg:text-7xl font-black leading-[1.05]">Benvenuti all'esercitazione!</h1>
        <p className="text-2xl lg:text-3xl text-slate-300 leading-snug">
          Inquadrate il QR Code con lo smartphone e tenete aperta la pagina. Le domande inizieranno a breve.
        </p>
        {offline && <p className="text-lg text-red-300">Connessione al server non disponibile…</p>}
        <div className="flex gap-3 pt-2">
          {LETTERS.map((L) => (
            <span key={L} className={cn("grid h-16 w-16 place-items-center rounded-2xl font-heading font-black text-3xl animate-float", OPTION_STYLES[L].button)} style={{ animationDelay: `${LETTERS.indexOf(L) * 0.4}s` }}>
              {L}
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-col items-center gap-4">
        <div className="rounded-[2rem] bg-white p-6 shadow-2xl" data-testid="screen-qr-code">
          <QRCodeSVG value={participateUrl()} size={340} level="M" marginSize={0} />
        </div>
        <p className="text-xl text-slate-300 font-mono">{participateUrl().replace(/^https?:\/\//, "")}</p>
      </div>
    </motion.div>
  );
}

/** Shrink the type as the longest answer grows so all four answers always fit on a 16:9 TV. */
function optionTextClass(maxLen: number, withMedia: boolean): string {
  if (withMedia) {
    if (maxLen > 200) return "text-sm lg:text-base 2xl:text-lg";
    if (maxLen > 130) return "text-base lg:text-lg 2xl:text-xl";
    if (maxLen > 80) return "text-lg lg:text-xl 2xl:text-2xl";
    return "text-xl lg:text-3xl";
  }
  if (maxLen > 200) return "text-base lg:text-lg 2xl:text-xl";
  if (maxLen > 130) return "text-lg lg:text-2xl";
  if (maxLen > 80) return "text-xl lg:text-3xl";
  return "text-2xl lg:text-4xl";
}

function questionTextClass(len: number, withMedia: boolean): string {
  if (withMedia || len > 90) return "text-2xl lg:text-4xl 2xl:text-5xl";
  return "text-4xl lg:text-6xl";
}

function QuestionView({ state, seconds }: { state: LiveState; seconds: number }) {
  const q = state.question!;
  const running = state.status === "open";
  const withMedia = Boolean(q.media);
  const maxLen = Math.max(...q.options.map((o) => o.length));
  const compact = withMedia || maxLen > 130;

  const options = LETTERS.map((L, i) => (
    <motion.div
      key={L}
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: 0.1 + i * 0.07 }}
      className={cn("flex items-center rounded-3xl px-5 shadow-xl", compact ? "gap-4 py-3 lg:py-4" : "gap-5 py-5 lg:py-7", OPTION_STYLES[L].button)}
      data-testid={`screen-option-${L.toLowerCase()}`}
    >
      <span className={cn("grid shrink-0 place-items-center rounded-2xl bg-black/15 font-heading font-black", compact ? "h-12 w-12 text-3xl" : "h-16 w-16 text-4xl")}>{L}</span>
      <OptionShape letter={L} className={cn("shrink-0 opacity-60", compact ? "h-5 w-5" : "h-7 w-7")} />
      <span className={cn("font-bold leading-snug min-w-0", optionTextClass(maxLen, withMedia))}>{q.options[i]}</span>
    </motion.div>
  ));

  return (
    <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -24 }} transition={{ duration: 0.35 }} className={cn("flex-1 flex flex-col max-w-7xl mx-auto w-full", withMedia ? "gap-4" : "gap-6")}>
      <div className="flex items-start gap-8">
        <h1 className={cn("flex-1 font-black leading-tight text-white", questionTextClass(q.text.length, withMedia))} data-testid="screen-question-text">{q.text}</h1>
        <div className="flex flex-col items-center gap-2 shrink-0">
          <CountdownRing seconds={seconds} duration={state.duration} running={running} size={withMedia ? 110 : 170} dark />
          <span className={cn("text-sm font-bold uppercase tracking-wider", running ? "text-amber-300" : "text-slate-400")} data-testid="screen-timer-label">
            {running ? (seconds > 0 ? "Rispondete ora!" : "Tempo scaduto") : "In attesa del via"}
          </span>
        </div>
      </div>
      {withMedia ? (
        // Media on the left, answers stacked on the right. The media box never adds height of its own:
        // it fills the free space of the screen (at least 30vh) and the file is scaled to fit inside it.
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5 items-stretch min-h-[30vh]">
          <div className="relative min-h-[30vh] rounded-3xl bg-black/40 border border-slate-800 overflow-hidden" data-testid="screen-question-media">
            <div className="absolute inset-0 p-3 flex items-center justify-center">
              <QuestionMedia media={q.media} className="max-h-full max-w-full rounded-2xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 content-center min-w-0">{options}</div>
        </div>
      ) : (
        <div className={cn("grid grid-cols-1 md:grid-cols-2 mt-auto", compact ? "gap-3" : "gap-5")}>{options}</div>
      )}
    </motion.div>
  );
}

/** Small fixed-size preview of the question's image or video (first frame, no controls) for the results screen. */
function MediaThumb({ media }: { media: MediaRef }) {
  const cls = "h-full w-full object-cover";
  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="shrink-0 h-24 w-36 lg:h-32 lg:w-48 2xl:h-40 2xl:w-60 overflow-hidden rounded-2xl border-2 border-slate-700 bg-black shadow-xl" data-testid="screen-results-media-thumb">
      {media.kind === "video"
        ? <video src={`${mediaUrl(media.id)}#t=0.5`} muted playsInline preload="metadata" className={cls} />
        : <img src={mediaUrl(media.id)} alt="Anteprima dell'immagine della domanda" className={cls} />}
    </motion.div>
  );
}

function ResultsView({ state }: { state: LiveState }) {
  const q = state.question!;
  const r = state.result;
  return (
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex-1 flex flex-col gap-4 2xl:gap-5 max-w-7xl mx-auto w-full" data-testid="screen-results">
      <div className="flex items-start gap-6">
        <div className="flex-1 min-w-0">
          <p className="uppercase tracking-[0.2em] text-amber-300 font-bold text-xl">Domanda {state.index + 1} · Risultati del gruppo</p>
          <h1 className={cn("mt-2 font-black leading-tight text-white", q.text.length > 70 ? "text-2xl lg:text-4xl" : "text-3xl lg:text-5xl")}>{q.text}</h1>
        </div>
        {q.media && <MediaThumb media={q.media} />}
      </div>
      {r && (
        <div className="rounded-[2rem] bg-slate-900/80 border border-slate-800 p-5 2xl:p-8 shadow-2xl">
          <ResultsChart result={r} options={q.options} dark big />
        </div>
      )}
      <p className="text-center text-lg 2xl:text-xl text-slate-400 line-clamp-1 2xl:line-clamp-none" data-testid="screen-correct-answer-line">
        Risposta corretta: <span className="font-heading font-black text-green-400 text-2xl" data-testid="screen-correct-answer">{q.correct}</span> · {q.correct ? q.options[LETTERS.indexOf(q.correct)] : ""}
      </p>
    </motion.div>
  );
}

function FinalView({ state }: { state: LiveState }) {
  const s = state.summary;
  const msg = useMemo(() => ENCOURAGEMENTS[Math.floor(Math.random() * ENCOURAGEMENTS.length)], []);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex-1 flex flex-col items-center justify-center text-center gap-8 max-w-6xl mx-auto w-full" data-testid="screen-final">
      <Confetti />
      <motion.div initial={{ scale: 0.5, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 120 }} className="relative z-10 grid h-28 w-28 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-orange-500 shadow-2xl">
        <Sparkles className="h-14 w-14 text-white" />
      </motion.div>
      <h1 className="relative z-10 text-5xl lg:text-7xl font-black">Esercitazione completata!</h1>
      {s && (
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
          <div className="rounded-3xl bg-slate-900/90 border border-slate-800 p-8">
            <div className="font-heading font-black text-7xl text-sky-300" data-testid="final-questions-completed">{s.questions_completed}</div>
            <div className="mt-2 text-xl text-slate-300 font-semibold">domande completate</div>
          </div>
          <div className="rounded-3xl bg-green-500/15 border border-green-500/30 p-8">
            <div className="font-heading font-black text-7xl text-green-400" data-testid="final-correct-pct">{s.correct_pct}%</div>
            <div className="mt-2 text-xl text-green-200 font-semibold">risposte corrette</div>
          </div>
          <div className="rounded-3xl bg-red-500/15 border border-red-500/30 p-8">
            <div className="font-heading font-black text-7xl text-red-400" data-testid="final-wrong-pct">{s.wrong_pct}%</div>
            <div className="mt-2 text-xl text-red-200 font-semibold">risposte sbagliate</div>
          </div>
        </div>
      )}
      <p className="relative z-10 flex items-center gap-3 text-2xl lg:text-3xl text-amber-200 font-semibold max-w-4xl" data-testid="final-message">
        <Heart className="h-8 w-8 shrink-0 fill-current" /> {msg}
      </p>
    </motion.div>
  );
}
