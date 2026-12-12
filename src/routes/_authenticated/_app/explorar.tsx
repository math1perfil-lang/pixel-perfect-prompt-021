import { lazy, Suspense, useMemo, useState } from "react";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, List, Map as MapIcon, SlidersHorizontal, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ActivityCard } from "@/components/rulis/ActivityCard";
import { Chip, EmptyState, ErrorBlock, LoadingBlock } from "@/components/rulis/common";
import { FavoriteButton, FriendFavoriteBadge } from "@/components/rulis/FavoriteButton";
import { OriginControl } from "@/components/rulis/WeatherAndOrigin";
import { useRecoBase } from "@/hooks/use-reco";
import { useOrigin } from "@/hooks/use-origin";
import { GROUP_DOT, GROUP_LABEL, GROUPS, type GroupKey } from "@/lib/constants";
import { useFriendFavorites } from "@/lib/favorites";
import { haversineKm, estimateTravelMinutes } from "@/lib/geo";
import { km } from "@/lib/format";
import { clampNearbyRadiusKm, priceLevelWords, type MapSearchArea } from "@/lib/google-places";
import { getPlacePhotoUrl, searchGooglePlaces } from "@/lib/google-places.functions";
import { cn } from "@/lib/utils";

const ActivityMap = lazy(() => import("@/components/rulis/ActivityMap"));

