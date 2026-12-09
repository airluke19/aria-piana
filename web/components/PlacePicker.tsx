"use client";
import { useState } from "react";
import { PROVINCE_LABEL, type Place, type Province } from "@/lib/domain";

/** 16 px: sotto questa misura Safari su iPhone ingrandisce la pagina quando si tocca il campo. */
export const selectClass = "min-h-11 max-w-full rounded-full border border-hair bg-surface px-4 text-base";

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’]/g, " ").trim();

/** Si cerca il comune per nome; in alternativa prima la provincia e poi l'elenco. */
export function PlacePicker({
  places, province, place, onChange,
}: {
  places: Place[];
  province: Province;
  place: string;
  onChange: (next: { province: Province; place: string }) => void;
}) {
  const [text, setText] = useState("");
  const query = plain(text);
  // Prima i nomi che iniziano così, poi quelli che lo contengono.
  const found = query
    ? places
        .filter((p) => plain(p.name).includes(query))
        .sort((a, b) => Number(plain(b.name).startsWith(query)) - Number(plain(a.name).startsWith(query)))
        .slice(0, 6)
    : [];

  function pick(p: Place) {
    onChange({ province: p.provinceCode, place: p.id });
    setText("");
    (document.activeElement as HTMLElement | null)?.blur();
  }

  return (
    <div className="space-y-2">
      <form
        role="search"
        className="max-w-md"
        onSubmit={(e) => {
          e.preventDefault();
          if (found[0]) pick(found[0]);
        }}
      >
        <input
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          aria-label="Cerca il tuo comune"
          placeholder="Cerca il tuo comune"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setText("")}
          className="min-h-12 w-full rounded-full border border-hair bg-surface px-5 text-base text-ink"
        />
        {query ? (
          <ul aria-label="Comuni trovati" className="mt-1 overflow-hidden rounded-3xl border border-hair bg-surface text-ink">
            {found.length ? (
              found.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => pick(p)} className="flex min-h-12 w-full items-center justify-between gap-3 px-5 text-left hover:bg-paper">
                    <span className="text-base font-medium">{p.name}</span>
                    <span className="text-xs text-muted">
                      {PROVINCE_LABEL[p.provinceCode]}
                      {p.hasStation ? " · con centralina" : ""}
                    </span>
                  </button>
                </li>
              ))
            ) : (
              <li className="px-5 py-3 text-sm text-muted">Nessun comune toscano con questo nome.</li>
            )}
          </ul>
        ) : null}
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Provincia"
          className={`${selectClass} text-ink`}
          value={province}
          onChange={(e) => onChange({ province: e.target.value as Province, place: "" })}
        >
          {(Object.keys(PROVINCE_LABEL) as Province[]).map((p) => <option key={p} value={p}>{PROVINCE_LABEL[p]}</option>)}
        </select>
        <select aria-label="Comune" className={selectClass} value={place} onChange={(e) => onChange({ province, place: e.target.value })}>
          <option value="">Tutta la provincia di {PROVINCE_LABEL[province]}</option>
          {places.filter((p) => p.provinceCode === province).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.hasStation ? " (con centralina)" : ""}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
