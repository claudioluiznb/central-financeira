/** Gráficos em SVG puro, renderizados no servidor. Dica (tooltip) nativa ao passar o mouse. */

const fmt = (cents: number) =>
  (cents / 100000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function niceMax(v: number) {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * exp;
}

function barPath(x: number, y0: number, y1: number, w: number, r: number) {
  const h = Math.abs(y1 - y0);
  r = Math.min(r, h, w / 2);
  if (y1 <= y0)
    return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
  return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 - r}V${y0}Z`;
}

/** Barras agrupadas (uma cor por operação). Valores em centavos; eixo em R$ mil. */
export function GroupedBars({
  labels,
  series,
  height = 220,
  width = 760,
}: {
  labels: string[];
  series: { name: string; color: string; values: number[] }[];
  height?: number;
  width?: number;
}) {
  const all = series.flatMap((s) => s.values);
  const hi = Math.max(0, ...all);
  const lo = Math.min(0, ...all);
  // Passo "redondo" (1, 2, 2,5 ou 5 × 10ⁿ) e eixo alinhado a ele.
  const step = niceMax((hi - lo || 1) / 5);
  const maxV = Math.max(step, Math.ceil(hi / step) * step);
  const minV = Math.floor(lo / step) * step;
  const ticks = Math.round((maxV - minV) / step);
  const L = 44, R = 8, T = 16, B = 24;
  const y = (v: number) => T + ((maxV - v) / (maxV - minV)) * (height - T - B);
  const gw = (width - L - R) / Math.max(labels.length, 1);
  const bw = Math.max(6, Math.min(18, (gw - 24) / Math.max(series.length, 1) - 2));
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Gráfico de barras">
      {Array.from({ length: ticks + 1 }, (_, i) => minV + i * step).map((v) => (
        <g key={v}>
          <line x1={L} x2={width - R} y1={y(v)} y2={y(v)} stroke={Math.abs(v) < 1 ? "#c2c2c2" : "#e7e7e7"} />
          <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize={10.5} fill="#666">{fmt(v)}</text>
        </g>
      ))}
      {labels.map((m, i) => {
        const gx = L + i * gw + (gw - series.length * (bw + 2)) / 2;
        return (
          <g key={m + i}>
            {series.map((s, j) => {
              const v = s.values[i] ?? 0;
              const x = gx + j * (bw + 2);
              return (
                <g key={s.name}>
                  <path d={barPath(x, y(0), y(v), bw, 4)} fill={s.color}>
                    <title>{`${s.name} · ${m}: R$ ${(v / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`}</title>
                  </path>
                  {i === labels.length - 1 && (
                    <text x={x + bw / 2} y={v >= 0 ? y(v) - 5 : y(v) + 12} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#191919">
                      {fmt(v)}
                    </text>
                  )}
                </g>
              );
            })}
            <text x={L + i * gw + gw / 2} y={height - 6} textAnchor="middle" fontSize={11} fill="#666">{m}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Barra horizontal segmentada (participação). */
export function SplitBar({ parts }: { parts: { label: string; color: string; value: number }[] }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
  return (
    <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded">
      {parts.filter((p) => p.value > 0).map((p) => (
        <div key={p.label} title={`${p.label}: ${((p.value / total) * 100).toFixed(0)}%`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex gap-3.5 text-[11.5px] text-ink2 flex-wrap">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <i className="inline-block size-2.5 rounded-[3px]" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}
