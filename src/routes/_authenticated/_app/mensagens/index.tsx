import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, MessageCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/rulis/common";
import { GroupAvatars } from "@/components/rulis/GroupAvatars";
import { conversationName, threadsQuery, type DmThread } from "@/lib/chat";
import { firstName, initials, rpc, tribeQuery, useAvatarMap } from "@/lib/tribe";
import { useProfileId } from "@/hooks/use-profile-id";
import { cn } from "@/lib/utils";
import { useState } from "react";

export const Route = createFileRoute("/_authenticated/_app/mensagens/")({
  head: () => ({
    meta: [
      { title: "Mensagens — RULIS" },
      { name: "description", content: "Converse com a sua tribo, em particular ou em grupo, e compartilhe lugares." },
    ],
  }),
  component: Mensagens,
});

function timeLabel(iso: string) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function Mensagens() {
  const threads = useQuery(threadsQuery);
  const tribe = useQuery(tribeQuery);
  const meId = useProfileId();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<"none" | "pick">("none");
  const [picked, setPicked] = useState<string[]>([]);
  const [groupName, setGroupName] = useState("");
  const [busy, setBusy] = useState(false);
  const members = tribe.data?.members ?? [];
  const list = threads.data ?? [];
  const avatars = useAvatarMap([...list.flatMap((t) => t.members.map((m) => m.avatar_url)), ...members.map((m) => m.avatar_url)]);

  function toggle(id: string) {
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  function closeSheet() {
    setSheet("none");
    setPicked([]);
    setGroupName("");
  }

  async function startChat() {
    if (picked.length === 0) return;
    setBusy(true);
    try {
      const id =
        picked.length === 1
          ? await rpc<string>("conv_open_direct", { _other: picked[0] })
          : await rpc<string>("conv_create_group", { _title: groupName, _members: picked });
      closeSheet();
      await qc.invalidateQueries({ queryKey: ["chat"] });
      navigate({ to: "/mensagens/$id", params: { id } as never });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível abrir a conversa.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 pb-32">
      <PageHeader eyebrow="Direct" title="Mensagens." />
      <div className="flex justify-end">
        <button type="button" onClick={() => setSheet("pick")} className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-ink-foreground shadow-card">
          <Plus className="size-4" /> Nova conversa
        </button>
      </div>

      {threads.isLoading ? (
        <LoadingBlock />
      ) : threads.error ? (
        <ErrorBlock error={threads.error} onRetry={() => threads.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={<MessageCircle className="size-5" />} title="Nenhuma conversa ainda">
          Toque em “Nova conversa” e escolha uma ou mais pessoas da sua tribo.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {list.map((t: DmThread) => {
            const name = conversationName(t, meId);
            const preview = t.last_share ? "Compartilhou um lugar" : t.last_body ?? "";
            const others = t.members.filter((m) => m.id !== meId);
            const first = others[0] ?? t.members[0];
            const url = !t.is_group && first?.avatar_url ? avatars[first.avatar_url] : undefined;
            return (
              <li key={t.id}>
                <Link to={"/mensagens/$id" as never} params={{ id: t.id } as never} className="flex items-center gap-3 rounded-3xl bg-card p-3.5 shadow-card transition hover:shadow-float">
                  {t.is_group ? (
                    <GroupAvatars people={others} avatars={avatars} size={48} />
                  ) : (
                    <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft text-sm font-bold text-primary">
                      {url ? <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(first?.full_name)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className={cn("truncate text-sm", t.unread > 0 ? "font-bold" : "font-semibold")}>{name}</span>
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

      <Sheet open={sheet !== "none"} onOpenChange={(o) => !o && closeSheet()}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-[2rem]">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">Quem da sua tribo?</SheetTitle>
          </SheetHeader>
          <div className="space-y-3 px-4 pb-8">
            <p className="text-xs text-muted-foreground">Escolha uma pessoa para conversa direta, ou mais de uma para criar um grupo.</p>
            {members.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sua tribo ainda está vazia. Convide alguém pela página Social.</p>
            ) : (
              <div className="space-y-2">
                {members.map((m) => {
                  const on = picked.includes(m.id);
                  const url = m.avatar_url ? avatars[m.avatar_url] : undefined;
                  return (
                    <button key={m.id} type="button" aria-pressed={on} onClick={() => toggle(m.id)} className={cn("flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left", on && "border-primary bg-primary-soft")}>
                      <span className="grid size-10 place-items-center overflow-hidden rounded-full bg-primary-soft text-xs font-bold text-primary">
                        {url ? <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initials(m.full_name)}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{m.full_name}</span>
                      {on && <Check className="size-4 text-primary" />}
                    </button>
                  );
                })}
              </div>
            )}

            {picked.length >= 2 && (
              <div className="space-y-1.5 pt-2">
                <label htmlFor="group-name" className="text-sm font-semibold">Nome do grupo (opcional)</label>
                <Input id="group-name" value={groupName} onChange={(e) => setGroupName(e.target.value)} maxLength={60} placeholder="Ex.: Rolê de sábado" />
              </div>
            )}

            <Button variant="hero" className="w-full" disabled={busy || picked.length === 0} onClick={startChat}>
              {picked.length === 0
                ? "Escolha quem conversar"
                : picked.length === 1
                  ? `Conversar com ${firstName(members.find((m) => m.id === picked[0])?.full_name)}`
                  : `Criar grupo com ${picked.length} pessoas`}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
