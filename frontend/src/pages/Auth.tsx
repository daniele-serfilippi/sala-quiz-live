import { Link } from "react-router-dom";
import { SignIn, SignUp } from "@clerk/react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/quiz/Brand";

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

export function SignInPage() {
  return (
    <AuthLayout>
      <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp />
    </AuthLayout>
  );
}

export function SignUpPage() {
  return (
    <AuthLayout>
      <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
    </AuthLayout>
  );
}
