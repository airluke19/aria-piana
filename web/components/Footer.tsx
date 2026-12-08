import { STATIC } from "@/lib/static";

const link = "underline underline-offset-2";

/** Fonti, licenze e privacy: richiesti da chi fornisce dati e mappe. */
export function Footer() {
  return (
    <footer className="mx-auto mt-10 w-full max-w-6xl space-y-2 border-t border-hair px-4 py-5 text-xs leading-relaxed text-muted md:px-6">
      <p>
        Dati: <a className={link} href="https://www.arpat.toscana.it/">ARPAT Toscana</a>, riusati senza fini commerciali con licenza{" "}
        <a className={link} href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.it">CC BY-NC-SA 4.0</a> (vedi le{" "}
        <a className={link} href="https://www.arpat.toscana.it/note-legali/">note legali ARPAT</a>). Medie, conteggi e verdetti sono
        elaborazioni di Aria Piana. Mappe © <a className={link} href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.
      </p>
      <p>
        Progetto civico indipendente, non è un sito di ARPAT né di un ente pubblico. Le informazioni hanno solo scopo informativo:
        per gli atti ufficiali valgono le pubblicazioni di ARPAT.
      </p>
      <p>
        Privacy: nessun cookie, nessuna statistica di visita. Tema e comune scelti restano solo nel tuo dispositivo. La mappa è
        caricata dai server di OpenStreetMap{STATIC ? " e il sito è ospitato da GitHub" : ""}, che ricevono l&apos;indirizzo IP.
      </p>
      <p>
        <a className={link} href="https://github.com/airluke19/aria-piana">Codice sorgente</a>, licenza MIT.
      </p>
    </footer>
  );
}
