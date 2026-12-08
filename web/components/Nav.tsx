"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { setTheme, useTheme } from "./theme";

// Tracciati in stile "linea", griglia 24×24.
const ICON = {
  air: <path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7a2.5 2.5 0 1 1-2.5 2.5" />,
  over: <path d="M12 4 2.8 19.5h18.4L12 4Zm0 6v4m0 2.8v.2" />,
  map: (
    <>
      <path d="M12 21s7-6.1 7-11.5a7 7 0 1 0-14 0C5 14.9 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  compare: <path d="M5 20V10m7 10V4m7 16v-7" />,
  more: <path d="M4 7h16M4 12h16M4 17h16" />,
  method: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8v.2" />
    </>
  ),
  health: <path d="M3 12h4l2.5-6 4 12 2.5-6h5" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </>
  ),
  moon: <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />,
};

function Icon({ name, className = "size-5" }: { name: keyof typeof ICON; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {ICON[name]}
    </svg>
  );
}

const MAIN = [
  { href: "/", label: "Aria", icon: "air" },
  { href: "/timeline", label: "Sforamenti", icon: "over" },
  { href: "/mappa", label: "Mappa", icon: "map" },
  { href: "/guida", label: "Guida", icon: "method" },
] as const;

const MORE = [
  { href: "/confronto", label: "Confronto", hint: "Dove si è sforato di più", icon: "compare" },
  { href: "/metodo", label: "Metodo", hint: "Da dove vengono i dati e come sono calcolati", icon: "method" },
  { href: "/salute", label: "Stato dei dati", hint: "Ultimo aggiornamento di ogni sorgente", icon: "health" },
] as const;

export function Nav() {
  const path = usePathname().replace(/(.)\/$/, "$1");
  const theme = useTheme();
  const other = theme === "dark" ? "light" : "dark";
  const sheet = useRef<HTMLDialogElement>(null);
  const inMore = MORE.some((l) => l.href === path);

  useEffect(() => {
    sheet.current?.close();
  }, [path]);

  const tab = (active: boolean) =>
    `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] text-[11px] font-medium ${
      active ? "bg-ink text-surface" : "text-muted"
    }`;

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-hair bg-paper/80 backdrop-blur-md">
        <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between px-4 md:px-6">
          <Link href="/" className="flex min-h-11 items-center text-[17px] font-semibold tracking-tight">
            Aria Piana
          </Link>
          <div className="flex items-center gap-3">
            <nav aria-label="Viste" className="hidden gap-0.5 text-[13px] md:flex lg:gap-1 lg:text-sm">
              {[...MAIN, ...MORE].map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={path === l.href ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-full px-2 text-center leading-tight lg:px-4 ${path === l.href ? "bg-ink text-surface" : "text-muted hover:text-ink"}`}
                >
                  {l.label}
                </Link>
              ))}
            </nav>
            <button
              type="button"
              onClick={() => setTheme(other)}
              aria-label={other === "dark" ? "Passa al tema scuro" : "Passa al tema chiaro"}
              title={other === "dark" ? "Tema scuro" : "Tema chiaro"}
              className="grid size-11 shrink-0 place-items-center rounded-full border border-hair bg-surface text-muted hover:text-ink"
            >
              <Icon name={other === "dark" ? "moon" : "sun"} />
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="Menu"
        className="fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-20 flex gap-0.5 rounded-[28px] border border-hair bg-surface/85 p-1 backdrop-blur-md md:hidden"
      >
        {MAIN.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={path === l.href ? "page" : undefined}
            // Toccare la voce già attiva riporta in cima.
            onClick={() => path === l.href && window.scrollTo({ top: 0, behavior: "smooth" })}
            className={tab(path === l.href)}
          >
            <Icon name={l.icon} className="size-[22px]" />
            {l.label}
          </Link>
        ))}
        <button type="button" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()} className={tab(inMore)}>
          <Icon name="more" className="size-[22px]" />
          Altro
        </button>
      </nav>

      <dialog
        ref={sheet}
        className="drawer"
        aria-label="Altro"
        onClick={(e) => e.target === sheet.current && sheet.current?.close()}
      >
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {MORE.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => sheet.current?.close()}
              className="flex min-h-16 items-center gap-4 rounded-2xl px-3 hover:bg-paper"
            >
              <Icon name={l.icon} />
              <span>
                <span className="block text-base font-medium">{l.label}</span>
                <span className="block text-xs text-muted">{l.hint}</span>
              </span>
            </Link>
          ))}
          <form method="dialog" className="mt-3">
            <button className="min-h-12 w-full rounded-full border border-hair text-sm font-medium">Chiudi</button>
          </form>
        </div>
      </dialog>
    </>
  );
}
