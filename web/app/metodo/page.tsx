import { CIVIC } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Metodo · Aria Piana" };

const SECTIONS: [string, string[]][] = [
  ["Sorgenti", [
    "Solo dati ARPAT Toscana. Nessun valore è stimato, interpolato o inventato: un dato mancante resta vuoto.",
    "Certificati: l'archivio storico ARPAT a ciclo di validazione concluso, lo stesso usato per gli indicatori ufficiali. Sostituisce ogni altro valore per gli anni che copre.",
    "Provvisori: per gli anni non ancora in archivio, il bollettino giornaliero (PM10 e PM2.5) e la serie oraria in tempo reale (NO2), che ARPAT può ancora correggere.",
    "Gli orari ARPAT sono in ora solare (UTC+1).",
    ...(CIVIC ? [] : ["Sensori di privati e meteo da modello sono disattivati perché non certificati."]),
    "Nessun dato proviene dai camini di inceneritori o fabbriche.",
  ]],
  ["Luoghi e stazioni", [
    "Sono coperti tutti i comuni della Toscana. Solo alcuni hanno una centralina ARPAT; si usano quelle della rete regionale.",
    "La sezione \"Adesso\" mostra l'ultimo valore orario pubblicato da ARPAT, così com'è: è provvisorio e non viene confrontato con soglie.",
    "Per un comune senza centralina valgono quelle della sua zona omogenea, come definita da ARPAT: sono dati misurati altrove, con nome, comune e distanza indicati. Nessun valore è stimato o interpolato.",
    ...(CIVIC ? [
      "Un nodo civico va al luogo più vicino tra quelli il cui raggio lo contiene: Firenze, Prato e Pistoia 7 km, gli altri comuni 4 km. I nodi dichiarati interni sono scartati.",
      "Ufficiale e civico non vengono mai mediati tra loro.",
    ] : []),
  ]],
  ["Controlli qc-v1", [
    "Si applicano solo ai dati provvisori: i dati validati ARPAT non vengono filtrati né modificati.",
    "suspect: valore negativo; PM10 oltre 1000; PM2.5 maggiore di PM10 × 1,15 nello stesso istante (segnati entrambi).",
    "stuck: stesso valore per almeno 6 campioni consecutivi. Sulle serie arrotondate può colpire ore stabili a valori bassi.",
    ...(CIVIC ? ["humid_bias: umidità pari o superiore all'85% su un nodo civico. Il valore resta nelle medie."] : []),
    "suspect e stuck sono esclusi dalle medie. Un dato mancante resta vuoto, mai zero.",
  ]],
  ["Medie", [
    "Giorno solare Europe/Rome, di 23 o 25 ore ai cambi dell'ora.",
    "Serie orarie: media delle medie orarie. Copertura: ore con dato sul totale delle ore del giorno.",
    "Un giorno è valido con copertura di almeno il 75%.",
    "La media di un comune è la media delle sue stazioni valide. Soglie ed eventi si leggono stazione per stazione.",
  ]],
  ["Eventi", [
    "Un evento: la media di una stazione oltre il limite di legge (PM10 50) o, entro la legge, oltre il valore UE 2030 sul giorno (PM10 45, PM2.5 25, NO2 50).",
    ...(CIVIC ? ["Civico: media di un nodo oltre il valore UE 2030. Episodio locale con almeno 2 nodi concordi nello stesso luogo, altrimenti nodo singolo."] : []),
    "Gli ultimi 14 giorni ufficiali sono riletti a ogni raccolta: una correzione può modificare o togliere un evento.",
  ]],
  ["Soglie", [
    "Legge oggi (D.Lgs. 155/2010): PM10 24 h 50 per non più di 35 giorni l'anno, anno 40; PM2.5 anno 25; NO2 anno 40. Il limite orario dell'NO2 non è valutato.",
    "UE 2030 (Direttiva 2024/2881): PM10 24 h 45 (18 giorni), anno 20; PM2.5 24 h 25 (18 giorni), anno 10; NO2 24 h 50 (18 giorni), anno 20. Valori in µg/m³.",
    "Non viene calcolato alcun indice sintetico.",
  ]],
];

export default function Metodo() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Metodo</h1>
      <div className="surface mt-3 divide-y divide-hair">
        {SECTIONS.map(([title, lines]) => (
          <section key={title} className="grid gap-2 p-5 md:grid-cols-[12rem_1fr] md:p-7">
            <h2 className="text-sm font-semibold">{title}</h2>
            <div className="max-w-2xl space-y-2 text-sm leading-relaxed">
              {lines.map((line) => <p key={line}>{line}</p>)}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
