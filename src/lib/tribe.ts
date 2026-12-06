import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { GroupKey } from "@/lib/constants";

/* ------------------------------------------------------------------ */
/* Categorias da tribo                                                 */
/* ------------------------------------------------------------------ */

export const TRIBE_CATEGORIES = [
  { key: "amigo", label: "Amigo pessoal", short: "Amigos", color: "#f26b4f" },
  { key: "trabalho", label: "Colega de trabalho", short: "Trabalho", color: "#3b82c4" },
  { key: "faculdade", label: "Colega de faculdade", short: "Faculdade", color: "#8b6fe0" },
  { key: "escola", label: "Colega de escola", short: "Escola", color: "#d4a23a" },
  { key: "familia", label: "Família", short: "Família", color: "#2f9c93" },
  { key: "vizinho", label: "Vizinho", short: "Vizinhos", color: "#3d9a5e" },
  { key: "outro", label: "Outro", short: "Outros", color: "#8a8f9c" },
] as const;

export type TribeCategory = (typeof TRIBE_CATEGORIES)[number]["key"];

export function categoryInfo(key: string) {
  return TRIBE_CATEGORIES.find((c) => c.key === key) ?? TRIBE_CATEGORIES[TRIBE_CATEGORIES.length - 1]!;
}

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

export type TribeMember = {
  connection_id: string;
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  city: string | null;
  category: TribeCategory;
  shares_availability: boolean;
  since: string | null;
};

export type PendingInvite = {
  connection_id: string;
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  created_at: string;
};

export type TribeSuggestion = {
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  city: string | null;
  via: string[];
};

export type TribeOverview = {
  members: TribeMember[];
  edges: [string, string][];
  pending_received: PendingInvite[];
  pending_sent: PendingInvite[];
  suggestions: TribeSuggestion[];
};

export type SearchResult = {
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  city: string | null;
  state: string | null;
  relation: "none" | "member" | "pending_sent" | "pending_received";
};

export type FreeSlot = { day: string; starts: string; ends: string };

export type RoleInvite = {
  id: string;
  status: "pending" | "accepted" | "maybe" | "declined";
  place_id: string | null;
  place_name: string;
  place_address: string | null;
  place_group: string | null;
  maps_url: string | null;
  message: string | null;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  other_id: string;
  other_name: string | null;
  other_avatar: string | null;
};

export type RoleInvites = { received: RoleInvite[]; sent: RoleInvite[] };

export type PlaceInput = {
  id?: string | null;
  name: string;
  address?: string | null;
  group?: string | null;
  mapsUrl?: string | null;
};

/* ------------------------------------------------------------------ */
/* Chamadas ao banco (funções seguras)                                 */
/* ------------------------------------------------------------------ */

type RpcResult<T> = { data: T | null; error: { message: string } | null };
const rpcCall = supabase.rpc.bind(supabase) as unknown as <T>(fn: string, args?: Record<string, unknown>) => PromiseLike<RpcResult<T>>;

export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await rpcCall<T>(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const tribeQuery = queryOptions({
  queryKey: ["tribe", "overview"],
  queryFn: () => rpc<TribeOverview>("tribe_overview"),
  staleTime: 20_000,
});

export const roleInvitesQuery = queryOptions({
  queryKey: ["tribe", "role-invites"],
  queryFn: () => rpc<RoleInvites>("my_role_invites"),
  staleTime: 20_000,
});

export const freeSlotsQuery = (memberId: string, mode: "theirs" | "common") =>
  queryOptions({
    queryKey: ["tribe", "slots", mode, memberId],
    queryFn: () => rpc<FreeSlot[]>(mode === "common" ? "tribe_common_slots" : "tribe_free_slots", { _member: memberId, _days: 7 }),
    staleTime: 60_000,
  });

/** Endereços temporários das fotos de perfil (o bucket é privado). */
export function useAvatarMap(paths: (string | null | undefined)[]): Record<string, string> {
  const unique = [...new Set(paths.filter((p): p is string => !!p))].sort();
  const query = useQuery({
    queryKey: ["tribe", "avatars", unique.join("|")],
    enabled: unique.length > 0,
    staleTime: 45 * 60_000,
    gcTime: 60 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("avatars").createSignedUrls(unique, 3600);
      if (error) throw error;
      const map: Record<string, string> = {};
      for (const item of data ?? []) if (item.path && item.signedUrl) map[item.path] = item.signedUrl;
      return map;
    },
  });
  return query.data ?? {};
}

