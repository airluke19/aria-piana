import type { Pollutant } from "./domain";

/**
 * Ogni frase su cos'è, origine ed effetti traduce o riassume le fonti elencate in `sources`
 * (lette l'8 dicembre 2026). Non aggiungere affermazioni senza una fonte.
 */
const EPA_PM = ["US EPA, le basi sul particolato", "https://www.epa.gov/pm-pollution/particulate-matter-pm-basics"] as const;
const EPA_PM_HEALTH = ["US EPA, effetti del particolato", "https://www.epa.gov/pm-pollution/health-and-environmental-effects-particulate-matter-pm"] as const;
const ARPAT_PM10 = ["ARPAT, PM10", "https://www.arpat.toscana.it/pm10/"] as const;
const EPA_NO2 = ["US EPA, le basi sull'NO2", "https://www.epa.gov/no2-pollution/basic-information-about-no2"] as const;

const PM_EFFECTS =
  "L'esposizione può interessare polmoni e cuore: tra gli effetti, asma aggravata, battito irregolare, infarti non fatali e morte prematura in chi ha già malattie di cuore o polmoni. Sono più esposti chi ha queste malattie, i bambini e gli anziani.";

export const GUIDE: Record<Pollutant, {
  name: string;
  short: string;
  what: string;
  from: string;
  effects: string;
  sources: readonly (readonly [string, string])[];
  who: { day: number; year: number };
}> = {
  pm10: {
    name: "PM10",
    short: "Polveri inalabili, fino a 10 µm.",
    what: "Particelle inalabili con diametro in genere di 10 µm o meno.",
    from: "ARPAT indica: traffico di mezzi diesel e benzina, combustibili solidi per il riscaldamento di casa (carbone, legna e gasolio), usura di strada, freni e gomme, attività industriale.",
    effects: PM_EFFECTS,
    sources: [EPA_PM, ARPAT_PM10, EPA_PM_HEALTH],
    who: { day: 45, year: 15 },
  },
  pm25: {
    name: "PM2.5",
    short: "Polveri inalabili fini, fino a 2,5 µm.",
    what: "Particelle fini inalabili con diametro in genere di 2,5 µm o meno. Sono comprese nel PM10.",
    from: "Per il particolato in genere: una parte è emessa direttamente (cantieri, strade sterrate, campi, ciminiere, fuochi), ma la maggior parte si forma in atmosfera da reazioni tra sostanze chimiche.",
    effects: PM_EFFECTS,
    sources: [EPA_PM, EPA_PM_HEALTH],
    who: { day: 15, year: 5 },
  },
  no2: {
    name: "NO2",
    short: "Un gas che viene soprattutto dai carburanti bruciati.",
    what: "Biossido di azoto, un gas molto reattivo della famiglia degli ossidi di azoto.",
    from: "Soprattutto dalla combustione di carburanti: auto, camion, autobus, centrali elettriche e mezzi non stradali.",
    effects: "Respirarne concentrazioni alte può irritare le vie respiratorie. Sono più a rischio chi ha l'asma, i bambini e gli anziani.",
    sources: [EPA_NO2],
    who: { day: 25, year: 10 },
  },
};
