import { useEffect, useId, useMemo, useState } from "react";
import { categoryInfo, firstName, initials, type TribeCategory, type TribeMember, type TribeSuggestion } from "@/lib/tribe";

const SIZE = 360;
const C = SIZE / 2;

type Point = { x: number; y: number };

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function polar(radius: number, angle: number): Point {
  return { x: C + radius * Math.cos(angle), y: C + radius * Math.sin(angle) };
}

/** Curva suave entre dois pontos, puxada para o centro (efeito de sinapse). */
function curve(a: Point, b: Point, pull = 0.35): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const cx = mx + (C - mx) * pull;
  const cy = my + (C - my) * pull;
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

type Props = {
  meName: string | null;
  meAvatar: string | null;
  members: TribeMember[];
  edges: [string, string][];
  suggestions: TribeSuggestion[];
  showSuggestions: boolean;
  avatars: Record<string, string>;
  selectedId: string | null;
  activeCategory: TribeCategory | null;
  onSelect: (id: string) => void;
  onSelectSuggestion: (id: string) => void;
};

/** A rede da tribo como uma sinapse: você no centro, cada pessoa com a foto e a cor da sua categoria. */
export function TribeGraph({
  meName,
  meAvatar,
  members,
  edges,
  suggestions,
  showSuggestions,
  avatars,
  selectedId,
  activeCategory,
  onSelect,
  onSelectSuggestion,
}: Props) {
  const uid = useId().replace(/:/g, "");
  const reduced = usePrefersReducedMotion();

  const layout = useMemo(() => {
    const sorted = [...members].sort((a, b) => a.category.localeCompare(b.category) || (a.full_name ?? "").localeCompare(b.full_name ?? ""));
    const positions = new Map<string, Point & { angle: number }>();
    const n = sorted.length;
    if (n <= 7) {
      sorted.forEach((m, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(n, 1);
        positions.set(m.id, { ...polar(98, angle), angle });
      });
    } else {
      const inner = Math.ceil(n / 2);
      const outer = n - inner;
      sorted.forEach((m, i) => {
        const onInner = i < inner;
        const index = onInner ? i : i - inner;
        const count = onInner ? inner : outer;
        const angle = -Math.PI / 2 + ((index + (onInner ? 0 : 0.5)) * 2 * Math.PI) / count;
        positions.set(m.id, { ...polar(onInner ? 78 : 132, angle), angle });
      });
    }
    return positions;
  }, [members]);

  const connected = useMemo(() => {
    const set = new Set<string>();
    for (const [a, b] of edges) {
      set.add(a);
      set.add(b);
    }
    return set;
  }, [edges]);

  const suggestionPoints = useMemo(() => {
    const result = new Map<string, Point>();
    suggestions.slice(0, 8).forEach((s, i) => {
      const angles = s.via.map((id) => layout.get(id)?.angle).filter((a): a is number => a !== undefined);
      const base = angles.length > 0 ? Math.atan2(angles.reduce((sum, a) => sum + Math.sin(a), 0), angles.reduce((sum, a) => sum + Math.cos(a), 0)) : (i * 2 * Math.PI) / 8;
      result.set(s.id, polar(166, base + (i % 2 === 0 ? 0.13 : -0.13) * ((i % 3) + 1)));
    });
    return result;
  }, [suggestions, layout]);

  const nodeSize = members.length > 10 ? 20 : 23;
  const dimmed = (m: TribeMember) => activeCategory !== null && m.category !== activeCategory;

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="mx-auto block w-full max-w-md select-none text-foreground" role="group" aria-label="Rede da sua tribo">
      <defs>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f26b4f" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#f26b4f" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${uid}-me`}>
          <circle cx={C} cy={C} r={27} />
        </clipPath>
        {members.map((m) => {
          const p = layout.get(m.id);
          return p ? (
            <clipPath key={m.id} id={`${uid}-${m.id}`}>
              <circle cx={p.x} cy={p.y} r={nodeSize} />
            </clipPath>
          ) : null;
        })}
      </defs>

      <circle cx={C} cy={C} r={170} fill={`url(#${uid}-glow)`} />
      {[78, 132, 166].map((r) => (
        <circle key={r} cx={C} cy={C} r={r} fill="none" stroke="currentColor" strokeOpacity="0.06" strokeDasharray="2 6" />
      ))}

      {/* ligações entre membros que também se conhecem */}
      {edges.map(([a, b], i) => {
        const pa = layout.get(a);
        const pb = layout.get(b);
        if (!pa || !pb) return null;
        const d = curve(pa, pb);
        return (
          <g key={`${a}-${b}`}>
            <path d={d} fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.4" />
            {!reduced && i < 12 && (
              <circle r="2.4" fill="#f26b4f">
                <animateMotion dur={`${3 + (i % 4) * 0.7}s`} begin={`${(i % 5) * 0.6}s`} repeatCount="indefinite" path={d} />
              </circle>
            )}
          </g>
        );
      })}

      {/* você ↔ cada membro */}
      {members.map((m, i) => {
        const p = layout.get(m.id);
        if (!p) return null;
        const color = categoryInfo(m.category).color;
        const line = `M${C} ${C} L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        return (
          <g key={`me-${m.id}`} opacity={dimmed(m) ? 0.2 : 1}>
            <path d={line} stroke={color} strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
            {!reduced && (
              <circle r="2.6" fill={color}>
                <animateMotion dur={`${2.4 + (i % 3) * 0.6}s`} begin={`${(i % 4) * 0.5}s`} repeatCount="indefinite" path={line} />
              </circle>
            )}
          </g>
        );
      })}

      {/* sugestões: quem seus amigos conhecem */}
      {showSuggestions &&
        suggestions.slice(0, 8).map((s) => {
          const p = suggestionPoints.get(s.id);
          if (!p) return null;
          return (
            <g key={`s-${s.id}`}>
              {s.via.map((viaId) => {
                const v = layout.get(viaId);
                return v ? <line key={viaId} x1={v.x} y1={v.y} x2={p.x} y2={p.y} stroke="currentColor" strokeOpacity="0.18" strokeDasharray="3 4" /> : null;
              })}
              <g
                role="button"
                tabIndex={0}
                aria-label={`Sugestão: ${s.full_name ?? "pessoa"}`}
                className="cursor-pointer outline-none"
                onClick={() => onSelectSuggestion(s.id)}
                onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && onSelectSuggestion(s.id)}
              >
                <circle cx={p.x} cy={p.y} r="15" fill="var(--card, #fff)" stroke="currentColor" strokeOpacity="0.4" strokeDasharray="3 3" />
                <text x={p.x} y={p.y + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor" opacity="0.7">
                  {initials(s.full_name)}
                </text>
              </g>
            </g>
          );
        })}

      {/* você */}
      <g>
        {!reduced && (
          <circle cx={C} cy={C} r="30" fill="none" stroke="#f26b4f" strokeWidth="2">
            <animate attributeName="r" values="30;40;30" dur="3s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.55;0;0.55" dur="3s" repeatCount="indefinite" />
          </circle>
        )}
        <circle cx={C} cy={C} r="30" fill="#16161d" />
        {meAvatar && avatars[meAvatar] ? (
          <image href={avatars[meAvatar]} x={C - 27} y={C - 27} width="54" height="54" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${uid}-me)`} />
        ) : (
          <text x={C} y={C + 5} textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">
            {initials(meName)}
          </text>
        )}
        <text x={C} y={C + 47} textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">
          Você
        </text>
      </g>

      {/* membros */}
      {members.map((m) => {
        const p = layout.get(m.id);
        if (!p) return null;
        const color = categoryInfo(m.category).color;
        const isolated = members.length > 1 && !connected.has(m.id);
        const selected = selectedId === m.id;
        const photo = m.avatar_url ? avatars[m.avatar_url] : undefined;
        return (
          <g
            key={m.id}
            role="button"
            tabIndex={0}
            aria-label={`${m.full_name ?? "Membro"}, ${categoryInfo(m.category).label}`}
            aria-pressed={selected}
            className="cursor-pointer outline-none"
            opacity={dimmed(m) ? 0.25 : 1}
            onClick={() => onSelect(m.id)}
            onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && onSelect(m.id)}
          >
            {isolated && !reduced && (
              <circle cx={p.x} cy={p.y} r={nodeSize + 4} fill="none" stroke={color} strokeWidth="1.5">
                <animate attributeName="r" values={`${nodeSize + 3};${nodeSize + 10};${nodeSize + 3}`} dur="2.4s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.7;0;0.7" dur="2.4s" repeatCount="indefinite" />
              </circle>
            )}
            <circle cx={p.x} cy={p.y} r={nodeSize + 2} fill="var(--card, #fff)" stroke={color} strokeWidth={selected ? 4 : 2.6} strokeDasharray={isolated ? "4 3" : undefined} />
            {photo ? (
              <image href={photo} x={p.x - nodeSize} y={p.y - nodeSize} width={nodeSize * 2} height={nodeSize * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${uid}-${m.id})`} />
            ) : (
              <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill={color}>
                {initials(m.full_name)}
              </text>
            )}
            <text x={p.x} y={p.y + nodeSize + 14} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="currentColor">
              {firstName(m.full_name)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
