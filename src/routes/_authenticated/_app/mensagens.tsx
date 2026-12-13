import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MessageCircle, Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/rulis/common";
import { threadsQuery } from "@/lib/chat";
import { rpc, tribeQuery, useAvatarMap, initials, firstName } from "@/lib/tribe";
import { useState } from "react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/mensagens")({
  head: () => ({
    meta: [
      { title: "Mensagens — RULIS" },
      { name: "description", content: "Converse com a sua tribo e compartilhe rolês e lugares." },
    ],
  }),
  component: Mensagens,
});

function timeLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function Mensagens() {
  const threads = useQuery(threadsQuery);
  const tribe = useQuery(tribeQuery);
  const [newOpen, setNewOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const members = tribe.data?.members ?? [];
  const list = threads.data ?? [];
  const avatars = useAvatarMap([...list.map((t) => t.other_avatar), ...members.map((m) => m.avatar_url)]);

  async function open(otherId: string) {
    setBusy(otherId);
    try {
      const id = await rpc<string>("dm_start", { _other: otherId });
      setNewOpen(false);
      await qc.invalidateQueries({ queryKey: ["chat"] });
      navigate({ to: "/mensagens/$id", params: { id } as never });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível abrir a conversa.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6 pb-6">
      <PageHeader eyebrow="Direct" title="Mensagens." />
      <div className="flex justify-end">
        <button type="button" onClick={() => setNewOpen(true)} className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-ink-foreground shadow-card">
          <Plus className="size-4" /> Nova conversa
        </button>
      </div>

      {threads.isLoading ? (
        <LoadingBlock />
      ) : threads.error ? (
        <ErrorBlock error={threads.error} onRetry={() => threads.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={<MessageCircle className="size-5" />} title="Nenhuma conversa ainda">
          Toque em “Nova conversa” e escolha alguém da sua tribo.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {list.map((t) => {
            const url = t.other_avatar ? avatars[t.other_avatar] : undefined;
            const preview = t.last_share ? "Compartilhou um lugar" : t.last_body ?? "";
            return (
              <li key={t.id}>
                <Link to={"/mensagens/$id" as never} params={{ id: t.id } as never} className="flex items-center gap-3 rounded-3xl bg-card p-3.5 shadow-card transition hover:shadow-float">
                  <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft text-sm font-bold text-primary">
                    {url ? <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(t.other_name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className={cn("truncate text-sm", t.unread > 0 ? "font-bold" : "font-semibold")}>{t.other_name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{timeLabel(t.last_at)}</span>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className={cn("truncate text-sm", t.unread > 0 ? "text-foreground" : "text-muted-foreground")}>{preview}</span>
                      {t.unread > 0 && <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-destructive px-1.5 text-[11px] font-bold text-white">{t.unread}</span>}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Sheet open={newOpen} onOpenChange={setNewOpen}>
        <SheetContent side="bottom" className="max-h-[80dvh] overflow-y-auto rounded-t-[2rem]">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">Quem da sua tribo?</SheetTitle>
          </SheetHeader>
          <div className="space-y-2 px-4 pb-8">
            {members.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sua tribo ainda está vazia. Convide alguém pela página Social.</p>
            ) : (
              members.map((m) => {
                const url = m.avatar_url ? avatars[m.avatar_url] : undefined;
                return (
                  <button key={m.id} type="button" disabled={busy === m.id} onClick={() => open(m.id)} className="flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left">
                    <span className="grid size-10 place-items-center overflow-hidden rounded-full bg-primary-soft text-xs font-bold text-primary">
                      {url ? <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(m.full_name)}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{m.full_name}</span>
                    {busy === m.id && <Loader2 className="size-4 animate-spin" />}
                  </button>
                );
              })
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export { firstName, ArrowLeft };
