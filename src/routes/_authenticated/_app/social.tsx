import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, Loader2, Lock, Search, Send, Sparkles, Trash2, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Chip, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/rulis/common";
import { TribeGraph } from "@/components/rulis/TribeGraph";
import { RoleInviteSheet } from "@/components/rulis/RoleInviteSheet";
import { profileQuery, qk } from "@/lib/queries";
import {
  TRIBE_CATEGORIES,
  categoryInfo,
  firstName,
  formatWhen,
  initials,
  roleInvitesQuery,
  rpc,
  slotLabel,
  slotsQuery,
  tribeQuery,
  updateMyProfile,
  useAvatarMap,
  type FreeSlot,
  type RoleInvite,
  type SearchResult,
  type TribeCategory,
  type TribeMember,
  type TribeSuggestion,
} from "@/lib/tribe";
import { cn } from "@/lib/utils";
import socialImage from "@/assets/cat-social.jpg";

export const Route = createFileRoute("/_authenticated/_app/social")({
  head: () => ({
    meta: [
      { title: "Minha tribo — RULIS" },
      { name: "description", content: "Conecte-se com amigos, veja quando vocês estão livres e chame a tribo para um rolê." },
      { property: "og:title", content: "Minha tribo — RULIS" },
      { property: "og:description", content: "Conecte-se com amigos, veja quando vocês estão livres e chame a tribo para um rolê." },
    ],
  }),
  component: Social,
});

/* ------------------------------------------------------------------ */
/* Peças pequenas                                                      */
/* ------------------------------------------------------------------ */

function Face({ name, path, avatars, size = 44, color }: { name: string | null; path: string | null; avatars: Record<string, string>; size?: number; color?: string }) {
  const url = path ? avatars[path] : undefined;
  return (
    <span
      className="inline-grid shrink-0 place-items-center overflow-hidden rounded-full border-2 bg-card text-xs font-bold"
      style={{ width: size, height: size, borderColor: color ?? "var(--border)", color: color ?? "currentColor" }}
    >
      {url ? <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(name)}
    </span>
  );
}

function CategoryPicker({ value, onChange }: { value: TribeCategory; onChange: (value: TribeCategory) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {TRIBE_CATEGORIES.map((c) => (
        <Chip key={c.key} active={value === c.key} onClick={() => onChange(c.key)} className="px-3 py-1.5 text-xs">
          {c.emoji} {c.label}
        </Chip>
      ))}
    </div>
  );
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-[2rem] bg-card p-5 shadow-card", className)}>{children}</div>;
}

const STATUS_LABEL: Record<RoleInvite["status"], string> = {
  pending: "Aguardando",
  accepted: "Combinado ✓",
  maybe: "Talvez",
  declined: "Não rola",
};

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

