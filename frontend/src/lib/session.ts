// Session boundary for admin accounts (Supabase Auth). Phones use anonymous sessions, which
// never count as "signed in" for the admin area.
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { queryClient } from "./queryClient";
import { supabase } from "./supabase";

export type AuthState = { loading: true; session: null } | { loading: false; session: Session | null };

/** The current admin session (null when signed out or when only an anonymous phone session exists). */
export function useAdminSession(): AuthState {
  const [state, setState] = useState<AuthState>({ loading: true, session: null });
  useEffect(() => {
    const pick = (s: Session | null) => (s && !s.user.is_anonymous ? s : null);
    supabase.auth.getSession().then(({ data }) => setState({ loading: false, session: pick(data.session) }));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setState({ loading: false, session: pick(s) }));
    return () => data.subscription.unsubscribe();
  }, []);
  return state;
}

// Call after every successful login/signup: one account's cached data never renders for the next.
export function beginSession(): void {
  queryClient.clear();
}

// Call from every sign-out control; the hard redirect resets all in-memory state.
export async function endSession(redirectTo: string = import.meta.env.BASE_URL): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: "local" });
  } finally {
    queryClient.clear();
    window.location.assign(redirectTo);
  }
}
