import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, MapPin, Send, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Chip } from "@/components/rulis/common";
import { useOrigin } from "@/hooks/use-origin";
import { GROUP_LABEL } from "@/lib/constants";
import { searchGooglePlaces } from "@/lib/google-places.functions";
import { cn } from "@/lib/utils";
import { categoryInfo, firstName, hhmm, ideasForSlot, initials, rpc, toInputValue, type KindIdea, type PlaceInput, type TribeMember } from "@/lib/tribe";

const DEFAULT_SLOT = { starts: "2000-01-01T11:30:00", ends: "2000-01-01T23:00:00" };

function defaultStart(slot?: { starts: string } | null): string {
  if (slot) return toInputValue(slot.starts);
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(19, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: TribeMember[];
  avatars: Record<string, string>;
  /** Se vier um lugar, o passo de escolher o lugar é pulado. */
  place?: PlaceInput | null;
  defaultMemberIds?: string[];
  /** Janela livre que originou o convite (ajuda a sugerir o tipo de rolê e o horário). */
  slot?: { starts: string; ends: string } | null;
};

export function RoleInviteSheet({ open, onOpenChange, members, avatars, place = null, defaultMemberIds = [], slot = null }: Props) {
  const qc = useQueryClient();
  const { origin } = useOrigin();
  const [chosen, setChosen] = useState<PlaceInput | null>(place);
  const [idea, setIdea] = useState<KindIdea | null>(null);
  const [selected, setSelected] = useState<string[]>(defaultMemberIds);
  const [when, setWhen] = useState(defaultStart(slot));
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const ideas = useMemo(() => ideasForSlot(slot ?? DEFAULT_SLOT), [slot]);

  // Cada vez que a folha abre, recomeça com os dados de quem a abriu.
  useEffect(() => {
    if (!open) return;
    setChosen(place);
    setIdea(null);
    setSelected(defaultMemberIds);
    setWhen(defaultStart(slot));
    setMessage("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const places = useQuery({
    queryKey: ["tribe", "place-ideas", idea?.group, Number(origin.lat.toFixed(2)), Number(origin.lng.toFixed(2))],
    queryFn: () => searchGooglePlaces({ data: { lat: origin.lat, lng: origin.lng, radiusKm: 8, groups: [idea!.group] } }),
    enabled: open && !chosen && idea !== null,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const toggle = (id: string) => setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const canSend = !!chosen && selected.length > 0 && when.length >= 16 && !sending;

  async function send() {
    if (!chosen) return;
    setSending(true);
    try {
      const start = new Date(when);
      const end = new Date(start.getTime() + 2 * 60 * 60_000);
      const sent = await rpc<number>("send_role_invite", {
        _recipients: selected,
        _place_id: chosen.id ?? null,
        _place_name: chosen.name,
        _place_address: chosen.address ?? null,
        _place_group: chosen.group ?? null,
        _maps_url: chosen.mapsUrl ?? null,
        _message: message.trim() || null,
        _starts: start.toISOString(),
        _ends: end.toISOString(),
      });
      toast.success(sent === 1 ? "Convite enviado!" : `Convites enviados para ${sent} pessoas!`);
      await qc.invalidateQueries({ queryKey: ["tribe"] });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar o convite.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-[2rem]">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">Chamar pra um rolê</SheetTitle>
        </SheetHeader>

        <div className="space-y-6 px-4 pb-8">
          {slot && (
            <p className="rounded-2xl bg-primary-soft px-4 py-3 text-sm">
              Janela livre: <strong>{hhmm(slot.starts)} às {hhmm(slot.ends)}</strong>. Escolha algo que caiba nela.
            </p>
          )}

          {/* 1. lugar */}
          <section>
            <h3 className="mb-2 font-semibold">Onde?</h3>
            {chosen ? (
              <div className="flex items-start justify-between gap-3 rounded-2xl border bg-card p-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <MapPin className="size-4 shrink-0 text-primary" /> <span className="truncate">{chosen.name}</span>
                  </p>
                  {chosen.address && <p className="mt-0.5 text-xs text-muted-foreground">{chosen.address}</p>}
                </div>
                {!place && (
                  <button type="button" className="shrink-0 text-sm font-semibold text-primary" onClick={() => setChosen(null)}>
                    Trocar
                  </button>
                )}
              </div>
            ) : (
              <>
                <p className="mb-2 text-sm text-muted-foreground">Que tipo de rolê combina com esse horário?</p>
                <div className="flex flex-wrap gap-2">
                  {ideas.map((item) => (
                    <Chip key={item.key} active={idea?.key === item.key} onClick={() => setIdea(item)}>
                      <span aria-hidden>{item.emoji}</span> {item.label}
                    </Chip>
                  ))}
                </div>
                {idea && (
                  <div className="mt-3 space-y-2">
                    {places.isLoading && (
                      <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" /> Procurando lugares de {GROUP_LABEL[idea.group]} perto de você…
                      </p>
                    )}
                    {places.error && <p className="text-sm text-destructive">Não deu para buscar lugares agora. Tente de novo em instantes.</p>}
                    {places.data && places.data.places.length === 0 && <p className="text-sm text-muted-foreground">Nenhum lugar encontrado por perto. Tente outro tipo.</p>}
                    {places.data?.places.slice(0, 8).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setChosen({ id: p.id, name: p.name, address: p.address, group: p.group_key, mapsUrl: p.mapsUrl })}
                        className="flex w-full items-start justify-between gap-3 rounded-2xl border bg-card p-3 text-left transition hover:border-primary/50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{p.name}</span>
                          {p.address && <span className="block truncate text-xs text-muted-foreground">{p.address}</span>}
                        </span>
                        {p.rating != null && (
                          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium">
                            <Star className="size-3.5 fill-warning text-warning" /> {p.rating.toFixed(1)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          {/* 2. quem */}
          <section>
            <h3 className="mb-2 font-semibold">Quem da tribo?</h3>
            {members.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sua tribo ainda está vazia. Convide alguém na página Social.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {members.map((m) => {
                  const on = selected.includes(m.id);
                  const url = m.avatar_url ? avatars[m.avatar_url] : undefined;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(m.id)}
                      className={cn("flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 text-sm font-medium transition", on ? "border-primary ring-2 ring-primary/30" : "hover:border-primary/40")}
                    >
                      <span className="relative grid size-8 place-items-center overflow-hidden rounded-full text-xs font-bold" style={{ background: `${categoryInfo(m.category).color}30`, color: categoryInfo(m.category).color }}>
                        {url ? <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(m.full_name)}
                      </span>
                      {firstName(m.full_name)}
                      {on && <Check className="size-4 text-primary" />}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. quando */}
          <section>
            <h3 className="mb-2 font-semibold">Quando?</h3>
            <Input type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} aria-label="Data e hora do rolê" />
            <p className="mt-1 text-xs text-muted-foreground">Se a pessoa aceitar, o rolê entra na agenda dos dois.</p>
          </section>

          {/* 4. recado */}
          <section>
            <h3 className="mb-2 font-semibold">Um recado (opcional)</h3>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value.slice(0, 280))}
              rows={2}
              placeholder="Bora? Achei que tem a ver com a gente."
              className="w-full rounded-2xl border bg-card px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </section>

          <Button variant="hero" size="lg" className="w-full" disabled={!canSend} onClick={send}>
            {sending ? <Loader2 className="animate-spin" /> : <Send />} Enviar convite
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
