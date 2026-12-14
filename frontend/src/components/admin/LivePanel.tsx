import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Play, Timer, Square, SkipForward, Flag, Power, Users, Tv, Image as ImageIcon, Video, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CountdownRing } from "@/components/quiz/Countdown";
import { ResultsChart } from "@/components/quiz/ResultsChart";
import { OPTION_STYLES } from "@/components/quiz/options";
import { errorMessage, liveAction, listQuizzes, type LiveAction } from "@/lib/api";
import { SCREEN_KEY, pageUrl, useLiveState, useRemainingSeconds } from "@/lib/live";
import { LETTERS, type Quiz } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  idle: { text: "Nessuna sessione", cls: "bg-slate-100 text-slate-600" },
  question: { text: "Domanda mostrata – timer fermo", cls: "bg-sky-100 text-sky-700" },
  open: { text: "Risposte aperte", cls: "bg-amber-100 text-amber-800" },
  results: { text: "Risultati sullo schermo", cls: "bg-green-100 text-green-700" },
  finished: { text: "Schermata finale", cls: "bg-purple-100 text-purple-700" },
};

export function LivePanel() {
  const qc = useQueryClient();
  const live = useLiveState();
  const state = live.data;
  const seconds = useRemainingSeconds(state, live.dataUpdatedAt);
  const quizzes = useQuery<Quiz[]>({ queryKey: ["quizzes"], queryFn: listQuizzes });
  const [quizId, setQuizId] = useState("");
  const [confirmEnd, setConfirmEnd] = useState(false);

  const act = useMutation({
    mutationFn: ({ path, quizId }: { path: LiveAction; quizId?: string }) => liveAction(path, quizId),
    onSuccess: (s) => {
      qc.setQueryData(SCREEN_KEY, s);
      qc.invalidateQueries({ queryKey: ["live"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const run = (path: LiveAction, body?: { quiz_id: string }, msg?: string) =>
    act.mutate({ path, quizId: body?.quiz_id }, { onSuccess: () => msg && toast.success(msg) });

  const status = state?.status ?? "idle";
  const titles = Object.fromEntries((quizzes.data ?? []).map((q) => [q.id, `${q.title} (${q.questions.length} domande)`]));
  const label = STATUS_LABEL[status];

  if (status === "idle") {
    return (
      <div className="grid lg:grid-cols-5 gap-6" data-testid="live-idle">
        <div className="lg:col-span-3 rounded-3xl bg-white border border-slate-200 p-8 shadow-sm space-y-6">
          <div>
            <h2 className="text-2xl font-black text-slate-900">Avvia una nuova sessione</h2>
            <p className="text-slate-500 mt-1">Scegli il quiz preparato. La prima domanda comparirà sullo schermo principale; il timer partirà solo quando lo avvii tu.</p>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700">Quiz</label>
            <Select value={quizId} onValueChange={(v: string) => setQuizId(v)}>
              <SelectTrigger className="w-full h-12" data-testid="live-quiz-select">
                <SelectValue>{(v) => (v ? titles[v as string] : "Scegli un quiz…")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(quizzes.data ?? []).map((q) => (
                  <SelectItem key={q.id} value={q.id} data-testid={`live-quiz-option-${q.id}`}>
                    {q.title} ({q.questions.length} domande)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {quizzes.data && quizzes.data.length === 0 && <p className="text-sm text-amber-700">Crea prima un quiz nella scheda «Quiz e domande».</p>}
          </div>
          <Button size="lg" className="h-14 px-8 text-lg rounded-2xl" disabled={!quizId || act.isPending} onClick={() => run("start", { quiz_id: quizId }, "Sessione avviata")} data-testid="admin-start-session">
            <Play className="h-5 w-5" /> Avvia sessione
          </Button>
        </div>
        <div className="lg:col-span-2 rounded-3xl bg-gradient-to-br from-sky-500 to-blue-700 text-white p-8 shadow-lg space-y-4">
          <Tv className="h-10 w-10" />
          <h3 className="text-xl font-black">Prima di iniziare</h3>
          <ol className="list-decimal pl-5 space-y-2 text-sky-50">
            <li>Apri <b>/schermo</b> sul televisore (schermo intero).</li>
            <li>Mostra il QR Code: i partecipanti lo inquadrano.</li>
            <li>Avvia la sessione e poi il timer per ogni domanda.</li>
          </ol>
          <a href={pageUrl("schermo")} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 px-4 py-2 font-semibold transition-colors" data-testid="live-open-screen-link">
            <Tv className="h-4 w-4" /> Apri lo schermo principale
          </a>
        </div>
      </div>
    );
  }

  const q = state!.question;
  const isLast = state!.index + 1 >= state!.total;

  return (
    <div className="space-y-6" data-testid="live-active">
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-heading font-black text-xl text-slate-900" data-testid="live-quiz-title">{state!.quiz_title}</span>
          <span className={cn("rounded-full px-3 py-1 text-xs font-bold", label.cls)} data-testid="live-status-badge">{label.text}</span>
        </div>
        <div className="flex items-center gap-2">
          <a href={pageUrl("schermo")} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 transition-colors">
            <Tv className="h-4 w-4" /> Schermo
          </a>
          <Button variant="outline" onClick={() => setConfirmEnd(true)} data-testid="admin-end-session">
            <Power className="h-4 w-4" /> Termina sessione
          </Button>
        </div>
      </div>

      {status === "finished" && state!.summary ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-8 shadow-sm space-y-6" data-testid="live-finished">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-black text-slate-900">Esercitazione completata</h2>
              <p className="text-slate-500">Lo schermo principale mostra il riepilogo finale del gruppo.</p>
            </div>
            <Button size="lg" onClick={() => run("end", undefined, "Sessione chiusa: puoi avviarne una nuova")} data-testid="admin-new-session">
              <RotateCcw className="h-4 w-4" /> Chiudi e prepara nuova sessione
            </Button>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <Stat label="Domande completate" value={`${state!.summary.questions_completed}/${state!.summary.total_questions}`} />
            <Stat label="Risposte corrette" value={`${state!.summary.correct_pct}%`} tone="green" />
            <Stat label="Risposte sbagliate" value={`${state!.summary.wrong_pct}%`} tone="red" />
          </div>
          <div className="space-y-2">
            {state!.summary.results.map((r) => (
              <div key={r.index} className="flex items-center gap-4 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                <span className="font-bold w-24">Domanda {r.index + 1}</span>
                <span className="text-slate-500 w-28">{r.total} risposte</span>
                <div className="flex-1 h-3 rounded-full bg-red-200 overflow-hidden"><div className="h-full bg-green-500" style={{ width: `${r.total ? r.correct_pct : 0}%` }} /></div>
                <span className="w-32 text-right font-semibold text-green-700">{r.correct_pct}% corrette</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        q && (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-3xl bg-white border border-slate-200 p-6 lg:p-8 shadow-sm space-y-5">
              <div className="flex items-center gap-3">
                <Badge variant="secondary" className="text-sm px-3 py-1" data-testid="live-question-number">Domanda {state!.index + 1} / {state!.total}</Badge>
                {q.media && (
                  <Badge variant="outline">{q.media.kind === "video" ? <Video className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}{q.media.kind === "video" ? "Video" : "Immagine"}</Badge>
                )}
              </div>
              <h2 className="text-2xl lg:text-3xl font-black text-slate-900 leading-snug" data-testid="live-question-text">{q.text}</h2>
              {status === "results" && state!.result ? (
                <ResultsChart result={state!.result} options={q.options} />
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {LETTERS.map((L, i) => (
                    <div key={L} className={cn("flex items-center gap-3 rounded-2xl border px-4 py-3", OPTION_STYLES[L].soft)}>
                      <span className={cn("grid h-9 w-9 place-items-center rounded-xl font-heading font-black", OPTION_STYLES[L].button)}>{L}</span>
                      <span className="font-semibold">{q.options[i]}</span>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-xs text-slate-400">I risultati sono sempre aggregati e anonimi: nessun dato individuale viene mostrato o conservato con nomi.</p>
            </div>

            <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm flex flex-col items-center gap-5">
              <CountdownRing seconds={seconds} duration={state!.duration} running={status === "open"} size={150} />
              <div className="flex items-center gap-2 rounded-2xl bg-sky-50 text-sky-800 px-5 py-3 w-full justify-center">
                <Users className="h-5 w-5" />
                <span className="font-heading font-black text-3xl" data-testid="live-answer-count">{state!.answer_count}</span>
                <span className="font-semibold">risposte ricevute</span>
              </div>
              <div className="w-full space-y-3">
                {status === "question" && (
                  <>
                    <Button size="lg" className="w-full h-14 text-lg rounded-2xl bg-amber-500 hover:bg-amber-600 text-amber-950" disabled={act.isPending} onClick={() => run("timer")} data-testid="admin-start-timer">
                      <Timer className="h-5 w-5" /> Avvia timer 30 secondi
                    </Button>
                    <Button variant="outline" className="w-full" disabled={act.isPending} onClick={() => run("next")} data-testid="admin-skip-question">
                      <SkipForward className="h-4 w-4" /> {isLast ? "Salta e termina" : "Salta domanda"}
                    </Button>
                  </>
                )}
                {status === "open" && (
                  <Button size="lg" variant="destructive" className="w-full h-14 text-lg rounded-2xl" disabled={act.isPending} onClick={() => run("close")} data-testid="admin-close-question">
                    <Square className="h-5 w-5" /> Chiudi domanda ora
                  </Button>
                )}
                {status === "results" && (
                  <Button size="lg" className="w-full h-14 text-lg rounded-2xl" disabled={act.isPending} onClick={() => run("next")} data-testid="admin-next-question">
                    {isLast ? <Flag className="h-5 w-5" /> : <SkipForward className="h-5 w-5" />}
                    {isLast ? "Mostra schermata finale" : "Domanda successiva"}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )
      )}

      <Dialog open={confirmEnd} onOpenChange={setConfirmEnd}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Terminare la sessione?</DialogTitle>
            <DialogDescription>
              Puoi mostrare subito il riepilogo finale sullo schermo oppure chiudere la sessione e tornare in attesa. Il QR Code resta sempre lo stesso.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            {status !== "finished" && (
              <Button variant="outline" onClick={() => { setConfirmEnd(false); run("finish", undefined, "Schermata finale mostrata"); }} data-testid="admin-confirm-finish">
                <Flag className="h-4 w-4" /> Mostra riepilogo finale
              </Button>
            )}
            <Button variant="destructive" onClick={() => { setConfirmEnd(false); run("end", undefined, "Sessione terminata"); }} data-testid="admin-confirm-end">
              <Power className="h-4 w-4" /> Chiudi sessione
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value, tone = "sky" }: { label: string; value: string; tone?: "sky" | "green" | "red" }) {
  const tones = { sky: "bg-sky-50 text-sky-700", green: "bg-green-50 text-green-700", red: "bg-red-50 text-red-700" };
  return (
    <div className={cn("rounded-2xl p-5", tones[tone])}>
      <div className="font-heading font-black text-4xl">{value}</div>
      <div className="text-sm font-semibold mt-1">{label}</div>
    </div>
  );
}
