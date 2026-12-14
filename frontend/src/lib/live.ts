import { useEffect, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getLiveState, getSettings } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import type { LiveState } from "@/lib/types";

export const SCREEN_KEY = ["live", "screen"] as const;

// One shared Realtime subscription to the public "live_signal" row: it changes on every state
// change (start, timer, close, next...), and each listener then re-reads live_state().
let channel: RealtimeChannel | null = null;
let listeners = 0;

function subscribeLiveSignal(qc: QueryClient): () => void {
  listeners += 1;
  if (!channel) {
    channel = supabase
      .channel("live-signal")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "live_signal" }, () => {
        qc.invalidateQueries({ queryKey: ["live"] });
      })
      .subscribe((status) => {
        // After a reconnect (phone woke up, network came back) catch up immediately.
        if (status === "SUBSCRIBED") qc.invalidateQueries({ queryKey: ["live"] });
      });
  }
  return () => {
    listeners -= 1;
    if (listeners === 0 && channel) {
      supabase.removeChannel(channel);
      channel = null;
    }
  };
}

/** Server-owned live state, pushed via Realtime. Phones refetch every 10 s as a safety net;
 * the TV screen and the admin every 2 s, because they also show the live answer count. */
export function useLiveState(deviceId?: string) {
  const qc = useQueryClient();
  useEffect(() => subscribeLiveSignal(qc), [qc]);
  const query = useQuery({
    queryKey: deviceId ? ["live", "device", deviceId] : SCREEN_KEY,
    queryFn: getLiveState,
    refetchInterval: deviceId ? 10_000 : 2_000,
    refetchIntervalInBackground: true,
    retry: 1,
  });
  // When the timer runs out, read the state again: that read is what closes the question on the server.
  const { data, refetch } = query;
  useEffect(() => {
    if (data?.status !== "open") return;
    const t = setTimeout(() => refetch(), data.remaining_ms + 300);
    return () => clearTimeout(t);
  }, [data?.status, data?.remaining_ms, data?.session_id, data?.index, refetch]);
  return query;
}

/** Seconds left, derived from the server's remaining_ms at fetch time (no client clock trust). */
export function useRemainingSeconds(state: LiveState | undefined, fetchedAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  if (!state) return 0;
  if (state.status !== "open") return state.status === "question" ? state.duration : 0;
  return Math.max(0, Math.ceil((fetchedAt + state.remaining_ms - now) / 1000));
}

export const DEVICE_QUERY_KEY = ["device-id"] as const;

/** Anonymous identity for this phone: a Supabase anonymous sign-in, kept only on this device and
 * never linked to a person. The database uses it to allow one answer per phone per question. */
export function useDeviceId(): string | undefined {
  const q = useQuery({
    queryKey: DEVICE_QUERY_KEY,
    queryFn: async () => {
      localStorage.removeItem("sala-device-token"); // id format of the previous backend
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) return data.session.user.id;
      const res = await supabase.auth.signInAnonymously();
      if (res.error || !res.data.user) throw res.error ?? new Error("anonymous sign-in failed");
      return res.data.user.id;
    },
    staleTime: Infinity,
    retry: 3,
    retryDelay: (n) => 2000 * (n + 1),
  });
  return q.data;
}

/** The database did not accept this phone's identity: drop it (only if anonymous) so a new one is made. */
export async function resetDeviceId(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (!data.session || data.session.user.is_anonymous) await supabase.auth.signOut({ scope: "local" });
}

export const DEFAULT_SITE_TITLE = "Programma di manutenzione delle sale del regno";

export function useSiteTitle(): string {
  return useSettings().data?.site_title || DEFAULT_SITE_TITLE;
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: getSettings,
    staleTime: 60_000,
    retry: 1,
  });
}

/** Absolute URL of an app page, including the GitHub Pages sub-path (e.g. /sala-quiz-live/). */
export const pageUrl = (page: string) => `${window.location.origin}${import.meta.env.BASE_URL}${page}`;
export const participateUrl = () => pageUrl("partecipa");
