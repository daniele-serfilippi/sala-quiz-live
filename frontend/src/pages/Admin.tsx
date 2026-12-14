import { Link, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Radio, ListChecks, QrCode, Images, UserCog, Home as HomeIcon, ShieldAlert, LogOut } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toaster } from "@/components/ui/sonner";
import { BrandLogo } from "@/components/quiz/Brand";
import { LivePanel } from "@/components/admin/LivePanel";
import { QuizEditor } from "@/components/admin/QuizEditor";
import { MediaPanel, QrPanel, UsersPanel } from "@/components/admin/Panels";
import { getMe } from "@/lib/api";
import { endSession, useAdminSession } from "@/lib/session";

export default function Admin() {
  const auth = useAdminSession();
  if (auth.loading) return <div className="min-h-dvh grid place-items-center text-muted-foreground" data-testid="auth-loading">Caricamento…</div>;
  if (!auth.session) return <Navigate to="/sign-in" replace />;
  return (
    <>
      <AdminGate userId={auth.session.user.id} email={auth.session.user.email ?? ""} />
      <Toaster richColors />
    </>
  );
}

function Shell({ children, email }: { children: React.ReactNode; email: string }) {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-sky-50/70 to-background">
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/85 border-b border-sky-100/80 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <BrandLogo size="sm" />
            <span className="hidden md:inline rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-xs font-bold uppercase tracking-wider">Area amministratore</span>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 transition-colors" aria-label="Homepage" data-testid="admin-home-link"><HomeIcon className="h-5 w-5" /></Link>
            <span className="hidden sm:inline text-sm text-slate-500" data-testid="admin-user-email">{email}</span>
            <button type="button" onClick={() => endSession()} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors" data-testid="admin-sign-out">
              <LogOut className="h-4 w-4" /> Esci
            </button>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}

function AdminGate({ userId, email }: { userId: string; email: string }) {
  const me = useQuery({ queryKey: ["me", userId], queryFn: getMe });

  if (me.isLoading || !me.data) {
    return (
      <Shell email={email}>
        <div className="py-24 text-center text-slate-500" data-testid="admin-loading">
          {me.isError ? "Impossibile verificare l'accesso. Ricarica la pagina." : "Verifica dell'accesso…"}
        </div>
      </Shell>
    );
  }
  if (me.data.role !== "admin") {
    return (
      <Shell email={email}>
        <div className="max-w-lg mx-auto mt-16 rounded-3xl bg-white border border-slate-200 p-10 text-center shadow-sm space-y-4" data-testid="admin-not-allowed">
          <ShieldAlert className="h-12 w-12 mx-auto text-amber-500" />
          <h1 className="text-2xl font-black">Accesso non ancora autorizzato</h1>
          <p className="text-slate-500">
            Il tuo account <b>{me.data.email}</b> è registrato, ma non è amministratore. Chiedi a un amministratore di abilitarti dalla scheda «Amministratori».
          </p>
        </div>
      </Shell>
    );
  }
  return (
    <Shell email={email}>
      <Tabs defaultValue="live" className="space-y-6">
        <TabsList className="flex flex-wrap h-auto gap-1 p-1.5 rounded-2xl bg-white border border-slate-200 shadow-sm w-full sm:w-auto">
          <TabsTrigger value="live" className="px-4 py-2 rounded-xl" data-testid="admin-tab-live"><Radio className="h-4 w-4" /> Regia live</TabsTrigger>
          <TabsTrigger value="quiz" className="px-4 py-2 rounded-xl" data-testid="admin-tab-quiz"><ListChecks className="h-4 w-4" /> Quiz e domande</TabsTrigger>
          <TabsTrigger value="qr" className="px-4 py-2 rounded-xl" data-testid="admin-tab-qr"><QrCode className="h-4 w-4" /> QR Code</TabsTrigger>
          <TabsTrigger value="media" className="px-4 py-2 rounded-xl" data-testid="admin-tab-media"><Images className="h-4 w-4" /> Titolo e immagini</TabsTrigger>
          <TabsTrigger value="users" className="px-4 py-2 rounded-xl" data-testid="admin-tab-users"><UserCog className="h-4 w-4" /> Amministratori</TabsTrigger>
        </TabsList>
        <TabsContent value="live"><LivePanel /></TabsContent>
        <TabsContent value="quiz"><QuizEditor /></TabsContent>
        <TabsContent value="qr"><QrPanel /></TabsContent>
        <TabsContent value="media"><MediaPanel /></TabsContent>
        <TabsContent value="users"><UsersPanel meId={me.data.user_id} /></TabsContent>
      </Tabs>
    </Shell>
  );
}
