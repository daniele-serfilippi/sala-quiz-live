import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Upload, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QuestionMedia } from "@/components/quiz/QuestionMedia";
import { OPTION_STYLES } from "@/components/quiz/options";
import { apiUpload, errorMessage } from "@/lib/api";
import { LETTERS, type Letter, type MediaRecord, type MediaRef, type Question, type QuestionIn } from "@/lib/types";
import { cn } from "@/lib/utils";

const EMPTY: QuestionIn = { text: "", options: ["", "", "", ""], correct: "A", media: null, duration: 30 };
const DURATIONS = [30, 45, 60, 90, 120];

export function QuestionDialog({ open, onOpenChange, initial, onSave, saving }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: Question | null;
  onSave: (q: QuestionIn) => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<QuestionIn>(EMPTY);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setForm(initial ? { text: initial.text, options: [...initial.options], correct: initial.correct, media: initial.media, duration: initial.duration ?? 30 } : EMPTY);
  }, [open, initial]);

  const setOption = (i: number, v: string) => setForm((f) => ({ ...f, options: f.options.map((o, k) => (k === i ? v : o)) }));
  const valid = form.text.trim() && form.options.every((o) => o.trim());

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const rec = await apiUpload<MediaRecord>("/media", file);
      const media: MediaRef = { id: rec.id, kind: rec.kind };
      setForm((f) => ({ ...f, media }));
      toast.success("File caricato");
    } catch (err) {
      toast.error(errorMessage(err, "Caricamento non riuscito"));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initial ? "Modifica domanda" : "Nuova domanda"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="q-text">Testo della domanda</Label>
            <Textarea id="q-text" rows={3} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="Scrivi la domanda…" data-testid="question-text-input" />
          </div>
          <div className="space-y-3">
            <Label>Risposte (tocca la lettera per indicare quella corretta)</Label>
            {LETTERS.map((L, i) => (
              <div key={L} className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, correct: L as Letter })}
                  className={cn(
                    "grid h-11 w-11 shrink-0 place-items-center rounded-xl font-heading font-black text-lg transition-[transform,box-shadow] duration-150",
                    OPTION_STYLES[L].button,
                    form.correct === L ? "ring-4 ring-green-400 ring-offset-2 scale-105" : "opacity-60 hover:opacity-100",
                  )}
                  aria-label={`Segna ${L} come corretta`}
                  data-testid={`question-correct-${L.toLowerCase()}`}
                >
                  {L}
                </button>
                <Input value={form.options[i]} onChange={(e) => setOption(i, e.target.value)} placeholder={`Risposta ${L}`} className="h-11" data-testid={`question-option-${L.toLowerCase()}-input`} />
              </div>
            ))}
            <p className="text-sm text-green-700 font-semibold" data-testid="question-correct-label">Risposta corretta: {form.correct}</p>
          </div>
          <div className="space-y-2">
            <Label>Tempo per rispondere</Label>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tempo per rispondere">
              {DURATIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={form.duration === d}
                  onClick={() => setForm({ ...form, duration: d })}
                  className={cn(
                    "rounded-xl border px-4 py-2 font-bold transition-[background-color,color,transform] active:scale-95",
                    form.duration === d ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200 hover:border-slate-400",
                  )}
                  data-testid={`question-duration-${d}`}
                >
                  {d} sec
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">Dai più tempo alle domande con immagini, video o risposte lunghe.</p>
          </div>
          <div className="space-y-2">
            <Label>Immagine o video (facoltativo)</Label>
            {form.media ? (
              <div className="relative rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <QuestionMedia media={form.media} className="max-h-56" />
                <Button type="button" size="sm" variant="destructive" className="absolute top-2 right-2" onClick={() => setForm({ ...form, media: null })} data-testid="question-media-remove">
                  <X className="h-4 w-4" /> Rimuovi
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="w-full rounded-2xl border-2 border-dashed border-slate-300 hover:border-sky-400 hover:bg-sky-50 py-6 flex flex-col items-center gap-2 text-slate-500 transition-colors"
                data-testid="question-media-upload"
              >
                {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Upload className="h-6 w-6" />}
                <span className="font-semibold">{uploading ? "Caricamento…" : "Carica immagine (max 10 MB) o video (max 40 MB)"}</span>
                <span className="text-xs">JPG, PNG, WEBP, GIF, MP4, WEBM, MOV</span>
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} data-testid="question-media-file-input" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annulla</Button>
          <Button disabled={!valid || saving || uploading} onClick={() => onSave({ ...form, text: form.text.trim(), options: form.options.map((o) => o.trim()) })} data-testid="question-save-button">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Salva domanda
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
