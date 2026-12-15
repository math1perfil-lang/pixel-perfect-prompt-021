import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronUp, Heart, Loader2, LocateFixed, Minus, Plus, Search, SlidersHorizontal, Star, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Chip, ErrorBlock, LoadingBlock } from "@/components/rulis/common";
import type { MapControls } from "@/components/rulis/ActivityMap";
import { FavoriteButton, FriendFavoriteBadge } from "@/components/rulis/FavoriteButton";
import { Logo } from "@/components/rulis/Logo";
import { OriginControl } from "@/components/rulis/WeatherAndOrigin";
import { useOrigin } from "@/hooks/use-origin";
import { GROUP_DOT, GROUP_LABEL, GROUPS, type GroupKey } from "@/lib/constants";
import { useFavorites, useFriendFavorites } from "@/lib/favorites";
import type { LatLng } from "@/lib/geo";
import { haversineKm, estimateTravelMinutes } from "@/lib/geo";
import { km } from "@/lib/format";
import { clampNearbyRadiusKm, priceLevelWords, type GooglePlace, type MapSearchArea } from "@/lib/google-places";
import { getPlacePhotoUrl, searchGooglePlaces } from "@/lib/google-places.functions";
import { searchPlacesText } from "@/lib/place-search.functions";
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

/** Palavras da busca que indicam o tipo de lugar, para pintar os pontos com a cor certa. */
const SEARCH_GROUP_RULES: [RegExp, GroupKey][] = [
  [/trilh|praia|parque|natureza|cachoeira|mirante|lagoa|dunas|trekking|ilha|reserva|cânion|canion/i, "natureza"],
  [/restaurante|comida|almoço|almoco|jantar|pizza|hamb|sushi|churrasc|café|cafe|padaria|bar\b|bares|cervej|chopp|gastronom|lanche/i, "gastronomia"],
  [/cinema|show|teatro|balada|festa|boliche|parque de diversão|parque de diversao|shopping/i, "entretenimento"],
  [/academia|esporte|surf|corrida|bike|quadra|futebol|escalada/i, "esporte"],
  [/museu|galeria|cultura|centro hist|exposição|exposicao|feira|artesanato|livraria/i, "cultura"],
  [/parquinho|criança|crianca|família|familia|zoo|aquário|aquario|infantil/i, "familia"],
];

/** Descobre a categoria pela busca digitada ("trilhas em Garopaba" → natureza). */
function groupForSearch(query: string): GroupKey | null {
  const rule = SEARCH_GROUP_RULES.find(([pattern]) => pattern.test(query));
  return rule ? rule[1] : null;
}

function priceText(place: GooglePlace): string | null {
  return place.priceRange ? `${place.priceRange} por pessoa` : priceLevelWords(place.priceLevel);
}

