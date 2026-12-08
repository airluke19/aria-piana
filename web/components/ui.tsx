"use client";

export function Segmented<T extends string>({
  label, value, options, onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full overflow-x-auto rounded-full border border-hair bg-surface p-0.5">
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className={`min-h-11 shrink-0 rounded-full px-3.5 text-sm ${
            key === value ? "bg-ink text-surface" : "text-muted hover:text-ink"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function Status({ updatedAt, error }: { updatedAt: string | null; error: string | null }) {
  return (
    <p className="text-xs text-muted" role="status">
      {updatedAt ? `Aggiornato ${updatedAt}` : "Lettura in corso"}
      {error ? <span className="text-over"> · {error}</span> : null}
    </p>
  );
}
