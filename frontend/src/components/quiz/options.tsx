import type { Letter } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface OptionStyle {
  letter: Letter;
  hex: string;
  button: string;
  soft: string;
  label: string;
}

export const OPTION_STYLES: Record<Letter, OptionStyle> = {
  A: { letter: "A", hex: "#EF4444", button: "bg-[#EF4444] hover:bg-[#DC2626] active:bg-[#B91C1C] text-white", soft: "bg-red-50 border-red-200 text-red-900", label: "triangolo" },
  B: { letter: "B", hex: "#2563EB", button: "bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] text-white", soft: "bg-blue-50 border-blue-200 text-blue-900", label: "cerchio" },
  C: { letter: "C", hex: "#EAB308", button: "bg-[#EAB308] hover:bg-[#CA8A04] active:bg-[#A16207] text-[#422006]", soft: "bg-yellow-50 border-yellow-200 text-yellow-900", label: "rombo" },
  D: { letter: "D", hex: "#16A34A", button: "bg-[#16A34A] hover:bg-[#15803D] active:bg-[#166534] text-white", soft: "bg-green-50 border-green-200 text-green-900", label: "quadrato" },
};

/** Distinct shape per letter so colour-blind participants can tell options apart. */
export function OptionShape({ letter, className }: { letter: Letter; className?: string }) {
  const common = { className: cn("shrink-0", className), viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": true };
  switch (letter) {
    case "A":
      return <svg {...common}><path d="M12 3 22 20H2z" /></svg>;
    case "B":
      return <svg {...common}><circle cx="12" cy="12" r="9.5" /></svg>;
    case "C":
      return <svg {...common}><path d="M12 2 22 12 12 22 2 12z" /></svg>;
    default:
      return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="2.5" /></svg>;
  }
}

export function OptionBadge({ letter, className }: { letter: Letter; className?: string }) {
  const s = OPTION_STYLES[letter];
  return (
    <span
      className={cn("inline-flex items-center justify-center gap-1 rounded-xl font-heading font-black", s.button, className)}
      style={{ backgroundColor: s.hex }}
    >
      {letter}
    </span>
  );
}