/** Cartão do lugar selecionado: foto no topo, dados embaixo, "Ver perfil" e coração. */
function SelectedPlaceCard({ place, distanceKm, onClose }: { place: GooglePlace; distanceKm: number; onClose: () => void }) {
  const friends = useFriendFavorites([place.id]);
  const photo = useQuery({
    queryKey: ["place-photo", place.photoName],
    queryFn: () => getPlacePhotoUrl({ data: { photoName: place.photoName!, maxWidth: 640 } }),
    enabled: place.photoName !== null,
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const photoUrl = photo.data?.url ?? null;
  const price = priceText(place);

  return (
    <div className="relative overflow-hidden rounded-3xl bg-card shadow-float animate-rise">
      {place.photoName && (
        <div className="relative h-28 bg-muted">
          {photoUrl && <img src={photoUrl} alt={`Foto de ${place.name}`} loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />}
          {photoUrl && (
            <span className="absolute bottom-1.5 left-2 rounded-full bg-ink/60 px-2 py-0.5 text-[10px] font-medium text-ink-foreground backdrop-blur">Foto: Google Maps</span>
          )}
        </div>
      )}
      <button
        type="button"
        aria-label="Fechar"
        onClick={onClose}
        className={cn("absolute right-3 top-3 z-10 text-muted-foreground", place.photoName && "rounded-full bg-card/90 p-1.5 shadow-card")}
      >
        <X className="size-4" />
      </button>
      <div className="p-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold">
          <span className={cn("size-2 rounded-full", GROUP_DOT[place.group_key])} />
          {GROUP_LABEL[place.group_key]} · Google
        </p>
        <p className="mt-1 pr-6 font-display text-lg font-bold">{place.name}</p>
        <FriendFavoriteBadge names={friends[place.id]} className="mt-1.5 bg-primary-soft shadow-none" />
        {place.rating != null && (
          <p className="mt-1 flex items-center gap-1 text-sm font-medium">
            <Star className="size-4 fill-warning text-warning" />
            {place.rating.toFixed(1)}
            {place.ratingCount != null && <span className="text-muted-foreground">({place.ratingCount} avaliações)</span>}
          </p>
        )}
        {price && <p className="mt-1 text-sm font-medium text-muted-foreground">{price}</p>}
        {place.address && <p className="mt-1 text-sm text-muted-foreground">{place.address}</p>}
        <p className="mt-1 text-sm text-muted-foreground">
          {km(distanceKm)} · ~{estimateTravelMinutes(distanceKm)} min de carro (estimativa)
        </p>
        <div className="mt-3 flex items-center gap-2">
          <Button asChild variant="soft" size="sm">
            {/* A rota /lugar/$id é gerada automaticamente; o cast evita erro de tipos antes da geração. */}
            <Link to={"/lugar/$id" as never} params={{ id: place.id } as never}>
              Ver perfil <ArrowRight />
            </Link>
          </Button>
          <FavoriteButton
            className="size-9 border"
            place={{ id: place.id, name: place.name, address: place.address, group: place.group_key, photoName: place.photoName, mapsUrl: place.mapsUrl }}
          />
        </div>
      </div>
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
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [f, setF] = useState<Filters>({ groups: [], radius: 20, family: false, free: false, nightlife: false });
  const touchStartY = useRef<number | null>(null);
  const touchInList = useRef(false);
  const [mounted, setMounted] = useState(false);
  const mapApi = useRef<MapControls | null>(null);
  const [userPos, setUserPos] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);

  // A tela cheia é desenhada direto no <body>, por cima do cabeçalho do app (favoritos, presente e perfil ficam escondidos; o logo fica no canto).
  useEffect(() => setMounted(true), []);

  const onMapReady = useCallback((controls: MapControls) => {
    mapApi.current = controls;
  }, []);

  /** Leva o mapa até onde a pessoa está agora, em tempo real, e marca o ponto azul. */
  function goToMyLocation() {
    if (!("geolocation" in navigator)) {
      toast.error("Este aparelho não consegue descobrir a localização.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (result) => {
        const here = { lat: result.coords.latitude, lng: result.coords.longitude };
        setUserPos(here);
        mapApi.current?.focus(here, 16);
        setLocating(false);
      },
      (error) => {
        setLocating(false);
        toast.error(
          error.code === error.PERMISSION_DENIED
            ? "Permita o acesso à localização para o app nos ajustes do aparelho."
            : "Não consegui descobrir onde você está agora. Tente de novo.",
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 15_000 },
    );
  }

  const searching = query.length >= 2;
  const searchGroup = searching ? groupForSearch(query) : null;

  // Busca livre: qualquer cidade ("trilhas em Garopaba"). O ponto de partida só dá preferência aos mais próximos.
  const search = useQuery({
    queryKey: ["map-search", query, origin.lat.toFixed(2), origin.lng.toFixed(2)],
    enabled: searching,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: () => searchPlacesText({ data: { query, lat: origin.lat, lng: origin.lng } }),
  });

  const searchItems = useMemo<GooglePlace[]>(() => {
    const group: GroupKey = searchGroup ?? "entretenimento";
    return (search.data?.places ?? [])
      .filter((p) => p.lat != null && p.lng != null)
      .map((p) => ({
        id: p.id,
        name: p.name,
        address: p.address,
        lat: p.lat!,
        lng: p.lng!,
        group_key: group,
        types: [],
        rating: p.rating,
        ratingCount: p.ratingCount,
        mapsUrl: p.mapsUrl,
        priceLevel: null,
        priceRange: null,
        photoName: p.photoName,
      }));
  }, [search.data, searchGroup]);

  // O mapa se ajusta aos pontos da busca (começa pelo primeiro resultado, que é o mais relevante).
  const mapCenter = searching && searchItems.length > 0 ? { lat: searchItems[0]!.lat, lng: searchItems[0]!.lng } : origin;

  const placeRequest = useMemo(() => {
    if (!mapArea || searching) return null;
    const groups = f.groups.length > 0 ? f.groups : f.family ? (["familia"] as GroupKey[]) : [];
    const visibleRadius = Math.min(f.radius, mapArea.viewportRadiusKm);
    return {
      lat: Number(mapArea.center.lat.toFixed(3)),
      lng: Number(mapArea.center.lng.toFixed(3)),
      radiusKm: Math.ceil(clampNearbyRadiusKm(visibleRadius) * 2) / 2,
      groups,
    };
  }, [mapArea, f.radius, f.groups, f.family, searching]);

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

  const nearbyItems = useMemo(() => {
    return (places.data?.places ?? []).filter((place) => {
      if (f.free && place.priceLevel !== 0) return false;
      if (f.family && place.group_key !== "familia") return false;
      if (f.nightlife && !place.types.some((type) => type === "bar" || type === "night_club")) return false;
      if (onlyFavorites && !favorites.isFavorite(place.id)) return false;
      return true;
    });
  }, [places.data, f.free, f.family, f.nightlife, onlyFavorites, favorites]);

  const items = useMemo(() => {
    const base = searching ? searchItems : nearbyItems;
    return onlyFavorites ? base.filter((p) => favorites.isFavorite(p.id)) : base;
  }, [searching, searchItems, nearbyItems, onlyFavorites, favorites]);

  const selectedPlace = items.find((place) => place.id === selected) ?? null;

  function runSearch(text: string) {
    const clean = text.trim();
    setQuery(clean.length >= 2 ? clean : "");
    setSelected(null);
  }

  function clearSearch() {
    setDraft("");
    setQuery("");
    setSelected(null);
  }

  const toggleGroup = (group: GroupKey) => {
    clearSearch();
    setF({ ...f, groups: f.groups.includes(group) ? f.groups.filter((item) => item !== group) : [...f.groups, group] });
  };
  const filterCount = f.groups.length + [f.family, f.free, f.nightlife].filter(Boolean).length + (f.radius !== 20 ? 1 : 0);
  const radiusKm = placeRequest?.radiusKm ?? f.radius;

  const up = () => setSheet((s) => (s === "min" ? "peek" : "full"));
  const down = () => setSheet((s) => (s === "full" ? "peek" : "min"));

  const screen = (
    <div className="fixed inset-0 z-30 flex flex-col bg-background lg:left-64">
      {/* Mapa em tela cheia: continua POR BAIXO da folha, que o cobre e esconde o seu fim. */}
      <div className="relative min-h-0 flex-1">
        <ClientOnly fallback={<LoadingBlock label="Carregando Google Maps…" />}>
          <Suspense fallback={<LoadingBlock label="Carregando Google Maps…" />}>
            <ActivityMap
              items={items}
              origin={mapCenter}
              maxRadiusKm={f.radius}
              selectedId={selected}
              onSelect={setSelected}
              onAreaChange={setMapArea}
              onReady={onMapReady}
              userPosition={userPos}
            />
          </Suspense>
        </ClientOnly>

        {/* Logo no canto superior esquerdo, como no restante do app */}
        <div className="pointer-events-none absolute left-5 top-[calc(env(safe-area-inset-top,0px)+1rem)] z-10">
          <Logo />
        </div>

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

        {(places.isFetching || search.isFetching) && (
          <div className="absolute left-1/2 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-10 -translate-x-1/2 rounded-full bg-card/95 px-4 py-2 text-xs font-medium shadow-card backdrop-blur" role="status">
            {search.isFetching ? "Procurando lugares…" : "Atualizando lugares…"}
          </div>
        )}
        {(places.error || search.error) && (
          <div className="absolute inset-x-3 top-[calc(env(safe-area-inset-top,0px)+3.5rem)] z-10 mx-auto max-w-lg">
            <ErrorBlock error={(search.error ?? places.error)!} onRetry={() => (searching ? search.refetch() : places.refetch())} />
          </div>
        )}

        {/*
          Pilha de baixo, colada na folha (que cobre os 2,5rem finais do mapa): os botões do mapa e, se houver, o cartão do lugar.
          Como o mapa encolhe ou cresce junto com a folha, os botões sobem e descem com ela, sempre visíveis.
        */}
        {sheet !== "full" && (
          <div className="pointer-events-none absolute inset-x-3 bottom-[3.75rem] z-10 flex flex-col items-end gap-3 md:left-auto md:right-4 md:w-[26rem]">
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <button
                type="button"
                onClick={goToMyLocation}
                disabled={locating}
                aria-label="Ir para a minha localização"
                className="grid size-12 place-items-center rounded-full bg-card shadow-float transition active:scale-95 disabled:opacity-70"
              >
                {locating ? <Loader2 className="size-5 animate-spin" /> : <LocateFixed className={cn("size-5", userPos && "text-[#2563eb]")} />}
              </button>
              <div className="flex flex-col overflow-hidden rounded-full bg-card shadow-float">
                <button type="button" onClick={() => mapApi.current?.zoomIn()} aria-label="Aproximar" className="grid size-12 place-items-center transition active:bg-muted">
                  <Plus className="size-5" />
                </button>
                <span className="mx-3 block h-px bg-border" aria-hidden="true" />
                <button type="button" onClick={() => mapApi.current?.zoomOut()} aria-label="Afastar" className="grid size-12 place-items-center transition active:bg-muted">
                  <Minus className="size-5" />
                </button>
              </div>
            </div>
            {selectedPlace && (
              <div className="pointer-events-auto w-full">
                <SelectedPlaceCard place={selectedPlace} distanceKm={haversineKm(origin, selectedPlace)} onClose={() => setSelected(null)} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Folha de baixo. Sobe 2,5rem por cima do mapa, mais que o raio das pontas, então o mapa preenche os cantos arredondados. */}
      <div
        className="relative z-20 -mt-10 rounded-t-[2rem] bg-card shadow-[0_-10px_30px_rgba(60,30,20,0.12)]"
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
            <form
              className="flex h-12 flex-1 items-center gap-2 rounded-full border bg-background px-4"
              onSubmit={(event) => {
                event.preventDefault();
                runSearch(draft);
              }}
            >
              <Search className="size-5 shrink-0 text-muted-foreground" />
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Buscar: trilhas em Garopaba…"
                aria-label="Buscar lugares"
                enterKeyHint="search"
                tabIndex={sheet === "min" ? -1 : 0}
                className="w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
              {(draft || query) && (
                <button type="button" onClick={clearSearch} aria-label="Limpar busca" className="shrink-0 text-muted-foreground">
                  <X className="size-4" />
                </button>
              )}
            </form>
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
            <Chip active={f.groups.length === 0 && !searching} onClick={() => { clearSearch(); setF({ ...f, groups: [] }); }}>Tudo</Chip>
            {GROUPS.filter((group) => group.key !== "social").map((group) => (
              <Chip key={group.key} active={f.groups.includes(group.key) && !searching} onClick={() => toggleGroup(group.key)}>
                <span className={cn("size-2 rounded-full", GROUP_DOT[group.key])} /> {group.short}
              </Chip>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <OriginControl />
            <p className="text-xs text-muted-foreground">
              {searching
                ? `${items.length} ${items.length === 1 ? "resultado" : "resultados"} para “${query}”`
                : `${items.length} ${items.length === 1 ? "lugar" : "lugares"} em até ${radiusKm} km`}
            </p>
          </div>

          {sheet === "full" ? (
            <div data-sheet-list className="mt-4 max-h-[42dvh] space-y-2 overflow-y-auto pr-1">
              {items.length === 0 ? (
                <p className="rounded-2xl bg-secondary p-4 text-center text-sm text-muted-foreground">
                  {searching ? "Nenhum lugar encontrado para essa busca. Tente outro termo." : "Nenhum lugar encontrado. Mova o mapa, aumente o raio ou limpe a busca."}
                </p>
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
              <p className="mt-2 text-xs text-muted-foreground">A busca por proximidade do Google vai até 50 km. Na busca por texto, o raio não limita o resultado.</p>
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
