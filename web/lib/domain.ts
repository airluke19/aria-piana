/** Vocabolario condiviso tra API e viste. Nessun AQI: solo µg/m³. */
export type Pollutant = "pm10" | "pm25" | "no2";
export type Tier = "official" | "civic";
export type Regime = "law" | "eu2030";
export type WindowKey = "7d" | "30d" | "90d" | "365d";

export const POLLUTANTS: Pollutant[] = ["pm10", "pm25", "no2"];
export const POLLUTANT_LABEL: Record<Pollutant, string> = { pm10: "PM10", pm25: "PM2.5", no2: "NO2" };
export const WINDOWS: Record<WindowKey, number> = { "7d": 7, "30d": 30, "90d": 90, "365d": 365 };
export const REGIME_LABEL: Record<Regime, string> = { law: "Legge oggi", eu2030: "UE 2030" };
export const TIER_LABEL: Record<Tier, string> = { official: "Ufficiale", civic: "Civico" };
export const SOURCE_LABEL: Record<string, string> = {
  arpat: "ARPAT Toscana",
  arpat_validato: "ARPAT, archivio validato",
  sensorcommunity: "Sensor.Community",
  openmeteo: "Open-Meteo",
};

export interface Limits {
  daily: number | null;
  dailyAllowed: number | null;
  annual: number | null;
}

/** Legge: D.Lgs. 155/2010. UE 2030: Direttiva (UE) 2024/2881. */
export const THRESHOLDS: Record<Regime, Record<Pollutant, Limits>> = {
  law: {
    pm10: { daily: 50, dailyAllowed: 35, annual: 40 },
    pm25: { daily: null, dailyAllowed: null, annual: 25 },
    no2: { daily: null, dailyAllowed: null, annual: 40 },
  },
  eu2030: {
    pm10: { daily: 45, dailyAllowed: 18, annual: 20 },
    pm25: { daily: 25, dailyAllowed: 18, annual: 10 },
    no2: { daily: 50, dailyAllowed: 18, annual: 20 },
  },
};

export const EVENT_LABEL: Record<string, string> = {
  superamento_legge: "Oltre il limite di legge (24 h)",
  sopra_ue2030: "Oltre il valore UE 2030 (24 h)",
  episodio_locale: "Episodio locale",
  nodo_singolo: "Nodo singolo",
  documento: "Documento",
};

export interface DayValue {
  day: string;
  mean: number | null;
  coverage: number;
  samples: number;
  status: "valid" | "low_coverage";
}

export type Province = "AR" | "FI" | "GR" | "LI" | "LU" | "MS" | "PI" | "PT" | "PO" | "SI";
export const PROVINCE_LABEL: Record<Province, string> = {
  AR: "Arezzo", FI: "Firenze", GR: "Grosseto", LI: "Livorno", LU: "Lucca",
  MS: "Massa-Carrara", PI: "Pisa", PT: "Pistoia", PO: "Prato", SI: "Siena",
};

/** Nomi delle sostanze nei valori orari; le sigle non elencate restano come le pubblica ARPAT. */
export const SUBSTANCE_LABEL: Record<string, string> = {
  PM10: "PM10", "PM2.5": "PM2.5", NO2: "NO2", O3: "Ozono", CO: "Monossido di carbonio",
  SO2: "Biossido di zolfo", H2S: "Idrogeno solforato", BENZENE: "Benzene",
};
export const POLLUTANT_PLAIN: Record<Pollutant, string> = {
  pm10: "Polveri PM10",
  pm25: "Polveri fini PM2.5",
  no2: "Biossido di azoto NO2",
};

/** comune: centraline nel comune; zona: nessuna nel comune, valgono quelle della sua zona; provincia: tutte. */
export type Basis = "comune" | "zona" | "provincia";

export interface Station {
  id: string;
  tier: Tier;
  name: string;
  comune: string;
  type: string | null;
  source: string;
  lat: number;
  lon: number;
  distanceKm: number | null;
  pollutants: Pollutant[];
  latest: DayValue | null;
  today: DayValue | null;
  series: DayValue[];
  lastAt: string | null;
  lastValue: number | null;
  lastFlags: string[];
}

export interface YearTotal {
  stationId: string;
  pollutant: Pollutant;
  validDays: number;
  mean: number;
  overLaw: number;
  overEu: number;
}

const title = (text: string) =>
  text.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, sep, letter) => sep + letter.toUpperCase());

/** "PT-SIGNORELLI" diventa "Signorelli". */
export const stationLabel = (name: string) =>
  /^[A-Z]{2}-/.test(name) ? title(name.slice(3).replaceAll("-", " ")) : name;

/** "Signorelli, Pistoia"; solo "Montale" quando centralina e comune hanno lo stesso nome. */
export const pointName = (s: { name: string; comune: string }) => {
  const label = stationLabel(s.name);
  return label === s.comune ? label : `${label}, ${s.comune}`;
};

