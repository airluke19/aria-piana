"use client";
import { Segmented } from "./ui";
import { PROVINCE_LABEL, type Place, type Province } from "@/lib/domain";

export const selectClass = "min-h-11 max-w-full rounded-full border border-hair bg-surface px-4 text-sm";

/** Prima la provincia, poi, se serve, il comune. */
export function PlacePicker({
  places, province, place, onChange,
}: {
  places: Place[];
  province: Province;
  place: string;
  onChange: (next: { province: Province; place: string }) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        label="Provincia"
        value={province}
        options={(Object.keys(PROVINCE_LABEL) as Province[]).map((p) => [p, PROVINCE_LABEL[p]] as const)}
        onChange={(value) => onChange({ province: value, place: "" })}
      />
      <select
        aria-label="Comune"
        className={selectClass}
        value={place}
        onChange={(e) => onChange({ province, place: e.target.value })}
      >
        <option value="">Tutta la provincia di {PROVINCE_LABEL[province]}</option>
        {places.filter((p) => p.provinceCode === province).map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {p.hasStation ? " (con centralina)" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}
