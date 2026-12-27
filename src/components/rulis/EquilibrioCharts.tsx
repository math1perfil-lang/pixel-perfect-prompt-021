import { cn } from "@/lib/utils";

/** Gráficos simples em SVG/HTML, sem dependências: rosca, barras, linhas e a grade da semana. */

export type Segment = { key: string; label: string; value: number; color: string };

export function Donut({
  segments,
  selected,
  onSelect,
  centerTop,
  centerBottom,
  size = 208,
}: {
  segments: Segment[];
  selected?: string | null;
  onSelect?: (key: string) => void;
  centerTop?: string;
  centerBottom?: string;
  size?: number;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const stroke = 30;
  /** A fatia selecionada engrossa; o raio deixa essa folga para o anel nunca ser cortado nas bordas. */
  const growth = 8;
  const radius = (size - stroke - growth) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="overflow-visible" role="img" aria-label="Distribuição do tempo">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeOpacity={0.08} strokeWidth={stroke} />
        {total > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((s) => {
              const length = (s.value / total) * circumference;
              // Uma fatia que ocupa tudo não leva a folga entre fatias (senão o anel ficaria com uma abertura).
              const gap = segments.filter((x) => x.value > 0).length > 1 ? 2 : 0;
              const visible = Math.max(length - gap, 0);
              const circle = (
                <circle
                  key={s.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={selected === s.key ? stroke + growth : stroke}
                  strokeDasharray={`${visible} ${circumference - visible}`}
                  strokeDashoffset={-offset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  className={cn("transition-all", onSelect && "cursor-pointer")}
                  opacity={selected && selected !== s.key ? 0.35 : 1}
                  onClick={() => onSelect?.(s.key)}
                />
              );
              offset += length;
              return circle;
            })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          {centerTop && <p className="font-display text-2xl font-extrabold leading-tight">{centerTop}</p>}
          {centerBottom && <p className="text-xs text-muted-foreground">{centerBottom}</p>}
        </div>
      </div>
    </div>
  );
}

export type BarRow = { key: string; label: string; value: number; color: string; display: string };

/** Barras horizontais: ótimas para comparar categorias com rótulos longos. */
export function HBars({ rows, selected, onSelect }: { rows: BarRow[]; selected?: string | null; onSelect?: (key: string) => void }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map((row) => (
        <li key={row.key}>
          <button
            type="button"
            disabled={!onSelect}
            onClick={() => onSelect?.(row.key)}
            className={cn("block w-full text-left", selected && selected !== row.key && "opacity-50")}
          >
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium">{row.label}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{row.display}</span>
            </span>
            <span className="mt-1 block h-2.5 overflow-hidden rounded-full bg-foreground/5">
              <span className="block h-full rounded-full transition-all" style={{ width: `${Math.max((row.value / max) * 100, row.value > 0 ? 3 : 0)}%`, background: row.color }} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export type VBar = { label: string; value: number; display: string };

/** Barras verticais por semana ou mês; toque para ver o valor exato. */
export function VBars({ bars, color = "#e8553d", selectedIndex, onSelect }: { bars: VBar[]; color?: string; selectedIndex?: number | null; onSelect?: (index: number) => void }) {
  const max = Math.max(...bars.map((b) => b.value), 1);
  return (
    <div className="flex h-40 items-end gap-1.5" role="img" aria-label="Gráfico de barras">
      {bars.map((bar, index) => (
        <button key={`${bar.label}-${index}`} type="button" onClick={() => onSelect?.(index)} className="group flex h-full min-w-0 flex-1 flex-col justify-end" aria-label={`${bar.label}: ${bar.display}`}>
          <span className="mb-1 text-center text-[10px] font-semibold text-muted-foreground">{bar.value > 0 ? bar.display : ""}</span>
          <span
            className="block w-full rounded-t-lg transition-all"
            style={{ height: `${Math.max((bar.value / max) * 100, bar.value > 0 ? 4 : 1)}%`, background: color, opacity: selectedIndex == null || selectedIndex === index ? 1 : 0.4 }}
          />
          <span className="mt-1.5 truncate text-center text-[10px] text-muted-foreground">{bar.label}</span>
        </button>
      ))}
    </div>
  );
}

export type LineSeries = { key: string; label: string; color: string; values: number[] };

/** Linhas com pontos tocáveis: o valor exato do ponto aparece na legenda de quem usa. */
export function LineChart({ series, labels, selectedIndex, onSelect }: { series: LineSeries[]; labels: string[]; selectedIndex: number | null; onSelect: (index: number) => void }) {
  const width = 320;
  const height = 150;
  const pad = 14;
  const max = Math.max(...series.flatMap((s) => s.values), 1);
  const x = (i: number) => pad + (labels.length <= 1 ? (width - pad * 2) / 2 : (i / (labels.length - 1)) * (width - pad * 2));
  const y = (v: number) => height - pad - (v / max) * (height - pad * 2);
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Evolução ao longo do tempo">
        {[0, 0.5, 1].map((t) => (
          <line key={t} x1={pad} x2={width - pad} y1={y(max * t)} y2={y(max * t)} stroke="currentColor" strokeOpacity={0.08} />
        ))}
        {selectedIndex != null && <line x1={x(selectedIndex)} x2={x(selectedIndex)} y1={pad} y2={height - pad} stroke="currentColor" strokeOpacity={0.15} strokeDasharray="3 3" />}
        {series.map((s) => (
          <g key={s.key}>
            <polyline fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
            {s.values.map((v, i) => (
              <circle key={i} cx={x(i)} cy={y(v)} r={selectedIndex === i ? 5 : 3.5} fill="white" stroke={s.color} strokeWidth={2.5} />
            ))}
          </g>
        ))}
        {labels.map((_, i) => (
          <rect key={i} x={x(i) - 14} y={0} width={28} height={height} fill="transparent" className="cursor-pointer" onClick={() => onSelect(i)} />
        ))}
      </svg>
      <div className="mt-1 flex justify-between px-1 text-[10px] text-muted-foreground">
        {labels.map((label, i) => (
          <button key={i} type="button" onClick={() => onSelect(i)} className={cn("min-w-0 flex-1 truncate", selectedIndex === i && "font-bold text-foreground")}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Semana em uma olhada: dias na coluna, turnos na linha; quanto mais forte a cor, mais tempo disponível. */
export function WeekGrid({ grid, dayLabels, slotLabels }: { grid: number[][]; dayLabels: string[]; slotLabels: string[] }) {
  const max = Math.max(...grid.flat(), 1);
  return (
    <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] gap-1 text-center text-[10px] text-muted-foreground">
      <span />
      {dayLabels.map((d) => (
        <span key={d} className="font-semibold">{d}</span>
      ))}
      {slotLabels.map((slot, slotIndex) => (
        <div key={slot} className="contents">
          <span className="self-center text-left font-medium">{slot}</span>
          {dayLabels.map((_, dayIndex) => {
            const minutes = grid[dayIndex]?.[slotIndex] ?? 0;
            return (
              <span
                key={dayIndex}
                title={`${Math.round(minutes / 60)} h`}
                className="grid h-9 place-items-center rounded-lg text-[10px] font-semibold text-foreground"
                style={{ background: minutes > 0 ? `rgba(242,194,123,${0.2 + (minutes / max) * 0.8})` : "rgba(0,0,0,0.04)" }}
              >
                {minutes > 0 ? `${Math.round(minutes / 60)}h` : ""}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
