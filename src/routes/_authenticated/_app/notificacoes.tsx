import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CalendarClock, Users } from "lucide-react";
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/rulis/common";
import { notificationsQuery } from "@/lib/chat";
import { rpc } from "@/lib/tribe";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/notificacoes")({
  head: () => ({ meta: [{ title: "Notificações — RULIS" }] }),
  component: Notificacoes,
});

function when(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function Notificacoes() {
  const qc = useQueryClient();
  const list = useQuery(notificationsQuery);

  // Ao abrir a tela, tudo fica como lido (o contador some do ícone).
  useEffect(() => {
    rpc("notifications_mark_all_read")
      .then(() => qc.invalidateQueries({ queryKey: ["notifications"] }))
      .catch(() => undefined);
  }, [qc]);

  return (
    <div className="space-y-6 pb-6">
      <PageHeader eyebrow="Avisos" title="Notificações." />
      {list.isLoading ? (
        <LoadingBlock />
      ) : list.error ? (
        <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState icon={<Bell className="size-5" />} title="Nada por aqui">
          Quando sua tribo te chamar para um rolê ou houver novidades, aparecem aqui.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {(list.data ?? []).map((n) => {
            const Icon = n.kind === "role_invite" ? CalendarClock : Users;
            const content = (
              <div className={cn("flex items-start gap-3 rounded-3xl bg-card p-4 shadow-card", !n.read_at && "ring-1 ring-primary/30")}>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{n.title}</p>
                  {n.body && <p className="truncate text-sm text-muted-foreground">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{when(n.created_at)}</p>
                </div>
              </div>
            );
            return <li key={n.id}>{n.link ? <Link to={n.link as never}>{content}</Link> : content}</li>;
          })}
        </ul>
      )}
    </div>
  );
}
