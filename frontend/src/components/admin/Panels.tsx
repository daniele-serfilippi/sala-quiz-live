import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Printer, Copy, Upload, Trash2, Loader2, Image as ImageIcon, Video, Crown, Star } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiDelete, apiGet, apiPatch, apiPut, apiUpload, errorMessage, mediaUrl } from "@/lib/api";
import { DEFAULT_SITE_TITLE, participateUrl, useSettings } from "@/lib/live";
import type { MediaRecord, Settings, UserRow, UsersList } from "@/lib/types";
import { cn } from "@/lib/utils";

export function QrPanel() {
  const url = participateUrl();
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="rounded-3xl bg-white border border-slate-200 p-8 shadow-sm flex flex-col items-center gap-4">
        <div className="rounded-3xl border-4 border-slate-900 p-4 bg-white" data-testid="admin-qr-code">
          <QRCodeSVG value={url} size={260} level="H" marginSize={0} />
        </div>
        <p className="font-mono text-sm text-slate-600 break-all text-center" data-testid="admin-qr-url">{url}</p>
        <div className="flex gap-2">
          <Link to="/qr" className={buttonVariants({ size: "lg" })} data-testid="admin-qr-print-link"><Printer className="h-4 w-4" /> Pagina di stampa</Link>
          <Button variant="outline" size="lg" onClick={() => navigator.clipboard?.writeText(url).then(() => toast.success("Link copiato"))} data-testid="admin-qr-copy"><Copy className="h-4 w-4" /> Copia link</Button>
        </div>
      </div>
      <div className="rounded-3xl bg-amber-50 border border-amber-200 p-8 space-y-3 text-amber-900">
        <h3 className="text-xl font-black">QR Code permanente</h3>
        <p>Il codice porta sempre alla pagina <b>/partecipa</b> e non cambia mai tra una sessione e l'altra: stampalo una volta e riutilizzalo ogni settimana.</p>
        <p>Quando avvii una nuova sessione, i telefoni già collegati ricevono automaticamente le nuove domande.</p>
        <p className="text-sm text-amber-700">Suggerimento: stampa il QR Code dopo aver pubblicato il sito, così conterrà l'indirizzo definitivo.</p>
      </div>
    </div>
  );
}