export const Route = createFileRoute("/_authenticated/_app/explorar")({
  head: () => ({
    meta: [
      { title: "Explorar — RULIS" },
      { name: "description", content: "Mapa e lista de experiências perto de você, com filtros por distância, preço e duração." },
      { property: "og:title", content: "Explorar — RULIS" },
      { property: "og:description", content: "Mapa e lista de experiências perto de você." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Explorar,
});

type Filters = {
  groups: GroupKey[];
  radius: number;
  maxPrice: number | null;
  maxDuration: number | null;
  setting: "any" | "indoor" | "outdoor";
  company: "any" | "solo" | "group";
  family: boolean;
  free: boolean;
  nightlife: boolean;
  different: boolean;
};

function Explorar() {
  const reco = useRecoBase();
  const { origin } = useOrigin();
  const [view, setView] = useState<"map" | "list">("map");
  const [openFilters, setOpenFilters] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [mapArea, setMapArea] = useState<MapSearchArea | null>(null);
  const [f, setF] = useState<Filters>({
    groups: [],
    radius: 20,
    maxPrice: null,
    maxDuration: null,
    setting: "any",
    company: "any",
    family: false,
    free: false,
    nightlife: false,
    different: false,
  });

  const items = useMemo(() => {
    return reco.activities
      .map((a) => {
        const d = a.lat != null && a.lng != null ? haversineKm(origin, { lat: a.lat, lng: a.lng }) : null;
        return { a, d, t: d != null ? estimateTravelMinutes(d) : null };
      })
      .filter(({ a, d }) => {
        if (d != null && d > f.radius) return false;
        if (f.groups.length && !f.groups.includes(a.group_key as GroupKey)) return false;
        if (f.free && a.price_level !== 0) return false;
        if (f.maxPrice != null && (a.price_level == null || a.price_level > f.maxPrice)) return false;
        if (f.maxDuration != null && a.duration_min_minutes > f.maxDuration) return false;
        if (f.setting === "indoor" && !a.indoor) return false;
        if (f.setting === "outdoor" && a.indoor) return false;
        if (f.company === "solo" && !a.solo_friendly) return false;
        if (f.company === "group" && !a.group_friendly) return false;
        if (f.family && !a.family_friendly) return false;
        if (f.nightlife && !a.best_periods.includes("night")) return false;
        if (f.different && reco.ctx?.interestGroups.has(a.group_key)) return false;
        return true;
      })
      .sort((x, y) => (x.d ?? 99) - (y.d ?? 99));
  }, [reco.activities, reco.ctx, origin, f]);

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
    enabled: view === "map" && placeRequest !== null,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    placeholderData: (previous) => previous,
    retry: false,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const googleItems = useMemo(() => {
    return (places.data?.places ?? []).filter((place) => {
      if (f.free && place.priceLevel !== 0) return false;
      if (f.family && place.group_key !== "familia") return false;
      if (f.nightlife && !place.types.some((type) => type === "bar" || type === "night_club")) return false;
      if (f.different && reco.ctx?.interestGroups.has(place.group_key)) return false;
      return true;
    });
  }, [places.data, f.free, f.family, f.nightlife, f.different, reco.ctx]);

  const selectedPlace = googleItems.find((place) => place.id === selected);
  const selectedDistance = selectedPlace ? haversineKm(origin, selectedPlace) : null;
  // Amigos da tribo que favoritaram o lugar selecionado.
  const friendFavorites = useFriendFavorites(selectedPlace ? [selectedPlace.id] : []);
  // Média de gasto por pessoa (quando o Google informa); sem ela, só o nível de preço em palavras.
  const selectedPrice = selectedPlace ? (selectedPlace.priceRange ? `${selectedPlace.priceRange} por pessoa` : priceLevelWords(selectedPlace.priceLevel)) : null;

  // Thumbnail of the selected place (the Google photo URL is resolved on the server).
  const photoName = selectedPlace?.photoName ?? null;
  const photo = useQuery({
    queryKey: ["place-photo", photoName],
    queryFn: () => getPlacePhotoUrl({ data: { photoName: photoName!, maxWidth: 640 } }),
    enabled: photoName !== null,
    staleTime: 1000 * 60 * 30,
    gcTime: 1000 * 60 * 60,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const photoUrl = photo.data?.url ?? null;

  const toggleGroup = (group: GroupKey) =>
    setF({ ...f, groups: f.groups.includes(group) ? f.groups.filter((item) => item !== group) : [...f.groups, group] });
  const activeCount =
    f.groups.length + (f.maxPrice != null ? 1 : 0) + (f.maxDuration != null ? 1 : 0) + (f.setting !== "any" ? 1 : 0) + (f.company !== "any" ? 1 : 0) + [f.family, f.free, f.nightlife, f.different].filter(Boolean).length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Explorar</p>
          <h1 className="text-3xl font-extrabold md:text-4xl">Tem coisa boa acontecendo por perto.</h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full border bg-card p-1">
            <button className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold", view === "map" && "bg-ink text-ink-foreground")} onClick={() => setView("map")} aria-pressed={view === "map"}>
              <MapIcon className="size-4" /> Mapa
            </button>
            <button className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold", view === "list" && "bg-ink text-ink-foreground")} onClick={() => setView("list")} aria-pressed={view === "list"}>
              <List className="size-4" /> Lista
            </button>
          </div>
          <Button variant="outline" size="sm" onClick={() => setOpenFilters(true)}>
            <SlidersHorizontal /> Filtros{activeCount > 0 && ` (${activeCount})`}
          </Button>
        </div>
      </div>

      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 scrollbar-none md:mx-0 md:px-0">
        <Chip active={f.groups.length === 0 && !f.free && !f.nightlife && !f.family && !f.different} onClick={() => setF({ ...f, groups: [], free: false, nightlife: false, family: false, different: false })}>Tudo</Chip>
        {GROUPS.filter((group) => group.key !== "social").map((group) => (
          <Chip key={group.key} active={f.groups.includes(group.key)} onClick={() => toggleGroup(group.key)}>
            <span className={cn("size-2 rounded-full", GROUP_DOT[group.key])} /> {group.short}
          </Chip>
        ))}
        <Chip active={f.free} onClick={() => setF({ ...f, free: !f.free })}>Gratuito</Chip>
        <Chip active={f.family} onClick={() => setF({ ...f, family: !f.family })}>Familiar</Chip>
        <Chip active={f.nightlife} onClick={() => setF({ ...f, nightlife: !f.nightlife })}>Vida noturna</Chip>
        <Chip active={f.different} onClick={() => setF({ ...f, different: !f.different })}>Experiências diferentes</Chip>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <OriginControl />
        <p className="text-xs text-muted-foreground">
          {view === "map"
            ? `${googleItems.length} lugares reais do Google em até ${placeRequest?.radiusKm ?? f.radius} km · avaliações quando disponíveis`
            : `${items.length} lugar(es) em até ${f.radius} km · avaliações ainda não disponíveis`}
        </p>
      </div>

      {view === "list" && reco.isLoading ? (
        <LoadingBlock />
      ) : view === "list" && reco.error ? (
        <ErrorBlock error={reco.error} />
      ) : view === "map" ? (
        <div className="relative h-[62dvh] overflow-hidden rounded-[2rem] shadow-card">
          <ClientOnly fallback={<LoadingBlock label="Carregando Google Maps…" />}>
            <Suspense fallback={<LoadingBlock label="Carregando Google Maps…" />}>
              <ActivityMap
                items={googleItems}
                origin={origin}
                maxRadiusKm={f.radius}
                selectedId={selected}
                onSelect={setSelected}
                onAreaChange={setMapArea}
              />
            </Suspense>
          </ClientOnly>
          {places.isFetching && (
            <div className="absolute inset-x-4 top-4 z-[500] mx-auto w-fit rounded-full bg-card/95 px-4 py-2 text-xs font-medium shadow-card backdrop-blur" role="status">
              Atualizando lugares…
            </div>
          )}
          {places.error && (
            <div className="absolute inset-x-3 top-4 z-[500] mx-auto max-w-lg animate-rise">
              <ErrorBlock error={places.error} onRetry={() => places.refetch()} />
            </div>
          )}
          {selectedPlace && (
            <div className="absolute inset-x-3 bottom-3 z-[500] animate-rise md:left-auto md:right-4 md:w-96">
              <div className="relative overflow-hidden rounded-3xl bg-card shadow-float">
                {photoName && (
                  <div className="relative h-28 bg-muted">
                    {photoUrl && (
                      <img
                        src={photoUrl}
                        alt={`Foto de ${selectedPlace.name}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="size-full object-cover"
                      />
                    )}
                    {photoUrl && (
                      <span className="absolute bottom-1.5 left-2 rounded-full bg-ink/60 px-2 py-0.5 text-[10px] font-medium text-ink-foreground backdrop-blur">
                        Foto: Google Maps
                      </span>
                    )}
                  </div>
                )}
                <button
                  className={cn(
                    "absolute right-3 top-3 z-10 text-muted-foreground",
                    photoName && "rounded-full bg-card/90 p-1.5 shadow-card",
                  )}
                  aria-label="Fechar"
                  onClick={() => setSelected(null)}
                >
                  <X className="size-4" />
                </button>
                <div className="p-4">
                  <p className="flex items-center gap-1.5 text-xs font-semibold">
                    <span className={cn("size-2 rounded-full", GROUP_DOT[selectedPlace.group_key])} />
                    {GROUP_LABEL[selectedPlace.group_key]} · Google
                  </p>
                  <p className="mt-1 pr-6 font-display text-lg font-bold">{selectedPlace.name}</p>
                  <FriendFavoriteBadge names={friendFavorites[selectedPlace.id]} className="mt-1.5 bg-primary-soft shadow-none" />
                  {selectedPlace.rating != null && (
                    <p className="mt-1 flex items-center gap-1 text-sm font-medium">
                      <Star className="size-4 fill-warning text-warning" />
                      {selectedPlace.rating.toFixed(1)}
                      {selectedPlace.ratingCount != null && <span className="text-muted-foreground">({selectedPlace.ratingCount} avaliações)</span>}
                    </p>
                  )}
                  {selectedPrice && <p className="mt-1 text-sm font-medium text-muted-foreground">{selectedPrice}</p>}
                  {selectedPlace.address && <p className="mt-1 text-sm text-muted-foreground">{selectedPlace.address}</p>}
                  <p className="mt-1 text-sm text-muted-foreground">
                    {km(selectedDistance)} · ~{estimateTravelMinutes(selectedDistance ?? 0)} min de carro (estimativa)
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <Button asChild variant="soft" size="sm">
                      {/* A rota /lugar/$id é gerada automaticamente; o cast evita erro de tipos antes da geração. */}
                      <Link to={"/lugar/$id" as never} params={{ id: selectedPlace.id } as never}>
                        Ver perfil <ArrowRight />
                      </Link>
                    </Button>
                    <FavoriteButton
                      className="size-9 border"
                      place={{
                        id: selectedPlace.id,
                        name: selectedPlace.name,
                        address: selectedPlace.address,
                        group: selectedPlace.group_key,
                        photoName: selectedPlace.photoName,
                        mapsUrl: selectedPlace.mapsUrl,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
          {mapArea && !places.isFetching && !places.error && googleItems.length === 0 && (
            <div className="absolute inset-x-4 top-4 z-[500] rounded-2xl bg-card p-3 text-center text-sm shadow-card">
              Nenhum lugar real encontrado com esses filtros. Mova o mapa ou aumente o raio.
            </div>
          )}
        </div>
      ) : items.length === 0 ? (
        <EmptyState title="Nada com esses filtros">Tente aumentar o raio ou remover algum filtro.</EmptyState>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <ActivityCard key={item.a.id} activity={item.a} distanceKm={item.d} travelMinutes={item.t} variant="grid" />
          ))}
        </div>
      )}

      <Sheet open={openFilters} onOpenChange={setOpenFilters}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-[2rem]">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">Filtros</SheetTitle>
          </SheetHeader>
          <div className="space-y-6 px-4 pb-8">
            <div>
              <p className="mb-2 font-semibold">Raio de busca: {f.radius} km</p>
              <Slider min={1} max={60} step={1} value={[f.radius]} onValueChange={([value]) => setF({ ...f, radius: value ?? 20 })} aria-label="Raio de busca" />
              {view === "map" && f.radius > 50 && <p className="mt-2 text-xs text-muted-foreground">A busca por proximidade do Google é limitada a 50 km.</p>}
            </div>
            <FilterRow label="Preço">
              {[[null, "Qualquer"], [0, "Gratuito"], [1, "Até R$ 30"], [2, "Até R$ 60"], [3, "Até R$ 100"]].map(([value, label]) => (
                <Chip key={String(label)} active={f.maxPrice === value} onClick={() => setF({ ...f, maxPrice: value as number | null })}>{label as string}</Chip>
              ))}
            </FilterRow>
            <FilterRow label="Duração">
              {[[null, "Qualquer"], [60, "Até 1h"], [120, "Até 2h"], [240, "Até 4h"]].map(([value, label]) => (
                <Chip key={String(label)} active={f.maxDuration === value} onClick={() => setF({ ...f, maxDuration: value as number | null })}>{label as string}</Chip>
              ))}
            </FilterRow>
            <FilterRow label="Ambiente">
              {([["any", "Tanto faz"], ["indoor", "Interno"], ["outdoor", "Ao ar livre"]] as const).map(([value, label]) => (
                <Chip key={value} active={f.setting === value} onClick={() => setF({ ...f, setting: value })}>{label}</Chip>
              ))}
            </FilterRow>
            <FilterRow label="Companhia">
              {([["any", "Tanto faz"], ["solo", "Individual"], ["group", "Coletiva"]] as const).map(([value, label]) => (
                <Chip key={value} active={f.company === value} onClick={() => setF({ ...f, company: value })}>{label}</Chip>
              ))}
            </FilterRow>
            <p className="text-xs text-muted-foreground">
              {view === "map"
                ? "No mapa do Google são aplicados categoria, distância, gratuidade, família, vida noturna e experiências diferentes. Preço em reais, duração, ambiente e companhia continuam disponíveis apenas na lista RULIS, pois o Google não fornece esses dados de forma comparável."
                : "Horário de funcionamento, acessibilidade e avaliações ainda não foram verificados para os lugares de demonstração, por isso esses filtros não aparecem."}
            </p>
            <Button variant="hero" className="w-full" onClick={() => setOpenFilters(false)}>Ver {view === "map" ? googleItems.length : items.length} lugares</Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 font-semibold">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
