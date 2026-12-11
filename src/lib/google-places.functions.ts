import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  GOOGLE_PLACES_RESULT_LIMIT,
  clampNearbyRadiusKm,
  formatPriceRange,
  googlePriceLevel,
  groupForPlaceTypes,
  includedTypesForGroups,
  type GooglePlace,
  type PlaceDetails,
} from "./google-places";

const GATEWAY_BASE = "https://connector-gateway.lovable.dev/google_maps/places/v1";

const searchInput = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusKm: z.number().positive().max(100),
  groups: z.array(z.enum(["natureza", "gastronomia", "entretenimento", "esporte", "cultura", "social", "familia"])).max(7),
});

const money = z.object({ currencyCode: z.string().optional(), units: z.string().optional() });
const priceRange = z.object({ startPrice: money.optional(), endPrice: money.optional() });

const nearbyResponseSchema = z.object({
  places: z
    .array(
      z.object({
        id: z.string(),
        displayName: z.object({ text: z.string() }).optional(),
        formattedAddress: z.string().optional(),
        location: z.object({ latitude: z.number(), longitude: z.number() }),
        primaryType: z.string().optional(),
        types: z.array(z.string()).optional(),
        rating: z.number().optional(),
        userRatingCount: z.number().optional(),
        googleMapsUri: z.string().optional(),
        priceLevel: z.string().optional(),
        priceRange: priceRange.optional(),
        photos: z.array(z.object({ name: z.string() })).optional(),
      }),
    )
    .optional(),
});

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.primaryType",
  "places.types",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri",
  "places.priceLevel",
  "places.priceRange",
  "places.photos",
].join(",");

/** Shared credentials for every Google Places call (Lovable Google Maps connector). */
function placesHeaders(fieldMask?: string): Record<string, string> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["GOOGLE_MAPS_API_KEY_1"];
  if (!lovableKey || !connectionKey) {
    throw new Error("A conexão com o Google Maps não está configurada.");
  }
  return {
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": connectionKey,
    "Content-Type": "application/json",
    ...(fieldMask ? { "X-Goog-FieldMask": fieldMask } : {}),
  };
}

export const searchGooglePlaces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => searchInput.parse(input))
  .handler(async ({ data }): Promise<{ places: GooglePlace[] }> => {
    const response = await fetch(`${GATEWAY_BASE}/places:searchNearby`, {
      method: "POST",
      headers: placesHeaders(FIELD_MASK),
      body: JSON.stringify({
        includedTypes: includedTypesForGroups(data.groups),
        maxResultCount: GOOGLE_PLACES_RESULT_LIMIT,
        rankPreference: "DISTANCE",
        locationRestriction: {
          circle: {
            center: { latitude: data.lat, longitude: data.lng },
            radius: clampNearbyRadiusKm(data.radiusKm) * 1000,
          },
        },
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`Google Places request failed [${response.status}]: ${errorBody}`);
      if (response.status === 403) {
        let reason: string | undefined;
        try {
          const parsed = JSON.parse(errorBody) as { error?: { details?: { reason?: string }[] } };
          reason = parsed.error?.details?.find((detail) => detail.reason)?.reason;
        } catch {
          // Keep the provider body available in the error below.
        }
        if (reason === "API_KEY_HTTP_REFERRER_BLOCKED") {
          throw new Error("A chave do Google Maps está restrita por endereço. No Google Cloud Console, libere a chave do servidor para uso sem restrição de endereço ou por IP.");
        }
        if (reason === "API_KEY_SERVICE_BLOCKED") {
          throw new Error("A chave do Google Maps não permite a Places API (New). Habilite essa API para a chave do servidor no Google Cloud Console.");
        }
      }
      throw new Error(`O Google não conseguiu buscar os lugares agora [${response.status}]: ${errorBody}`);
    }

    const payload = nearbyResponseSchema.parse(await response.json());
    const places = (payload.places ?? []).map((place): GooglePlace => {
      const types = place.types ?? [];
      return {
        id: place.id,
        name: place.displayName?.text ?? "Lugar sem nome",
        address: place.formattedAddress ?? null,
        lat: place.location.latitude,
        lng: place.location.longitude,
        group_key: groupForPlaceTypes(place.primaryType, types, data.groups),
        types,
        rating: place.rating ?? null,
        ratingCount: place.userRatingCount ?? null,
        mapsUrl: place.googleMapsUri ?? null,
        priceLevel: googlePriceLevel(place.priceLevel),
        priceRange: formatPriceRange(place.priceRange),
        photoName: place.photos?.[0]?.name ?? null,
      };
    });
    // With a category filter on, only places that genuinely belong to a chosen category are returned.
    return { places: data.groups.length > 0 ? places.filter((place) => data.groups.includes(place.group_key)) : places };
  });

/* ------------------------------------------------------------------ */
/* Photo thumbnail                                                     */
/* ------------------------------------------------------------------ */

const PHOTO_NAME = /^places\/[A-Za-z0-9_-]{10,200}\/photos\/[A-Za-z0-9_-]{10,2000}$/;

/** Resolves a Google photo resource name into a temporary image URL (no key exposed to the browser). */
async function resolvePhotoUrl(photoName: string, maxWidthPx: number): Promise<string | null> {
  const response = await fetch(`${GATEWAY_BASE}/${photoName}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true`, {
    headers: placesHeaders(),
  });
  if (!response.ok) {
    console.error(`Google Places photo failed [${response.status}]: ${await response.text()}`);
    return null;
  }
  const json = z.object({ photoUri: z.string().url().optional() }).safeParse(await response.json());
  return json.success ? (json.data.photoUri ?? null) : null;
}

export const getPlacePhotoUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ photoName: z.string().regex(PHOTO_NAME), maxWidth: z.number().int().min(100).max(1600).default(480) }).parse(input),
  )
  .handler(async ({ data }): Promise<{ url: string | null }> => ({ url: await resolvePhotoUrl(data.photoName, data.maxWidth) }));

