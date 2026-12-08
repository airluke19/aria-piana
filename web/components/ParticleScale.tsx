/** Diametri in scala: capello medio circa 70 µm (US EPA), PM10 10 µm, PM2.5 2,5 µm. */
export function ParticleScale() {
  const unit = 2.3; // pixel del disegno per µm
  return (
    <figure>
      <svg viewBox="0 0 320 180" className="w-full max-w-md" role="img" aria-label="Confronto in scala: un capello è largo circa 70 micrometri, il PM10 10, il PM2.5 2,5">
        <circle cx="90" cy="86" r={35 * unit} className="fill-hair stroke-muted" strokeWidth="1" />
        <circle cx="222" cy="86" r={5 * unit} className="fill-official" />
        <circle cx="284" cy="86" r={1.25 * unit} className="fill-over" />
        <g className="fill-ink text-[11px]" textAnchor="middle">
          <text x="90" y="90">Capello</text>
          <text x="90" y="178">circa 70 µm</text>
          <text x="222" y="120">PM10</text>
          <text x="222" y="134">10 µm</text>
          <text x="284" y="120">PM2.5</text>
          <text x="284" y="134">2,5 µm</text>
        </g>
      </svg>
      <figcaption className="text-xs text-muted">Disegno in scala. Un µm è un millesimo di millimetro.</figcaption>
    </figure>
  );
}
