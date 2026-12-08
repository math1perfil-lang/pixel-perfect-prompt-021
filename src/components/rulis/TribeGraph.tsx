import { useEffect, useMemo, useState } from "react";
import { categoryInfo, firstName, initials, type TribeCategory, type TribeMember, type TribeSuggestion } from "@/lib/tribe";

type Props = {
  me: { name: string | null; avatar: string | null };
  members: TribeMember[];
  /** Pares de membros que também são conectados entre si. */
  edges: [string, string][];
  suggestions?: TribeSuggestion[] | undefined;
  avatars: Record<string, string>;
  selectedId: string | null;
  /** Quando definido, esmaece quem não é dessa categoria. */
  highlightCategory?: TribeCategory | null;
  onSelect: (id: string) => void;
  onSelectSuggestion?: (id: string) => void;
};

const SIZE = 400;
const C = SIZE / 2;

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

type Placed = { member: TribeMember; x: number; y: number; angle: number };

/** Distribui os membros em anéis ao redor de "você", agrupando por categoria. */
function layout(members: TribeMember[]): Placed[] {
  const sorted = [...members].sort((a, b) => a.category.localeCompare(b.category) || (a.full_name ?? "").localeCompare(b.full_name ?? ""));
  const rings = [
    { cap: 6, radius: 95 },
    { cap: 10, radius: 150 },
  ];
  const placed: Placed[] = [];
  let index = 0;
  rings.forEach((ring, ringIndex) => {
    const remaining = sorted.length - index;
    if (remaining <= 0) return;
    const count = ringIndex === rings.length - 1 ? remaining : Math.min(ring.cap, remaining);
    const offset = ringIndex % 2 === 0 ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / count;
    for (let i = 0; i < count; i++) {
      const member = sorted[index + i]!;
      const angle = offset + (i / count) * Math.PI * 2;
      placed.push({ member, angle, x: C + Math.cos(angle) * ring.radius, y: C + Math.sin(angle) * ring.radius });
    }
    index += count;
  });
  return placed;
}

function Face({ id, x, y, r, name, url, color, dim }: { id: string; x: number; y: number; r: number; name: string | null; url?: string | undefined; color: string; dim?: boolean }) {
  const clip = `clip-${id}`;
  return (
    <g opacity={dim ? 0.3 : 1} style={{ transition: "opacity 200ms" }}>
      <defs>
        <clipPath id={clip}>
          <circle cx={x} cy={y} r={r} />
        </clipPath>
      </defs>
      <circle cx={x} cy={y} r={r} fill={color} fillOpacity={0.18} />
      {url ? (
        <image href={url} x={x - r} y={y - r} width={r * 2} height={r * 2} clipPath={`url(#${clip})`} preserveAspectRatio="xMidYMid slice" />
      ) : (
        <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={r * 0.72} fontWeight={700} fill={color}>
          {initials(name)}
        </text>
      )}
    </g>
  );
}

