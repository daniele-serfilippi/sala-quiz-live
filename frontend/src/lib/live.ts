import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "@/lib/api";
import type { DeviceToken, LiveState, Settings } from "@/lib/types";

export const SCREEN_KEY = ["live", "screen"] as const;

/** Polls the server-owned live state once a second (realtime sync for every screen). */
export function useLiveState(deviceId?: string) {
  return useQuery({
    queryKey: deviceId ? ["live", "device", deviceId] : SCREEN_KEY,
    queryFn: () => apiGet<LiveState>(`/live/state${deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : ""}`),
    refetchInterval: 1000,
    refetchIntervalInBackground: true,
    retry: 1,
  });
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

const DEVICE_KEY = "sala-device-token";
export const DEVICE_QUERY_KEY = ["device-token"] as const;

/** Anonymous temporary identifier: issued (signed) by the server, stored only on this device,
 * never linked to a person. Ids from older versions (unsigned) are replaced automatically. */
export function useDeviceId(): string | undefined {
  const q = useQuery({
    queryKey: DEVICE_QUERY_KEY,
    queryFn: async () => {
      const saved = localStorage.getItem(DEVICE_KEY);
      if (saved && saved.includes(".")) return saved;
      const { device_id } = await apiPost<DeviceToken>("/live/device");
      localStorage.setItem(DEVICE_KEY, device_id);
      return device_id;
    },
    staleTime: Infinity,
    retry: 3,
    retryDelay: (n) => 2000 * (n + 1),
  });
  return q.data;
}

/** Throw away the stored id (e.g. the server rejected it) so a fresh one is requested. */
export function resetDeviceId(): void {
  localStorage.removeItem(DEVICE_KEY);
}

export const DEFAULT_SITE_TITLE = "Programma di manutenzione delle sale del regno";

export function useSiteTitle(): string {
  return useSettings().data?.site_title || DEFAULT_SITE_TITLE;
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: () => apiGet<Settings>("/settings"),
    staleTime: 60_000,
    retry: 1,
  });
}

export const participateUrl = () => `${window.location.origin}/partecipa`;
