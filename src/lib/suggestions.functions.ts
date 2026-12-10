import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { googlePriceLevel } from "./google-places";

const GATEWAY_BASE = "https://connector-gateway.lovable.dev/google_maps/places/v1";

type SlotKey = "breakfast" | "lunch" | "afternoon" | "dinner" | "nightlife";

/** O que pedir ao Google em cada horário. O filtro mais rígido vem depois, pelo tipo principal do lugar. */
const SLOT_TYPES: Record<SlotKey, { included: string[]; excluded: string[] }> = {
  breakfast: { included: ["cafe", "coffee_shop", "bakery", "breakfast_restaurant"], excluded: [] },
  lunch: { included: ["restaurant"], excluded: ["fast_food_restaurant"] },
  afternoon: { included: ["cafe", "coffee_shop", "bakery"], excluded: [] },
  dinner: { included: ["restaurant"], excluded: ["fast_food_restaurant"] },
  nightlife: { included: ["bar", "night_club"], excluded: [] },
};

const CAFE_PRIMARY = new Set(["cafe", "coffee_shop", "bakery", "breakfast_restaurant", "brunch_restaurant", "tea_house", "coffee_roastery"]);
const NIGHT_PRIMARY = new Set(["bar", "night_club", "pub", "wine_bar", "cocktail_bar", "irish_pub", "beer_garden", "brewery", "brewpub", "lounge_bar", "bar_and_grill"]);

/** Só entra se o tipo PRINCIPAL do lugar for mesmo o do horário (o Google às vezes marca outros negócios com "restaurant"). */
function allowedPrimaryType(slot: SlotKey, primary: string | undefined): boolean {
  if (!primary) return false;
  if (slot === "breakfast" || slot === "afternoon") return CAFE_PRIMARY.has(primary);
  if (slot === "nightlife") return NIGHT_PRIMARY.has(primary);
  return primary === "restaurant" || primary === "steak_house" || primary === "bar_and_grill" || primary.endsWith("_restaurant");
}

/** Qualquer um destes tipos em qualquer posição derruba o lugar (casas de massagem, spas, hospedagem…). */
const BLOCKED_TYPES = new Set([
  "spa",
  "massage",
  "massage_spa",
  "sauna",
  "beauty_salon",
  "hair_salon",
  "hair_care",
  "nail_salon",
  "wellness_center",
  "health",
  "gym",
  "fitness_center",
  "lodging",
  "motel",
  "hotel",
  "adult_entertainment_store",
]);
const BLOCKED_NAME = /massag|\bspa\b|sauna|\bmotel\b|swing|strip|er[óo]tic|sensual|acompanhante/i;

export type SuggestedPlace = {
  id: string;
  name: string;
  neighborhood: string | null;
  address: string | null;
  description: string | null;
  rating: number | null;
  ratingCount: number | null;
  priceLevel: number | null;
  /** Faixa de preço média informada pelo Google, já formatada: "R$ 100–150". */
  priceRange: string | null;
  openNow: boolean | null;
  photoUrl: string | null;
  /** Nome do recurso da foto no Google, guardado junto com o favorito. */
  photoName: string | null;
  mapsUrl: string | null;
};

const input = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  slot: z.enum(["breakfast", "lunch", "afternoon", "dinner", "nightlife"]),
  radiusKm: z.number().min(1).max(30).default(6),
});

const text = z.object({ text: z.string() });
const money = z.object({ currencyCode: z.string().optional(), units: z.string().optional() });