export function TribeGraph({ me, members, edges, suggestions = [], avatars, selectedId, highlightCategory = null, onSelect, onSelectSuggestion }: Props) {
  const reduced = useReducedMotion();
  const placed = useMemo(() => layout(members), [members]);
  const byId = useMemo(() => new Map(placed.map((p) => [p.member.id, p])), [placed]);

  const connected = useMemo(() => {
    const set = new Set<string>();
    for (const [a, b] of edges) {
      set.add(a);
      set.add(b);
    }
    return set;
  }, [edges]);

  const ghosts = useMemo(() => {
    return suggestions
      .map((s) => {
        const vias = s.via.map((id) => byId.get(id)).filter((p): p is Placed => !!p);
        if (vias.length === 0) return null;
        const angle = Math.atan2(
          vias.reduce((sum, p) => sum + Math.sin(p.angle), 0),
          vias.reduce((sum, p) => sum + Math.cos(p.angle), 0),
        );
        return { s, vias, angle };
      })
      .filter((g): g is NonNullable<typeof g> => !!g)
      // espalha sugestões que cairiam no mesmo ângulo
      .map((g, i, all) => {
        const same = all.slice(0, i).filter((o) => Math.abs(o.angle - g.angle) < 0.22).length;
        const angle = g.angle + same * 0.24;
        return { ...g, x: C + Math.cos(angle) * 184, y: C + Math.sin(angle) * 184 };
      });
  }, [suggestions, byId]);

  const dimmed = (m: TribeMember) => !!highlightCategory && m.category !== highlightCategory;

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="mx-auto block w-full max-w-md select-none" role="group" aria-label="Mapa da sua tribo: você no centro e as pessoas conectadas ao redor">
      {/* sugestões: pessoas que seus amigos conhecem */}
      {ghosts.map((g) =>
        g.vias.map((via) => (
          <line key={`${g.s.id}-${via.member.id}`} x1={via.x} y1={via.y} x2={g.x} y2={g.y} stroke="currentColor" strokeOpacity={0.18} strokeDasharray="3 5" className="text-muted-foreground" />
        )),
      )}

      {/* ligações entre membros (eles também se conhecem) */}
      {edges.map(([a, b]) => {
        const pa = byId.get(a);
        const pb = byId.get(b);
        if (!pa || !pb) return null;
        const hide = !!highlightCategory && (dimmed(pa.member) || dimmed(pb.member));
        const path = `M ${pa.x} ${pa.y} L ${pb.x} ${pb.y}`;
        return (
          <g key={`${a}-${b}`} opacity={hide ? 0.15 : 1}>
            <path d={path} stroke="currentColor" strokeOpacity={0.3} strokeWidth={1.4} fill="none" className="text-ink" />
            {!reduced && (
              <circle r={2.4} className="fill-primary">
                <animateMotion dur={`${3 + ((a.charCodeAt(0) + b.charCodeAt(0)) % 3)}s`} repeatCount="indefinite" path={path} />
              </circle>
            )}
          </g>
        );
      })}

      {/* você ↔ cada membro */}
      {placed.map((p, i) => {
        const color = categoryInfo(p.member.category).color;
        const path = `M ${C} ${C} L ${p.x} ${p.y}`;
        return (
          <g key={`me-${p.member.id}`} opacity={dimmed(p.member) ? 0.15 : 1}>
            <path d={path} stroke={color} strokeOpacity={0.55} strokeWidth={2} fill="none" />
            {!reduced && (
              <circle r={3} fill={color}>
                <animateMotion dur="2.6s" begin={`${(i % 6) * 0.45}s`} repeatCount="indefinite" path={path} />
              </circle>
            )}
          </g>
        );
      })}

      {/* você */}
      <g>
        {!reduced && (
          <circle cx={C} cy={C} r={34} fill="none" stroke="currentColor" strokeOpacity={0.25} className="text-primary">
            <animate attributeName="r" values="32;42;32" dur="3.2s" repeatCount="indefinite" />
            <animate attributeName="stroke-opacity" values="0.35;0;0.35" dur="3.2s" repeatCount="indefinite" />
          </circle>
        )}
        <circle cx={C} cy={C} r={31} className="fill-card stroke-primary" strokeWidth={3} />
        <Face id="me" x={C} y={C} r={28} name={me.name} url={me.avatar ? avatars[me.avatar] : undefined} color="#f26b4f" />
        <text x={C} y={C + 47} textAnchor="middle" fontSize={11} fontWeight={700} className="fill-foreground">
          Você
        </text>
      </g>

      {/* membros */}
      {placed.map((p) => {
        const info = categoryInfo(p.member.category);
        const isolated = !connected.has(p.member.id) && members.length > 1;
        const selected = p.member.id === selectedId;
        const r = 23;
        return (
          <g
            key={p.member.id}
            role="button"
            tabIndex={0}
            aria-label={`${p.member.full_name ?? "Membro"}, ${info.label}${isolated ? ", ainda não conhece ninguém da sua tribo" : ""}`}
            aria-pressed={selected}
            style={{ cursor: "pointer" }}
            onClick={() => onSelect(p.member.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(p.member.id);
              }
            }}
          >
            {selected && <circle cx={p.x} cy={p.y} r={r + 8} fill={info.color} fillOpacity={0.18} />}
            <circle cx={p.x} cy={p.y} r={r + 2} className="fill-card" />
            <Face id={p.member.id} x={p.x} y={p.y} r={r} name={p.member.full_name} url={p.member.avatar_url ? avatars[p.member.avatar_url] : undefined} color={info.color} dim={dimmed(p.member)} />
            <circle
              cx={p.x}
              cy={p.y}
              r={r + 2.5}
              fill="none"
              stroke={info.color}
              strokeWidth={isolated ? 2 : 3}
              strokeDasharray={isolated ? "4 4" : undefined}
              opacity={dimmed(p.member) ? 0.3 : 1}
            >
              {isolated && !reduced && <animate attributeName="stroke-dashoffset" from="0" to="16" dur="2.4s" repeatCount="indefinite" />}
            </circle>
            <text x={p.x} y={p.y + r + 14} textAnchor="middle" fontSize={10} fontWeight={600} className="fill-foreground" opacity={dimmed(p.member) ? 0.35 : 1}>
              {firstName(p.member.full_name)}
            </text>
          </g>
        );
      })}

      {/* sugestões fantasmas */}
      {ghosts.map((g) => (
        <g
          key={g.s.id}
          role="button"
          tabIndex={0}
          aria-label={`Sugestão: ${g.s.full_name ?? "pessoa"}, conhecida por ${g.vias.length} da sua tribo`}
          style={{ cursor: onSelectSuggestion ? "pointer" : "default" }}
          onClick={() => onSelectSuggestion?.(g.s.id)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSelectSuggestion?.(g.s.id);
            }
          }}
        >
          <circle cx={g.x} cy={g.y} r={16} className="fill-card" />
          <Face id={`s-${g.s.id}`} x={g.x} y={g.y} r={13} name={g.s.full_name} url={g.s.avatar_url ? avatars[g.s.avatar_url] : undefined} color="#8a8f9c" dim />
          <circle cx={g.x} cy={g.y} r={15} fill="none" stroke="#8a8f9c" strokeDasharray="2 3" />
        </g>
      ))}
    </svg>
  );
}
