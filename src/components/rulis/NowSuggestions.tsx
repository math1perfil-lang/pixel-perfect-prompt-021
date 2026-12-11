import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Coffee, MapPin, Star, Utensils, Wine } from "lucide-react";
import { ErrorBlock } from "@/components/rulis/common";
import { FavoriteButton, FriendFavoriteBadge } from "@/components/rulis/FavoriteButton";
import { useOrigin } from "@/hooks/use-origin";
import { useFriendFavorites } from "@/lib/favorites";
import { mealSlotFor, type MealSlotKey } from "@/lib/meal-slots";
import { getNowSuggestions, type SuggestedPlace } from "@/lib/suggestions.functions";
import { cn } from "@/lib/utils";

const SLOT_ICON = {
  breakfast: Coffee,
  lunch: Utensils,
  afternoon: Coffee,
  dinner: Utensils,
  nightlife: Wine,
} satisfies Record<MealSlotKey, typeof Coffee>;

const SLOT_GROUP = {
  breakfast: "gastronomia",
  lunch: "gastronomia",
  afternoon: "gastronomia",
  dinner: "gastronomia",
  nightlife: "entretenimento",
} satisfies Record<MealSlotKey, string>;

/** Quando o Google não informa a faixa em reais, mostra só uma ideia do nível de preço (em palavras, nunca "R$R$R$"). */
const PRICE_WORDS = ["", "Preço baixo", "Preço médio", "Preço alto", "Preço muito alto"];

const GAP_PX = 12;
const AUTOPLAY_MS = 6000;
const PAUSE_AFTER_TOUCH_MS = 15_000;

/** Relógio que avança a cada minuto: a sugestão muda sozinha na virada de horário. */
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/**
 * Localização atual, só quando a pessoa JÁ autorizou o acesso (não pede permissão sozinho).
 * Atualiza ao abrir e a cada 10 minutos, para as sugestões acompanharem onde ela está.
 */
function useGrantedPosition(): { lat: number; lng: number } | null {
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      if (!("geolocation" in navigator) || !navigator.permissions) return;
      try {
        const status = await navigator.permissions.query({ name: "geolocation" });
        if (status.state !== "granted") return;
      } catch {
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (result) => {
          if (!cancelled) setPosition({ lat: result.coords.latitude, lng: result.coords.longitude });
        },
        () => undefined,
        { maximumAge: 5 * 60_000, timeout: 8000 },
      );
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 10 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);
  return position;
}

/** Cartão em formato de folha: cantos opostos arredondados (superior esquerdo e inferior direito) e os outros dois retos. */
function PlaceCard({ place, Icon, group, friends }: { place: SuggestedPlace; Icon: typeof Coffee; group: string; friends: string[] | undefined }) {
  const priceText = place.priceRange ? `${place.priceRange} por pessoa` : place.priceLevel ? (PRICE_WORDS[place.priceLevel] ?? null) : null;
  return (
    <div className="relative w-full min-w-full shrink-0 grow-0 basis-full snap-center overflow-hidden rounded-bl-none rounded-br-[2.5rem] rounded-tl-[2.5rem] rounded-tr-none bg-card shadow-card transition hover:shadow-float">
      <Link
        // A rota /lugar/$id é gerada automaticamente; o cast evita erro de tipos antes da geração.
        to={"/lugar/$id" as never}
        params={{ id: place.id } as never}
        className="block"
      >
        <div className="relative h-52 bg-muted">
          {place.photoUrl ? (
            <img src={place.photoUrl} alt={`Foto de ${place.name}`} loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
          ) : (
            <div className="grid size-full place-items-center bg-primary-soft text-primary">
              <Icon className="size-10" />
            </div>
          )}
          {place.openNow !== null && (
            <span className="absolute left-5 top-5 rounded-full bg-card/90 px-2.5 py-1 text-xs font-semibold backdrop-blur">
              <span className={place.openNow ? "text-success" : "text-muted-foreground"}>{place.openNow ? "Aberto agora" : "Fechado agora"}</span>
            </span>
          )}
          <FriendFavoriteBadge names={friends} className="absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)]" />
        </div>
        <div className="p-4 pr-6">
          <p className="truncate font-display text-lg font-bold">{place.name}</p>
          {(place.neighborhood ?? place.address) && (
            <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">{place.neighborhood ?? place.address}</span>
            </p>
          )}
          {/* Altura fixa de duas linhas: todos os cartões ficam do mesmo tamanho, sem sobra de espaço em branco. */}
          <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-sm text-muted-foreground">{place.description ?? ""}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold">
            {place.rating != null && (
              <span className="inline-flex items-center gap-1">
                <Star className="size-4 fill-warning text-warning" />
                {place.rating.toFixed(1)}
                {place.ratingCount != null && <span className="font-normal text-muted-foreground">({place.ratingCount})</span>}
              </span>
            )}
            {priceText && <span className="font-normal text-muted-foreground">{priceText}</span>}
          </p>
        </div>
      </Link>
      <FavoriteButton
        className="absolute right-3 top-3"
        place={{ id: place.id, name: place.name, address: place.address, group, photoName: place.photoName, mapsUrl: place.mapsUrl }}
      />
    </div>
  );
}

