import { initials } from "@/lib/tribe";

export type GroupPerson = { id: string; full_name: string | null; avatar_url: string | null };

/** Fotos das pessoas do grupo lado a lado, sobrepostas (até 3), cada uma com a foto ou a inicial. */
export function GroupAvatars({ people, avatars, size = 44 }: { people: GroupPerson[]; avatars: Record<string, string>; size?: number }) {
  const shown = people.slice(0, 3);
  const step = Math.round(size * 0.62);
  const width = size + Math.max(0, shown.length - 1) * step;
  return (
    <span className="relative inline-block shrink-0" style={{ width, height: size }} aria-hidden="true">
      {shown.map((p, i) => {
        const url = p.avatar_url ? avatars[p.avatar_url] : undefined;
        return (
          <span
            key={p.id}
            className="absolute top-0 grid place-items-center overflow-hidden rounded-full border-2 border-card bg-primary-soft text-[11px] font-bold text-primary"
            style={{ width: size, height: size, left: i * step, zIndex: shown.length - i }}
          >
            {url ? <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(p.full_name)}
          </span>
        );
      })}
    </span>
  );
}
