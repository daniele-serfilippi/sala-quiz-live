import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { Printer, ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/quiz/Brand";
import { Button, buttonVariants } from "@/components/ui/button";
import { OPTION_STYLES } from "@/components/quiz/options";
import { participateUrl } from "@/lib/live";
import { LETTERS } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Printable permanent QR card: always points to /partecipa, identical every week. */
export default function QrPrint() {
  const url = participateUrl();
  return (
    <div className="min-h-dvh bg-slate-100 py-8 px-4 print:bg-white print:p-0">
      <div className="no-print max-w-xl mx-auto mb-6 flex items-center justify-between">
        <Link to="/admin" className={buttonVariants({ variant: "ghost" })} data-testid="qr-print-back">
          <ArrowLeft className="h-4 w-4" /> Indietro
        </Link>
        <Button onClick={() => window.print()} size="lg" data-testid="qr-print-button">
          <Printer className="h-4 w-4" /> Stampa
        </Button>
      </div>
      <div className="max-w-xl mx-auto rounded-[2rem] bg-white border-4 border-sky-200 p-10 text-center shadow-xl print:shadow-none print:border-sky-300" data-testid="qr-print-card">
        <div className="flex justify-center"><BrandLogo size="lg" /></div>
        <p className="mt-3 text-sm font-bold uppercase tracking-widest text-amber-700">Programma di manutenzione delle sale del regno</p>
        <h1 className="mt-6 text-3xl font-black text-slate-900">Partecipa al quiz!</h1>
        <p className="mt-2 text-slate-600">Inquadra il codice con la fotocamera dello smartphone</p>
        <div className="mt-6 inline-block rounded-3xl border-4 border-slate-900 p-5 bg-white">
          <QRCodeSVG value={url} size={300} level="H" marginSize={0} data-testid="qr-print-svg" />
        </div>
        <p className="mt-4 font-mono text-sm text-slate-500 break-all" data-testid="qr-print-url">{url}</p>
        <div className="mt-6 flex justify-center gap-3">
          {LETTERS.map((L) => (
            <span key={L} className={cn("grid h-12 w-12 place-items-center rounded-xl font-heading font-black text-2xl", OPTION_STYLES[L].button)} style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
              {L}
            </span>
          ))}
        </div>
        <p className="mt-6 text-sm text-slate-500">Nessuna registrazione · Partecipazione anonima</p>
      </div>
    </div>
  );
}
