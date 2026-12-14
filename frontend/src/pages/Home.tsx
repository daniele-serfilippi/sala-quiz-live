import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Smartphone, Tv, ShieldCheck, QrCode, Users, Timer, EyeOff, ArrowRight, ImagePlus } from "lucide-react";
import { BrandLogo } from "@/components/quiz/Brand";
import { OPTION_STYLES, OptionShape } from "@/components/quiz/options";
import { mediaUrl } from "@/lib/api";
import { useSettings, useSiteTitle } from "@/lib/live";
import { LETTERS } from "@/lib/types";
import { cn } from "@/lib/utils";

const ACTIONS = [
  { to: "/partecipa", title: "Partecipa al quiz", desc: "Apri dal tuo smartphone e rispondi con A, B, C o D.", icon: Smartphone, color: "from-sky-500 to-blue-600", testid: "home-participate-link" },
  { to: "/schermo", title: "Schermo principale", desc: "Da aprire sul televisore della Sala del Regno.", icon: Tv, color: "from-amber-400 to-orange-500", testid: "home-screen-link" },
  { to: "/admin", title: "Area amministratore", desc: "Prepara le domande e guida l'esercitazione.", icon: ShieldCheck, color: "from-emerald-500 to-green-600", testid: "home-admin-link" },
];

const FEATURES = [
  { icon: EyeOff, title: "Anonimo", text: "Nessun nome, nessuna registrazione, solo risultati di gruppo." },
  { icon: Timer, title: "Tempo sincronizzato", text: "30 secondi per domanda, gestiti dal server per tutti." },
  { icon: QrCode, title: "QR Code permanente", text: "Stampalo una volta e riusalo ogni settimana." },
  { icon: Users, title: "Tutti insieme", text: "Tanti smartphone collegati contemporaneamente." },
];

function BannerSlot() {
  const { data } = useSettings();
  if (data?.banner_media_id) {
    return (
      <img
        src={mediaUrl(data.banner_media_id)}
        alt="Illustrazione"
        className="w-full aspect-[4/3] object-cover rounded-[2rem] shadow-xl border-4 border-white"
        data-testid="home-banner-image"
      />
    );
  }
  return (
    <div
      className="relative w-full aspect-[4/3] rounded-[2rem] bg-gradient-to-br from-sky-100 via-amber-50 to-rose-100 border-4 border-white shadow-xl overflow-hidden"
      data-testid="home-banner-placeholder"
    >
      <div className="absolute -top-10 -left-10 h-48 w-48 rounded-full bg-amber-300/60 animate-float-slow" />
      <div className="absolute bottom-6 -right-8 h-40 w-40 rounded-full bg-sky-300/60 animate-float" />
      <div className="absolute inset-0 grid grid-cols-2 gap-4 p-10 place-content-center">
        {LETTERS.map((L, i) => (
          <motion.div
            key={L}
            initial={{ opacity: 0, y: 20, rotate: -6 }}
            animate={{ opacity: 1, y: 0, rotate: i % 2 ? 3 : -3 }}
            transition={{ delay: 0.15 * i, type: "spring", stiffness: 120 }}
            className={cn("rounded-3xl aspect-square grid place-items-center shadow-lg", OPTION_STYLES[L].button)}
          >
            <div className="flex flex-col items-center">
              <span className="font-heading font-black text-5xl">{L}</span>
              <OptionShape letter={L} className="h-6 w-6 opacity-70 mt-1" />
            </div>
          </motion.div>
        ))}
      </div>
      <div className="absolute bottom-3 left-3 right-3 flex items-center gap-2 rounded-2xl bg-white/80 backdrop-blur px-3 py-2 text-xs text-slate-600">
        <ImagePlus className="h-4 w-4 text-sky-600" />
        Spazio riservato a un'illustrazione autorizzata (caricabile dall'area amministratore)
      </div>
    </div>
  );
}

export default function Home() {
  const siteTitle = useSiteTitle();
  return (
    <div className="min-h-dvh bg-background relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 right-[-8rem] h-96 w-96 rounded-full bg-sky-200/40 blur-3xl" />
      <div className="pointer-events-none absolute top-1/2 -left-32 h-80 w-80 rounded-full bg-amber-200/50 blur-3xl" />

      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/80 border-b border-sky-100/80">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <BrandLogo size="sm" />
          <nav className="flex items-center gap-1 text-sm font-semibold">
            <Link to="/partecipa" className="hidden sm:inline-flex px-3 py-2 rounded-xl hover:bg-sky-50 transition-colors" data-testid="nav-participate">Partecipa</Link>
            <Link to="/schermo" className="hidden sm:inline-flex px-3 py-2 rounded-xl hover:bg-sky-50 transition-colors" data-testid="nav-screen">Schermo</Link>
            <Link to="/admin" className="px-3 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-700 transition-colors" data-testid="nav-admin">Amministratore</Link>
          </nav>
        </div>
      </header>

      <main className="relative max-w-6xl mx-auto px-5">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center py-10 lg:py-16">
          <div className="lg:col-span-7 flex flex-col gap-6">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 text-amber-800 px-4 py-1.5 text-xs font-bold uppercase tracking-wider">
                Esercitazioni settimanali
              </span>
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.05 }}
              className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-slate-900 leading-[1.05]"
              data-testid="home-title"
            >
              {siteTitle}
            </motion.h1>
            <p className="text-lg text-slate-600 max-w-xl leading-relaxed">
              Un quiz a risposta multipla, semplice e anonimo: le domande appaiono sullo schermo principale,
              ognuno risponde dal proprio smartphone con quattro grandi pulsanti.
            </p>
            <div className="grid sm:grid-cols-3 gap-4 pt-2">
              {ACTIONS.map((a, i) => (
                <motion.div key={a.to} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.08 }}>
                  <Link
                    to={a.to}
                    data-testid={a.testid}
                    className="group flex h-full flex-col gap-3 rounded-3xl bg-white border border-slate-200 p-5 shadow-sm transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-lg"
                  >
                    <span className={cn("grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br text-white shadow", a.color)}>
                      <a.icon className="h-6 w-6" />
                    </span>
                    <span className="font-heading font-bold text-lg text-slate-900">{a.title}</span>
                    <span className="text-sm text-slate-500 leading-snug flex-1">{a.desc}</span>
                    <ArrowRight className="h-5 w-5 text-sky-600 transition-transform group-hover:translate-x-1" />
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>
          <div className="lg:col-span-5">
            <BannerSlot />
          </div>
        </section>

        <section className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-16">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-3xl bg-white/70 backdrop-blur border border-white p-5 shadow-sm">
              <f.icon className="h-6 w-6 text-sky-600" />
              <div className="mt-3 font-heading font-bold text-slate-900">{f.title}</div>
              <p className="mt-1 text-sm text-slate-500 leading-snug">{f.text}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="relative border-t border-slate-200/70 py-6 text-center text-xs text-slate-400">
        Partecipazione anonima · Nessun dato personale raccolto
      </footer>
    </div>
  );
}
