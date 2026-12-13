import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, MapPin, Plus, Send, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ErrorBlock, LoadingBlock } from "@/components/rulis/common";
import { useFavorites } from "@/lib/favorites";
import { conversationName, messagesQuery, threadsQuery, type SharePlace } from "@/lib/chat";
import { getPlacePhotoUrl } from "@/lib/google-places.functions";
import { firstName, initials, rpc, tribeQuery, useAvatarMap } from "@/lib/tribe";
import { useProfileId } from "@/hooks/use-profile-id";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/mensagens/$id")({
  head: () => ({ meta: [{ title: "Conversa — RULIS" }] }),
  component: Conversa,
});

function SharedPlaceCard({ place }: { place: SharePlace }) {
  const photo = useQuery({
    queryKey: ["place-photo", place.photoName],
    queryFn: () => getPlacePhotoUrl({ data: { photoName: place.photoName!, maxWidth: 400 } }),
    enabled: !!place.photoName,
    staleTime: 30 * 60_000,
    retry: false,
  });
  return (
    <Link to={"/lugar/$id" as never} params={{ id: place.id } as never} className="block w-64 overflow-hidden rounded-2xl bg-card text-foreground shadow-card">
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
  const threads = useQuery(threadsQuery);
  const msgs = useQuery(messagesQuery(id));
  const tribe = useQuery(tribeQuery);
  const favorites = useFavorites();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState<string[]>([]);
  const bottom = useRef<HTMLDivElement>(null);

  const thread = threads.data?.find((t) => t.id === id);
  const title = thread ? conversationName(thread, meId) : "Conversa";
  const memberIds = new Set((thread?.members ?? []).map((m) => m.id));
  const candidates = (tribe.data?.members ?? []).filter((m) => !memberIds.has(m.id));
  const avatars = useAvatarMap([...(thread?.members ?? []).map((m) => m.avatar_url), ...candidates.map((m) => m.avatar_url)]);
  const nameOf = new Map((thread?.members ?? []).map((m) => [m.id, firstName(m.full_name)]));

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

  if (msgs.isLoading) return <LoadingBlock />;
  if (msgs.error) return <ErrorBlock error={msgs.error} onRetry={() => msgs.refetch()} />;

  return (
    <div className="space-y-3 pb-32">
      {/* Cabeçalho da conversa */}
      <div className="flex items-center gap-3 rounded-3xl bg-card p-3 shadow-card">
        <Link to="/mensagens" aria-label="Voltar" className="grid size-9 shrink-0 place-items-center rounded-full bg-background">
          <ArrowLeft className="size-4" />
        </Link>
        <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft text-xs font-bold text-primary">
          {thread?.is_group ? <Users className="size-4" /> : initials(thread?.members.find((m) => m.id !== meId)?.full_name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {thread?.is_group ? `${thread.members.length} pessoas` : thread?.members.find((m) => m.id !== meId)?.username ? `@${thread.members.find((m) => m.id !== meId)?.username}` : ""}
          </p>
        </div>
        <button type="button" onClick={() => setAddOpen(true)} aria-label="Convidar mais pessoas" className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
          <UserPlus className="size-4" />
        </button>
      </div>

      {/* Mensagens */}
      <div className="max-h-[58dvh] space-y-2 overflow-y-auto rounded-3xl bg-background/60 p-3">
        {(msgs.data ?? []).length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Comece a conversa. Diga oi ou compartilhe um lugar.</p>}
        {(msgs.data ?? []).map((m) => {
          const mine = m.sender_id === meId;
          return (
            <div key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
              {!mine && thread?.is_group && <span className="mb-0.5 px-2 text-[11px] font-semibold text-muted-foreground">{nameOf.get(m.sender_id) ?? "Membro"}</span>}
              {m.share_kind === "place" && m.share_payload ? (
                <SharedPlaceCard place={m.share_payload} />
              ) : (
                <p className={cn("max-w-[78%] whitespace-pre-wrap break-words rounded-3xl px-4 py-2 text-sm", mine ? "rounded-br-md bg-ink text-ink-foreground" : "rounded-bl-md bg-card shadow-card")}>{m.body}</p>
              )}
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      {/* Caixa de texto */}
      <form
        className="flex items-center gap-2 rounded-full border bg-card p-1.5 shadow-float"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text.trim() || null);
        }}
      >
        <button type="button" aria-label="Compartilhar um lugar" onClick={() => setShareOpen(true)} className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
          <Plus className="size-5" />
        </button>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva uma mensagem" aria-label="Mensagem" className="border-0 shadow-none focus-visible:ring-0" maxLength={2000} />
        <button type="submit" disabled={sending || !text.trim()} aria-label="Enviar" className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-ink-foreground disabled:opacity-40">
          <Send className="size-4" />
        </button>
      </form>

      {/* Compartilhar um lugar dos favoritos */}
      <Sheet open={shareOpen} onOpenChange={setShareOpen}>
        <SheetContent side="bottom" className="max-h-[80dvh] overflow-y-auto rounded-t-[2rem]">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">Compartilhar um lugar</SheetTitle>
          </SheetHeader>
          <div className="space-y-2 px-4 pb-8">
            {favorites.favorites.length === 0 ? (
              <p className="text-sm text-muted-foreground">Você ainda não tem favoritos. Favorite um lugar para poder compartilhá-lo aqui.</p>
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
        </SheetContent>
      </Sheet>

      {/* Convidar mais membros da tribo para a conversa */}
      <Sheet open={addOpen} onOpenChange={(o) => { setAddOpen(o); if (!o) setAdding([]); }}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-[2rem]">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">Convidar para a conversa</SheetTitle>
          </SheetHeader>
          <div className="space-y-2 px-4 pb-8">
            {candidates.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todo mundo da sua tribo já está nesta conversa.</p>
            ) : (
              candidates.map((m) => {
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
              })
            )}
            <Button variant="hero" className="w-full" disabled={sending || adding.length === 0} onClick={addMembers}>
              <X className="hidden" />
              {adding.length === 0 ? "Escolha quem convidar" : `Adicionar ${adding.length} ${adding.length === 1 ? "pessoa" : "pessoas"}`}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
