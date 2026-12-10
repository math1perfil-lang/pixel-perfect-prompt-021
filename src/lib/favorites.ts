import { useMemo } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { firstName, rpc } from "@/lib/tribe";

/** Um lugar que pode ser favoritado: lugares do Google (id do Google) ou qualquer outro lugar com id estável. */
export type FavoriteInput = {
  id: string;
  name: string;
  address?: string | null;
  group?: string | null;
  photoName?: string | null;
  mapsUrl?: string | null;
};

export type Favorite = {
  place_id: string;
  name: string;
  address: string | null;
  group_key: string | null;
  photo_name: string | null;
  maps_url: string | null;
  created_at: string;
};

type DbError = { message: string } | null;
type FavoritesTable = {
  select: (columns: string) => { order: (column: string, options: { ascending: boolean }) => PromiseLike<{ data: Favorite[] | null; error: DbError }> };
  insert: (values: Record<string, unknown>) => PromiseLike<{ error: DbError }>;
  delete: () => { eq: (column: string, value: string) => PromiseLike<{ error: DbError }> };
};
const favoritesTable = () => (supabase.from as unknown as (table: string) => FavoritesTable).call(supabase, "favorite_places");

export const myFavoritesQuery = queryOptions({
  queryKey: ["favorites", "mine"],
  queryFn: async () => {
    const { data, error } = await favoritesTable()
      .select("place_id,name,address,group_key,photo_name,maps_url,created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  },
  staleTime: 60_000,
});

/** Meus favoritos, com troca instantânea do coração (a tela atualiza na hora e desfaz se der erro). */
export function useFavorites() {
  const qc = useQueryClient();
  const query = useQuery(myFavoritesQuery);
  const ids = useMemo(() => new Set((query.data ?? []).map((f) => f.place_id)), [query.data]);

  const mutation = useMutation({
    mutationFn: async ({ place, makeFavorite }: { place: FavoriteInput; makeFavorite: boolean }) => {
      if (makeFavorite) {
        const { error } = await favoritesTable().insert({
          place_id: place.id,
          name: place.name,
          address: place.address ?? null,
          group_key: place.group ?? null,
          photo_name: place.photoName ?? null,
          maps_url: place.mapsUrl ?? null,
        });
        // Já estava favoritado (toque duplo): não é erro.
        if (error && !/duplicate key/i.test(error.message)) throw new Error(error.message);
      } else {
        const { error } = await favoritesTable().delete().eq("place_id", place.id);
        if (error) throw new Error(error.message);
      }
    },
    onMutate: async ({ place, makeFavorite }) => {
      await qc.cancelQueries({ queryKey: myFavoritesQuery.queryKey });
      const previous = qc.getQueryData<Favorite[]>(myFavoritesQuery.queryKey);
      qc.setQueryData<Favorite[]>(myFavoritesQuery.queryKey, (current = []) =>
        makeFavorite
          ? [
              {
                place_id: place.id,
                name: place.name,
                address: place.address ?? null,
                group_key: place.group ?? null,
                photo_name: place.photoName ?? null,
                maps_url: place.mapsUrl ?? null,
                created_at: new Date().toISOString(),
              },
              ...current.filter((f) => f.place_id !== place.id),
            ]
          : current.filter((f) => f.place_id !== place.id),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) qc.setQueryData(myFavoritesQuery.queryKey, context.previous);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["favorites"] });
    },
  });

  return {
    favorites: query.data ?? [],
    isLoading: query.isLoading,
    isFavorite: (placeId: string) => ids.has(placeId),
    toggle: (place: FavoriteInput) => mutation.mutate({ place, makeFavorite: !ids.has(place.id) }),
  };
}

type FriendFavoriteRow = { place_id: string; user_id: string; full_name: string | null };

/** Para cada lugar, o primeiro nome dos amigos da tribo que o favoritaram (só quem deixou compartilhar). */
export function useFriendFavorites(placeIds: string[]): Record<string, string[]> {
  const unique = [...new Set(placeIds)].sort().slice(0, 60);
  const query = useQuery({
    queryKey: ["favorites", "friends", unique.join("|")],
    enabled: unique.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const rows = (await rpc<FriendFavoriteRow[]>("friends_favorites", { _place_ids: unique })) ?? [];
      const map: Record<string, string[]> = {};
      for (const row of rows) (map[row.place_id] ??= []).push(firstName(row.full_name));
      return map;
    },
  });
  return query.data ?? {};
}

/** "Favorito de Felipe", "Favorito de Felipe e Matheus", "Favorito de Felipe, Matheus e +2". */
export function friendsLabel(names: string[]): string {
  const unique = [...new Set(names)];
  if (unique.length === 1) return `Favorito de ${unique[0]}`;
  if (unique.length === 2) return `Favorito de ${unique[0]} e ${unique[1]}`;
  return `Favorito de ${unique[0]}, ${unique[1]} e +${unique.length - 2}`;
}

export type TribeFavorite = {
  place_id: string;
  name: string;
  address: string | null;
  group_key: string | null;
  photo_name: string | null;
  maps_url: string | null;
  count: number;
  friends: { id: string; full_name: string | null }[];
};

export const tribeFavoritesQuery = queryOptions({
  queryKey: ["favorites", "tribe"],
  queryFn: async () => (await rpc<TribeFavorite[]>("tribe_favorites")) ?? [],
  staleTime: 60_000,
});