export function MediaPanel() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const media = useQuery({ queryKey: ["media"], queryFn: () => apiGet<MediaRecord[]>("/media") });
  const settings = useSettings();
  const s: Settings = settings.data ?? { logo_media_id: null, banner_media_id: null, site_title: DEFAULT_SITE_TITLE };
  const [siteTitle, setSiteTitle] = useState(s.site_title);
  useEffect(() => setSiteTitle(s.site_title), [s.site_title]);

  const upload = useMutation({
    mutationFn: (f: File) => apiUpload<MediaRecord>("/media", f),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["media"] }); toast.success("File caricato"); },
    onError: (e) => toast.error(errorMessage(e, "Caricamento non riuscito")),
    onSettled: () => { if (fileRef.current) fileRef.current.value = ""; },
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete<{ ok: boolean }>(`/media/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["media"] }); toast.success("File rimosso"); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const save = useMutation({
    mutationFn: (body: Settings) => apiPut<Settings>("/settings", body),
    onSuccess: (data) => { qc.setQueryData(["settings"], data); toast.success("Impostazioni aggiornate"); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="space-y-6">
      <form
        className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-3"
        onSubmit={(e) => { e.preventDefault(); if (siteTitle.trim()) save.mutate({ ...s, site_title: siteTitle.trim() }); }}
      >
        <div>
          <h3 className="text-xl font-black text-slate-900">Titolo del sito</h3>
          <p className="text-slate-500 text-sm">Appare in alto su tutte le pagine, sullo schermo TV e nella scheda del browser.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input value={siteTitle} onChange={(e) => setSiteTitle(e.target.value)} maxLength={80} className="h-11 text-lg font-semibold flex-1 min-w-[240px]" data-testid="site-title-input" />
          <Button type="submit" size="lg" disabled={!siteTitle.trim() || siteTitle.trim() === s.site_title || save.isPending} data-testid="site-title-save-button">Salva titolo</Button>
        </div>
      </form>
      <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-black text-slate-900">Immagini autorizzate</h3>
          <p className="text-slate-500 text-sm">Carica il logo e le illustrazioni che hai il permesso di usare. Potrai sceglierne uno come logo e uno come illustrazione della homepage.</p>
        </div>
        <Button size="lg" disabled={upload.isPending} onClick={() => fileRef.current?.click()} data-testid="media-upload-button">
          {upload.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Carica file
        </Button>
        <input ref={fileRef} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} data-testid="media-file-input" />
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        {s.logo_media_id && <Button variant="outline" size="sm" onClick={() => save.mutate({ ...s, logo_media_id: null })} data-testid="media-clear-logo">Ripristina logo predefinito</Button>}
        {s.banner_media_id && <Button variant="outline" size="sm" onClick={() => save.mutate({ ...s, banner_media_id: null })} data-testid="media-clear-banner">Rimuovi illustrazione homepage</Button>}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4" data-testid="media-grid">
        {(media.data ?? []).map((m) => {
          const isLogo = s.logo_media_id === m.id;
          const isBanner = s.banner_media_id === m.id;
          return (
            <div key={m.id} className={cn("rounded-2xl bg-white border p-3 shadow-sm space-y-2", isLogo || isBanner ? "border-sky-400 ring-2 ring-sky-200" : "border-slate-200")} data-testid={`media-item-${m.id}`}>
              <div className="aspect-video rounded-xl bg-slate-100 overflow-hidden grid place-items-center">
                {m.kind === "image" ? <img src={mediaUrl(m.id)} alt={m.original_filename} className="h-full w-full object-cover" loading="lazy" /> : <Video className="h-10 w-10 text-slate-400" />}
              </div>
              <div className="flex items-center gap-1 text-xs text-slate-500 truncate">
                {m.kind === "image" ? <ImageIcon className="h-3 w-3" /> : <Video className="h-3 w-3" />}
                <span className="truncate">{m.original_filename}</span>
              </div>
              {m.kind === "image" && (
                <div className="flex gap-1">
                  <Button size="xs" variant={isLogo ? "default" : "outline"} onClick={() => save.mutate({ ...s, logo_media_id: m.id })} data-testid={`media-set-logo-${m.id}`}><Crown className="h-3 w-3" /> Logo</Button>
                  <Button size="xs" variant={isBanner ? "default" : "outline"} onClick={() => save.mutate({ ...s, banner_media_id: m.id })} data-testid={`media-set-banner-${m.id}`}><Star className="h-3 w-3" /> Homepage</Button>
                  <Button size="icon-xs" variant="ghost" className="ml-auto text-red-600" onClick={() => remove.mutate(m.id)} aria-label="Elimina" data-testid={`media-delete-${m.id}`}><Trash2 className="h-3 w-3" /></Button>
                </div>
              )}
              {m.kind === "video" && (
                <Button size="xs" variant="ghost" className="text-red-600" onClick={() => remove.mutate(m.id)} data-testid={`media-delete-${m.id}`}><Trash2 className="h-3 w-3" /> Elimina</Button>
              )}
            </div>
          );
        })}
        {media.data?.length === 0 && <p className="text-slate-500 col-span-full py-8 text-center">Nessun file caricato.</p>}
      </div>
    </div>
  );
}

const ROLE_LABEL: Record<string, string> = { admin: "Amministratore", member: "Senza accesso" };

export function UsersPanel({ meId }: { meId: string }) {
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ["users"], queryFn: () => apiGet<UsersList>("/users") });
  const setRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => apiPatch<UserRow>(`/users/${id}/role`, { role }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["users"] }); toast.success("Ruolo aggiornato"); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-3" data-testid="users-list">
        {(users.data?.users ?? []).map((u) => (
          <div key={u.user_id} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 px-4 py-3" data-testid={`user-row-${u.user_id}`}>
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 truncate">{u.email || u.user_id}</div>
              {u.user_id === meId && <div className="text-xs text-sky-600 font-semibold">Sei tu</div>}
              {u.is_owner && <div className="text-xs text-amber-700 font-semibold" data-testid={`user-owner-badge-${u.user_id}`}>Amministratore principale · non può essere rimosso</div>}
            </div>
            <Select value={u.role} disabled={u.is_owner} onValueChange={(v: string) => setRole.mutate({ id: u.user_id, role: v })}>
              <SelectTrigger className="w-48" data-testid={`user-role-select-${u.user_id}`}>
                <SelectValue>{(v) => ROLE_LABEL[v as string] ?? (v as string)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(users.data?.roles ?? []).map((r) => (
                  <SelectItem key={r} value={r}>{ROLE_LABEL[r] ?? r}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        {users.isLoading && <p className="text-slate-500">Caricamento…</p>}
      </div>
      <div className="rounded-3xl bg-sky-50 border border-sky-200 p-6 space-y-3 text-sky-900">
        <h3 className="text-lg font-black">Aggiungere un amministratore</h3>
        <ol className="list-decimal pl-5 space-y-2 text-sm">
          <li>Chiedi alla persona di aprire <b>/admin</b> e registrarsi con la propria email (o Google).</li>
          <li>Comparirà in questo elenco come «Senza accesso».</li>
          <li>Cambia il ruolo in «Amministratore»: potrà gestire domande e sessioni.</li>
        </ol>
        <p className="text-xs text-sky-700">Deve restare sempre almeno un amministratore.</p>
      </div>
    </div>
  );
}
