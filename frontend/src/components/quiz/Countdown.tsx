import { cn } from "@/lib/utils";

/** Circular countdown ring. `seconds` comes from the server-derived remaining time. */
export function CountdownRing({
  seconds,
  duration,
  size = 160,
  running,
  dark = false,
}: {
  seconds: number;
  duration: number;
  size?: number;
  running: boolean;
  dark?: boolean;
}) {
  const stroke = Math.max(8, size / 14);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = duration > 0 ? seconds / duration : 0;
  const urgent = running && seconds <= 5;
  const color = urgent ? "#EF4444" : running ? "#FACC15" : dark ? "#38BDF8" : "#0284C7";
  return (
    <div
      className={cn("relative grid place-items-center", urgent && "animate-pulse")}
      style={{ width: size, height: size }}
      role="timer"
      aria-label={`${seconds} secondi rimanenti`}
      data-testid="timer-display"
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={dark ? "#1E293B" : "#E2E8F0"} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: "stroke-dashoffset 0.25s linear, stroke 0.3s ease" }}
        />
      </svg>
      <span
        className={cn("absolute font-mono font-black tabular-nums", dark ? "text-white" : "text-slate-900")}
        style={{ fontSize: size * 0.36 }}
        data-testid="timer-seconds"
      >
        {seconds}
      </span>
    </div>
  );
}
