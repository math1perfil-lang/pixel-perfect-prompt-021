import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { GroupKey } from "@/lib/constants";

/* ------------------------------------------------------------------ */
/* Categorias da tribo                                                 */
/* ------------------------------------------------------------------ */

export const TRIBE_CATEGORIES = [
  { key: "amigo", label: "Amigo pessoal", short: "Amigos", color: "#f26b4f", emoji: "🧡" },
  { key: "trabalho", label: "Colega de trabalho", short: "Trabalho", color: "#3b82c4", emoji: "💼" },
  { key: "faculdade", label: "Colega de faculdade", short: "Faculdade", color: "#8b6fe0", emoji: "🎓" },
  { key: "escola", label: "Colega de escola", short: "Escola", color: "#d4a23a", emoji: "🎒" },
  { key: "familia", label: "Família", short: "Família", color: "#2f9c93", emoji: "🏡" },
  { key: "vizinho", label: "Vizinho", short: "Vizinhos", color: "#3d9a5e", emoji: "🌳" },
  { key: "outro", label: "Outro", short: "Outros", color: "#8a8f9c", emoji: "✨" },
] as const;

export type TribeCategory = (typeof TRIBE_CATEGORIES)[number]["key"];

export function categoryInfo(key: string | null | undefined) {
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

export type TribePerson = {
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
  pending_received: TribePerson[];
  pending_sent: TribePerson[];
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
/* Acesso ao banco (funções da tribo)                                  */
/* ------------------------------------------------------------------ */

type RpcResult<T> = { data: T | null; error: { message: string } | null };
const rpcCall = supabase.rpc.bind(supabase) as unknown as <T>(fn: string, args?: Record<string, unknown>) => PromiseLike<RpcResult<T>>;

/** Chama uma função do banco e devolve o resultado, ou lança um erro com a mensagem em português. */
export async function rpc<T = void>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await rpcCall<T>(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

type ProfileUpdater = (table: string) => {
  update: (values: Record<string, unknown>) => { eq: (column: string, value: string) => PromiseLike<{ error: { message: string } | null }> };
};
const fromTable = supabase.from.bind(supabase) as unknown as ProfileUpdater;

/** Atualiza campos do próprio perfil (privacidade da tribo). */
export async function updateMyProfile(userId: string, values: Record<string, unknown>): Promise<void> {
  const { error } = await fromTable("profiles").update(values).eq("id", userId);
  if (error) throw new Error(error.message);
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

export function slotsQuery(memberId: string, kind: "free" | "common") {
  return queryOptions({
    queryKey: ["tribe", "slots", kind, memberId],
    queryFn: () => rpc<FreeSlot[]>(kind === "free" ? "tribe_free_slots" : "tribe_common_slots", { _member: memberId, _days: 7 }),
    staleTime: 60_000,
  });
}

/** Endereços temporários das fotos de perfil (o armazenamento é privado). */
export function useAvatarMap(paths: (string | null | undefined)[]): Record<string, string> {
  const unique = [...new Set(paths.filter((p): p is string => typeof p === "string" && p.length > 0))].sort();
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
/* Horários e sugestões de rolê                                        */
/* ------------------------------------------------------------------ */

const weekdayFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "numeric", month: "short" });

function hourLabel(date: Date): string {
  const h = date.getHours();
  const m = date.getMinutes();
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

export function slotLabel(slot: { starts: string; ends: string }): string {
  const s = new Date(slot.starts);
  const e = new Date(slot.ends);
  const day = weekdayFmt.format(s).replace(".", "");
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${hourLabel(s)} às ${hourLabel(e)}`;
}

export function formatWhen(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return `${weekdayFmt.format(d).replace(".", "")} · ${hourLabel(d)}`;
}

export type SlotKind = { key: string; label: string; group: GroupKey };

export const DEFAULT_KINDS: SlotKind[] = [
  { key: "comer", label: "🍽️ Comer e beber", group: "gastronomia" },
  { key: "natureza", label: "🥾 Natureza", group: "natureza" },
  { key: "entretenimento", label: "🎬 Entretenimento", group: "entretenimento" },
  { key: "cultura", label: "🎨 Cultura", group: "cultura" },
  { key: "movimento", label: "🏃 Movimento", group: "esporte" },
  { key: "familia", label: "👨‍👩‍👧 Em família", group: "familia" },
];

/** Que tipo de rolê combina com este intervalo livre? (almoço no meio do dia, bar à noite, trilha em horário longo…) */
export function suggestedKinds(slot: { starts: string; ends: string }): SlotKind[] {
  const s = new Date(slot.starts);
  const e = new Date(slot.ends);
  const startH = s.getHours() + s.getMinutes() / 60;
  const endH = e.getHours() + e.getMinutes() / 60;
  const hours = endH - startH;
  const overlap = (a: number, b: number) => Math.min(endH, b) - Math.max(startH, a);
  const kinds: SlotKind[] = [];
  if (overlap(11.5, 14.5) >= 1) kinds.push({ key: "almoco", label: "🍽️ Almoço", group: "gastronomia" });
  if (hours >= 3 && startH < 16) kinds.push({ key: "trilha", label: "🥾 Trilha ou praia", group: "natureza" });
  if (overlap(14.5, 18) >= 1) kinds.push({ key: "cafe", label: "☕ Café e papo", group: "gastronomia" });
  if (overlap(17.5, 23.5) >= 1.5) {
    kinds.push({ key: "jantar", label: "🍻 Jantar ou bar", group: "gastronomia" });
    kinds.push({ key: "cinema", label: "🎬 Cinema ou show", group: "entretenimento" });
  }
  if (hours >= 2 && startH < 18) kinds.push({ key: "cultura", label: "🎨 Cultura", group: "cultura" });
  if (hours >= 1.5) kinds.push({ key: "movimento", label: "🏃 Movimento", group: "esporte" });
  if (kinds.length === 0) kinds.push({ key: "cafe-rapido", label: "☕ Café rápido", group: "gastronomia" });
  return kinds;
}

export function firstName(name: string | null | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] || "Alguém";
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0]!.charAt(0) + (parts.length > 1 ? parts[parts.length - 1]!.charAt(0) : "")).toUpperCase();
}
