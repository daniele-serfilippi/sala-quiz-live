import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, ShieldCheck, Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/quiz/Brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pageUrl } from "@/lib/live";
import { beginSession, useAdminSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh grid lg:grid-cols-2 bg-background">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-sky-500 via-sky-600 to-blue-700 text-white relative overflow-hidden">
        <div className="absolute -bottom-20 -right-20 h-80 w-80 rounded-full bg-amber-300/30 animate-float-slow" />
        <BrandLogo size="md" dark />
        <div className="relative space-y-4">
          <ShieldCheck className="h-12 w-12" />
          <h1 className="text-4xl font-black leading-tight">Area amministratore</h1>
          <p className="text-sky-100 text-lg max-w-md">Prepara le domande, guida l'esercitazione e mostra i risultati del gruppo.</p>
        </div>
        <span />
      </div>
      <div className="flex flex-col items-center justify-center gap-6 p-4 py-10">
        <Link to="/" className="self-start lg:self-center inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900 transition-colors" data-testid="auth-back-home">
          <ArrowLeft className="h-4 w-4" /> Torna alla homepage
        </Link>
        <div className="lg:hidden"><BrandLogo size="md" /></div>
        {children}
      </div>
    </div>
  );
}

const MESSAGES: [RegExp, string][] = [
  [/invalid login credentials/i, "Email o password non corretti"],
  [/already registered|already exists/i, "Esiste già un account con questa email: accedi"],
  [/email not confirmed/i, "Conferma prima la tua email (controlla la posta, anche nello spam)"],
  [/password should be|weak password/i, "Password troppo debole: almeno 8 caratteri"],
  [/rate limit|too many/i, "Troppi tentativi: riprova tra qualche minuto"],
  [/invalid email|unable to validate email/i, "Indirizzo email non valido"],
];
const translate = (msg: string) => MESSAGES.find(([re]) => re.test(msg))?.[1] ?? "Accesso non riuscito, riprova";

function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const signUp = mode === "sign-up";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    const creds = { email: email.trim(), password };
    const res = signUp
      ? await supabase.auth.signUp({ ...creds, options: { emailRedirectTo: pageUrl("admin") } })
      : await supabase.auth.signInWithPassword(creds);
    setBusy(false);
    if (res.error) return setError(translate(res.error.message));
    if (!res.data.session) return setInfo("Account creato: apri l'email di conferma che ti abbiamo inviato, poi accedi.");
    beginSession();
    navigate("/admin", { replace: true });
  };

  return (
    <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 shadow-xl p-8 space-y-5" data-testid={`auth-form-${mode}`}>
      <h2 className="text-xl font-black text-center">{signUp ? "Crea il tuo account" : "Accedi all'area amministratore"}</h2>
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 rounded-xl" data-testid="auth-email" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" type="password" autoComplete={signUp ? "new-password" : "current-password"} required minLength={8}
          value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 rounded-xl" data-testid="auth-password" />
        {signUp && <p className="text-xs text-slate-500">Almeno 8 caratteri.</p>}
      </div>
      {error && <p className="rounded-xl bg-red-50 text-red-700 text-sm px-3 py-2" role="alert" data-testid="auth-error">{error}</p>}
      {info && <p className="rounded-xl bg-green-50 text-green-700 text-sm px-3 py-2" role="status" data-testid="auth-info">{info}</p>}
      <Button type="submit" size="lg" className="w-full h-11 rounded-xl" disabled={busy} data-testid="auth-submit">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {signUp ? "Crea account" : "Accedi"}
      </Button>
      <p className="text-sm text-center text-slate-500">
        {signUp ? <>Hai già un account? <Link to="/sign-in" className="font-semibold text-sky-700">Accedi</Link></>
                : <>Nuovo amministratore? <Link to="/sign-up" className="font-semibold text-sky-700">Crea un account</Link></>}
      </p>
    </form>
  );
}

function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const auth = useAdminSession();
  if (!auth.loading && auth.session) return <Navigate to="/admin" replace />;
  return <AuthLayout><AuthForm mode={mode} /></AuthLayout>;
}

export const SignInPage = () => <AuthPage mode="sign-in" />;
export const SignUpPage = () => <AuthPage mode="sign-up" />;
