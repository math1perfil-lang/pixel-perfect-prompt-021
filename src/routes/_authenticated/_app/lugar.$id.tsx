import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Clock, ExternalLink, Globe, MapPin, Navigation, Phone, Star, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBlock, LoadingBlock } from "@/components/rulis/common";
import { FavoriteButton, FriendFavoriteBadge } from "@/components/rulis/FavoriteButton";
import { RoleInviteSheet } from "@/components/rulis/RoleInviteSheet";
import { useOrigin } from "@/hooks/use-origin";
import { GROUP_DOT, GROUP_LABEL } from "@/lib/constants";
import { useFriendFavorites } from "@/lib/favorites";
import { estimateTravelMinutes, haversineKm } from "@/lib/geo";
import { km } from "@/lib/format";
import { priceLevelWords } from "@/lib/google-places";
import { getPlaceDetails } from "@/lib/google-places.functions";
import { tribeQuery, useAvatarMap } from "@/lib/tribe";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/lugar/$id")({
  head: () => ({
    meta: [
      { title: "Perfil do lugar — RULIS" },
      { name: "description", content: "Fotos, horários, contato e avaliações do lugar, com informações do Google." },
    ],
  }),
  component: PlaceProfile,
});

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex" aria-label={`${value} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn("size-3.5", n <= Math.round(value) ? "fill-warning text-warning" : "text-muted-foreground/40")} />
      ))}
    </span>
  );
}

