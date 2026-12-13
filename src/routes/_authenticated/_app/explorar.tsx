import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronUp, Heart, Search, SlidersHorizontal, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Chip, ErrorBlock, LoadingBlock } from "@/components/rulis/common";
import { FavoriteButton, FriendFavoriteBadge } from "@/components/rulis/FavoriteButton";
import { OriginControl } from "@/components/rulis/WeatherAndOrigin";
import { useOrigin } from "@/hooks/use-origin";
import { GROUP_DOT, GROUP_LABEL, GROUPS, type GroupKey } from "@/lib/constants";
import { useFavorites, useFriendFavorites } from "@/lib/favorites";
import { haversineKm, estimateTravelMinutes } from "@/lib/geo";
import { km } from "@/lib/format";
import { clampNearbyRadiusKm, priceLevelWords, type GooglePlace, type MapSearchArea } from "@/lib/google-places";
import { getPlacePhotoUrl, searchGooglePlaces } from "@/lib/google-places.functions";
import { cn } from "@/lib/utils";

const ActivityMap = lazy(() => import("@/components/rulis/ActivityMap"));

export const Route = createFileRoute("/_authenticated/_app/explorar")({
  head: () => ({
    meta: [
      { title: "Explorar — RULIS" },
      { name: "description", content: "Mapa em tela cheia com lugares reais perto de você: filtros por categoria, distância e favoritos." },
      { property: "og:title", content: "Explorar — RULIS" },
      { property: "og:description", content: "Mapa em tela cheia com lugares reais perto de você." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Explorar,
});

type Filters = {
  groups: GroupKey[];
  radius: number;
  family: boolean;
  free: boolean;
  nightlife: boolean;
};

/** Três posições da folha de baixo: só a alça (minimizada), busca e categorias (normal) ou com a lista (aberta). */
type SheetState = "min" | "peek" | "full";

/** Altura máxima do conteúdo em cada posição (a transição suaviza a abertura e o fechamento). */
const SHEET_MAX_HEIGHT: Record<SheetState, string> = { min: "0px", peek: "20rem", full: "88dvh" };

function priceText(place: GooglePlace): string | null {
  return place.priceRange ? `${place.priceRange} por pessoa` : priceLevelWords(place.priceLevel);
}

/** Cartão do lugar selecionado, no estilo do exemplo: foto à esquerda, dados à direita, coração no canto. */
function SelectedPlaceCard({ place, distanceKm, onClose }: { place: GooglePlace; distanceKm: number; onClose: () => void }) {
  const friends = useFriendFavorites([place.id]);
  const photo = useQuery({
    queryKey: ["place-photo", place.photoName],
    queryFn: () => getPlacePhotoUrl({ data: { photoName: place.photoName!, maxWidth: 400 } }),
    enabled: place.photoName !== null,
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const photoUrl = photo.data?.url ?? null;
  const price = priceText(place);

  return (
    <div className="relative flex overflow-hidden rounded-3xl bg-card shadow-float animate-rise">
      <div className="relative w-28 shrink-0 bg-muted">
        {photoUrl ? (
          <img src={photoUrl} alt={`Foto de ${place.name}`} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />
        ) : (
          <div className="absolute inset-0 grid place-items-center bg-primary-soft text-primary">
            <span className={cn("size-3 rounded-full", GROUP_DOT[place.group_key])} />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1 p-3.5 pr-12">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span className={cn("size-2 rounded-full", GROUP_DOT[place.group_key])} />
          {GROUP_LABEL[place.group_key]}
        </p>
        <p className="mt-0.5 truncate font-display text-base font-bold">{place.name}</p>
        <FriendFavoriteBadge names={friends[place.id]} className="mt-1 bg-primary-soft shadow-none" />
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
          {place.rating != null && (
            <span className="inline-flex items-center gap-1 font-semibold">
              <Star className="size-3.5 fill-warning text-warning" />
              {place.rating.toFixed(1)}
              {place.ratingCount != null && <span className="font-normal text-muted-foreground">({place.ratingCount})</span>}
            </span>
          )}
          {price && <span className="text-muted-foreground">{price}</span>}
        </p>
        <p className="text-xs text-muted-foreground">
          {km(distanceKm)} · ~{estimateTravelMinutes(distanceKm)} min de carro
        </p>
        <Button asChild variant="soft" size="sm" className="mt-2">
          {/* A rota /lugar/$id é gerada automaticamente; o cast evita erro de tipos antes da geração. */}
          <Link to={"/lugar/$id" as never} params={{ id: place.id } as never}>
            Ver perfil <ArrowRight />
          </Link>
        </Button>
      </div>
      <FavoriteButton
        className="absolute right-2 top-2 size-9 bg-muted/70 shadow-none"
        place={{ id: place.id, name: place.name, address: place.address, group: place.group_key, photoName: place.photoName, mapsUrl: place.mapsUrl }}
      />
      <button type="button" aria-label="Fechar" onClick={onClose} className="absolute right-3.5 top-12 text-muted-foreground">
        <X className="size-4" />
      </button>
    </div>
  );
}

function Explorar() {
  const { origin } = useOrigin();
  const favorites = useFavorites();
  const [sheet, setSheet] = useState<SheetState>("peek");
  const [openFilters, setOpenFilters] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [mapArea, setMapArea] = useState<MapSearchArea | null>(null);
  const [text, setText] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [f, setF] = useState<Filters>({ groups: [], radius: 20, family: false, free: false, nightlife: false });
  const touchStartY = useRef<number | null>(null);
  const touchInList = useRef(false);
  const [mounted, setMounted] = useState(false);

  // A tela cheia é desenhada direto no <body>, por cima do cabeçalho do app (logo, favoritos, presente e perfil ficam escondidos).
  useEffect(() => setMounted(true), []);

  const placeRequest = useMemo(() => {
    if (!mapArea) return null;
    const groups = f.groups.length > 0 ? f.groups : f.family ? (["familia"] as GroupKey[]) : [];
    const visibleRadius = Math.min(f.radius, mapArea.viewportRadiusKm);
    return {
      lat: Number(mapArea.center.lat.toFixed(3)),
      lng: Number(mapArea.center.lng.toFixed(3)),
      radiusKm: Math.ceil(clampNearbyRadiusKm(visibleRadius) * 2) / 2,
      groups,
    };
  }, [mapArea, f.radius, f.groups, f.family]);

  const places = useQuery({
    queryKey: ["google-places", placeRequest],
    queryFn: () => searchGooglePlaces({ data: placeRequest! }),
    enabled: placeRequest !== null,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    placeholderData: (previous) => previous,
    retry: false,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const items = useMemo(() => {
    const needle = text.trim().toLowerCase();
    return (places.data?.places ?? []).filter((place) => {
      if (f.free && place.priceLevel !== 0) return false;
      if (f.family && place.group_key !== "familia") return false;
      if (f.nightlife && !place.types.some((type) => type === "bar" || type === "night_club")) return false;
      if (onlyFavorites && !favorites.isFavorite(place.id)) return false;
      if (needle && !`${place.name} ${place.address ?? ""}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [places.data, f.free, f.family, f.nightlife, onlyFavorites, text, favorites]);

  const selectedPlace = items.find((place) => place.id === selected) ?? null;

  const toggleGroup = (group: GroupKey) =>
    setF({ ...f, groups: f.groups.includes(group) ? f.groups.filter((item) => item !== group) : [...f.groups, group] });
  const filterCount = f.groups.length + [f.family, f.free, f.nightlife].filter(Boolean).length + (f.radius !== 20 ? 1 : 0);
  const radiusKm = placeRequest?.radiusKm ?? f.radius;

  const up = () => setSheet((s) => (s === "min" ? "peek" : "full"));
  const down = () => setSheet((s) => (s === "full" ? "peek" : "min"));

  const screen = (
    <div className="fixed inset-0 z-30 flex flex-col bg-background lg:left-64">
      {/* Mapa em tela cheia (ocupa tudo acima da folha de baixo). */}
      <div className="relative min-h-0 flex-1">
        <ClientOnly fallback={<LoadingBlock label="Carregando Google Maps…" />}>
          <Suspense fallback={<LoadingBlock label="Carregando Google Maps…" />}>
            <ActivityMap items={items} origin={origin} maxRadiusKm={f.radius} selectedId={selected} onSelect={setSelected} onAreaChange={setMapArea} />
          </Suspense>
        </ClientOnly>

        {/* Botão flutuante de filtros */}
        <div className="pointer-events-none absolute right-3 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-10 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setOpenFilters(true)}
            aria-label="Filtros"
            className="pointer-events-auto relative grid size-12 place-items-center rounded-full bg-card shadow-float transition active:scale-95"
          >
            <SlidersHorizontal className="size-5" />
            {filterCount > 0 && (
              <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{filterCount}</span>
            )}
          </button>
        </div>

        {places.isFetching && (
          <div className="absolute left-1/2 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-10 -translate-x-1/2 rounded-full bg-card/95 px-4 py-2 text-xs font-medium shadow-card backdrop-blur" role="status">
            Atualizando lugares…
          </div>
        )}
        {places.error && (
          <div className="absolute inset-x-3 top-[calc(env(safe-area-inset-top,0px)+3.5rem)] z-10 mx-auto max-w-lg">
            <ErrorBlock error={places.error} onRetry={() => places.refetch()} />
          </div>
        )}

        {/* Lugar selecionado: flutua logo acima da folha */}
        {selectedPlace && sheet !== "full" && (
          <div className="absolute inset-x-3 bottom-8 z-10 md:left-auto md:right-4 md:w-[26rem]">
            <SelectedPlaceCard place={selectedPlace} distanceKm={haversineKm(origin, selectedPlace)} onClose={() => setSelected(null)} />
          </div>
        )}
      </div>

      {/* Folha de baixo. Arraste para baixo para minimizar tudo e para cima para voltar. A barra do app flutua por cima. */}
      <div
        className="relative z-20 -mt-5 rounded-t-[2rem] bg-card shadow-[0_-10px_30px_rgba(60,30,20,0.12)]"
        onTouchStart={(event) => {
          touchStartY.current = event.touches[0]?.clientY ?? null;
          touchInList.current = (event.target as HTMLElement).closest("[data-sheet-list]") !== null;
        }}
        onTouchEnd={(event) => {
          const start = touchStartY.current;
          const end = event.changedTouches[0]?.clientY;
          touchStartY.current = null;
          if (start == null || end == null || touchInList.current) return;
          if (start - end > 40) up();
          else if (end - start > 40) down();
        }}
      >
        <div className="px-4 pt-2">
          <button
            type="button"
            onClick={() => setSheet((s) => (s === "min" ? "peek" : s === "full" ? "peek" : "min"))}
            aria-label={sheet === "min" ? "Abrir busca e lugares" : "Minimizar"}
            aria-expanded={sheet !== "min"}
            className="mx-auto block px-10 py-2.5"
          >
            <span className="block h-1.5 w-12 rounded-full bg-foreground/20" />
          </button>
        </div>

        <div className="overflow-hidden px-4 transition-[max-height] duration-300 ease-out" style={{ maxHeight: SHEET_MAX_HEIGHT[sheet] }} aria-hidden={sheet === "min"}>
          <div className="flex items-center gap-2 pt-1">
            <label className="flex h-12 flex-1 items-center gap-2 rounded-full border bg-background px-4">
              <Search className="size-5 shrink-0 text-muted-foreground" />
              <input
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Buscar lugares aqui"
                aria-label="Buscar lugares"
                tabIndex={sheet === "min" ? -1 : 0}
                className="w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
            </label>
            <button
              type="button"
              aria-pressed={onlyFavorites}
              tabIndex={sheet === "min" ? -1 : 0}
              onClick={() => setOnlyFavorites((v) => !v)}
              className={cn("inline-flex h-12 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition", onlyFavorites ? "border-primary bg-primary-soft text-primary" : "bg-background")}
            >
              <Heart className={cn("size-4", onlyFavorites && "fill-primary")} /> Favoritos
            </button>
          </div>

          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 scrollbar-none">
            <Chip active={f.groups.length === 0} onClick={() => setF({ ...f, groups: [] })}>Tudo</Chip>
            {GROUPS.filter((group) => group.key !== "social").map((group) => (
              <Chip key={group.key} active={f.groups.includes(group.key)} onClick={() => toggleGroup(group.key)}>
                <span className={cn("size-2 rounded-full", GROUP_DOT[group.key])} /> {group.short}
              </Chip>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <OriginControl />
            <p className="text-xs text-muted-foreground">
              {items.length} {items.length === 1 ? "lugar" : "lugares"} em até {radiusKm} km
            </p>
          </div>

          {sheet === "full" ? (
            <div data-sheet-list className="mt-4 max-h-[42dvh] space-y-2 overflow-y-auto pr-1">
              {items.length === 0 ? (
                <p className="rounded-2xl bg-secondary p-4 text-center text-sm text-muted-foreground">Nenhum lugar encontrado. Mova o mapa, aumente o raio ou limpe a busca.</p>
              ) : (
                items.map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => {
                      setSelected(place.id);
                      setSheet("peek");
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition hover:border-primary/40"
                  >
                    <span className={cn("size-2.5 shrink-0 rounded-full", GROUP_DOT[place.group_key])} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{place.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {km(haversineKm(origin, place))}
                        {priceText(place) ? ` · ${priceText(place)}` : ""}
                      </span>
                    </span>
                    {place.rating != null && (
                      <span className="inline-flex items-center gap-1 text-sm font-semibold">
                        <Star className="size-3.5 fill-warning text-warning" />
                        {place.rating.toFixed(1)}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          ) : (
            items.length > 0 && (
              <button type="button" onClick={() => setSheet("full")} tabIndex={sheet === "min" ? -1 : 0} className="mx-auto mt-3 flex items-center gap-1 text-xs font-semibold text-primary">
                <ChevronUp className="size-4" /> Ver a lista
              </button>
            )
          )}
        </div>

        {/* Espaço da barra flutuante do app */}
        <div className="h-[calc(env(safe-area-inset-bottom,0px)+6.5rem)]" aria-hidden="true" />
      </div>

      <Sheet open={openFilters} onOpenChange={setOpenFilters}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-[2rem]">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">Filtros</SheetTitle>
          </SheetHeader>
          <div className="space-y-6 px-4 pb-8">
            <div>
              <p className="mb-2 font-semibold">Raio de busca: {f.radius} km</p>
              <Slider min={1} max={50} step={1} value={[f.radius]} onValueChange={([value]) => setF({ ...f, radius: value ?? 20 })} aria-label="Raio de busca" />
              <p className="mt-2 text-xs text-muted-foreground">A busca por proximidade do Google vai até 50 km.</p>
            </div>
            <div>
              <p className="mb-2 font-semibold">Mais opções</p>
              <div className="flex flex-wrap gap-2">
                <Chip active={f.free} onClick={() => setF({ ...f, free: !f.free })}>Gratuito</Chip>
                <Chip active={f.family} onClick={() => setF({ ...f, family: !f.family })}>Familiar</Chip>
                <Chip active={f.nightlife} onClick={() => setF({ ...f, nightlife: !f.nightlife })}>Vida noturna</Chip>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => setF({ groups: [], radius: 20, family: false, free: false, nightlife: false })}>Limpar</Button>
              <Button variant="hero" className="flex-1" onClick={() => setOpenFilters(false)}>Ver {items.length} lugares</Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );

  return mounted ? createPortal(screen, document.body) : null;
}
