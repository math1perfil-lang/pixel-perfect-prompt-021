import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/rulis/common";
import { FavoriteButton } from "@/components/rulis/FavoriteButton";
import { GROUP_DOT, GROUP_LABEL, type GroupKey } from "@/lib/constants";
import { friendsLabel, tribeFavoritesQuery, useFavorites } from "@/lib/favorites";
import { getPlacePhotoUrl } from "@/lib/google-places.functions";
import { updateProfile } from "@/lib/profile-save";
import { profileQuery, qk } from "@/lib/queries";
import { firstName } from "@/lib/tribe";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/favoritos")({
  head: () => ({
    meta: [
      { title: "Favoritos — RULIS" },
      { name: "description", content: "Seus lugares favoritos e os favoritos da sua tribo." },
    ],
  }),
  component: Favoritos,
});

type Row = { place_id: string; name: string; address: string | null; group_key: string | null; photo_name: string | null };

function Thumb({ photoName }: { photoName: string | null }) {
  const photo = useQuery({
    queryKey: ["place-photo", photoName],
    queryFn: () => getPlacePhotoUrl({ data: { photoName: photoName!, maxWidth: 240 } }),
    enabled: photoName !== null,
    staleTime: 30 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const url = photo.data?.url ?? null;
  return (
    <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-primary-soft text-primary">
      {url ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" /> : <Heart className="size-6" />}
    </span>
  );
}

function PlaceRow({ row, note, mine }: { row: Row; note?: string; mine?: boolean }) {
  const group = row.group_key && row.group_key in GROUP_LABEL ? (row.group_key as GroupKey) : null;
  return (
    <div className="relative flex items-center gap-3 rounded-3xl bg-card p-3 shadow-card">
      <Link
        // A rota /lugar/$id é gerada automaticamente; o cast evita erro de tipos antes da geração.
        to={"/lugar/$id" as never}
        params={{ id: row.place_id } as never}
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <Thumb photoName={row.photo_name} />
        <span className="min-w-0">
          <span className="block truncate font-display text-base font-bold">{row.name}</span>
          {group && (
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("size-2 rounded-full", GROUP_DOT[group])} /> {GROUP_LABEL[group]}
            </span>
          )}
          {row.address && (
            <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="size-3 shrink-0" />
              <span className="truncate">{row.address}</span>
            </span>
          )}
          {note && <span className="mt-1 block truncate text-xs font-semibold text-primary">{note}</span>}
        </span>
      </Link>
      {mine && (
        <FavoriteButton
          className="shrink-0 border"
          place={{ id: row.place_id, name: row.name, address: row.address, group: row.group_key, photoName: row.photo_name }}
        />
      )}
    </div>
  );
}

function Favoritos() {
  const qc = useQueryClient();
  const profile = useQuery(profileQuery);
  const mine = useFavorites();
  const tribe = useQuery(tribeFavoritesQuery);

  const shareFavorites = ((profile.data ?? {}) as Record<string, unknown>)["share_favorites"] !== false;

  async function setShare(value: boolean) {
    try {
      await updateProfile({ share_favorites: value } as never);
      await qc.invalidateQueries({ queryKey: qk.profile });
      toast.success(value ? "Sua tribo vê seus favoritos." : "Seus favoritos ficam só com você.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar.");
    }
  }

  return (
    <div className="space-y-8 pb-6">
      <PageHeader eyebrow="RULIS" title="Favoritos." />

      <div className="flex items-start justify-between gap-4 rounded-3xl bg-card p-4 shadow-card">
        <div>
          <p className="text-sm font-semibold">Mostrar meus favoritos à tribo</p>
          <p className="text-xs text-muted-foreground">Quem está na sua tribo vê “Favorito de {firstName(profile.data?.full_name)}” nos lugares que você favoritou.</p>
        </div>
        <Switch checked={shareFavorites} onCheckedChange={(value) => void setShare(value)} aria-label="Mostrar meus favoritos à tribo" />
      </div>

      <section>
        <h2 className="font-display text-xl font-extrabold">Meus favoritos</h2>
        <div className="mt-3 space-y-2">
          {mine.isLoading ? (
            <LoadingBlock label="Carregando seus favoritos…" />
          ) : mine.favorites.length === 0 ? (
            <EmptyState icon={<Heart className="size-5" />} title="Nenhum favorito ainda">
              Toque no coração dos lugares para guardá-los aqui.
            </EmptyState>
          ) : (
            mine.favorites.map((fav) => <PlaceRow key={fav.place_id} row={fav} mine />)
          )}
        </div>
      </section>

      <section>
        <h2 className="font-display text-xl font-extrabold">Favoritos da tribo</h2>
        <div className="mt-3 space-y-2">
          {tribe.isLoading ? (
            <LoadingBlock label="Olhando a tribo…" />
          ) : tribe.error ? (
            <ErrorBlock error={tribe.error} onRetry={() => tribe.refetch()} />
          ) : (tribe.data ?? []).length === 0 ? (
            <EmptyState icon={<Heart className="size-5" />} title="Nada por aqui ainda">
              Quando amigos da sua tribo favoritarem lugares, eles aparecem aqui.
            </EmptyState>
          ) : (
            tribe.data!.map((fav) => <PlaceRow key={fav.place_id} row={fav} note={friendsLabel(fav.friends.map((f) => firstName(f.full_name)))} />)
          )}
        </div>
      </section>
    </div>
  );
}
