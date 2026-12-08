-- validated: valore dell'archivio ARPAT a ciclo di validazione concluso. Non viene sovrascritto né filtrato.
ALTER TABLE measurements ADD COLUMN IF NOT EXISTS validated boolean NOT NULL DEFAULT false;

-- Anni per i quali l'archivio validato di una provincia è stato caricato.
CREATE TABLE IF NOT EXISTS certified_years (
  province_code text NOT NULL,
  year int NOT NULL,
  source_url text NOT NULL,
  loaded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (province_code, year)
);
