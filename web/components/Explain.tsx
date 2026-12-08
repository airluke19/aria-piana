import Link from "next/link";
import { POLLUTANT_LABEL, type Pollutant } from "@/lib/domain";
import { GUIDE } from "@/lib/guide";

const TEXT: Record<Pollutant, { measure: string; exceed: string }> = {
  pm10: {
    measure:
      "Particelle sospese con diametro fino a 10 µm, in µg per metro cubo d'aria. La composizione (metalli, diossine, idrocarburi) non è misurata qui.",
    exceed:
      "Si guarda la media del giorno. Legge oggi: 50 µg/m³, non più di 35 giorni l'anno; media annua 40. UE 2030: 45 µg/m³ per non più di 18 giorni; media annua 20.",
  },
  pm25: {
    measure:
      "Frazione fine delle polveri, diametro fino a 2,5 µm. È compresa nel PM10. La composizione chimica non è misurata qui.",
    exceed:
      "Legge oggi: solo un limite sulla media annua, 25 µg/m³. UE 2030: 25 µg/m³ sul giorno per non più di 18 giorni, media annua 10.",
  },
  no2: {
    measure:
      "Biossido di azoto, un gas.",
    exceed:
      "Legge oggi: media annua 40 µg/m³ (il limite orario di legge non è valutato da questa applicazione). UE 2030: 50 µg/m³ sul giorno per non più di 18 giorni, media annua 20.",
  },
};

export function Explain({ pollutant }: { pollutant: Pollutant }) {
  const t = TEXT[pollutant];
  const sections = [
    ["Cosa misura (e cosa resta fuori)",
      `${t.measure} Restano fuori l'aria interna, gli odori, l'ozono e le emissioni ai camini di inceneritori e fabbriche: qui non c'è nessun dato dai camini.`],
    ["Quando c'è uno sforamento", `${t.exceed} Un giorno sopra soglia non è da solo una violazione. Contano i dati ufficiali.`],
    ["Da dove viene", GUIDE[pollutant].from],
    ["Possibili effetti", GUIDE[pollutant].effects],
  ];
  return (
    <section aria-label={`Note su ${POLLUTANT_LABEL[pollutant]}`} className="mt-6">
      <p className="max-w-2xl text-sm text-muted">
        Solo centraline ARPAT Toscana, nessuna stima. Gli anni dell&apos;archivio validato sono certificati; quelli più
        recenti sono provvisori. Conteggi e verdetti sono calcoli di Aria Piana, non atti di ARPAT.
      </p>
      <div className="surface mt-3 divide-y divide-hair">
        {sections.map(([title, body]) => (
          <details key={title} className="group px-5">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium">
              {title}
              <span aria-hidden className="text-muted group-open:rotate-45">+</span>
            </summary>
            <p className="max-w-2xl pb-4 text-sm leading-relaxed text-muted">{body}</p>
          </details>
        ))}
      </div>
      <Link href={`/guida#${pollutant}`} className="inline-flex min-h-11 items-center text-sm text-official underline">
        Fonti di questi testi
      </Link>
    </section>
  );
}