/* ------------------------------------------------------------------ */
/* Horários livres → ideias de rolê                                    */
/* ------------------------------------------------------------------ */

export type KindIdea = { key: string; label: string; emoji: string; group: GroupKey };

/** Parte "2026-12-07T19:00:00" como hora local (sem converter fuso). */
function parts(ts: string) {
  const [date = "", time = "00:00"] = ts.split("T");
  const [h = "0", m = "0"] = time.split(":");
  return { date, minutes: Number(h) * 60 + Number(m) };
}

export function slotMinutes(slot: { starts: string; ends: string }) {
  return parts(slot.ends).minutes - parts(slot.starts).minutes;
}

export function hhmm(ts: string) {
  const { minutes } = parts(ts);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}h${minutes % 60 === 0 ? "" : String(minutes % 60).padStart(2, "0")}`;
}

/** Sugere tipos de rolê conforme a janela: almoço no meio do dia, trilha com tempo de sobra, jantar à noite… */
export function ideasForSlot(slot: { starts: string; ends: string }): KindIdea[] {
  const start = parts(slot.starts).minutes;
  const end = parts(slot.ends).minutes;
  const length = end - start;
  const overlaps = (from: number, to: number, min: number) => Math.min(end, to) - Math.max(start, from) >= min;
  const ideas: KindIdea[] = [];
  if (overlaps(11 * 60 + 30, 14 * 60 + 30, 60)) ideas.push({ key: "almoco", label: "Almoço", emoji: "🍽️", group: "gastronomia" });
  if (length >= 180 && start < 16 * 60) ideas.push({ key: "trilha", label: "Trilha ou praia", emoji: "🥾", group: "natureza" });
  if (overlaps(14 * 60 + 30, 18 * 60, 45)) ideas.push({ key: "cafe", label: "Café", emoji: "☕", group: "gastronomia" });
  if (overlaps(17 * 60 + 30, 24 * 60, 90)) ideas.push({ key: "jantar", label: "Jantar ou bar", emoji: "🍻", group: "gastronomia" });
  if (overlaps(18 * 60, 24 * 60, 120)) ideas.push({ key: "cinema", label: "Cinema e shows", emoji: "🎬", group: "entretenimento" });
  if (length >= 90 && start < 17 * 60) ideas.push({ key: "cultura", label: "Cultura", emoji: "🎨", group: "cultura" });
  if (length >= 60 && start < 20 * 60) ideas.push({ key: "movimento", label: "Movimento", emoji: "🏃", group: "esporte" });
  if (ideas.length === 0) ideas.push({ key: "cafe", label: "Café", emoji: "☕", group: "gastronomia" });
  return ideas;
}

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function slotDayLabel(day: string): string {
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Amanhã";
  return `${WEEKDAYS[date.getDay()]!.replace(/^./, (c) => c.toUpperCase())}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

/** "2026-12-07T19:00:00" → valor de <input type="datetime-local"> */
export function toInputValue(ts: string) {
  return ts.slice(0, 16);
}

export function initials(name: string | null | undefined) {
  const words = (name ?? "?").trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "?") + (words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "")).toUpperCase();
}

export function firstName(name: string | null | undefined) {
  return (name ?? "Alguém").trim().split(/\s+/)[0] ?? "Alguém";
}
