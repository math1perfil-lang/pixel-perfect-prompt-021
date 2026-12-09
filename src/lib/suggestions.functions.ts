import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { googlePriceLevel } from "./google-places";

const GATEWAY_BASE = "https://connector-gateway.lovable.dev/google_maps/places/v1";

const SLOT_TYPES = {
  breakfast: { included: ["cafe", "coffee_shop", "bakery", "breakfast_restaurant"], excluded: [] as string[] },
  lunch: { included: ["restaurant"], excluded: ["fast_food_restaurant"] },
  afternoon: { included: ["cafe", "coffee_shop", "bakery"], excluded: [] as string[] },
  dinner: { included: ["restaurant"], excluded: ["fast_food_restaurant"] },
  nightlife: { included: ["bar", "night_club"], excluded: [] as string[] },
} as const;

export type SuggestedPlace = {
  id: string;
  name: string;
  neighborhood: string | null;
  address: string | null;
  description: string | null;
  rating: number | null;
  ratingCount: number | null;
  priceLevel: number | null;
  openNow: boolean | null;
  photoUrl: string | null;
  mapsUrl: string | null;
};

const input = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  slot: z.enum(["breakfast", "lunch", "afternoon", "dinner", "nightlife"]),
  radiusKm: z.number().min(1).max(30).default(8),
});

const text = z.object({ text: z.string() });

const responseSchema = z.object({
  places: z
    .array(
      z.object({
        id: z.string(),
        displayName: text.optional(),
        formattedAddress: z.string().optional(),
        shortFormattedAddress: z.string().optional(),
        addressComponents: z.array(z.object({ longText: z.string().optional(), types: z.array(z.string()).optional() })).optional(),
        primaryTypeDisplayName: text.optional(),
        editorialSummary: text.optional(),
        rating: z.number().optional(),
        userRatingCount: z.number().optional(),
        priceLevel: z.string().optional(),
        googleMapsUri: z.string().optional(),
        currentOpeningHours: z.object({ openNow: z.boolean().optional() }).optional(),
        photos: z.array(z.object({ name: z.string() })).optional(),
      }),
    )
    .optional(),
});

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.shortFormattedAddress",
  "places.addressComponents",
  "places.primaryTypeDisplayName",
  "places.editorialSummary",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.googleMapsUri",
  "places.currentOpeningHours",
  "places.photos",
].join(",");

function headers(fieldMask?: string): Record<string, string> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["GOOGLE_MAPS_API_KEY_1"] ?? process.env["GOOGLE_MAPS_API_KEY"];
  if (!lovableKey || !connectionKey) throw new Error("A conexão com o Google Maps não está configurada.");
  return {
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": connectionKey,
    "Content-Type": "application/json",
    ...(fieldMask ? { "X-Goog-FieldMask": fieldMask } : {}),
  };
}

async function photoUrl(photoName: string): Promise<string | null> {
  if (!/^places\/[A-Za-z0-9_-]{10,200}\/photos\/[A-Za-z0-9_-]{10,2000}$/.test(photoName)) return null;
  const response = await fetch(`${GATEWAY_BASE}/${photoName}/media?maxWidthPx=640&skipHttpRedirect=true`, { headers: headers() });
  if (!response.ok) return null;
  const parsed = z.object({ photoUri: z.string().url().optional() }).safeParse(await response.json());
  return parsed.success ? (parsed.data.photoUri ?? null) : null;
}

/** Nota "bayesiana": poucos votos pesam menos, para um 5,0 com 2 avaliações não passar na frente de um 4,6 com 800. */
function quality(rating: number | undefined, count: number | undefined): number {
  const votes = count ?? 0;
  return ((rating ?? 3.8) * votes + 3.8 * 20) / (votes + 20);
}

const MAX_RESULTS = 10;

export const getNowSuggestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data }): Promise<{ places: SuggestedPlace[] }> => {
    const types = SLOT_TYPES[data.slot];
    const response = await fetch(`${GATEWAY_BASE}/places:searchNearby`, {
      method: "POST",
      headers: headers(FIELD_MASK),
      body: JSON.stringify({
        includedTypes: types.included,
        ...(types.excluded.length > 0 ? { excludedTypes: types.excluded } : {}),
        maxResultCount: 20,
        rankPreference: "DISTANCE",
        languageCode: "pt-BR",
        regionCode: "BR",
        locationRestriction: {
          circle: { center: { latitude: data.lat, longitude: data.lng }, radius: data.radiusKm * 1000 },
        },
      }),
    });
    if (!response.ok) {
      console.error(`Suggestions request failed [${response.status}]: ${await response.text()}`);
      throw new Error(`O Google não conseguiu buscar sugestões agora [${response.status}].`);
    }

    const payload = responseSchema.parse(await response.json());
    // Abertos primeiro, depois os sem informação de horário, por fim os fechados; dentro de cada grupo, os melhor avaliados.
    const openRank = (open: boolean | undefined) => (open === true ? 0 : open === undefined ? 1 : 2);
    const ranked = (payload.places ?? [])
      .map((place) => ({ place, open: place.currentOpeningHours?.openNow, score: quality(place.rating, place.userRatingCount) }))
      .sort((a, b) => openRank(a.open) - openRank(b.open) || b.score - a.score)
      .slice(0, MAX_RESULTS);

    const photos = await Promise.all(ranked.map(({ place }) => (place.photos?.[0] ? photoUrl(place.photos[0].name) : Promise.resolve(null))));

    const places = ranked.map(({ place, open }, index): SuggestedPlace => {
      const neighborhood =
        place.addressComponents?.find((c) => c.types?.some((t) => t === "sublocality_level_1" || t === "sublocality" || t === "neighborhood"))?.longText ?? null;
      return {
        id: place.id,
        name: place.displayName?.text ?? "Lugar sem nome",
        neighborhood,
        address: place.shortFormattedAddress ?? place.formattedAddress ?? null,
        description: place.editorialSummary?.text ?? place.primaryTypeDisplayName?.text ?? null,
        rating: place.rating ?? null,
        ratingCount: place.userRatingCount ?? null,
        priceLevel: googlePriceLevel(place.priceLevel),
        openNow: open ?? null,
        photoUrl: photos[index] ?? null,
        mapsUrl: place.googleMapsUri ?? null,
      };
    });
    return { places };
  });