const responseSchema = z.object({
  places: z
    .array(
      z.object({
        id: z.string(),
        displayName: text.optional(),
        formattedAddress: z.string().optional(),
        shortFormattedAddress: z.string().optional(),
        addressComponents: z.array(z.object({ longText: z.string().optional(), types: z.array(z.string()).optional() })).optional(),
        primaryType: z.string().optional(),
        types: z.array(z.string()).optional(),
        primaryTypeDisplayName: text.optional(),
        editorialSummary: text.optional(),
        rating: z.number().optional(),
        userRatingCount: z.number().optional(),
        priceLevel: z.string().optional(),
        priceRange: z.object({ startPrice: money.optional(), endPrice: money.optional() }).optional(),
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
  "places.primaryType",
  "places.types",
  "places.primaryTypeDisplayName",
  "places.editorialSummary",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.priceRange",
  "places.googleMapsUri",
  "places.currentOpeningHours",
  "places.photos",
].join(",");

/** "R$ 100–150", "a partir de R$ 200" ou "até R$ 60", como o Google mostra a média de gasto por pessoa. */
function formatPriceRange(range: { startPrice?: z.infer<typeof money> | undefined; endPrice?: z.infer<typeof money> | undefined } | undefined): string | null {
  if (!range) return null;
  const start = range.startPrice?.units;
  const end = range.endPrice?.units;
  const currency = (range.startPrice ?? range.endPrice)?.currencyCode;
  const symbol = !currency || currency === "BRL" ? "R$" : currency;
  if (start && end) return start === end ? `${symbol} ${start}` : `${symbol} ${start}–${end}`;
  if (start) return `a partir de ${symbol} ${start}`;
  if (end) return `até ${symbol} ${end}`;
  return null;
}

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
  const response = await fetch(`${GATEWAY_BASE}/${photoName}/media?maxWidthPx=800&skipHttpRedirect=true`, { headers: headers() });
  if (!response.ok) return null;
  const parsed = z.object({ photoUri: z.string().url().optional() }).safeParse(await response.json());
  return parsed.success ? (parsed.data.photoUri ?? null) : null;
}

/** Nota "bayesiana": poucos votos pesam menos, para um 5,0 com 2 avaliações não passar na frente de um 4,8 com 400. */
function quality(rating: number | undefined, count: number | undefined): number {
  const votes = count ?? 0;
  return ((rating ?? 3.8) * votes + 3.8 * 20) / (votes + 20);
}

const MAX_RESULTS = 8;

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
        // Os mais procurados da região, e não só os mais pertinhos: melhora muito a qualidade.
        rankPreference: "POPULARITY",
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

    // 1) Segurança: só o tipo certo, nunca spa/massagem/hospedagem.
    const valid = (payload.places ?? []).filter((place) => {
      if (!allowedPrimaryType(data.slot, place.primaryType)) return false;
      if ((place.types ?? []).some((t) => BLOCKED_TYPES.has(t))) return false;
      if (BLOCKED_NAME.test(place.displayName?.text ?? "")) return false;
      return true;
    });

    // 2) Padrão alto: nota alta com avaliações suficientes. Se sobrar pouco, afrouxa em degraus para não esvaziar o carrossel.
    const tiers: { minRating: number; minVotes: number }[] = [
      { minRating: 4.6, minVotes: 30 },
      { minRating: 4.4, minVotes: 20 },
      { minRating: 4.0, minVotes: 10 },
    ];
    let pool = valid;
    for (const tier of tiers) {
      const hit = valid.filter((p) => (p.rating ?? 0) >= tier.minRating && (p.userRatingCount ?? 0) >= tier.minVotes);
      if (hit.length >= 4) {
        pool = hit;
        break;
      }
    }

    // 3) Abertos primeiro; dentro de cada grupo, os de melhor nota (e, no almoço e jantar, os de preço mais alto levam um pequeno bônus).
    const openRank = (open: boolean | undefined) => (open === true ? 0 : open === undefined ? 1 : 2);
    const restaurantSlot = data.slot === "lunch" || data.slot === "dinner";
    const score = (place: (typeof pool)[number]) => {
      const level = googlePriceLevel(place.priceLevel) ?? 2;
      return quality(place.rating, place.userRatingCount) + (restaurantSlot ? 0.12 * level : 0);
    };
    const ranked = pool
      .map((place) => ({ place, open: place.currentOpeningHours?.openNow, score: score(place) }))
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
        priceRange: formatPriceRange(place.priceRange),
        openNow: open ?? null,
        photoUrl: photos[index] ?? null,
        photoName: place.photos?.[0]?.name ?? null,
        mapsUrl: place.googleMapsUri ?? null,
      };
    });
    return { places };
  });
