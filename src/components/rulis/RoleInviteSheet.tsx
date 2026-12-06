import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, MapPin, Send, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useOrigin } from "@/hooks/use-origin";
import { searchGooglePlaces } from "@/lib/google-places.functions";
import {
  DEFAULT_KINDS,
  categoryInfo,
  firstName,
  initials,
  rpc,
  slotLabel,
  suggestedKinds,
  type PlaceInput,
  type SlotKind,
  type TribeMember,
} from "@/lib/tribe";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: TribeMember[];
  avatars: Record<string, string>;
  /** Lugar já escolhido (vindo do perfil do lugar). Sem ele, a pessoa escolhe aqui. */
  place?: PlaceInput | null;
  initialMemberIds?: string[];
  /** Intervalo livre que originou o convite: define o tipo de rolê sugerido e o horário padrão. */
  slot?: { starts: string; ends: string } | null;
  onSent?: () => void;
};

const TWO_HOURS = 2 * 60 * 60 * 1000;

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultWhen(slot?: { starts: string } | null): string {
  if (slot) return toLocalInput(new Date(slot.starts));
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(19, 0, 0, 0);
  return toLocalInput(tomorrow);
}

function MiniAvatar({ member, avatars, size = 28 }: { member: TribeMember; avatars: Record<string, string>; size?: number }) {
  const url = member.avatar_url ? avatars[member.avatar_url] : undefined;
  const color = categoryInfo(member.category).color;
  return (
    <span
      className="inline-grid shrink-0 place-items-center overflow-hidden rounded-full border-2 bg-card text-[10px] font-bold"
      style={{ width: size, height: size, borderColor: color, color }}
    >
      {url ? <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(member.full_name)}
    </span>
  );
}

