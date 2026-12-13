import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/lib/tribe";

export type DmThread = {
  id: string;
  other_id: string;
  other_name: string | null;
  other_username: string | null;
  other_avatar: string | null;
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

export const threadsQuery = queryOptions({
  queryKey: ["chat", "threads"],
  queryFn: async () => (await rpc<DmThread[]>("dm_threads_list")) ?? [],
  staleTime: 10_000,
  refetchInterval: 20_000,
});

export function messagesQuery(threadId: string) {
  return queryOptions({
    queryKey: ["chat", "messages", threadId],
    queryFn: async () => (await rpc<DmMessage[]>("dm_messages_get", { _thread: threadId })) ?? [],
    refetchInterval: 4_000,
    staleTime: 2_000,
  });
}

export const unreadChatQuery = queryOptions({
  queryKey: ["chat", "unread"],
  queryFn: async () => (await rpc<number>("dm_unread_total")) ?? 0,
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
