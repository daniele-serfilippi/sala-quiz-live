import { useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { ClerkProvider, useAuth } from "@clerk/react";
import { setTokenGetter } from "@/lib/api";

const appearance = {
  variables: {
    colorPrimary: "#0284C7",
    colorPrimaryForeground: "#FFFFFF",
    fontFamily: "'Plus Jakarta Sans Variable', sans-serif",
    borderRadius: "0.875rem",
  },
};

interface ClerkConfig {
  enabled: boolean;
  publishable_key: string;
  proxy_url: string;
}

// Registers Clerk's getToken with the fetch layer during render so child queries see it.
function TokenBridge({ children }: { children: React.ReactNode }) {
  const { getToken } = useAuth();
  setTokenGetter(() => getToken());
  return <>{children}</>;
}

// Starts Clerk from the backend's runtime config, so deploy's live keys need no rebuild.
export default function ClerkAuthProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [config, setConfig] = useState<ClerkConfig | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0) => {
      try {
        const cfg = (await (await fetch(`/api/clerk/config`)).json()) as ClerkConfig;
        if (cfg.enabled) {
          if (!cancelled) setConfig(cfg);
          return;
        }
      } catch {
        /* retry below */
      }
      if (cancelled) return;
      if (attempt >= 20) {
        setUnavailable(true);
        return;
      }
      setTimeout(() => load(attempt + 1), 1500);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (unavailable)
    return <p style={{ padding: 24 }}>Accesso non disponibile al momento. Ricarica la pagina per riprovare.</p>;
  if (!config)
    return (
      <div className="min-h-dvh grid place-items-center text-muted-foreground" data-testid="auth-loading">
        Caricamento…
      </div>
    );
  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearance}
      localization={{
        signIn: { start: { title: "Accedi all'area amministratore", titleCombined: "Accedi all'area amministratore", subtitle: "", subtitleCombined: "" } },
        signUp: { start: { title: "Crea il tuo account", titleCombined: "Crea il tuo account", subtitle: "", subtitleCombined: "" } },
      }}
      routerPush={(to: string) => navigate(to)}
      routerReplace={(to: string) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/admin"
      signUpFallbackRedirectUrl="/admin"
      afterSignOutUrl="/"
    >
      <TokenBridge>{children}</TokenBridge>
    </ClerkProvider>
  );
}

/** Layout route: one Clerk instance shared by /admin, /sign-in and /sign-up. */
export function ClerkLayout() {
  return (
    <ClerkAuthProvider>
      <Outlet />
    </ClerkAuthProvider>
  );
}