function Social() {
  const qc = useQueryClient();
  const profile = useQuery(profileQuery);
  const overview = useQuery(tribeQuery);
  const invites = useQuery(roleInvitesQuery);

  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [inviting, setInviting] = useState<string | null>(null);
  const [inviteCategory, setInviteCategory] = useState<TribeCategory>("amigo");
  const [acceptCategory, setAcceptCategory] = useState<Record<string, TribeCategory>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<TribeCategory | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedSuggestion, setSelectedSuggestion] = useState<TribeSuggestion | null>(null);
  const [inviteCtx, setInviteCtx] = useState<{ memberIds: string[]; slot: FreeSlot | null } | null>(null);
  const [usernameDraft, setUsernameDraft] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(q.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [q]);

  const me = (profile.data ?? {}) as Record<string, unknown>;
  const meId = typeof me["id"] === "string" ? (me["id"] as string) : null;
  const meName = typeof me["full_name"] === "string" ? (me["full_name"] as string) : null;
  const meAvatar = typeof me["avatar_url"] === "string" ? (me["avatar_url"] as string) : null;
  const meUsername = typeof me["username"] === "string" ? (me["username"] as string) : "";
  const flag = (key: string, fallback = false) => (typeof me[key] === "boolean" ? (me[key] as boolean) : fallback);

  useEffect(() => setUsernameDraft(meUsername), [meUsername]);

  const search = useQuery({
    queryKey: ["tribe", "search", debounced],
    enabled: debounced.replace(/^@/, "").length >= 2,
    staleTime: 15_000,
    queryFn: () => rpc<SearchResult[]>("search_tribe_users", { _q: debounced }),
  });

  const data = overview.data;
  const members = useMemo(() => data?.members ?? [], [data]);
  const edges = useMemo(() => data?.edges ?? [], [data]);
  const suggestions = useMemo(() => data?.suggestions ?? [], [data]);

  const avatars = useAvatarMap([
    meAvatar,
    ...members.map((m) => m.avatar_url),
    ...(data?.pending_received ?? []).map((p) => p.avatar_url),
    ...(data?.pending_sent ?? []).map((p) => p.avatar_url),
    ...suggestions.map((s) => s.avatar_url),
    ...(search.data ?? []).map((r) => r.avatar_url),
    ...(invites.data?.received ?? []).map((i) => i.other_avatar),
    ...(invites.data?.sent ?? []).map((i) => i.other_avatar),
  ]);

  const refresh = async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ["tribe"] }), qc.invalidateQueries({ queryKey: qk.profile })]);
  };

  async function act(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Algo deu errado.");
    } finally {
      setBusy(null);
    }
  }

  const sendInvite = (target: string, category: TribeCategory) =>
    act(`invite-${target}`, async () => {
      await rpc("send_tribe_invite", { _target: target, _category: category });
      setInviting(null);
      setSelectedSuggestion(null);
      setInviteCategory("amigo");
    }, "Convite enviado! Agora é esperar o aceite.");

  const setFlag = (key: string, value: boolean) => meId && act(`flag-${key}`, () => updateMyProfile(meId, { [key]: value }));

  const connected = useMemo(() => new Set(edges.flat()), [edges]);
  const isolated = useMemo(() => (members.length > 1 ? members.filter((m) => !connected.has(m.id)) : []), [members, connected]);
  const nameOf = (id: string) => members.find((m) => m.id === id)?.full_name ?? "Alguém";
  const counts = useMemo(() => {
    const map = new Map<TribeCategory, number>();
    for (const m of members) map.set(m.category, (map.get(m.category) ?? 0) + 1);
    return map;
  }, [members]);
  const selectedMember = members.find((m) => m.id === selectedId) ?? null;

  if (profile.isLoading || overview.isLoading) return <LoadingBlock label="Chamando a tribo…" />;
  if (overview.error) return <ErrorBlock error={overview.error} onRetry={() => overview.refetch()} />;

  const pendingReceived = data?.pending_received ?? [];
  const pendingSent = data?.pending_sent ?? [];
  const receivedInvites = invites.data?.received ?? [];
  const sentInvites = invites.data?.sent ?? [];
  const awaiting = receivedInvites.filter((i) => i.status === "pending" || i.status === "maybe");

  return (
    <div className="space-y-8 pb-6">
      <PageHeader eyebrow="RULIS Social" title="Minha tribo." />

      <div className="relative overflow-hidden rounded-[2rem] shadow-float">
        <img src={socialImage} alt="Grupo de amigos rindo ao redor de uma mesa com jogos ao ar livre" className="aspect-[16/9] w-full object-cover md:aspect-[21/8]" />
        <div className="absolute inset-0 bg-scrim" />
        <p className="absolute bottom-5 left-5 right-5 font-display text-2xl font-extrabold text-ink-foreground md:text-3xl">
          Quem da sua tribo está livre com você?
        </p>
      </div>

      {!flag("is_public") && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-primary-soft p-4">
          <p className="text-sm font-medium text-primary">Seu perfil está oculto: seus amigos não te encontram na busca. Quer aparecer?</p>
          <Button size="sm" variant="hero" disabled={busy === "flag-is_public"} onClick={() => void setFlag("is_public", true)}>
            Deixar me encontrarem
          </Button>
        </div>
      )}

      {/* Busca */}
      <Card>
        <h2 className="flex items-center gap-2 text-lg font-extrabold"><Search className="size-5 text-primary" /> Achar alguém pra tribo</h2>
        <p className="text-sm text-muted-foreground">Procure pelo nome ou pelo @usuário.</p>
        <Input className="mt-3" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Ex.: Ana ou @anasilva" aria-label="Buscar pessoas" />
        <div className="mt-3 space-y-2">
          {debounced.replace(/^@/, "").length >= 2 && search.isFetching && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Procurando…</p>}
          {search.error && <p className="text-sm text-destructive">Não deu pra buscar agora. Tente de novo.</p>}
          {!search.isFetching && debounced.replace(/^@/, "").length >= 2 && (search.data ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">Ninguém encontrado. A pessoa precisa ter o perfil visível na busca nas configurações da tribo.</p>
          )}
          {(search.data ?? []).map((r) => (
            <div key={r.id} className="rounded-2xl border p-3">
              <div className="flex items-center gap-3">
                <Face name={r.full_name} path={r.avatar_url} avatars={avatars} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.full_name}</p>
                  <p className="truncate text-xs text-muted-foreground">@{r.username}{r.city ? ` · ${r.city}` : ""}</p>
                </div>
                {r.relation === "none" && (
                  <Button size="sm" variant="soft" onClick={() => setInviting(inviting === r.id ? null : r.id)}>
                    <UserPlus /> Convidar
                  </Button>
                )}
                {r.relation === "member" && <span className="text-xs font-semibold text-success">Na sua tribo ✓</span>}
                {r.relation === "pending_sent" && <span className="text-xs font-semibold text-muted-foreground">Convite enviado</span>}
                {r.relation === "pending_received" && <span className="text-xs font-semibold text-primary">Te convidou: veja abaixo</span>}
              </div>
              {inviting === r.id && (
                <div className="mt-3 space-y-3">
                  <p className="text-xs font-semibold text-muted-foreground">Quem é {firstName(r.full_name)} pra você?</p>
                  <CategoryPicker value={inviteCategory} onChange={setInviteCategory} />
                  <Button size="sm" variant="hero" disabled={busy === `invite-${r.id}`} onClick={() => void sendInvite(r.id, inviteCategory)}>
                    {busy === `invite-${r.id}` ? <Loader2 className="animate-spin" /> : <Send />} Enviar convite
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Convites recebidos */}
      {pendingReceived.length > 0 && (
        <Card>
          <h2 className="text-lg font-extrabold">Querem entrar na sua tribo 🎉</h2>
          <div className="mt-3 space-y-3">
            {pendingReceived.map((p) => {
              const category = acceptCategory[p.connection_id] ?? "amigo";
              return (
                <div key={p.connection_id} className="rounded-2xl border p-3">
                  <div className="flex items-center gap-3">
                    <Face name={p.full_name} path={p.avatar_url} avatars={avatars} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.full_name}</p>
                      <p className="truncate text-xs text-muted-foreground">@{p.username}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs font-semibold text-muted-foreground">Quem é {firstName(p.full_name)} pra você?</p>
                  <div className="mt-2"><CategoryPicker value={category} onChange={(value) => setAcceptCategory({ ...acceptCategory, [p.connection_id]: value })} /></div>
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" variant="hero" disabled={busy === `acc-${p.connection_id}`} onClick={() => void act(`acc-${p.connection_id}`, () => rpc("respond_tribe_invite", { _id: p.connection_id, _accept: true, _category: category }), "Bem-vindo(a) à tribo!")}>
                      <Check /> Aceitar
                    </Button>
                    <Button size="sm" variant="ghost" disabled={busy === `acc-${p.connection_id}`} onClick={() => void act(`acc-${p.connection_id}`, () => rpc("respond_tribe_invite", { _id: p.connection_id, _accept: false }))}>
                      Agora não
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Convites de rolê recebidos */}
      {awaiting.length > 0 && (
        <Card>
          <h2 className="text-lg font-extrabold">Te chamaram pra um rolê 👀</h2>
          <div className="mt-3 space-y-3">
            {awaiting.map((inv) => (
              <div key={inv.id} className="rounded-2xl border p-3">
                <div className="flex items-start gap-3">
                  <Face name={inv.other_name} path={inv.other_avatar} avatars={avatars} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm"><span className="font-semibold">{firstName(inv.other_name)}</span> te chamou para</p>
                    <p className="truncate font-display text-lg font-bold">{inv.place_name}</p>
                    {inv.place_address && <p className="truncate text-xs text-muted-foreground">{inv.place_address}</p>}
                    {inv.starts_at && <p className="mt-1 flex items-center gap-1.5 text-sm font-medium"><CalendarClock className="size-4 text-primary" /> {formatWhen(inv.starts_at)}</p>}
                    {inv.message && <p className="mt-2 rounded-xl bg-secondary px-3 py-2 text-sm">“{inv.message}”</p>}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="hero" disabled={busy === `ri-${inv.id}`} onClick={() => void act(`ri-${inv.id}`, () => rpc("respond_role_invite", { _id: inv.id, _status: "accepted" }), inv.starts_at ? "Combinado! Já entrou na sua agenda." : "Combinado!")}>
                    Bora! 🙌
                  </Button>
                  {inv.status === "pending" && (
                    <Button size="sm" variant="soft" disabled={busy === `ri-${inv.id}`} onClick={() => void act(`ri-${inv.id}`, () => rpc("respond_role_invite", { _id: inv.id, _status: "maybe" }))}>
                      Talvez
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" disabled={busy === `ri-${inv.id}`} onClick={() => void act(`ri-${inv.id}`, () => rpc("respond_role_invite", { _id: inv.id, _status: "declined" }))}>
                    Não rola
                  </Button>
                  {inv.maps_url && (
                    <Button asChild size="sm" variant="ghost"><a href={inv.maps_url} target="_blank" rel="noreferrer">Ver no mapa</a></Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* A rede */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><Users className="size-5 text-primary" /> Sua tribo ({members.length})</h2>
          {suggestions.length > 0 && (
            <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              Quem meus amigos conhecem
              <Switch checked={showSuggestions} onCheckedChange={setShowSuggestions} aria-label="Mostrar quem seus amigos conhecem" />
            </label>
          )}
        </div>

        {members.length === 0 ? (
          <div className="mt-4">
            <EmptyState icon={<Users className="size-5" />} title="Sua tribo ainda está vazia">
              Procure um amigo pelo nome ou @ ali em cima e mande o convite. Quando ele aceitar, vocês aparecem conectados aqui.
            </EmptyState>
          </div>
        ) : (
          <>
            <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-none">
              <Chip active={activeCategory === null} onClick={() => setActiveCategory(null)} className="px-3 py-1.5 text-xs">Todos</Chip>
              {TRIBE_CATEGORIES.filter((c) => counts.has(c.key)).map((c) => (
                <Chip key={c.key} active={activeCategory === c.key} onClick={() => setActiveCategory(activeCategory === c.key ? null : c.key)} className="shrink-0 px-3 py-1.5 text-xs">
                  {c.emoji} {c.short} · {counts.get(c.key)}
                </Chip>
              ))}
            </div>
            <div className="mt-2">
              <TribeGraph
                meName={meName}
                meAvatar={meAvatar}
                members={members}
                edges={edges}
                suggestions={suggestions}
                showSuggestions={showSuggestions}
                avatars={avatars}
                selectedId={selectedId}
                activeCategory={activeCategory}
                onSelect={setSelectedId}
                onSelectSuggestion={(id) => setSelectedSuggestion(suggestions.find((s) => s.id === id) ?? null)}
              />
            </div>
            <p className="mt-1 text-center text-xs text-muted-foreground">
              Toque numa pessoa para ver os horários livres e chamar pra um rolê. Linhas finas ligam quem também se conhece; anel pulsando é quem ainda não conhece ninguém da tribo.
            </p>
          </>
        )}
      </Card>

      {/* Conexões em comum */}
      {members.length > 1 && (
        <Card>
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><Sparkles className="size-5 text-primary" /> No seu círculo</h2>
          <div className="mt-3 space-y-5">
            {edges.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold">Quem já se conhece</p>
                <div className="flex flex-wrap gap-2">
                  {edges.slice(0, 8).map(([a, b]) => (
                    <span key={`${a}-${b}`} className="rounded-full bg-secondary px-3 py-1.5 text-xs font-medium">{firstName(nameOf(a))} 🤝 {firstName(nameOf(b))}</span>
                  ))}
                </div>
              </div>
            )}
            {isolated.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold">Ainda não conhecem ninguém da tribo</p>
                <div className="space-y-2">
                  {isolated.slice(0, 5).map((m) => (
                    <div key={m.id} className="flex items-center gap-3 rounded-2xl border border-dashed p-3">
                      <Face name={m.full_name} path={m.avatar_url} avatars={avatars} size={38} color={categoryInfo(m.category).color} />
                      <p className="min-w-0 flex-1 text-sm"><span className="font-semibold">{firstName(m.full_name)}</span> ainda não conhece ninguém da sua tribo. Que tal um rolê em grupo?</p>
                      <Button size="sm" variant="soft" onClick={() => setInviteCtx({ memberIds: [m.id], slot: null })}>Chamar</Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {suggestions.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold">Quem seus amigos conhecem</p>
                <div className="space-y-2">
                  {suggestions.slice(0, 6).map((s) => (
                    <div key={s.id} className="flex items-center gap-3 rounded-2xl border p-3">
                      <Face name={s.full_name} path={s.avatar_url} avatars={avatars} size={38} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{s.full_name}</p>
                        <p className="truncate text-xs text-muted-foreground">{s.via.length} em comum: {s.via.map((id) => firstName(nameOf(id))).join(", ")}</p>
                      </div>
                      <Button size="sm" variant="soft" onClick={() => setSelectedSuggestion(s)}><UserPlus /> Convidar</Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {edges.length === 0 && isolated.length === 0 && suggestions.length === 0 && <p className="text-sm text-muted-foreground">Quando seus amigos se conectarem entre si, as ligações aparecem aqui.</p>}
          </div>
        </Card>
      )}

      {/* Convites enviados */}
      {(pendingSent.length > 0 || sentInvites.length > 0) && (
        <Card>
          <h2 className="text-lg font-extrabold">Enviados por você</h2>
          <div className="mt-3 space-y-2">
            {pendingSent.map((p) => (
              <div key={p.connection_id} className="flex items-center gap-3 rounded-2xl border p-3">
                <Face name={p.full_name} path={p.avatar_url} avatars={avatars} size={36} />
                <p className="min-w-0 flex-1 truncate text-sm">Convite para a tribo · <span className="font-semibold">{p.full_name}</span></p>
                <Button size="sm" variant="ghost" disabled={busy === `cancel-${p.connection_id}`} onClick={() => void act(`cancel-${p.connection_id}`, () => rpc("remove_tribe_connection", { _id: p.connection_id }))}>Cancelar</Button>
              </div>
            ))}
            {sentInvites.slice(0, 6).map((inv) => (
              <div key={inv.id} className="flex items-center gap-3 rounded-2xl border p-3">
                <Face name={inv.other_name} path={inv.other_avatar} avatars={avatars} size={36} />
                <p className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold">{inv.place_name}</span> · {firstName(inv.other_name)}{inv.starts_at ? ` · ${formatWhen(inv.starts_at)}` : ""}</p>
                <span className="shrink-0 text-xs font-semibold text-muted-foreground">{STATUS_LABEL[inv.status]}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Privacidade da tribo */}
      <Card>
        <h2 className="flex items-center gap-2 text-lg font-extrabold"><Lock className="size-5 text-primary" /> Privacidade da tribo</h2>
        <p className="text-sm text-muted-foreground">Sem rastreamento de localização, nunca. Você decide o que a tribo vê.</p>
        <div className="mt-4 space-y-4">
          <div>
            <p className="text-sm font-semibold">Seu @usuário</p>
            <div className="mt-2 flex gap-2">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">@</span>
                <Input className="pl-7" value={usernameDraft} onChange={(event) => setUsernameDraft(event.target.value.toLowerCase())} maxLength={20} aria-label="Seu @usuário" />
              </div>
              <Button variant="soft" disabled={busy === "username" || usernameDraft === meUsername || usernameDraft.length < 3} onClick={() => void act("username", () => rpc("set_username", { _username: usernameDraft }), "@ atualizado")}>
                Salvar
              </Button>
            </div>
          </div>
          {([
            ["is_public", "Me encontrar na busca", "Outras pessoas acham você pelo nome ou @.", false],
            ["allow_invites", "Receber convites", "Convites para a tribo e para rolês.", true],
            ["share_availability", "Mostrar meus horários livres", "Só para quem está na sua tribo. Sem detalhes dos seus compromissos.", false],
            ["tribe_visible", "Mostrar com quem sou conectado", "Quem está na mesma tribo vê as ligações entre vocês.", true],
          ] as const).map(([key, label, description, fallback]) => (
            <div key={key} className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">{label}</p>
                <p className="text-xs text-muted-foreground">{description}</p>
              </div>
              <Switch checked={flag(key, fallback)} disabled={busy === `flag-${key}`} onCheckedChange={(value) => void setFlag(key, value)} aria-label={label} />
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">Mais opções em <Link to="/perfil" className="font-semibold text-primary">Perfil → Privacidade</Link>.</p>
      </Card>

      {/* Painel da pessoa */}
      <MemberSheet
        member={selectedMember}
        avatars={avatars}
        onClose={() => setSelectedId(null)}
        onInvite={(member, slot) => {
          setSelectedId(null);
          setInviteCtx({ memberIds: [member.id], slot });
        }}
        onChanged={refresh}
      />

      {/* Sugestão: convidar para a tribo */}
      <Sheet open={selectedSuggestion !== null} onOpenChange={(open) => !open && setSelectedSuggestion(null)}>
        <SheetContent side="bottom" className="rounded-t-[2rem]">
          {selectedSuggestion && (
            <>
              <SheetHeader><SheetTitle className="font-display text-2xl">{selectedSuggestion.full_name}</SheetTitle></SheetHeader>
              <div className="space-y-4 px-4 pb-8">
                <div className="flex items-center gap-3">
                  <Face name={selectedSuggestion.full_name} path={selectedSuggestion.avatar_url} avatars={avatars} size={56} />
                  <p className="text-sm text-muted-foreground">@{selectedSuggestion.username}{selectedSuggestion.city ? ` · ${selectedSuggestion.city}` : ""}<br />Amigos em comum: {selectedSuggestion.via.map((id) => firstName(nameOf(id))).join(", ")}</p>
                </div>
                <p className="text-sm font-semibold">Quem é essa pessoa pra você?</p>
                <CategoryPicker value={inviteCategory} onChange={setInviteCategory} />
                <Button variant="hero" className="w-full" disabled={busy === `invite-${selectedSuggestion.id}`} onClick={() => void sendInvite(selectedSuggestion.id, inviteCategory)}>
                  <Send /> Convidar pra tribo
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <RoleInviteSheet
        open={inviteCtx !== null}
        onOpenChange={(open) => !open && setInviteCtx(null)}
        members={members}
        avatars={avatars}
        initialMemberIds={inviteCtx?.memberIds}
        slot={inviteCtx?.slot ?? null}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Painel de uma pessoa da tribo: categoria, horários livres, convite  */
/* ------------------------------------------------------------------ */

function MemberSheet({
  member,
  avatars,
  onClose,
  onInvite,
  onChanged,
}: {
  member: TribeMember | null;
  avatars: Record<string, string>;
  onClose: () => void;
  onInvite: (member: TribeMember, slot: FreeSlot | null) => void;
  onChanged: () => Promise<void>;
}) {
  const id = member?.id ?? "";
  const enabled = member !== null && member.shares_availability;
  const common = useQuery({ ...slotsQuery(id, "common"), enabled });
  const free = useQuery({ ...slotsQuery(id, "free"), enabled });
  const [busy, setBusy] = useState(false);

  const commonSlots = common.data ?? [];
  const commonKeys = new Set(commonSlots.map((s) => s.starts));
  const otherSlots = (free.data ?? []).filter((s) => !commonKeys.has(s.starts)).slice(0, 6);

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    try {
      await fn();
      if (ok) toast.success(ok);
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Algo deu errado.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={member !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" className="max-h-[88dvh] overflow-y-auto rounded-t-[2rem]">
        {member && (
          <>
            <SheetHeader><SheetTitle className="font-display text-2xl">{member.full_name}</SheetTitle></SheetHeader>
            <div className="space-y-6 px-4 pb-8">
              <div className="flex items-center gap-3">
                <Face name={member.full_name} path={member.avatar_url} avatars={avatars} size={60} color={categoryInfo(member.category).color} />
                <p className="text-sm text-muted-foreground">@{member.username}{member.city ? ` · ${member.city}` : ""}</p>
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold">Quem é {firstName(member.full_name)} pra você</p>
                <CategoryPicker value={member.category} onChange={(value) => void run(() => rpc("set_tribe_category", { _id: member.connection_id, _category: value }))} />
              </div>

              <Button variant="hero" className="w-full" onClick={() => onInvite(member, null)}>
                <Send /> Chamar {firstName(member.full_name)} pra um rolê
              </Button>

              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><CalendarClock className="size-4 text-primary" /> Horários livres</p>
                {!member.shares_availability ? (
                  <p className="text-sm text-muted-foreground">{firstName(member.full_name)} não mostra os horários livres. Você ainda pode mandar um convite com o dia e a hora que preferir.</p>
                ) : common.isLoading || free.isLoading ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Olhando as agendas…</p>
                ) : commonSlots.length === 0 && otherSlots.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum horário livre nos próximos 7 dias.</p>
                ) : (
                  <div className="space-y-4">
                    {commonSlots.length > 0 && (
                      <div>
                        <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-primary">Vocês dois livres ✨</p>
                        <div className="space-y-2">
                          {commonSlots.slice(0, 6).map((slot) => <SlotRow key={slot.starts} slot={slot} highlight onPick={() => onInvite(member, slot)} />)}
                        </div>
                      </div>
                    )}
                    {otherSlots.length > 0 && (
                      <div>
                        <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Só {firstName(member.full_name)} livre</p>
                        <div className="space-y-2">
                          {otherSlots.map((slot) => <SlotRow key={slot.starts} slot={slot} onPick={() => onInvite(member, slot)} />)}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-destructive"
                onClick={() => {
                  if (window.confirm(`Tirar ${firstName(member.full_name)} da sua tribo?`)) {
                    void run(async () => {
                      await rpc("remove_tribe_connection", { _id: member.connection_id });
                      onClose();
                    }, "Removido da tribo");
                  }
                }}
              >
                <Trash2 className="size-4" /> Remover da tribo
              </button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function SlotRow({ slot, onPick, highlight }: { slot: FreeSlot; onPick: () => void; highlight?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5", highlight && "border-primary/40 bg-primary-soft")}>
      <span className="text-sm font-medium">{slotLabel(slot)}</span>
      <Button size="sm" variant={highlight ? "hero" : "soft"} onClick={onPick}>
        <X className="hidden" />Sugerir rolê
      </Button>
    </div>
  );
}