/** Carrossel de sugestões do momento: um cartão por vez, com pontinhos de posição e avanço automático que pausa ao toque. */
export function NowSuggestions() {
  const now = useMinuteClock();
  const { origin } = useOrigin();
  const gps = useGrantedPosition();
  const slot = mealSlotFor(now);
  const Icon = SLOT_ICON[slot.key];

  // Com a localização autorizada, as sugestões seguem a posição atual; sem ela, o ponto de partida escolhido.
  const center = gps ?? origin;

  const suggestions = useQuery({
    queryKey: ["now-suggestions", slot.key, gps ? "gps" : "origin", center.lat.toFixed(2), center.lng.toFixed(2)],
    queryFn: () => getNowSuggestions({ data: { lat: Number(center.lat.toFixed(3)), lng: Number(center.lng.toFixed(3)), slot: slot.key, radiusKm: 6 } }),
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const places = suggestions.data?.places ?? [];
  const friends = useFriendFavorites(places.map((p) => p.id));

  const scroller = useRef<HTMLDivElement>(null);
  const indexRef = useRef(0);
  const pausedUntil = useRef(0);
  const [index, setIndex] = useState(0);

  const stepPx = useCallback((): number => {
    const el = scroller.current;
    if (!el) return 0;
    const first = el.children[0] as HTMLElement | undefined;
    const second = el.children[1] as HTMLElement | undefined;
    return first && second ? second.offsetLeft - first.offsetLeft : el.clientWidth + GAP_PX;
  }, []);

  const goTo = useCallback(
    (target: number) => {
      const el = scroller.current;
      if (!el) return;
      el.scrollTo({ left: target * stepPx(), behavior: "smooth" });
    },
    [stepPx],
  );

  const pause = useCallback(() => {
    pausedUntil.current = Date.now() + PAUSE_AFTER_TOUCH_MS;
  }, []);

  const onScroll = useCallback(() => {
    const el = scroller.current;
    const step = stepPx();
    if (!el || step <= 0) return;
    const next = Math.round(el.scrollLeft / step);
    if (next !== indexRef.current) {
      indexRef.current = next;
      setIndex(next);
    }
  }, [stepPx]);

  // Nova lista (outro horário ou outro lugar): volta ao primeiro cartão.
  useEffect(() => {
    indexRef.current = 0;
    setIndex(0);
    scroller.current?.scrollTo({ left: 0 });
  }, [suggestions.data]);

  // Avanço automático, que respeita "reduzir movimento" e fica parado depois que a pessoa mexe.
  useEffect(() => {
    if (places.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (Date.now() < pausedUntil.current) return;
      goTo((indexRef.current + 1) % places.length);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [places.length, goTo]);

  const dots =
    places.length > 1 ? (
      <div className="flex shrink-0 items-center" role="tablist" aria-label="Sugestões">
        {places.map((place, i) => (
          <button
            key={place.id}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={`Sugestão ${i + 1} de ${places.length}`}
            onClick={() => {
              pause();
              goTo(i);
            }}
            className="grid h-5 place-items-center px-[3px]"
          >
            <span className={cn("block h-1.5 rounded-full transition-all", i === index ? "w-5 bg-primary" : "w-1.5 bg-foreground/20")} />
          </button>
        ))}
      </div>
    ) : null;

  return (
    <section className="mb-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="font-display text-[1.75rem] font-extrabold leading-tight">{slot.title}</h2>
        {dots}
      </div>
      {suggestions.isLoading ? (
        <div className="h-[22rem] w-full animate-pulse rounded-bl-none rounded-br-[2.5rem] rounded-tl-[2.5rem] rounded-tr-none bg-card/70" aria-hidden="true" />
      ) : suggestions.error ? (
        <ErrorBlock error={suggestions.error} onRetry={() => suggestions.refetch()} />
      ) : places.length === 0 ? (
        <p className="rounded-3xl bg-card p-4 text-sm text-muted-foreground shadow-card">Nenhuma sugestão por perto agora. Tente mudar o ponto de partida.</p>
      ) : (
        <div
          ref={scroller}
          onScroll={onScroll}
          onPointerDown={pause}
          onTouchStart={pause}
          onWheel={pause}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-3 scrollbar-none"
        >
          {places.map((place) => (
            <PlaceCard key={place.id} place={place} Icon={Icon} group={SLOT_GROUP[slot.key]} friends={friends[place.id]} />
          ))}
        </div>
      )}
    </section>
  );
}
