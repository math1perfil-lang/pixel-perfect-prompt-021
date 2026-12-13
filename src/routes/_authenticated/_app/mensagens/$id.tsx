import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MapPin, Plus, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ErrorBlock, LoadingBlock } from "@/components/rulis/common";
import { useFavorites } from "@/lib/favorites";
import { messagesQuery, threadsQuery, type SharePlace } from "@/lib/chat";
import { getPlacePhotoUrl } from "@/lib/google-places.functions";
import { initials, rpc, useAvatarMap } from "@/lib/tribe";
import { cn } from "@/lib/utils";
import { useProfileId } from "@/hooks/use-profile-id";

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
        <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-primary"><MapPin className="size-3" /> Lugar</p>
        <p className="truncate font-semibold">{place.name}</p>
        {place.address && <p className="truncate text-xs text-muted-foreground">{place.address}</p>}
      </div>
    </Link>
  );
}

function Conversa() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const me = useProfileId();
  const threads = useQuery(threadsQuery);
  const msgs = useQuery(messagesQuery(id));
  const favorites = useFavorites();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  const thread = threads.data?.find((t) => t.id === id);
  const avatars = useAvatarMap([thread?.other_avatar]);

  // Marca como lida ao abrir e sempre que chegam mensagens novas.
  useEffect(() => {
    rpc("dm_mark_read", { _thread: id }).then(() => qc.invalidateQueries({ queryKey: ["chat"] })).catch(() => undefined);
  }, [id, msgs.data?.length, qc]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs.data?.length]);

  async function send(body: string | null, place?: SharePlace) {
    if (!body && !place) return;
    setSending(true);
    try {
      await rpc("dm_send", {
        _thread: id,
        _body: body,
        _share_kind: place ? "place" : null,
        _share_payload: place ?? null,
      });
      setText("");
      setShareOpen(false);
      await qc.invalidateQueries({ queryKey: ["chat"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar.");
    } finally {
      setSending(false);
    }
  }

  if (msgs.isLoading) return <LoadingBlock />;
  if (msgs.error) return <ErrorBlock error={msgs.error} onRetry={() => msgs.refetch()} />;
  const other = thread?.other_avatar ? avatars[thread.other_avatar] : undefined;

  return (
    <div className="flex min-h-[70dvh] flex-col">
      <div className="mb-3 flex items-center gap-3 rounded-3xl bg-card p-3 shadow-card">
        <Link to="/mensagens" aria-label="Voltar" className="grid size-9 place-items-center rounded-full bg-background">
          <ArrowLeft className="size-4" />
        </Link>
        <span className="grid size-10 place-items-center overflow-hidden rounded-full bg-primary-soft text-xs font-bold text-primary">
          {other ? <img src={other} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(thread?.other_name)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{thread?.other_name ?? "Conversa"}</p>
          {thread?.other_username && <p className="truncate text-xs text-muted-foreground">@{thread.other_username}</p>}
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto pb-4">
        {(msgs.data ?? []).length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Comece a conversa. Diga oi ou compartilhe um lugar.</p>}
        {(msgs.data ?? []).map((m) => {
          const mine = m.sender_id === me;
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              {m.share_kind === "place" && m.share_payload ? (
                <SharedPlaceCard place={m.share_payload} />
              ) : (
                <p className={cn("max-w-[78%] whitespace-pre-wrap break-words rounded-3xl px-4 py-2 text-sm", mine ? "rounded-br-md bg-ink text-ink-foreground" : "rounded-bl-md bg-card shadow-card")}>
                  {m.body}
                </p>
              )}
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      <form
        className="sticky bottom-28 flex items-center gap-2 rounded-full border bg-card p-1.5 shadow-float"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text.trim() || null);
        }}
      >
        <button type="button" aria-label="Compartilhar um lugar" onClick={() => setShareOpen(true)} className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
          <Plus className="size-5" />
        </button>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Mensagem" aria-label="Mensagem" className="border-0 shadow-none focus-visible:ring-0" maxLength={2000} />
        <button type="submit" disabled={sending || !text.trim()} aria-label="Enviar" className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-ink-foreground disabled:opacity-40">
          <Send className="size-4" />
        </button>
      </form>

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
                  <X className="size-4 rotate-45 text-muted-foreground" />
                </button>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
