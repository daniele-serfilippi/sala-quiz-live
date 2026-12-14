import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, ArrowUp, ArrowDown, Save, FolderPlus, Image as ImageIcon, Video, ListChecks, Copy, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QuestionDialog } from "@/components/admin/QuestionDialog";
import { OPTION_STYLES } from "@/components/quiz/options";
import { apiDelete, apiGet, apiPost, apiPut, errorMessage } from "@/lib/api";
import { LETTERS, type Question, type QuestionIn, type Quiz } from "@/lib/types";
import { cn } from "@/lib/utils";

export function QuizEditor() {
  const qc = useQueryClient();
  const quizzes = useQuery({ queryKey: ["quizzes"], queryFn: () => apiGet<Quiz[]>("/quizzes") });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [title, setTitle] = useState("");
  const [editing, setEditing] = useState<Question | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toDelete, setToDelete] = useState<{ kind: "quiz" | "question"; id: string } | null>(null);

  const list = quizzes.data ?? [];
  const selected = list.find((q) => q.id === selectedId) ?? list[0] ?? null;
  useEffect(() => setTitle(selected?.title ?? ""), [selected?.id, selected?.title]);

  const refresh = (quiz?: Quiz) => {
    if (quiz) qc.setQueryData<Quiz[]>(["quizzes"], (old) => (old ?? []).map((q) => (q.id === quiz.id ? quiz : q)));
    qc.invalidateQueries({ queryKey: ["quizzes"] });
  };
  const onError = (err: unknown) => toast.error(errorMessage(err));

  const createQuiz = useMutation({
    mutationFn: (t: string) => apiPost<Quiz>("/quizzes", { title: t }),
    onSuccess: (q) => { setNewTitle(""); setSelectedId(q.id); refresh(); toast.success("Quiz creato"); },
    onError,
  });
  const renameQuiz = useMutation({
    mutationFn: ({ id, t }: { id: string; t: string }) => apiPut<Quiz>(`/quizzes/${id}`, { title: t }),
    onSuccess: (q) => { refresh(q); toast.success("Titolo salvato"); },
    onError,
  });
  const duplicateQuiz = useMutation({
    mutationFn: (id: string) => apiPost<Quiz>(`/quizzes/${id}/duplicate`),
    onSuccess: (q) => { setSelectedId(q.id); refresh(); toast.success("Quiz duplicato: ora puoi modificare la copia"); },
    onError,
  });
  const deleteQuiz = useMutation({
    mutationFn: (id: string) => apiDelete<{ ok: boolean }>(`/quizzes/${id}`),
    onSuccess: () => { setSelectedId(null); refresh(); toast.success("Quiz eliminato"); },
    onError,
  });
  const saveQuestion = useMutation({
    mutationFn: ({ quizId, q, id }: { quizId: string; q: QuestionIn; id?: string }) =>
      id ? apiPut<Quiz>(`/quizzes/${quizId}/questions/${id}`, q) : apiPost<Quiz>(`/quizzes/${quizId}/questions`, q),
    onSuccess: (quiz) => { refresh(quiz); setDialogOpen(false); toast.success("Domanda salvata"); },
    onError,
  });
  const deleteQuestion = useMutation({
    mutationFn: ({ quizId, id }: { quizId: string; id: string }) => apiDelete<Quiz>(`/quizzes/${quizId}/questions/${id}`),
    onSuccess: (quiz) => { refresh(quiz); toast.success("Domanda eliminata"); },
    onError,
  });
  const moveQuestion = useMutation({
    mutationFn: ({ quizId, id, dir }: { quizId: string; id: string; dir: number }) =>
      apiPost<Quiz>(`/quizzes/${quizId}/questions/${id}/move?direction=${dir}`),
    onSuccess: (quiz) => refresh(quiz),
    onError,
  });

  const confirmDelete = () => {
    if (!toDelete || !selected) return;
    if (toDelete.kind === "quiz") deleteQuiz.mutate(toDelete.id);
    else deleteQuestion.mutate({ quizId: selected.id, id: toDelete.id });
    setToDelete(null);
  };

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <aside className="space-y-4">
        <div className="rounded-3xl bg-gradient-to-br from-sky-500 to-blue-600 text-white p-5 shadow-md space-y-3" data-testid="quiz-new-card">
          <h3 className="font-heading font-black text-lg flex items-center gap-2"><FolderPlus className="h-5 w-5" /> Crea un nuovo quiz</h3>
          <p className="text-sm text-sky-100">Scrivi il titolo e salvalo: poi potrai aggiungere le domande.</p>
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (newTitle.trim()) createQuiz.mutate(newTitle.trim()); }}>
            <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Es. Esercitazione 12 maggio" className="h-11 bg-white text-slate-900" data-testid="quiz-new-title-input" />
            <Button type="submit" size="lg" variant="secondary" className="w-full font-bold" disabled={!newTitle.trim() || createQuiz.isPending} data-testid="quiz-create-button">
              <Plus className="h-4 w-4" /> Crea e salva quiz
            </Button>
          </form>
        </div>
        <div className="rounded-3xl bg-white border border-slate-200 p-3 shadow-sm space-y-1" data-testid="quiz-list">
          {list.length === 0 && <p className="p-3 text-sm text-slate-500">{quizzes.isLoading ? "Caricamento…" : "Nessun quiz salvato."}</p>}
          {list.map((q) => (
            <button
              key={q.id}
              onClick={() => setSelectedId(q.id)}
              className={cn("w-full text-left rounded-2xl px-4 py-3 transition-colors", selected?.id === q.id ? "bg-sky-50 ring-2 ring-sky-300" : "hover:bg-slate-50")}
              data-testid={`quiz-list-item-${q.id}`}
            >
              <div className="font-semibold text-slate-900 truncate">{q.title}</div>
              <div className="text-xs text-slate-500">{q.questions.length} domande</div>
            </button>
          ))}
        </div>
      </aside>

      <section className="lg:col-span-2 rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-6">
        {!selected ? (
          <div className="py-16 text-center text-slate-500" data-testid="quiz-empty">Non c'è ancora nessun quiz. Usa il riquadro «Crea un nuovo quiz» per iniziare.</div>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[220px] space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">Titolo del quiz</label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} className="h-11 text-lg font-semibold" data-testid="quiz-title-input" />
              </div>
              <Button variant="outline" disabled={!title.trim() || title === selected.title || renameQuiz.isPending} onClick={() => renameQuiz.mutate({ id: selected.id, t: title.trim() })} data-testid="quiz-rename-button">
                <Save className="h-4 w-4" /> Salva titolo
              </Button>
              <Button variant="outline" disabled={duplicateQuiz.isPending} onClick={() => duplicateQuiz.mutate(selected.id)} data-testid="quiz-duplicate-button">
                <Copy className="h-4 w-4" /> Duplica quiz
              </Button>
              <Button variant="ghost" className="text-red-600 hover:text-red-700" onClick={() => setToDelete({ kind: "quiz", id: selected.id })} data-testid="quiz-delete-button">
                <Trash2 className="h-4 w-4" /> Elimina quiz
              </Button>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-700">
                <ListChecks className="h-5 w-5 text-sky-600" />
                <span className="font-semibold" data-testid="quiz-question-count">{selected.questions.length} domande</span>
                <span className="text-xs text-slate-400">(consigliate 10 per esercitazione)</span>
              </div>
              <Button onClick={() => { setEditing(null); setDialogOpen(true); }} data-testid="question-add-button">
                <Plus className="h-4 w-4" /> Aggiungi domanda
              </Button>
            </div>

            <div className="space-y-3">
              {selected.questions.map((q, i) => (
                <div key={q.id} className="rounded-2xl border border-slate-200 p-4 hover:border-slate-300 transition-colors" data-testid={`question-card-${i}`}>
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-900 text-white font-heading font-black">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-900">{q.text}</p>
                      <div className="mt-2 grid sm:grid-cols-2 gap-1.5">
                        {LETTERS.map((L, k) => (
                          <div key={L} className={cn("flex items-center gap-2 rounded-lg px-2 py-1 text-sm", q.correct === L ? "bg-green-50 text-green-800 font-semibold" : "text-slate-600")}>
                            <span className={cn("grid h-5 w-5 place-items-center rounded text-[11px] font-black", OPTION_STYLES[L].button)}>{L}</span>
                            <span className="truncate">{q.options[k]}</span>
                            {q.correct === L && <span className="text-xs">✓</span>}
                          </div>
                        ))}
                      </div>
                      <span className="mt-2 mr-2 inline-flex items-center gap-1 text-xs text-slate-700 bg-slate-100 rounded-full px-2 py-0.5" data-testid={`question-duration-badge-${i}`}>
                        <Timer className="h-3 w-3" /> {q.duration ?? 30} sec
                      </span>
                      {q.media && (
                        <span className="mt-2 inline-flex items-center gap-1 text-xs text-sky-700 bg-sky-50 rounded-full px-2 py-0.5">
                          {q.media.kind === "video" ? <Video className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />} {q.media.kind === "video" ? "Video allegato" : "Immagine allegata"}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1">
                      <Button size="icon-sm" variant="ghost" disabled={i === 0} onClick={() => moveQuestion.mutate({ quizId: selected.id, id: q.id, dir: -1 })} aria-label="Sposta su" data-testid={`question-up-${i}`}><ArrowUp className="h-4 w-4" /></Button>
                      <Button size="icon-sm" variant="ghost" disabled={i === selected.questions.length - 1} onClick={() => moveQuestion.mutate({ quizId: selected.id, id: q.id, dir: 1 })} aria-label="Sposta giù" data-testid={`question-down-${i}`}><ArrowDown className="h-4 w-4" /></Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => { setEditing(q); setDialogOpen(true); }} aria-label="Modifica" data-testid={`question-edit-${i}`}><Pencil className="h-4 w-4" /></Button>
                      <Button size="icon-sm" variant="ghost" className="text-red-600" onClick={() => setToDelete({ kind: "question", id: q.id })} aria-label="Elimina" data-testid={`question-delete-${i}`}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                </div>
              ))}
              {selected.questions.length === 0 && <p className="py-10 text-center text-slate-500">Nessuna domanda: aggiungi la prima!</p>}
            </div>
          </>
        )}
      </section>

      <QuestionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editing}
        saving={saveQuestion.isPending}
        onSave={(q) => selected && saveQuestion.mutate({ quizId: selected.id, q, id: editing?.id })}
      />

      <Dialog open={toDelete !== null} onOpenChange={(o: boolean) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{toDelete?.kind === "quiz" ? "Eliminare questo quiz?" : "Eliminare questa domanda?"}</DialogTitle>
            <DialogDescription>L'operazione non può essere annullata.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>Annulla</Button>
            <Button variant="destructive" onClick={confirmDelete} data-testid="confirm-delete-button">Elimina</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
