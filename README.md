# Aria Piana

Monitoraggio civico della qualità dell'aria per tutti i comuni delle province di Firenze, Pistoia e Prato (68).
Valori in µg/m³, con finestra e sorgente. Nessun indice sintetico, nessun dato dai camini.

## Sito pubblico

https://airluke19.github.io/aria-piana/ è una copia fissa, rigenerata ogni giorno da
`.github/workflows/pages.yml`. Il sito ARPAT rifiuta i server di GitHub (HTTP 403), quindi l'archivio validato
viene letto dalla [release `archivio-arpat`](https://github.com/airluke19/aria-piana/releases/tag/archivio-arpat),
copia non modificata degli originali: quando ARPAT valida un nuovo anno la release va aggiornata. GitHub sospende i lavori pianificati dopo 60 giorni senza attività nel repository.

## Avvio

Servono Docker e Docker Compose.

```sh
git clone https://github.com/airluke19/aria-piana.git
cd aria-piana
cp .env.example .env
# compilare POSTGRES_PASSWORD, WEB_DB_PASSWORD, ADMIN_TOKEN (openssl rand -hex 24)
docker compose up -d --build
```

Aprire http://localhost:3000. La prima raccolta carica l'archivio ARPAT validato dal 2018 (`ARPAT_HISTORY_FROM`) e i dati provvisori
degli anni non ancora validati; richiede alcuni minuti.

**Solo dati ARPAT.** Gli anni in archivio sono validati, quelli recenti sono marcati provvisori. Nessuna
stima da modello. I sensori di privati sono spenti (`CIVIC_ENABLED=false`).

Tema chiaro o scuro: segue il sistema, il pulsante in testata lo cambia e ricorda la scelta.

## Da telefono o PC sulla stessa rete Wi-Fi

```sh
hostname -I
```

Usare l'indirizzo della rete locale (di solito `192.168.x.y`), non quelli dei bridge Docker:
`http://192.168.x.y:3000`. Se il firewall è attivo:

```sh
sudo ufw allow 3000/tcp
```

Nota: le porte pubblicate da Docker scavalcano le regole UFW. La porta 3000 è raggiungibile anche
senza quel comando e `ufw deny` non la chiude. Non inoltrarla su Internet dal router: il traffico è
HTTP in chiaro, token compreso. Per limitarla al solo PC, in `compose.yaml` usare `127.0.0.1:3000:3000`.

## Test

```sh
docker compose --profile test build test
docker compose --profile test run --rm test
docker compose --profile test rm -sf db_test
```

I test girano su un Postgres in memoria (`db_test`), mai sul database vero. L'ultimo comando ferma solo
quello; `docker compose --profile test down` fermerebbe anche l'applicazione.

## Documenti civici

```sh
curl -X POST http://localhost:3000/api/documents \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"place_id":"it-po-prato","doc_date":"AAAA-MM-GG","doc_type":"delibera",
       "title":"...","summary":"...","source_url":"https://..."}'
```

Solo inserimento. Correzioni e cancellazioni si fanno nel database (`docker compose exec db psql -U aria aria`).

## API

| Percorso | Parametri |
|---|---|
| `GET /api/overview` | `province` (`FI`, `PT`, `PO`) o `place`, `year`, `pollutant` (`pm10`, `pm25`, `no2`), `window` (`7d`, `30d`, `90d`, `365d`) |
| `GET /api/exceedances` | `pollutant`, `province` o `place`: giorni oltre soglia e media annua per anno e stazione |
| `GET /api/timeline` | `province` o `place`, `year`, `pollutant`, `type` (`sforamento`, `superamento_legge`, `sopra_ue2030`, `episodio_locale`, `nodo_singolo`, `documento`) |
| `GET /api/compare` | `places` (separati da virgola), `pollutant`, `window` |
| `GET /api/health` | |
| `POST /api/documents` | Bearer |

## Struttura

- `collector/`: Python 3.13 e uv. Unico proprietario delle migrazioni (`aria/migrations/`).
- `web/`: Next.js e ECharts. Si collega con il ruolo `aria_web`: sola lettura, più `INSERT` sui documenti.
- `db`: PostgreSQL 18, volume `pgdata` su `/var/lib/postgresql`.

Viste: `/` (quadro e riepilogo), `/timeline` (sforamenti), `/mappa`, `/guida` (per chi non è esperto), `/confronto`, `/metodo`, `/salute`.
Regole di calcolo e soglie: vista `/metodo`.

## Limiti noti (verifica dell'8 dicembre 2026)

- **Dati certificati**: archivio orario/giornaliero di
  `https://www.arpat.toscana.it/datiemappe/qualita-dellaria-dati-orari/` (vedi la licenza in Fonti). L'archivio è riletto ogni giorno solo per gli anni nuovi: una
  revisione di un anno già caricato richiede di cancellarne la riga in `certified_years`.
- **Confronto con gli indicatori ufficiali** (PM10, medie annue 2018-2025): 156 su 168 coincidono; 12 differiscono
  di 1 µg/m³ dalla tabella ARPAT, soprattutto nel 2025. Causa non verificata; nessun confronto con i limiti cambia.
- **Dati provvisori**: API `https://api.arpat.toscana.it/swagger/aria`. L'NO2 del bollettino è il massimo
  orario e non viene usato.
- **Vecchio JSON ARPAT** (`rete_json/regionale`, ancora citato su dati.toscana.it): restituisce HTML. Non usato.
- **Comuni senza centralina**: la maggior parte. Si mostrano le centraline della loro zona omogenea ARPAT,
  anche fuori provincia (per la Zona Collinare Montana possono essere molto lontane). Non sono misure del comune.
- **Mappa**: le tessere sono caricate dal browser da openstreetmap.org (serve Internet sul dispositivo).
- **Coordinate dei comuni**: Wikidata. Zone: API ARPAT all'8 dicembre 2026.
- **Soglie**: il limite orario NO2 non è valutato.
- `raw_payloads` è immutabile e senza scadenza: stima di qualche MB al giorno prima della compressione.
  Controllare ogni tanto lo spazio su disco.
- Nessun backup automatico: `docker compose exec -T db pg_dump -U aria aria > aria.sql`.

## Fonti

ARPAT Toscana: né l'API né la pagina dell'archivio validato dichiarano una licenza propria, quindi i dati sono
riusati secondo le [note legali](https://www.arpat.toscana.it/note-legali/), CC BY-NC-SA 4.0: attribuzione, senza
fini commerciali, stessa licenza.
OpenStreetMap (ODbL), Wikidata (CC0).

## Licenza

Il codice è libero e gratuito, con licenza [MIT](LICENSE): si può usare, copiare, modificare e ridistribuire.
La licenza MIT riguarda solo il codice. I dati e le mappe restano delle rispettive fonti, con le loro condizioni:
non sono inclusi nel repository, li scarica chi installa l'applicazione.
