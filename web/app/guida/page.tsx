import Link from "next/link";
import { ParticleScale } from "@/components/ParticleScale";
import { POLLUTANTS, THRESHOLDS } from "@/lib/domain";
import { GUIDE } from "@/lib/guide";

export const metadata = { title: "Guida · Aria Piana" };

const STEPS = [
  ["Scegli dove", "Provincia e, se vuoi, comune. La scelta resta in tutte le pagine."],
  ["Guarda i colori", "Verde: l'ultimo dato è sotto la soglia del giorno. Rosso: è sopra. Grigio: non c'è un dato recente."],
  ["Controlla l'anno", "Quante volte si è superato il limite e se i giorni consentiti sono stati rispettati."],
];

const WORDS = [
  ["µg/m³", "Microgrammi per metro cubo: milionesimi di grammo di inquinante in un metro cubo d'aria."],
  ["Media del giorno (24 h)", "La media dei valori di tutto il giorno."],
  ["Sforamento", "Un giorno in cui la media supera la soglia. Dove c'è un limite sul giorno, è ammesso un certo numero di superamenti l'anno."],
  ["Media dell'anno", "La media di tutto l'anno solare. Ha un limite suo."],
  ["Dato certificato", "Dato dell'archivio validato e storicizzato: ARPAT lo usa per calcolare gli indicatori ufficiali."],
  ["Dato provvisorio", "Dato recente, non ancora definitivo."],
  ["Fondo, traffico, urbana, suburbana", "La classificazione che ARPAT assegna a ogni centralina. La riportiamo così com'è."],
  ["Zona omogenea", "Un gruppo di comuni nell'elenco delle zone di ARPAT. Se il tuo comune non ha una centralina, mostriamo quelle della stessa zona."],
];

const FAQ = [
  ["Perché nel mio comune non c'è un valore proprio?", "Perché non ha una centralina. Non calcoliamo stime: mostriamo la centralina più vicina della stessa zona, dicendo quale e a che distanza."],
  ["Se è tutto verde posso stare tranquillo?", "Verde vuol dire sotto la soglia indicata, non assenza di rischio. L'Organizzazione mondiale della sanità raccomanda valori più bassi dei limiti di legge."],
  ["Misurate i fumi di inceneritori e fabbriche?", "No. Qui ci sono solo le centraline ARPAT sulla qualità dell'aria, non misure ai camini."],
  ["Questo è un sito di ARPAT o di un ente pubblico?", "No. È un progetto civico a codice aperto che rilegge i dati pubblici di ARPAT Toscana. Conteggi e verdetti sono calcoli nostri."],
];

