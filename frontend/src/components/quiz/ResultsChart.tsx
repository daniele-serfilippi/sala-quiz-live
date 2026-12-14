import { motion } from "motion/react";
import { Pie, PieChart, Cell } from "recharts";
import { Check } from "lucide-react";
import { LETTERS, type QuestionResult } from "@/lib/types";
import { OPTION_STYLES, OptionShape } from "@/components/quiz/options";
import { cn } from "@/lib/utils";

/** Anonymous, collective results: correct vs wrong donut + per-option bars. */
export function ResultsChart({ result, options, dark = false, big = false }: {
  result: QuestionResult;
  options?: string[];
  dark?: boolean;
  big?: boolean;
}) {
  const hasData = result.total > 0;
  const pie = hasData
    ? [
        { name: "Corrette", value: result.correct_count, color: "#22C55E" },
        { name: "Sbagliate", value: result.total - result.correct_count, color: "#EF4444" },
      ]
    : [{ name: "Nessuna", value: 1, color: dark ? "#334155" : "#E2E8F0" }];
  const pieSize = big ? 230 : 200;
  const muted = dark ? "text-slate-400" : "text-slate-500";
  return (
    <div className={cn("grid gap-8 items-center", big ? "lg:grid-cols-[auto_minmax(0,1fr)]" : "md:grid-cols-[auto_minmax(0,1fr)]")} data-testid="results-chart">
      <div className="flex flex-col items-center gap-4">
        <div className="relative" style={{ width: pieSize, height: pieSize }}>
          <PieChart width={pieSize} height={pieSize}>
            <Pie data={pie} dataKey="value" innerRadius={pieSize * 0.32} outerRadius={pieSize * 0.48} startAngle={90} endAngle={-270} stroke="none" isAnimationActive>
              {pie.map((p) => <Cell key={p.name} fill={p.color} />)}
            </Pie>
          </PieChart>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <div className={cn("font-heading font-black leading-none", big ? "text-6xl" : "text-4xl", dark ? "text-white" : "text-slate-900")} data-testid="results-total">
                {result.total}
              </div>
              <div className={cn("text-sm font-semibold uppercase tracking-wider", muted)}>risposte</div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 w-full">
          <div className={cn("rounded-2xl px-4 py-3 text-center", dark ? "bg-green-500/15" : "bg-green-50")}>
            <div className={cn("font-heading font-black text-green-500", big ? "text-4xl" : "text-3xl")} data-testid="results-correct-pct">{result.correct_pct}%</div>
            <div className={cn("text-xs font-bold uppercase tracking-wider", dark ? "text-green-300" : "text-green-700")}>Corrette</div>
          </div>
          <div className={cn("rounded-2xl px-4 py-3 text-center", dark ? "bg-red-500/15" : "bg-red-50")}>
            <div className={cn("font-heading font-black text-red-500", big ? "text-4xl" : "text-3xl")} data-testid="results-wrong-pct">{result.wrong_pct}%</div>
            <div className={cn("text-xs font-bold uppercase tracking-wider", dark ? "text-red-300" : "text-red-700")}>Sbagliate</div>
          </div>
        </div>
      </div>
      <div className={cn("w-full min-w-0", big ? "space-y-3" : "space-y-4")}>
        {LETTERS.map((L, i) => {
          const count = result.counts[L] ?? 0;
          const pct = hasData ? Math.round((count / result.total) * 100) : 0;
          const isCorrect = result.correct === L;
          const s = OPTION_STYLES[L];
          return (
            <div key={L} className={cn("flex items-center gap-4", !isCorrect && "opacity-70")} data-testid={`results-bar-${L.toLowerCase()}`}>
              <span className={cn("grid place-items-center rounded-xl shrink-0 font-heading font-black", big ? "h-14 w-14 text-3xl" : "h-10 w-10 text-xl", s.button)}>
                {L}
              </span>
              <div className="flex-1 min-w-0">
                {options && (
                  <div className={cn("font-semibold mb-1", big ? "text-lg line-clamp-2 leading-snug" : "text-sm truncate", dark ? "text-slate-200" : "text-slate-700")}>
                    {options[i]}
                  </div>
                )}
                <div className={cn("relative rounded-full overflow-hidden", big ? "h-7" : "h-6", dark ? "bg-slate-800" : "bg-slate-100")}>
                  <motion.div
                    className="h-full rounded-full flex items-center justify-end pr-2"
                    style={{ backgroundColor: s.hex }}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(pct, 0)}%` }}
                    transition={{ type: "spring", stiffness: 70, damping: 16, delay: i * 0.08 }}
                  >
                    <OptionShape letter={L} className={cn("text-white/60", big ? "h-5 w-5" : "h-3 w-3")} />
                  </motion.div>
                </div>
              </div>
              <div className={cn("w-24 text-right font-heading font-black tabular-nums", big ? "text-3xl" : "text-lg", dark ? "text-white" : "text-slate-900")}>
                {pct}%
              </div>
              <span className="w-10 shrink-0">
                {isCorrect && (
                  <span className={cn("grid place-items-center rounded-full bg-green-500 text-white", big ? "h-10 w-10" : "h-7 w-7")} data-testid={`results-correct-mark-${L.toLowerCase()}`}>
                    <Check className={big ? "h-6 w-6" : "h-4 w-4"} strokeWidth={3} />
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
