import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, Eye, EyeOff, Loader2, Search, Send, Sparkles, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Chip, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/rulis/common";
import { RoleInviteSheet } from "@/components/rulis/RoleInviteSheet";
import { TribeGraph } from "@/components/rulis/TribeGraph";
import { profileQuery, qk } from "@/lib/queries";
import { updateProfile } from "@/lib/profile-save";
import {
  TRIBE_CATEGORIES,
  categoryInfo,
  firstName,
  freeSlotsQuery,
  hhmm,
  ideasForSlot,
  initials,
  roleInvitesQuery,
  rpc,
  slotDayLabel,
  tribeQuery,
  useAvatarMap,
  type FreeSlot,
  type RoleInvite,
  type SearchResult,
  type TribeCategory,
  type TribeMember,
} from "@/lib/tribe";
import social from "@/assets/cat-social.jpg";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/social")({
  head: () => ({
    meta: [
      { title: "Minha tribo — RULIS" },
      { name: "description", content: "Conecte-se com seus amigos, veja quando vocês estão livres e chame a tribo pra um rolê." },
      { property: "og:title", content: "Minha tribo — RULIS" },
      { property: "og:description", content: "Conecte-se com seus amigos, veja quando vocês estão livres e chame a tribo pra um rolê." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Social,
});

/* ------------------------------------------------------------------ */
/* Peças                                                               */
/* ------------------------------------------------------------------ */

function Avatar({ name, url, color = "#f26b4f", size = 44 }: { name: string | null; url?: string | undefined; color?: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-full text-sm font-bold" style={{ width: size, height: size, background: `${color}26`, color }}>
      {url ? <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(name)}
    </span>
  );
}

function CategoryChips({ value, onPick, disabled }: { value?: TribeCategory | null; onPick: (key: TribeCategory) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {TRIBE_CATEGORIES.map((c) => (
        <button
          key={c.key}
          type="button"
          disabled={disabled}
          onClick={() => onPick(c.key)}
          aria-pressed={value === c.key}
          className={cn("inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50", value === c.key ? "ring-2" : "hover:border-primary/40")}
          style={value === c.key ? { borderColor: c.color, boxShadow: `0 0 0 2px ${c.color}55` } : undefined}
        >
          <span className="size-2 rounded-full" style={{ background: c.color }} />
          {c.label}
        </button>
      ))}
    </div>
  );
}

function when(iso: string | null) {
  if (!iso) return "Sem horário definido";
  return new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

const STATUS_LABEL: Record<RoleInvite["status"], string> = { pending: "Aguardando", accepted: "Bora!", maybe: "Talvez", declined: "Não dá" };

/* ------------------------------------------------------------------ */
/* Privacidade e @                                                     */
/* ------------------------------------------------------------------ */

function PrivacyCard() {
  const qc = useQueryClient();
  const profile = useQuery(profileQuery);
  const p = (profile.data ?? {}) as Record<string, unknown>;
  const savedUsername = typeof p["username"] === "string" ? (p["username"] as string) : "";
  const [username, setUsername] = useState(savedUsername);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => setUsername(savedUsername), [savedUsername]);

  async function saveUsername() {
    setBusy("username");
    try {
      const saved = await rpc<string>("set_username", { _username: username });
      setUsername(saved);
      await qc.invalidateQueries({ queryKey: qk.profile });
      toast.success(`Seu @ agora é @${saved}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o @.");
    } finally {
      setBusy(null);
    }
  }

  async function setFlag(key: string, value: boolean) {
    setBusy(key);
    try {
      await updateProfile({ [key]: value });
      await qc.invalidateQueries({ queryKey: qk.profile });
      await qc.invalidateQueries({ queryKey: ["tribe"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar.");
    } finally {
      setBusy(null);
    }
  }

  const isPublic = Boolean(p["is_public"]);
  const rows: [string, string, string][] = [
    ["is_public", "Aparecer na busca", "Quem procurar seu nome ou @ te encontra."],
    ["allow_invites", "Receber convites", "Pedidos de tribo e convites de rolê."],
    ["share_availability", "Mostrar meus horários livres à tribo", "Só quem está na sua tribo vê as janelas livres, nunca o que você faz nelas."],
    ["tribe_visible", "Mostrar minhas conexões à tribo", "Deixa a tribo ver que você também conhece outros membros."],
  ];

  return (
    <div className="rounded-[2rem] bg-card p-5 shadow-card">
      <h2 className="font-display text-lg font-extrabold">Seu @ e sua privacidade</h2>
      <div className="mt-3 flex gap-2">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">@</span>
          <Input value={username} onChange={(event) => setUsername(event.target.value.toLowerCase())} className="pl-7" aria-label="Seu nome de usuário" maxLength={20} autoCapitalize="none" autoCorrect="off" />
        </div>
        <Button variant="soft" onClick={saveUsername} disabled={busy === "username" || username === savedUsername || username.length < 3}>
          {busy === "username" ? <Loader2 className="animate-spin" /> : <Check />} Salvar
        </Button>
      </div>
      {!isPublic && (
        <p className="mt-3 flex items-start gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-sm">
          <EyeOff className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>Seu perfil está oculto: ninguém te acha na busca. Ligue “Aparecer na busca” para seus amigos te encontrarem.</span>
        </p>
      )}
      <div className="mt-4 space-y-4">
        {rows.map(([key, label, description]) => (
          <div key={key} className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold">{label}</p>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
            <Switch checked={key === "allow_invites" || key === "tribe_visible" ? p[key] !== false : Boolean(p[key])} disabled={busy === key} onCheckedChange={(v) => setFlag(key, v)} aria-label={label} />
          </div>
        ))}
      </div>
      <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Eye className="size-3.5" /> Localização nunca é compartilhada entre amigos.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Busca                                                               */
/* ------------------------------------------------------------------ */

function SearchCard() {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  const [picking, setPicking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(text.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [text]);

  const results = useQuery({
    queryKey: ["tribe", "search", debounced],
    queryFn: () => rpc<SearchResult[]>("search_tribe_users", { _q: debounced }),
    enabled: debounced.replace("@", "").length >= 2,
    staleTime: 15_000,
  });
  const avatars = useAvatarMap((results.data ?? []).map((r) => r.avatar_url));

  async function invite(id: string, category: TribeCategory) {
    setBusy(true);
    try {
      await rpc<string>("send_tribe_invite", { _target: id, _category: category });
      toast.success("Convite enviado! Quando aceitar, entra na sua tribo.");
      setPicking(null);
      await qc.invalidateQueries({ queryKey: ["tribe"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar o convite.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-[2rem] bg-card p-5 shadow-card">
      <h2 className="font-display text-lg font-extrabold">Chamar alguém pra sua tribo</h2>
      <p className="text-sm text-muted-foreground">Procure pelo nome ou pelo @.</p>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={text} onChange={(event) => setText(event.target.value)} placeholder="Ex.: Ana ou @ana.silva" className="pl-9" aria-label="Buscar pessoas" />
      </div>

      <div className="mt-3 space-y-2">
        {results.isFetching && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Procurando…</p>}
        {results.error && <p className="text-sm text-destructive">Não deu para buscar agora. Tente de novo.</p>}
        {results.data && results.data.length === 0 && !results.isFetching && (
          <p className="text-sm text-muted-foreground">Ninguém encontrado. A pessoa precisa ter ligado “Aparecer na busca” no perfil dela.</p>
        )}
        {results.data?.map((r) => (
          <div key={r.id} className="rounded-2xl border p-3">
            <div className="flex items-center gap-3">
              <Avatar name={r.full_name} url={r.avatar_url ? avatars[r.avatar_url] : undefined} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{r.full_name}</p>
                <p className="truncate text-xs text-muted-foreground">@{r.username}{r.city ? ` · ${r.city}` : ""}</p>
              </div>
              {r.relation === "none" ? (
                <Button size="sm" variant="soft" onClick={() => setPicking(picking === r.id ? null : r.id)}>
                  <UserPlus /> Convidar
                </Button>
              ) : (
                <span className="text-xs font-semibold text-muted-foreground">
                  {r.relation === "member" ? "Na sua tribo" : r.relation === "pending_sent" ? "Convite enviado" : "Quer entrar na sua tribo"}
                </span>
              )}
            </div>
            {picking === r.id && (
              <div className="mt-3">
                <p className="mb-2 text-xs font-semibold">Como você conhece {firstName(r.full_name)}?</p>
                <CategoryChips disabled={busy} onPick={(key) => invite(r.id, key)} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Folha do membro: categoria, horários livres e convite                */
/* ------------------------------------------------------------------ */

function overlaps(a: FreeSlot, b: FreeSlot) {
  return a.day === b.day && a.starts < b.ends && b.starts < a.ends;
}

function MemberSheet({
  member,
  avatars,
  onClose,
  onInvite,
}: {
  member: TribeMember | null;
  avatars: Record<string, string>;
  onClose: () => void;
  onInvite: (member: TribeMember, slot: FreeSlot | null) => void;
}) {
  const qc = useQueryClient();
  const enabled = !!member?.shares_availability;
  const theirs = useQuery({ ...freeSlotsQuery(member?.id ?? "none", "theirs"), enabled });
  const common = useQuery({ ...freeSlotsQuery(member?.id ?? "none", "common"), enabled });
  const [busy, setBusy] = useState(false);

  const slots = useMemo(() => {
    const together = common.data ?? [];
    return (theirs.data ?? [])
      .map((slot) => ({ slot, together: together.some((c) => overlaps(c, slot)) }))
      .sort((x, y) => Number(y.together) - Number(x.together) || x.slot.starts.localeCompare(y.slot.starts));
  }, [theirs.data, common.data]);

  async function setCategory(key: TribeCategory) {
    if (!member) return;
    try {
      await rpc<void>("set_tribe_category", { _id: member.connection_id, _category: key });
      await qc.invalidateQueries({ queryKey: ["tribe", "overview"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível mudar a categoria.");
    }
  }

  async function remove() {
    if (!member || !window.confirm(`Remover ${firstName(member.full_name)} da sua tribo?`)) return;
    setBusy(true);
    try {
      await rpc<void>("remove_tribe_connection", { _id: member.connection_id });
      await qc.invalidateQueries({ queryKey: ["tribe"] });
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover.");
    } finally {
      setBusy(false);
    }
  }

  const info = member ? categoryInfo(member.category) : null;

  return (
    <Sheet open={!!member} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" className="max-h-[88dvh] overflow-y-auto rounded-t-[2rem]">
        {member && info && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-3 text-left">
                <Avatar name={member.full_name} url={member.avatar_url ? avatars[member.avatar_url] : undefined} color={info.color} size={52} />
                <span className="min-w-0">
                  <span className="block truncate font-display text-xl">{member.full_name}</span>
                  <span className="block truncate text-sm font-normal text-muted-foreground">@{member.username}{member.city ? ` · ${member.city}` : ""}</span>
                </span>
              </SheetTitle>
            </SheetHeader>
            <div className="space-y-6 px-4 pb-8">
              <section>
                <h3 className="mb-2 text-sm font-semibold">Quem é {firstName(member.full_name)} pra você?</h3>
                <CategoryChips value={member.category} onPick={setCategory} />
              </section>

              <section>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Clock className="size-4 text-primary" /> Horários livres (próximos 7 dias)</h3>
                {!member.shares_availability ? (
                  <p className="rounded-2xl bg-secondary px-4 py-3 text-sm text-muted-foreground">{firstName(member.full_name)} não compartilha os horários livres. Você ainda pode chamar pra um rolê.</p>
                ) : theirs.isLoading ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Olhando as agendas…</p>
                ) : slots.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sem janelas livres nos próximos dias.</p>
                ) : (
                  <ul className="space-y-2">
                    {slots.slice(0, 8).map(({ slot, together }) => (
                      <li key={`${slot.day}-${slot.starts}`} className="flex items-center justify-between gap-3 rounded-2xl border p-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{slotDayLabel(slot.day)} · {hhmm(slot.starts)} às {hhmm(slot.ends)}</p>
                          <p className="text-xs text-muted-foreground">
                            {together && <span className="mr-1.5 font-semibold text-success">Vocês dois livres ·</span>}
                            {ideasForSlot(slot).slice(0, 3).map((idea) => `${idea.emoji} ${idea.label}`).join("  ")}
                          </p>
                        </div>
                        <Button size="sm" variant={together ? "hero" : "soft"} onClick={() => onInvite(member, slot)}>
                          <Sparkles /> Sugerir
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <div className="flex flex-wrap gap-2">
                <Button variant="hero" onClick={() => onInvite(member, null)}><Send /> Chamar pra um rolê</Button>
                <Button variant="ghost" className="text-destructive" onClick={remove} disabled={busy}>Remover da tribo</Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

function Social() {
  const qc = useQueryClient();
  const profile = useQuery(profileQuery);
  const overview = useQuery(tribeQuery);
  const invites = useQuery(roleInvitesQuery);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<TribeCategory | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [suggestionPick, setSuggestionPick] = useState<string | null>(null);
  const [inviteSheet, setInviteSheet] = useState<{ ids: string[]; slot: { starts: string; ends: string } | null } | null>(null);
  const [busy, setBusy] = useState(false);

  const data = overview.data;
  const members = data?.members ?? [];
  const avatarPaths = [
    profile.data?.avatar_url,
    ...members.map((m) => m.avatar_url),
    ...(data?.pending_received ?? []).map((p) => p.avatar_url),
    ...(data?.pending_sent ?? []).map((p) => p.avatar_url),
    ...(data?.suggestions ?? []).map((s) => s.avatar_url),
    ...(invites.data?.received ?? []).map((i) => i.other_avatar),
    ...(invites.data?.sent ?? []).map((i) => i.other_avatar),
  ];
  const avatars = useAvatarMap(avatarPaths);

  const selected = members.find((m) => m.id === selectedId) ?? null;
  const nameOf = (id: string) => firstName(members.find((m) => m.id === id)?.full_name);

  const connectedIds = useMemo(() => new Set((data?.edges ?? []).flat()), [data?.edges]);
  const isolated = members.length > 1 ? members.filter((m) => !connectedIds.has(m.id)) : [];
  const usedCategories = TRIBE_CATEGORIES.filter((c) => members.some((m) => m.category === c.key));

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      await qc.invalidateQueries();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Algo deu errado.");
    } finally {
      setBusy(false);
    }
  }

  if (overview.isLoading) return <LoadingBlock label="Chamando a tribo…" />;
  if (overview.error) return <ErrorBlock error={overview.error} onRetry={() => overview.refetch()} />;

  return (
    <div className="space-y-8 pb-6">
      <PageHeader eyebrow="RULIS Social" title="Minha tribo." />

      <div className="relative overflow-hidden rounded-[2rem] shadow-float">
        <img src={social} alt="Grupo de amigos rindo ao redor de uma mesa com jogos ao ar livre" className="aspect-[16/8] w-full object-cover md:aspect-[21/7]" />
        <div className="absolute inset-0 bg-scrim" />
        <p className="absolute bottom-5 left-5 right-5 font-display text-2xl font-extrabold text-ink-foreground md:text-3xl">Quem da sua tribo está livre com você?</p>
      </div>

      {/* convites de tribo recebidos */}
      {(data?.pending_received.length ?? 0) > 0 && (
        <section>
          <h2 className="font-display text-xl font-extrabold">Querem entrar na sua tribo</h2>
          <div className="mt-3 space-y-2">
            {data!.pending_received.map((p) => (
              <div key={p.connection_id} className="rounded-3xl bg-card p-4 shadow-card">
                <div className="flex items-center gap-3">
                  <Avatar name={p.full_name} url={p.avatar_url ? avatars[p.avatar_url] : undefined} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">@{p.username}</p>
                  </div>
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => rpc("respond_tribe_invite", { _id: p.connection_id, _accept: false }), "Convite recusado")}>
                    <X /> Recusar
                  </Button>
                  <Button size="sm" variant="hero" disabled={busy} onClick={() => setAcceptingId(acceptingId === p.connection_id ? null : p.connection_id)}>
                    <Check /> Aceitar
                  </Button>
                </div>
                {acceptingId === p.connection_id && (
                  <div className="mt-3">
                    <p className="mb-2 text-xs font-semibold">Como você conhece {firstName(p.full_name)}?</p>
                    <CategoryChips disabled={busy} onPick={(key) => act(async () => { await rpc("respond_tribe_invite", { _id: p.connection_id, _accept: true, _category: key }); setAcceptingId(null); }, `${firstName(p.full_name)} entrou na sua tribo!`)} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* convites de rolê recebidos */}
      {(invites.data?.received.some((i) => i.status === "pending" || i.status === "maybe") ?? false) && (
        <section>
          <h2 className="font-display text-xl font-extrabold">Te chamaram pra um rolê</h2>
          <div className="mt-3 space-y-2">
            {invites.data!.received
              .filter((i) => i.status === "pending" || i.status === "maybe")
              .map((i) => (
                <div key={i.id} className="rounded-3xl bg-card p-4 shadow-card">
                  <div className="flex items-start gap-3">
                    <Avatar name={i.other_name} url={i.other_avatar ? avatars[i.other_avatar] : undefined} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm"><strong>{firstName(i.other_name)}</strong> te chamou pra</p>
                      <p className="font-display text-lg font-bold leading-tight">{i.place_name}</p>
                      <p className="text-sm text-muted-foreground">{when(i.starts_at)}</p>
                      {i.place_address && <p className="text-xs text-muted-foreground">{i.place_address}</p>}
                      {i.message && <p className="mt-2 rounded-2xl bg-secondary px-3 py-2 text-sm">“{i.message}”</p>}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="hero" disabled={busy} onClick={() => act(() => rpc("respond_role_invite", { _id: i.id, _status: "accepted" }), "Fechado! Entrou na sua agenda.")}>Bora!</Button>
                    {i.status === "pending" && <Button size="sm" variant="soft" disabled={busy} onClick={() => act(() => rpc("respond_role_invite", { _id: i.id, _status: "maybe" }), "Marcado como talvez")}>Talvez</Button>}
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => rpc("respond_role_invite", { _id: i.id, _status: "declined" }), "Convite recusado")}>Não dá</Button>
                    {/* O convidado vê o perfil do estabelecimento dentro do app; sem o lugar do Google, cai no mapa. */}
                    {i.place_id ? (
                      <Button asChild size="sm" variant="outline">
                        <Link to={"/lugar/$id" as never} params={{ id: i.place_id } as never}>Ver perfil</Link>
                      </Button>
                    ) : (
                      i.maps_url && (
                        <Button asChild size="sm" variant="outline">
                          <a href={i.maps_url} target="_blank" rel="noreferrer">Ver no mapa</a>
                        </Button>
                      )
                    )}
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* a rede */}
      <section>
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display text-xl font-extrabold">Sua rede</h2>
          <span className="text-sm text-muted-foreground">{members.length} {members.length === 1 ? "pessoa" : "pessoas"}</span>
        </div>

        {members.length === 0 ? (
          <div className="mt-3">
            <EmptyState icon={<Users className="size-5" />} title="Sua tribo ainda está vazia">
              Procure um amigo pelo nome ou @ logo abaixo e mande o convite. Quando ele aceitar, vocês aparecem conectados aqui.
            </EmptyState>
          </div>
        ) : (
          <>
            {usedCategories.length > 1 && (
              <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 scrollbar-none md:mx-0 md:px-0">
                <Chip active={filter === null} onClick={() => setFilter(null)}>Todos</Chip>
                {usedCategories.map((c) => (
                  <Chip key={c.key} active={filter === c.key} onClick={() => setFilter(filter === c.key ? null : c.key)}>
                    <span className="size-2 rounded-full" style={{ background: c.color }} /> {c.short}
                  </Chip>
                ))}
              </div>
            )}
            <div className="mt-3 rounded-[2rem] bg-card p-3 shadow-card">
              <TribeGraph
                me={{ name: profile.data?.full_name ?? null, avatar: profile.data?.avatar_url ?? null }}
                members={members}
                edges={data?.edges ?? []}
                suggestions={showSuggestions ? data?.suggestions : []}
                avatars={avatars}
                selectedId={selectedId}
                highlightCategory={filter}
                onSelect={setSelectedId}
                onSelectSuggestion={(id) => setSuggestionPick(id)}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-2 pb-1 text-xs text-muted-foreground">
                <span>Toque em alguém para ver horários e chamar pra um rolê.</span>
                {(data?.suggestions.length ?? 0) > 0 && (
                  <button type="button" className="font-semibold text-primary" onClick={() => setShowSuggestions((v) => !v)}>
                    {showSuggestions ? "Esconder sugestões" : "Mostrar sugestões"}
                  </button>
                )}
              </div>
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legenda">
              <li className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-primary" /> conectados a você</li>
              <li className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-ink/30" /> se conhecem</li>
              <li className="flex items-center gap-1.5"><span className="h-3 w-5 rounded-full border-2 border-dashed border-muted-foreground" /> ainda não conhecem ninguém da tribo</li>
            </ul>
          </>
        )}
      </section>

      {/* o que a rede revela */}
      {members.length > 1 && (
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl bg-card p-5 shadow-card">
            <h3 className="font-display text-lg font-bold">Quem se conhece</h3>
            {(data?.edges.length ?? 0) === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">Ninguém da sua tribo se conhece entre si ainda. Você é o elo.</p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-sm">
                {data!.edges.slice(0, 6).map(([a, b]) => (
                  <li key={`${a}-${b}`}><strong>{nameOf(a)}</strong> <span className="text-muted-foreground">↔</span> <strong>{nameOf(b)}</strong></li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-3xl bg-card p-5 shadow-card">
            <h3 className="font-display text-lg font-bold">Pra apresentar</h3>
            {isolated.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">Todo mundo da sua tribo já conhece mais alguém. Boa rede!</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {isolated.slice(0, 4).map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 text-sm">
                    <span><strong>{firstName(m.full_name)}</strong> <span className="text-muted-foreground">não conhece mais ninguém da tribo</span></span>
                    <Button size="sm" variant="soft" onClick={() => setInviteSheet({ ids: [m.id, ...members.filter((o) => o.id !== m.id).slice(0, 1).map((o) => o.id)], slot: null })}>
                      Juntar num rolê
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* sugestões: quem seus amigos conhecem */}
      {(data?.suggestions.length ?? 0) > 0 && (
        <section>
          <h2 className="font-display text-xl font-extrabold">Quem seus amigos conhecem</h2>
          <p className="text-sm text-muted-foreground">Pessoas ligadas à sua tribo que ainda não estão nela.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {data!.suggestions.map((s) => (
              <div key={s.id} id={`sug-${s.id}`} className={cn("rounded-3xl bg-card p-4 shadow-card", suggestionPick === s.id && "ring-2 ring-primary/40")}>
                <div className="flex items-center gap-3">
                  <Avatar name={s.full_name} url={s.avatar_url ? avatars[s.avatar_url] : undefined} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{s.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">Conhece {s.via.map(nameOf).join(", ")}</p>
                  </div>
                  <Button size="sm" variant="soft" onClick={() => setSuggestionPick(suggestionPick === s.id ? null : s.id)}><UserPlus /> Convidar</Button>
                </div>
                {suggestionPick === s.id && (
                  <div className="mt-3">
                    <p className="mb-2 text-xs font-semibold">Como você conhece {firstName(s.full_name)}?</p>
                    <CategoryChips disabled={busy} onPick={(key) => act(async () => { await rpc("send_tribe_invite", { _target: s.id, _category: key }); setSuggestionPick(null); }, "Convite enviado!")} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <SearchCard />

      {/* convites pendentes enviados + rolês enviados */}
      {((data?.pending_sent.length ?? 0) > 0 || (invites.data?.sent.length ?? 0) > 0) && (
        <section>
          <h2 className="font-display text-xl font-extrabold">Enviados por você</h2>
          <div className="mt-3 space-y-2">
            {data?.pending_sent.map((p) => (
              <div key={p.connection_id} className="flex items-center gap-3 rounded-3xl bg-card p-3 shadow-card">
                <Avatar name={p.full_name} url={p.avatar_url ? avatars[p.avatar_url] : undefined} size={40} />
                <p className="min-w-0 flex-1 truncate text-sm"><strong>{p.full_name}</strong> <span className="text-muted-foreground">· convite de tribo pendente</span></p>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => rpc("remove_tribe_connection", { _id: p.connection_id }), "Convite cancelado")}>Cancelar</Button>
              </div>
            ))}
            {invites.data?.sent.slice(0, 6).map((i) => (
              <div key={i.id} className="flex items-center gap-3 rounded-3xl bg-card p-3 shadow-card">
                <Avatar name={i.other_name} url={i.other_avatar ? avatars[i.other_avatar] : undefined} size={40} />
                <p className="min-w-0 flex-1 text-sm">
                  <strong>{firstName(i.other_name)}</strong> <span className="text-muted-foreground">· {i.place_name} · {when(i.starts_at)}</span>
                </p>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", i.status === "accepted" ? "bg-success/15 text-success" : i.status === "declined" ? "bg-destructive/10 text-destructive" : "bg-secondary text-muted-foreground")}>
                  {STATUS_LABEL[i.status]}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <PrivacyCard />

      <MemberSheet
        member={selected}
        avatars={avatars}
        onClose={() => setSelectedId(null)}
        onInvite={(member, slot) => {
          setSelectedId(null);
          setInviteSheet({ ids: [member.id], slot: slot ? { starts: slot.starts, ends: slot.ends } : null });
        }}
      />

      <RoleInviteSheet
        open={inviteSheet !== null}
        onOpenChange={(open) => !open && setInviteSheet(null)}
        members={members}
        avatars={avatars}
        defaultMemberIds={inviteSheet?.ids ?? []}
        slot={inviteSheet?.slot ?? null}
      />
    </div>
  );
}