export default function Guida() {
  return (
    <>
      <section className="rounded-[28px] bg-brand px-5 py-7 text-white md:px-8">
        <h1 className="max-w-2xl text-3xl leading-tight font-semibold tracking-tight md:text-4xl">Capire l&apos;aria che respiri</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed">
          Aria Piana mostra quanto inquinamento hanno misurato le centraline ARPAT nei comuni di Firenze, Pistoia e Prato,
          e quante volte sono stati superati i limiti.
        </p>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-2xl bg-white/12 p-4">
              <span className="text-2xl font-semibold">{i + 1}</span>
              <h2 className="text-base font-semibold">{title}</h2>
              <p className="text-sm leading-relaxed">{text}</p>
            </li>
          ))}
        </ol>
        <Link href="/" className="mt-5 inline-flex min-h-12 items-center rounded-full bg-white px-6 font-semibold text-black">
          Guarda l&apos;aria del tuo comune
        </Link>
      </section>

      <h2 className="mt-8 text-2xl font-semibold tracking-tight">I tre inquinanti</h2>
      <div className="surface mt-3 grid gap-4 p-5 md:grid-cols-2 md:items-center md:p-7">
        <p className="text-base leading-relaxed">
          Le polveri si distinguono per grandezza. Alcune particelle sotto i 10 µm possono <strong>arrivare in profondità nei polmoni</strong>,
          e alcune anche nel sangue. L&apos;NO2 invece non è una polvere ma un gas.
        </p>
        <div>
          <ParticleScale />
          <a href="https://www.epa.gov/pm-pollution/particulate-matter-pm-basics" target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center text-sm text-official underline">
            Fonte sulle dimensioni: US EPA
          </a>
        </div>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        {POLLUTANTS.map((p) => (
          <article key={p} id={p} className="surface scroll-mt-20 p-5">
            <h3 className="text-2xl font-semibold tracking-tight">{GUIDE[p].name}</h3>
            <p className="font-medium">{GUIDE[p].short}</p>
            {([["Cos'è", GUIDE[p].what], ["Da dove viene", GUIDE[p].from], ["Cosa può causare", GUIDE[p].effects]] as const).map(([title, text]) => (
              <div key={title} className="mt-4">
                <h4 className="text-sm font-semibold">{title}</h4>
                <p className="text-sm leading-relaxed text-muted">{text}</p>
              </div>
            ))}
            <p className="mt-4 text-xs font-semibold">Fonti</p>
            {GUIDE[p].sources.map(([label, href]) => (
              <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center text-sm text-official underline">
                {label}
              </a>
            ))}
          </article>
        ))}
      </div>

      <h2 className="mt-8 text-2xl font-semibold tracking-tight">Quali sono i limiti</h2>
      <div className="surface mt-3 overflow-x-auto p-3 md:p-5">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="p-2 font-normal">µg/m³</th>
              <th className="p-2 text-right font-semibold">Legge oggi</th>
              <th className="p-2 text-right font-semibold">UE dal 2030</th>
              <th className="p-2 text-right font-semibold">Consiglio OMS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hair">
            {POLLUTANTS.flatMap((p) =>
              (["daily", "annual"] as const).map((kind) => (
                <tr key={p + kind}>
                  <th className="p-2 text-left font-medium">
                    {GUIDE[p].name}, {kind === "daily" ? "giorno" : "anno"}
                  </th>
                  <td className="p-2 text-right">{THRESHOLDS.law[p][kind] ?? "nessuno"}</td>
                  <td className="p-2 text-right">{THRESHOLDS.eu2030[p][kind]}</td>
                  <td className="p-2 text-right">{kind === "daily" ? GUIDE[p].who.day : GUIDE[p].who.year}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
        <p className="mt-3 px-2 text-xs leading-relaxed text-muted">
          Giorni ammessi sopra il limite del giorno: PM10 oggi 35 l&apos;anno; dal 2030, 18 per ciascun inquinante. Per l&apos;NO2 esiste anche un
          limite orario di 200 (superabile 18 volte l&apos;anno oggi, 3 dal 2030), che qui non è valutato. I valori OMS sono raccomandazioni per la salute, non obblighi di legge.
        </p>
        {[
          ["Legge oggi: ARPAT, D.Lgs. 155/2010", "https://www.arpat.toscana.it/limiti-di-riferimento-d-lgs-155-2010/"],
          ["UE 2030: Direttiva 2024/2881", "https://eur-lex.europa.eu/eli/dir/2024/2881/oj"],
          ["OMS: linee guida 2021", "https://www.who.int/publications/i/item/9789240034228"],
        ].map(([label, href]) => (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center px-2 text-sm text-official underline">
            {label}
          </a>
        ))}
      </div>

      <h2 className="mt-8 text-2xl font-semibold tracking-tight">Parole che trovi nel sito</h2>
      <dl className="surface mt-3 divide-y divide-hair">
        {WORDS.map(([term, text]) => (
          <div key={term} className="grid gap-1 px-5 py-3 md:grid-cols-[14rem_1fr]">
            <dt className="text-sm font-semibold">{term}</dt>
            <dd className="text-sm leading-relaxed text-muted">{text}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-8 text-2xl font-semibold tracking-tight">Domande frequenti</h2>
      <div className="surface mt-3 divide-y divide-hair">
        {FAQ.map(([question, answer]) => (
          <details key={question} className="group px-5">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold">
              {question}
              <span aria-hidden className="text-muted group-open:rotate-45">+</span>
            </summary>
            <p className="max-w-2xl pb-4 text-sm leading-relaxed text-muted">{answer}</p>
          </details>
        ))}
      </div>
    </>
  );
}
