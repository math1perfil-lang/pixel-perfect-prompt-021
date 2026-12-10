import { Heart } from "lucide-react";
import { friendsLabel, useFavorites, type FavoriteInput } from "@/lib/favorites";
import { cn } from "@/lib/utils";

/** Coração para favoritar um lugar. Funciona também dentro de cartões clicáveis (não abre o cartão ao tocar). */
export function FavoriteButton({ place, className }: { place: FavoriteInput; className?: string }) {
  const { isFavorite, toggle } = useFavorites();
  const on = isFavorite(place.id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Tirar ${place.name} dos favoritos` : `Favoritar ${place.name}`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggle(place);
      }}
      className={cn("grid size-10 place-items-center rounded-full bg-card/90 shadow-card backdrop-blur transition active:scale-90", className)}
    >
      <Heart className={cn("size-5 transition", on ? "fill-primary text-primary" : "text-foreground")} />
    </button>
  );
}

/** Selo "Favorito de Felipe" para lugares que alguém da tribo favoritou. */
export function FriendFavoriteBadge({ names, className }: { names: string[] | undefined; className?: string }) {
  if (!names || names.length === 0) return null;
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full bg-card/90 px-2.5 py-1 text-xs font-semibold text-primary shadow-card backdrop-blur", className)}>
      <Heart className="size-3.5 shrink-0 fill-primary" />
      <span className="truncate">{friendsLabel(names)}</span>
    </span>
  );
}