export const FLAG_LABEL: Record<string, string> = {
  suspect: "dato sospetto",
  stuck: "valore bloccato",
  humid_bias: "umidità alta, lettura poco affidabile",
};

/** Una media più vecchia di 14 giorni non descrive l'aria di oggi. */
export const isStale = (day: string, today: string) => Date.parse(today) - Date.parse(day) > 14 * 86_400_000;

export const validationLabel = (day: string | number, certified: number[]) =>
  certified.includes(Number(String(day).slice(0, 4))) ? "validato ARPAT" : "provvisorio";

export function stationKind(s: Pick<Station, "tier" | "type">): string {
  if (s.tier === "civic") return `sensore privato ${s.type ?? ""}`.trim();
  return s.type ? `classificazione ARPAT: ${s.type.toLowerCase().replace(" ", ", ")}` : "";
}

/** Giorni dell'anno trascorsi fino a oggi (tutto l'anno se concluso). */
export function elapsedDays(year: number, today: string): number {
  const end = year === Number(today.slice(0, 4)) ? Date.parse(today) : Date.UTC(year, 11, 31);
  return Math.round((end - Date.UTC(year, 0, 1)) / 86_400_000) + 1;
}

export interface Run {
  startedAt: string;
  status: "ok" | "error" | "disabled";
  httpStatus: number | null;
  message: string | null;
}

export interface Place {
  id: string;
  name: string;
  regionCode: string;
  provinceCode: Province;
  civicRadiusKm: number;
  lat: number;
  lon: number;
  zone: string;
  hasStation: boolean;
}

export interface Overview {
  now: { stationId: string; substance: string; ts: string; value: number; unit: string }[];
  generatedAt: string;
  places: Place[];
  province: Province;
  place: Place | null;
  basis: Basis;
  zone: string | null;
  pollutant: Pollutant;
  window: WindowKey;
  today: string;
  days: string[];
  year: number;
  years: number[];
  stations: Station[];
  recent: { stationId: string; pollutant: Pollutant; day: string; mean: number }[];
  summary: YearTotal[];
  runs: Record<Tier, Run | null>;
  certifiedYears: number[];
  civicEnabled: boolean;
}

export interface TimelineItem {
  id: string;
  day: string;
  placeId: string;
  placeName: string;
  type: string;
  tier: Tier | null;
  pollutant: Pollutant | null;
  value: number | null;
  threshold: number | null;
  stations: string[];
  ruleVersion: string | null;
  document: { docType: string; title: string; summary: string; sourceUrl: string } | null;
}

export interface Compare {
  generatedAt: string;
  allPlaces: Place[];
  pollutant: Pollutant;
  window: WindowKey;
  days: string[];
  civicEnabled: boolean;
  places: (Place & Record<Tier, DayValue[]>)[];
}

export interface Health {
  ok: boolean;
  generatedAt: string;
  adapters: {
    adapter: string;
    lastRun: Run | null;
    lastSuccess: string | null;
    rows: number | null;
    stale: boolean;
  }[];
  counts: { measurements: number; official: number; civic: number; lastMeasurement: string | null };
}

const dayFmt = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", timeZone: "UTC" });
const longDayFmt = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const stampFmt = new Intl.DateTimeFormat("it-IT", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome",
});

export const fmtDay = (day: string) => dayFmt.format(new Date(`${day}T00:00:00Z`));
export const fmtLongDay = (day: string) => longDayFmt.format(new Date(`${day}T00:00:00Z`));
export const fmtTime = (iso: string) => timeFmt.format(new Date(iso));
export const fmtStamp = (iso: string) => stampFmt.format(new Date(iso));
export const fmtValue = (v: number | null | undefined) =>
  v == null ? "—" : v.toLocaleString("it-IT", { maximumFractionDigits: v < 10 ? 1 : 0 });

export interface Exceedances {
  place: string | null;
  /** Solo per i comuni senza centralina: km da ciascuna stazione della zona. */
  distances: Record<string, number>;
  generatedAt: string;
  today: string;
  pollutant: Pollutant;
  certifiedYears: number[];
  cells: {
    year: number;
    stationId: string;
    name: string;
    comune: string;
    validDays: number;
    mean: number;
    overLaw: number;
    overEu: number;
  }[];
}

export const atPlace = (name: string) => `${/^a/i.test(name) ? "ad" : "a"} ${name}`;

/** Soglia sul giorno: il limite di legge dove esiste, altrimenti il valore UE 2030. */
export function dailyThreshold(pollutant: Pollutant) {
  const law = THRESHOLDS.law[pollutant].daily;
  return law != null ? { value: law, name: "limite di legge" } : { value: THRESHOLDS.eu2030[pollutant].daily!, name: "soglia UE 2030" };
}
