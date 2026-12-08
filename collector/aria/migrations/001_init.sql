CREATE TABLE IF NOT EXISTS places (
  id text PRIMARY KEY,
  name text NOT NULL,
  region_code text NOT NULL,
  province_code text NOT NULL,
  lat double precision NOT NULL,
  lon double precision NOT NULL,
  civic_radius_km double precision NOT NULL CHECK (civic_radius_km > 0),
  sort int NOT NULL DEFAULT 0
);

-- Raggi civici: valori espliciti per comune, modificabili qui con una nuova migrazione.
INSERT INTO places (id, name, region_code, province_code, lat, lon, civic_radius_km, sort) VALUES
  ('it-pt-montale',    'Montale',    '09', 'PT', 43.9362, 11.0200, 4, 1),
  ('it-po-montemurlo', 'Montemurlo', '09', 'PO', 43.9260, 11.0377, 4, 2),
  ('it-po-prato',      'Prato',      '09', 'PO', 43.8800, 11.0966, 7, 3),
  ('it-pt-pistoia',    'Pistoia',    '09', 'PT', 43.9335, 10.9173, 7, 4)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS stations (
  id text PRIMARY KEY,
  tier text NOT NULL CHECK (tier IN ('official', 'civic')),
  source text NOT NULL,
  name text NOT NULL,
  place_id text REFERENCES places(id),
  lat double precision,
  lon double precision,
  station_type text,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_payloads (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  adapter text NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  http_status int NOT NULL,
  sha256 text NOT NULL,
  payload bytea NOT NULL
);

CREATE OR REPLACE FUNCTION raw_payloads_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'raw_payloads è immutabile';
END $$;

CREATE OR REPLACE TRIGGER raw_payloads_no_change BEFORE UPDATE OR DELETE ON raw_payloads
  FOR EACH ROW EXECUTE FUNCTION raw_payloads_immutable();

CREATE TABLE IF NOT EXISTS measurements (
  station_id text NOT NULL REFERENCES stations(id),
  ts_utc timestamptz NOT NULL,
  pollutant text NOT NULL CHECK (pollutant IN ('pm10', 'pm25', 'no2')),
  value_ugm3 double precision,
  rh_pct double precision,
  wind_dir_deg double precision,
  wind_kmh double precision,
  qc_flags text[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (station_id, ts_utc, pollutant)
);
CREATE INDEX IF NOT EXISTS measurements_ts_brin ON measurements USING brin (ts_utc);
CREATE INDEX IF NOT EXISTS measurements_station_ts ON measurements (station_id, ts_utc DESC);

CREATE TABLE IF NOT EXISTS weather_hourly (
  place_id text NOT NULL REFERENCES places(id),
  ts_utc timestamptz NOT NULL,
  rh_pct double precision,
  wind_dir_deg double precision,
  wind_kmh double precision,
  PRIMARY KEY (place_id, ts_utc)
);

CREATE TABLE IF NOT EXISTS station_rollups (
  day_local date NOT NULL,
  station_id text NOT NULL REFERENCES stations(id),
  pollutant text NOT NULL,
  mean_ugm3 double precision,
  sample_count int NOT NULL,
  coverage_pct double precision NOT NULL,
  qc_status text NOT NULL CHECK (qc_status IN ('valid', 'low_coverage')),
  rule_version text NOT NULL,
  PRIMARY KEY (day_local, station_id, pollutant, rule_version)
);

CREATE TABLE IF NOT EXISTS daily_rollups (
  day_local date NOT NULL,
  place_id text NOT NULL REFERENCES places(id),
  tier text NOT NULL CHECK (tier IN ('official', 'civic')),
  pollutant text NOT NULL,
  mean_ugm3 double precision,
  sample_count int NOT NULL,
  coverage_pct double precision NOT NULL,
  qc_status text NOT NULL CHECK (qc_status IN ('valid', 'low_coverage')),
  rule_version text NOT NULL,
  PRIMARY KEY (day_local, place_id, tier, pollutant, rule_version)
);

CREATE TABLE IF NOT EXISTS timeline_events (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  place_id text NOT NULL REFERENCES places(id),
  day_local date NOT NULL,
  tier text NOT NULL,
  type text NOT NULL,
  pollutant text NOT NULL,
  subject text NOT NULL DEFAULT '',
  value_ugm3 double precision NOT NULL,
  threshold_ugm3 double precision NOT NULL,
  station_ids text[] NOT NULL,
  rule_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (place_id, day_local, type, pollutant, subject)
);

CREATE TABLE IF NOT EXISTS civic_documents (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  place_id text NOT NULL REFERENCES places(id),
  doc_date date NOT NULL,
  doc_type text NOT NULL,
  title text NOT NULL,
  summary text NOT NULL,
  source_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS adapter_runs (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  adapter text NOT NULL,
  started_at timestamptz NOT NULL,
  finished_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL CHECK (status IN ('ok', 'error', 'disabled')),
  http_status int,
  rows_written int NOT NULL DEFAULT 0,
  message text
);
CREATE INDEX IF NOT EXISTS adapter_runs_recent ON adapter_runs (adapter, started_at DESC);