function PlaceProfile() {
  const { id } = Route.useParams();
  const router = useRouter();
  const { origin } = useOrigin();
  const [inviteOpen, setInviteOpen] = useState(false);
  const tribe = useQuery(tribeQuery);
  const members = tribe.data?.members ?? [];
  const avatars = useAvatarMap(members.map((m) => m.avatar_url));
  const friends = useFriendFavorites([id]);

  const place = useQuery({
    queryKey: ["place-details", id],
    queryFn: () => getPlaceDetails({ data: { placeId: id } }),
    staleTime: 1000 * 60 * 60,
    gcTime: 1000 * 60 * 60 * 2,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const back = (
    <button
      type="button"
      onClick={() => router.history.back()}
      className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" /> Voltar
    </button>
  );

  if (place.isLoading) {
    return (
      <div>
        {back}
        <LoadingBlock label="Carregando o perfil do lugar…" />
      </div>
    );
  }

  if (place.error || !place.data) {
    return (
      <div>
        {back}
        <ErrorBlock error={place.error ?? new Error("Não foi possível carregar este lugar.")} onRetry={() => place.refetch()} />
      </div>
    );
  }

  const p = place.data;
  const distance = p.lat != null && p.lng != null ? haversineKm(origin, { lat: p.lat, lng: p.lng }) : null;
  // Média de gasto por pessoa informada pelo Google; sem ela, só o nível de preço em palavras.
  const price = p.priceRange ? `${p.priceRange} por pessoa` : priceLevelWords(p.priceLevel);
  const directionsUrl =
    p.lat != null && p.lng != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&destination_place_id=${encodeURIComponent(p.id)}`
      : p.mapsUrl;
  const favorite = { id: p.id, name: p.name, address: p.address, group: p.group_key, mapsUrl: p.mapsUrl };

  return (
    <div className="pb-8">
      {back}

      {p.photos.length > 0 && (
        <div className="-mx-4 mb-5 md:mx-0">
          <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 scrollbar-none md:px-0">
            {p.photos.map((photo, index) => (
              <figure key={photo.url} className="relative h-56 w-[85%] shrink-0 snap-center overflow-hidden rounded-3xl bg-muted md:h-72 md:w-[46%]">
                <img
                  src={photo.url}
                  alt={`${p.name} — foto ${index + 1}`}
                  loading={index === 0 ? "eager" : "lazy"}
                  referrerPolicy="no-referrer"
                  className="size-full object-cover"
                />
                <figcaption className="absolute bottom-2 left-3 rounded-full bg-ink/60 px-2 py-0.5 text-[10px] font-medium text-ink-foreground backdrop-blur">
                  {photo.credit ? `Foto: ${photo.credit} · Google Maps` : "Foto: Google Maps"}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}

      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        <span className={cn("size-2 rounded-full", GROUP_DOT[p.group_key])} />
        {GROUP_LABEL[p.group_key]}
        {p.typeLabel && <span className="normal-case tracking-normal">· {p.typeLabel}</span>}
      </p>
      <div className="mt-1 flex items-start justify-between gap-3">
        <h1 className="text-3xl font-extrabold leading-tight md:text-4xl">{p.name}</h1>
        <FavoriteButton place={favorite} className="mt-0.5 shrink-0 border" />
      </div>
      <FriendFavoriteBadge names={friends[p.id]} className="mt-2" />

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {p.rating != null && (
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Stars value={p.rating} />
            {p.rating.toFixed(1)}
            {p.ratingCount != null && <span className="font-normal text-muted-foreground">({p.ratingCount} avaliações)</span>}
          </span>
        )}
        {p.openNow != null && (
          <span className={cn("font-semibold", p.openNow ? "text-success" : "text-destructive")}>{p.openNow ? "Aberto agora" : "Fechado agora"}</span>
        )}
      </div>
      {price && <p className="mt-1 text-sm font-medium">{price}</p>}

      {distance != null && (
        <p className="mt-1 text-sm text-muted-foreground">
          {km(distance)} · ~{estimateTravelMinutes(distance)} min de carro (estimativa)
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        {directionsUrl && (
          <Button asChild variant="hero" size="sm">
            <a href={directionsUrl} target="_blank" rel="noreferrer">
              <Navigation /> Como chegar
            </a>
          </Button>
        )}
        <Button variant="soft" size="sm" onClick={() => setInviteOpen(true)}>
          <Users /> Chamar alguém da tribo
        </Button>
        {p.website && (
          <Button asChild variant="soft" size="sm">
            <a href={p.website} target="_blank" rel="noreferrer">
              <Globe /> Site
            </a>
          </Button>
        )}
        {p.phone && (
          <Button asChild variant="soft" size="sm">
            <a href={`tel:${p.phone.replace(/[^+\d]/g, "")}`}>
              <Phone /> Ligar
            </a>
          </Button>
        )}
      </div>

      <section className="mt-8">
        <h2 className="font-display text-xl font-extrabold">Sobre</h2>
        <p className="mt-2 text-muted-foreground">
          {p.summary ?? "O Google ainda não tem uma descrição para este lugar."}
        </p>
        {p.features.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {p.features.map((feature) => (
              <span key={feature} className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                {feature}
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="mt-8 space-y-4">
        <h2 className="font-display text-xl font-extrabold">Informações</h2>
        {p.address && (
          <p className="flex items-start gap-3 text-sm">
            <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{p.address}</span>
          </p>
        )}
        {p.weekdayHours.length > 0 && (
          <div className="flex items-start gap-3 text-sm">
            <Clock className="mt-0.5 size-4 shrink-0 text-primary" />
            <ul className="space-y-0.5">
              {p.weekdayHours.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        {p.phone && (
          <p className="flex items-start gap-3 text-sm">
            <Phone className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{p.phone}</span>
          </p>
        )}
        {p.website && (
          <p className="flex items-start gap-3 text-sm">
            <Globe className="mt-0.5 size-4 shrink-0 text-primary" />
            <a href={p.website} target="_blank" rel="noreferrer" className="break-all underline">
              {p.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
            </a>
          </p>
        )}
        {!p.address && p.weekdayHours.length === 0 && !p.phone && !p.website && (
          <p className="text-sm text-muted-foreground">O Google não informou endereço, horários ou contato para este lugar.</p>
        )}
      </section>

      {p.reviews.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-xl font-extrabold">O que dizem no Google</h2>
          <div className="mt-3 space-y-3">
            {p.reviews.map((review, index) => (
              <article key={`${review.author}-${index}`} className="rounded-3xl bg-card p-4 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {review.authorUrl ? (
                    <a href={review.authorUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold underline">
                      {review.author}
                    </a>
                  ) : (
                    <span className="text-sm font-semibold">{review.author}</span>
                  )}
                  {review.rating != null && <Stars value={review.rating} />}
                </div>
                {review.when && <p className="text-xs text-muted-foreground">{review.when}</p>}
                <p className="mt-2 text-sm">{review.text}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <p className="mt-8 text-xs text-muted-foreground">
        Informações, fotos e avaliações fornecidas pelo Google Maps.
        {p.mapsUrl && (
          <>
            {" "}
            <a href={p.mapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
              Ver no Google Maps <ExternalLink className="size-3" />
            </a>
          </>
        )}
      </p>

      <RoleInviteSheet
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        members={members}
        avatars={avatars}
        place={{ id: p.id, name: p.name, address: p.address, group: p.group_key, mapsUrl: p.mapsUrl }}
      />
    </div>
  );
}
