import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, MapPin, Plus, Search, Send, Star, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ErrorBlock, LoadingBlock } from "@/components/rulis/common";
import { GroupAvatars } from "@/components/rulis/GroupAvatars";
import { useFavorites } from "@/lib/favorites";
import { conversationName, messagesQuery, threadsQuery, type SharePlace } from "@/lib/chat";
import { getPlacePhotoUrl } from "@/lib/google-places.functions";
import { searchPlacesText } from "@/lib/place-search.functions";
import { useOrigin } from "@/hooks/use-origin";
import { firstName, initials, rpc, tribeQuery, useAvatarMap } from "@/lib/tribe";
import { useProfileId } from "@/hooks/use-profile-id";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/mensagens/$id")({
  head: () => ({ meta: [{ title: "Conversa — RULIS" }] }),
  component: Conversa,
});

/** Mensagem só com emoji (um ou alguns, sem texto): aparece sem balão, só o emoji. */
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Emoji_Component}|\uFE0F|\u200D|\s){1,12}$/u;
function isEmojiOnly(text: string | null): boolean {
  if (!text) return false;
  const t = text.trim();
  return t.length > 0 && EMOJI_ONLY.test(t) && /\p{Extended_Pictographic}/u.test(t);
}

/** Tela da conversa: ocupa tudo (sem logo, perfil nem barra de menus). */
function FullScreenChat({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(<div className="fixed inset-0 z-50 overflow-hidden bg-background bg-canvas lg:left-64">{children}</div>, document.body);
}

function SharedPlaceCard({ place }: { place: SharePlace }) {
  const photo = useQuery({
    queryKey: ["place-photo", place.photoName],
    queryFn: () => getPlacePhotoUrl({ data: { photoName: place.photoName!, maxWidth: 400 } }),
    enabled: !!place.photoName,
    staleTime: 30 * 60_000,
    retry: false,
  });
  return (
    <Link to={"/lugar/$id" as never} params={{ id: place.id } as never} preload="intent" className="block w-64 overflow-hidden rounded-2xl bg-card text-foreground shadow-card">
      {photo.data?.url && <img src={photo.data.url} alt="" className="h-28 w-full object-cover" referrerPolicy="no-referrer" />}
      <div className="p-3">
        <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-primary">
          <MapPin className="size-3" /> Lugar
        </p>
        <p className="truncate font-semibold">{place.name}</p>
        {place.address && <p className="truncate text-xs text-muted-foreground">{place.address}</p>}
      </div>
    </Link>
  );
}

function Conversa() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const meId = useProfileId();
  const { origin } = useOrigin();
  const threads = useQuery(threadsQuery);
  const msgs = useQuery(messagesQuery(id));
  const tribe = useQuery(tribeQuery);
  const favorites = useFavorites();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [placeQuery, setPlaceQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState<string[]>([]);
  const bottom = useRef<HTMLDivElement>(null);

  const thread = threads.data?.find((t) => t.id === id);
  const title = thread ? conversationName(thread, meId) : "Conversa";
  const other = thread?.members.find((m) => m.id !== meId) ?? null;
  const othersInThread = (thread?.members ?? []).filter((m) => m.id !== meId);
  const memberIds = new Set((thread?.members ?? []).map((m) => m.id));
  const candidates = (tribe.data?.members ?? []).filter((m) => !memberIds.has(m.id));
  const avatars = useAvatarMap([...(thread?.members ?? []).map((m) => m.avatar_url), ...candidates.map((m) => m.avatar_url)]);
  const nameOf = new Map((thread?.members ?? []).map((m) => [m.id, firstName(m.full_name)]));
  const otherAvatar = !thread?.is_group && other?.avatar_url ? avatars[other.avatar_url] : undefined;

  // Busca livre de locais, com um pequeno atraso para não buscar a cada tecla.
  const [debouncedPlace, setDebouncedPlace] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedPlace(placeQuery.trim()), 400);
    return () => window.clearTimeout(t);
  }, [placeQuery]);
  const placeResults = useQuery({
    queryKey: ["chat", "place-search", debouncedPlace, origin.lat.toFixed(2), origin.lng.toFixed(2)],
    enabled: shareOpen && debouncedPlace.length >= 2,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: () => searchPlacesText({ data: { query: debouncedPlace, lat: origin.lat, lng: origin.lng } }),
  });

  // Marca como lida ao abrir e sempre que chegam mensagens novas.
  useEffect(() => {
    rpc("conv_mark_read", { _conv: id })
      .then(() => qc.invalidateQueries({ queryKey: ["chat"] }))
      .catch(() => undefined);
  }, [id, msgs.data?.length, qc]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs.data?.length]);

  async function send(body: string | null, place?: SharePlace) {
    if (!body && !place) return;
    setSending(true);
    try {
      await rpc("conv_send", { _conv: id, _body: body, _share_kind: place ? "place" : null, _share_payload: place ?? null });
      setText("");
      setShareOpen(false);
      setPlaceQuery("");
      await qc.invalidateQueries({ queryKey: ["chat"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar.");
    } finally {
      setSending(false);
    }
  }

  async function addMembers() {
    if (adding.length === 0) return;
    setSending(true);
    try {
      await rpc("conv_add_members", { _conv: id, _members: adding });
      setAdding([]);
      setAddOpen(false);
      await qc.invalidateQueries({ queryKey: ["chat"] });
      toast.success("Pessoas adicionadas ao grupo");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível adicionar.");
    } finally {
      setSending(false);
    }
  }

  const results = placeResults.data?.places ?? [];
  const list = msgs.data ?? [];

  // Barra do topo: as mensagens somem exatamente na borda inferior dela.
  const topBar = (
    <div className="absolute inset-x-0 top-0 z-20 px-4 pb-2 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)]">
      <div className="flex items-center gap-3 rounded-3xl bg-card p-3 shadow-card">
        <Link to="/mensagens" aria-label="Voltar" preload="intent" className="grid size-9 shrink-0 place-items-center rounded-full bg-background">
          <ArrowLeft className="size-4" />
        </Link>
        {thread?.is_group ? (
          <GroupAvatars people={othersInThread} avatars={avatars} size={40} />
        ) : (
          <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft text-xs font-bold text-primary">
            {otherAvatar ? <img src={otherAvatar} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(other?.full_name)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {thread?.is_group ? `${thread.members.length} pessoas` : other?.username ? `@${other.username}` : ""}
          </p>
        </div>
        <button type="button" onClick={() => setAddOpen(true)} aria-label="Convidar mais pessoas" className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
          <UserPlus className="size-4" />
        </button>
      </div>
    </div>
  );

  // Caixa de texto: as mensagens somem exatamente na borda superior dela.
  const composer = (
    <form
      className="absolute inset-x-0 bottom-0 z-20 bg-transparent px-4 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        void send(text.trim() || null);
      }}
    >
      <div className="mx-auto flex w-full max-w-[30rem] items-center gap-2 rounded-full border bg-card p-1.5 shadow-float">
        <button type="button" aria-label="Compartilhar um lugar" onClick={() => setShareOpen(true)} className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
          <Plus className="size-5" />
        </button>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva uma mensagem" aria-label="Mensagem" className="border-0 shadow-none focus-visible:ring-0" maxLength={2000} />
        <button type="submit" disabled={sending || !text.trim()} aria-label="Enviar" className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-ink-foreground disabled:opacity-40">
          <Send className="size-4" />
        </button>
      </div>
    </form>
  );

  const sheets = (
    <>
      {/* Compartilhar um lugar: busca livre (restaurantes, trilhas, bares…) e favoritos */}
      <Sheet open={shareOpen} onOpenChange={setShareOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-[2rem]">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">Compartilhar um lugar</SheetTitle>
          </SheetHeader>
          <div className="space-y-4 px-4 pb-8">
            <div className="flex h-12 items-center gap-2 rounded-full border bg-background px-4">
              <Search className="size-5 shrink-0 text-muted-foreground" />
              <input
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                placeholder="Pesquise restaurante, trilha, bar, praia…"
                aria-label="Pesquisar lugar"
                className="w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
            </div>

            {debouncedPlace.length >= 2 ? (
              <div className="space-y-2">
                {placeResults.isFetching && <p className="text-sm text-muted-foreground">Procurando lugares…</p>}
                {placeResults.error && <p className="text-sm text-destructive">Não deu para buscar agora. Tente de novo.</p>}
                {!placeResults.isFetching && results.length === 0 && !placeResults.error && <p className="text-sm text-muted-foreground">Nenhum lugar encontrado para essa busca.</p>}
                {results.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={sending}
                    onClick={() => send(null, { id: p.id, name: p.name, address: p.address, photoName: p.photoName, mapsUrl: p.mapsUrl })}
                    className="flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{[p.type, p.address].filter(Boolean).join(" · ")}</span>
                    </span>
                    {p.rating != null && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold">
                        <Star className="size-3.5 fill-warning text-warning" />
                        {p.rating.toFixed(1)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Seus favoritos</p>
                {favorites.favorites.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Pesquise acima para encontrar um lugar.</p>
                ) : (
                  favorites.favorites.map((f) => (
                    <button
                      key={f.place_id}
                      type="button"
                      disabled={sending}
                      onClick={() => send(null, { id: f.place_id, name: f.name, address: f.address, photoName: f.photo_name, mapsUrl: f.maps_url })}
                      className="flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{f.name}</span>
                        {f.address && <span className="block truncate text-xs text-muted-foreground">{f.address}</span>}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Convidar mais membros da tribo para a conversa */}
      <Sheet open={addOpen} onOpenChange={(o) => { setAddOpen(o); if (!o) setAdding([]); }}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-[2rem]">
          <SheetHeader className="px-4 pb-3 pt-2 text-center">
            <SheetTitle className="text-center font-display text-2xl">Convidar para a conversa</SheetTitle>
            {candidates.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Todo mundo da sua tribo já está nesta conversa.</p>}
          </SheetHeader>
          <div className="space-y-2 px-4 pb-8">
            {candidates.map((m) => {
              const on = adding.includes(m.id);
              const url = m.avatar_url ? avatars[m.avatar_url] : undefined;
              return (
                <button key={m.id} type="button" aria-pressed={on} onClick={() => setAdding((cur) => (cur.includes(m.id) ? cur.filter((x) => x !== m.id) : [...cur, m.id]))} className={cn("flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left", on && "border-primary bg-primary-soft")}>
                  <span className="grid size-10 place-items-center overflow-hidden rounded-full bg-primary-soft text-xs font-bold text-primary">
                    {url ? <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(m.full_name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{m.full_name}</span>
                  {on && <Check className="size-4 text-primary" />}
                </button>
              );
            })}
            {candidates.length > 0 && (
              <Button variant="hero" className="w-full" disabled={sending || adding.length === 0} onClick={addMembers}>
                {adding.length === 0 ? "Escolha quem convidar" : `Adicionar ${adding.length} ${adding.length === 1 ? "pessoa" : "pessoas"}`}
              </Button>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );

  if (msgs.isLoading) {
    return (
      <FullScreenChat>
        {topBar}
        <div className="absolute inset-0 grid place-items-center pt-24">
          <LoadingBlock />
        </div>
      </FullScreenChat>
    );
  }
  if (msgs.error) {
    return (
      <FullScreenChat>
        {topBar}
        <div className="absolute inset-x-4 top-28">
          <ErrorBlock error={msgs.error} onRetry={() => msgs.refetch()} />
        </div>
      </FullScreenChat>
    );
  }

  return (
    <FullScreenChat>
      {/*
        Área das mensagens: começa exatamente na borda de baixo da barra do topo e termina na borda de cima
        da caixa de texto. Por isso o texto some atrás do card do topo e atrás da caixa, como no Instagram.
      */}
      <div className="absolute inset-x-0 overflow-y-auto px-4 top-[calc(env(safe-area-inset-top,0px)+5.5rem)] bottom-[calc(env(safe-area-inset-bottom,0px)+5.25rem)]">
        {list.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Comece a conversa. Diga oi ou compartilhe um lugar.</p>}
        <div className="flex flex-col pb-2">
          {list.map((m, i) => {
            const prev = i > 0 ? list[i - 1]! : null;
            const mine = m.sender_id === meId;
            const isShare = m.share_kind === "place" && !!m.share_payload;
            const prevIsShare = !!prev && prev.share_kind === "place" && !!prev.share_payload;
            const sameAsPrev = !!prev && prev.sender_id === m.sender_id;
            // Entre texto e lugar compartilhado o espaço é maior; entre mensagens de texto do mesmo autor, o menor.
            const gap = i === 0 ? "" : isShare || prevIsShare ? "mt-4" : sameAsPrev ? "mt-1" : "mt-4";
            const emojiOnly = !isShare && isEmojiOnly(m.body);
            return (
              <div key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start", gap)}>
                {!mine && thread?.is_group && !sameAsPrev && <span className="mb-1 px-2 text-[11px] font-semibold text-muted-foreground">{nameOf.get(m.sender_id) ?? "Membro"}</span>}
                {isShare && m.share_payload ? (
                  <SharedPlaceCard place={m.share_payload} />
                ) : emojiOnly ? (
                  <p className="px-1 text-4xl leading-tight">{m.body}</p>
                ) : (
                  <p className={cn("max-w-[78%] whitespace-pre-wrap break-words rounded-3xl px-4 py-2 text-sm", mine ? "rounded-br-md bg-ink text-ink-foreground" : "rounded-bl-md bg-card shadow-card")}>{m.body}</p>
                )}
              </div>
            );
          })}
        </div>
        <div ref={bottom} />
      </div>

      {topBar}
      {composer}
      {sheets}
    </FullScreenChat>
  );
}