export function RoleInviteSheet({ open, onOpenChange, members, avatars, place, initialMemberIds, slot, onSent }: Props) {
  const qc = useQueryClient();
  const { origin } = useOrigin();
  const [chosenPlace, setChosenPlace] = useState<PlaceInput | null>(place ?? null);
  const kinds: SlotKind[] = useMemo(() => (slot ? suggestedKinds(slot) : DEFAULT_KINDS), [slot]);
  const [kind, setKind] = useState<SlotKind | null>(kinds[0] ?? null);
  const [selected, setSelected] = useState<string[]>(initialMemberIds ?? []);
  const [when, setWhen] = useState(defaultWhen(slot));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setChosenPlace(place ?? null);
    setKind(kinds[0] ?? null);
    setSelected(initialMemberIds ?? []);
    setWhen(defaultWhen(slot));
    setMessage("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const places = useQuery({
    queryKey: ["tribe", "places", kind?.group, origin.lat.toFixed(2), origin.lng.toFixed(2)],
    enabled: open && !chosenPlace && kind !== null,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: () => searchGooglePlaces({ data: { lat: Number(origin.lat.toFixed(3)), lng: Number(origin.lng.toFixed(3)), radiusKm: 8, groups: [kind!.group] } }),
  });

  const options = useMemo(
    () => [...(places.data?.places ?? [])].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 8),
    [places.data],
  );

  const toggle = (id: string) => setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));

  async function send() {
    if (!chosenPlace || selected.length === 0) return;
    const start = new Date(when);
    if (Number.isNaN(start.getTime())) {
      toast.error("Escolha um dia e horário válidos.");
      return;
    }
    const slotEnd = slot ? new Date(slot.ends) : null;
    const inSlot = slot && slotEnd && start >= new Date(slot.starts) && start < slotEnd;
    const end = new Date(inSlot && slotEnd ? Math.min(slotEnd.getTime(), start.getTime() + TWO_HOURS) : start.getTime() + TWO_HOURS);
    setBusy(true);
    try {
      const count = await rpc<number>("send_role_invite", {
        _recipients: selected,
        _place_id: chosenPlace.id ?? null,
        _place_name: chosenPlace.name,
        _place_address: chosenPlace.address ?? null,
        _place_group: chosenPlace.group ?? null,
        _maps_url: chosenPlace.mapsUrl ?? null,
        _message: message.trim() || null,
        _starts: start.toISOString(),
        _ends: end.toISOString(),
      });
      toast.success(count === 1 ? "Convite enviado!" : `Convite enviado para ${count} pessoas!`);
      await qc.invalidateQueries({ queryKey: ["tribe", "role-invites"] });
      onSent?.();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar o convite.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-[2rem]">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">{chosenPlace ? "Chamar pra um rolê" : "Qual vai ser o rolê?"}</SheetTitle>
        </SheetHeader>

        <div className="space-y-6 px-4 pb-8">
          {slot && <p className="rounded-2xl bg-primary-soft px-4 py-2 text-sm font-medium text-primary">Horário livre: {slotLabel(slot)}</p>}

          {!chosenPlace ? (
            <div>
              <div className="flex flex-wrap gap-2">
                {kinds.map((k) => (
                  <button
                    key={k.key}
                    type="button"
                    onClick={() => setKind(k)}
                    className={cn("rounded-full border px-3.5 py-2 text-sm font-semibold transition", kind?.key === k.key ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/40")}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              <div className="mt-4 space-y-2">
                {places.isLoading || places.isFetching ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Procurando lugares bons por perto…</p>
                ) : places.error ? (
                  <p className="text-sm text-destructive">Não conseguimos buscar lugares agora. Tente de novo em instantes.</p>
                ) : options.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum lugar encontrado por aqui para esse tipo de rolê.</p>
                ) : (
                  options.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setChosenPlace({ id: p.id, name: p.name, address: p.address, group: p.group_key, mapsUrl: p.mapsUrl })}
                      className="flex w-full items-start gap-3 rounded-2xl border bg-card p-3 text-left transition hover:border-primary/50"
                    >
                      <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{p.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{p.address}</span>
                      </span>
                      {p.rating != null && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold"><Star className="size-3.5 fill-warning text-warning" />{p.rating.toFixed(1)}</span>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl bg-card p-3 shadow-card">
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{chosenPlace.name}</p>
                {chosenPlace.address && <p className="truncate text-xs text-muted-foreground">{chosenPlace.address}</p>}
              </div>
              {!place && (
                <button type="button" className="text-xs font-semibold text-primary" onClick={() => setChosenPlace(null)}>
                  Trocar
                </button>
              )}
            </div>
          )}

          {chosenPlace && (
            <>
              <div>
                <p className="mb-2 font-semibold">Quem você quer chamar?</p>
                {members.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sua tribo ainda está vazia. Convide alguém na página Social.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {members.map((m) => {
                      const on = selected.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggle(m.id)}
                          aria-pressed={on}
                          className={cn("inline-flex items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3 text-sm font-medium transition", on ? "border-primary bg-primary-soft" : "bg-card hover:border-primary/40")}
                        >
                          <MiniAvatar member={m} avatars={avatars} />
                          {firstName(m.full_name)}
                          {on && <Check className="size-3.5 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="role-when" className="mb-2 block font-semibold">Quando?</label>
                <Input id="role-when" type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} />
              </div>

              <div>
                <label htmlFor="role-msg" className="mb-2 block font-semibold">Um recadinho (opcional)</label>
                <textarea
                  id="role-msg"
                  value={message}
                  maxLength={280}
                  rows={2}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Bora? Eu pago o primeiro café ☕"
                  className="w-full resize-none rounded-2xl border bg-card px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                />
              </div>

              <Button variant="hero" size="lg" className="w-full" disabled={busy || selected.length === 0} onClick={send}>
                {busy ? <Loader2 className="animate-spin" /> : <Send />} {selected.length === 0 ? "Escolha quem chamar" : "Enviar convite"}
              </Button>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