/* ------------------------------------------------------------------ */
/* Place profile                                                       */
/* ------------------------------------------------------------------ */

const text = z.object({ text: z.string() });
const attribution = z.object({ displayName: z.string().optional(), uri: z.string().optional() });

const detailsSchema = z.object({
  id: z.string(),
  displayName: text.optional(),
  primaryType: z.string().optional(),
  primaryTypeDisplayName: text.optional(),
  types: z.array(z.string()).optional(),
  formattedAddress: z.string().optional(),
  location: z.object({ latitude: z.number(), longitude: z.number() }).optional(),
  rating: z.number().optional(),
  userRatingCount: z.number().optional(),
  priceLevel: z.string().optional(),
  priceRange: priceRange.optional(),
  editorialSummary: text.optional(),
  regularOpeningHours: z
    .object({ openNow: z.boolean().optional(), weekdayDescriptions: z.array(z.string()).optional() })
    .optional(),
  nationalPhoneNumber: z.string().optional(),
  websiteUri: z.string().optional(),
  googleMapsUri: z.string().optional(),
  reviews: z
    .array(
      z.object({
        rating: z.number().optional(),
        relativePublishTimeDescription: z.string().optional(),
        text: text.optional(),
        originalText: text.optional(),
        authorAttribution: attribution.optional(),
      }),
    )
    .optional(),
  photos: z.array(z.object({ name: z.string(), authorAttributions: z.array(attribution).optional() })).optional(),
  accessibilityOptions: z.object({ wheelchairAccessibleEntrance: z.boolean().optional() }).optional(),
  goodForChildren: z.boolean().optional(),
  goodForGroups: z.boolean().optional(),
  allowsDogs: z.boolean().optional(),
  outdoorSeating: z.boolean().optional(),
  reservable: z.boolean().optional(),
});

const DETAILS_FIELD_MASK = [
  "id",
  "displayName",
  "primaryType",
  "primaryTypeDisplayName",
  "types",
  "formattedAddress",
  "location",
  "rating",
  "userRatingCount",
  "priceLevel",
  "priceRange",
  "editorialSummary",
  "regularOpeningHours",
  "nationalPhoneNumber",
  "websiteUri",
  "googleMapsUri",
  "reviews",
  "photos",
  "accessibilityOptions",
  "goodForChildren",
  "goodForGroups",
  "allowsDogs",
  "outdoorSeating",
  "reservable",
].join(",");

const MAX_PROFILE_PHOTOS = 6;
const MAX_PROFILE_REVIEWS = 5;

export const getPlaceDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ placeId: z.string().regex(/^[A-Za-z0-9_-]{10,200}$/) }).parse(input))
  .handler(async ({ data }): Promise<PlaceDetails> => {
    const response = await fetch(`${GATEWAY_BASE}/places/${data.placeId}?languageCode=pt-BR&regionCode=BR`, {
      headers: placesHeaders(DETAILS_FIELD_MASK),
    });
    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`Google Place details failed [${response.status}]: ${errorBody}`);
      throw new Error(`O Google não conseguiu carregar este lugar agora [${response.status}].`);
    }
    const place = detailsSchema.parse(await response.json());

    const photoRefs = (place.photos ?? []).slice(0, MAX_PROFILE_PHOTOS);
    const resolved = await Promise.all(photoRefs.map((photo) => resolvePhotoUrl(photo.name, 1000)));
    const photos = photoRefs.flatMap((photo, index) => {
      const url = resolved[index];
      if (!url) return [];
      const credit = photo.authorAttributions?.[0];
      return [{ url, credit: credit?.displayName ?? null, creditUrl: credit?.uri ?? null }];
    });

    const features = [
      place.accessibilityOptions?.wheelchairAccessibleEntrance && "Entrada acessível",
      place.goodForChildren && "Bom para crianças",
      place.goodForGroups && "Bom para grupos",
      place.allowsDogs && "Aceita cães",
      place.outdoorSeating && "Mesas ao ar livre",
      place.reservable && "Aceita reservas",
    ].filter((item): item is string => typeof item === "string");

    const types = place.types ?? [];
    return {
      id: place.id,
      name: place.displayName?.text ?? "Lugar sem nome",
      typeLabel: place.primaryTypeDisplayName?.text ?? null,
      group_key: groupForPlaceTypes(place.primaryType, types),
      address: place.formattedAddress ?? null,
      lat: place.location?.latitude ?? null,
      lng: place.location?.longitude ?? null,
      rating: place.rating ?? null,
      ratingCount: place.userRatingCount ?? null,
      priceLevel: googlePriceLevel(place.priceLevel),
      priceRange: formatPriceRange(place.priceRange),
      summary: place.editorialSummary?.text ?? null,
      openNow: place.regularOpeningHours?.openNow ?? null,
      weekdayHours: place.regularOpeningHours?.weekdayDescriptions ?? [],
      phone: place.nationalPhoneNumber ?? null,
      website: place.websiteUri ?? null,
      mapsUrl: place.googleMapsUri ?? null,
      features,
      reviews: (place.reviews ?? [])
        .map((review) => ({
          author: review.authorAttribution?.displayName ?? "Usuário do Google",
          authorUrl: review.authorAttribution?.uri ?? null,
          rating: review.rating ?? null,
          when: review.relativePublishTimeDescription ?? null,
          text: (review.text ?? review.originalText)?.text ?? "",
        }))
        .filter((review) => review.text.trim().length > 0)
        .slice(0, MAX_PROFILE_REVIEWS),
      photos,
    };
  });
