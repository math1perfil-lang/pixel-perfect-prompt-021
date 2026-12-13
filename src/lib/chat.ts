import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/lib/tribe";

export type ChatMember = { id: string; full_name: string | null; username: string | null; avatar_url: string | null };

export type DmThread = {
  id: string;
  is_group: boolean;
  title: string | null;
  members: ChatMember[];
  last_body: string | null;
  last_share: string | null;
  last_sender: string | null;
  last_at: string;
  unread: number;
};

export type SharePlace = { id: string; name: string; address: string | null; photoName: string | null; mapsUrl: string | null };

export type DmMessage = {
  id: string;
  sender_id: string;
  body: string | null;
  share_kind: string | null;
  share_payload: SharePlace | null;
  created_at: string;
};

export type AppNotification = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

/** Nome que aparece na lista: o título do grupo ou os primeiros nomes dos outros membros. */
export function conversationName(t: DmThread, meId: string | null): string {
  if (t.title) return t.title;
  const others = t.members.filter((m) => m.id !== meId);
  const names = others.map((m) => (m.full_name ?? "Alguém").split(" ")[0]);
  if (names.length === 0) return "Conversa";
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 2).join(", ")} e mais ${names.length - 2}`;
}

export const threadsQuery = queryOptions({
  queryKey: ["chat", "threads"],
  queryFn: async () => (await rpc<DmThread[]>("conv_list")) ?? [],
  staleTime: 10_000,
  refetchInterval: 20_000,
});

export function messagesQuery(threadId: string) {
  return queryOptions({
    queryKey: ["chat", "messages", threadId],
    queryFn: async () => (await rpc<DmMessage[]>("conv_messages", { _conv: threadId })) ?? [],
    refetchInterval: 4_000,
    staleTime: 2_000,
  });
}

export const unreadChatQuery = queryOptions({
  queryKey: ["chat", "unread"],
  queryFn: async () => (await rpc<number>("conv_unread_total")) ?? 0,
  refetchInterval: 30_000,
  staleTime: 10_000,
});

export const notificationsQuery = queryOptions({
  queryKey: ["notifications", "list"],
  queryFn: async () => (await rpc<AppNotification[]>("notifications_list")) ?? [],
  staleTime: 10_000,
  refetchInterval: 30_000,
});

export const unreadNotificationsQuery = queryOptions({
  queryKey: ["notifications", "unread"],
  queryFn: async () => (await rpc<number>("notifications_unread_count")) ?? 0,
  refetchInterval: 30_000,
  staleTime: 10_000,
});
