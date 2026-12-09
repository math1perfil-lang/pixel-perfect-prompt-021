import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Coffee, MapPin, Star, Utensils, Wine } from "lucide-react";
import { ErrorBlock, Section } from "@/components/rulis/common";
import { useOrigin } from "@/hooks/use-origin";
import { mealSlotFor, type MealSlotKey } from "@/lib/meal-slots";
import { getNowSuggestions, type SuggestedPlace } from "@/lib/suggestions.functions";

const SLOT_ICON = {
  breakfast: Coffee,
  lunch: Utensils,
  afternoon: Coffee,
  dinner: Utensils,
  nightlife: Wine,
} satisfies Record<MealSlotKey, typeof Coffee>;

/** Relógio que avança a cada minuto: a sugestão muda sozinha na virada de horário. */
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function PlaceCard({ place, Icon }: { place: SuggestedPlace; Icon: typeof Coffee }) {
  return (
    <Link
      // A rota /lugar/$id é gerada automaticamente; o cast evita erro de tipos antes da geração.
      to={"/lugar/$id" as never}
      params={{ id: place.id } as never}
      className="group block w-[15.5rem] shrink-0 snap-start overflow-hidden rounded-3xl bg-card shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
    >
      <div className="relative h-32 bg-muted">
        {place.photoUrl ? (
          <img src={place.photoUrl} alt={`Foto de ${place.name}`} loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center bg-primary-soft text-primary">
            <Icon className="size-8" />
          </div>
        )}
        {place.openNow !== null && (
          <span className="absolute left-2 top-2 rounded-full bg-card/90 px-2 py-0.5 text-[11px] font-semibold backdrop-blur">
            <span className={place.openNow ? "text-success" : "text-muted-foreground"}>{place.openNow ? "Aberto agora" : "Fechado agora"}</span>
          </span>
        )}
      </div>
      <div className="p-3.5">
        <p className="truncate font-display text-base font-bold">{place.name}</p>
        {(place.neighborhood ?? place.address) && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3 shrink-0" />
            <span className="truncate">{place.neighborhood ?? place.address}</span>
          </p>
        )}
        {place.description && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{place.description}</p>}
        {place.rating != null && (
          <p className="mt-2 flex items-center gap-1 text-xs font-semibold">
            <Star className="size-3.5 fill-warning text-warning" />
            {place.rating.toFixed(1)}
            {place.ratingCount != null && <span className="font-normal text-muted-foreground">({place.ratingCount})</span>}
          </p>
        )}
      </div>
    </Link>
  );
}

/** Carrossel de sugestões do momento: café da manhã, almoço, café da tarde, jantar ou bares, conforme o horário. */
export function NowSuggestions() {
  const now = useMinuteClock();
  const { origin } = useOrigin();
  const slot = mealSlotFor(now);
  const Icon = SLOT_ICON[slot.key];

  const suggestions = useQuery({
    queryKey: ["now-suggestions", slot.key, origin.lat.toFixed(2), origin.lng.toFixed(2)],
    queryFn: () => getNowSuggestions({ data: { lat: Number(origin.lat.toFixed(3)), lng: Number(origin.lng.toFixed(3)), slot: slot.key, radiusKm: 8 } }),
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const places = suggestions.data?.places ?? [];

  return (
    <Section title={slot.title} subtitle={slot.subtitle}>
      {suggestions.isLoading ? (
        <div className="-mx-4 flex gap-3 overflow-hidden px-4 md:mx-0 md:px-0" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[18rem] w-[15.5rem] shrink-0 animate-pulse rounded-3xl bg-card/70" />
          ))}
        </div>
      ) : suggestions.error ? (
        <ErrorBlock error={suggestions.error} onRetry={() => suggestions.refetch()} />
      ) : places.length === 0 ? (
        <p className="rounded-3xl bg-card p-4 text-sm text-muted-foreground shadow-card">Nenhuma sugestão por perto agora. Tente mudar o ponto de partida.</p>
      ) : (
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none md:mx-0 md:px-0">
          {places.map((place) => (
            <PlaceCard key={place.id} place={place} Icon={Icon} />
          ))}
        </div>
      )}
    </Section>
  );
}
