import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  GOOGLE_PLACES_RESULT_LIMIT,
  clampNearbyRadiusKm,
  googlePriceLevel,
  groupForPlaceTypes,
  includedTypesForGroups,
  type GooglePlace,
} from "./google-places";

const searchInput = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusKm: z.number().positive().max(100),
  groups: z.array(z.enum(["natureza", "gastronomia", "entretenimento", "esporte", "cultura", "social", "familia"])).max(7),
});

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
].join(",");

const GOOGLE_PLACES_URL = "https://places.googleapis.com/v1/places:searchNearby";
const LOVABLE_GATEWAY_URL = "https://connector-gateway.lovable.dev/google_maps/places/v1/places:searchNearby";

/**
 * Prefers your own Google Places API key (secret GOOGLE_PLACES_API_KEY, server only).
 * Falls back to the Lovable Google Maps connector when that secret is not set.
 */
function placesRequestTarget(): { url: string; headers: Record<string, string> } {
  const ownKey = process.env["GOOGLE_PLACES_API_KEY"];
  if (ownKey) {
    return {
      url: GOOGLE_PLACES_URL,
      headers: {
        "X-Goog-Api-Key": ownKey,
        "Content-Type": "application/json",
        "X-Goog-FieldMask": FIELD_MASK,
      },
    };
  }

  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["GOOGLE_MAPS_API_KEY"];
  if (!lovableKey || !connectionKey) {
    throw new Error("A chave do Google Places não está configurada (GOOGLE_PLACES_API_KEY).");
  }
  return {
    url: LOVABLE_GATEWAY_URL,
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
      "X-Goog-FieldMask": FIELD_MASK,
    },
  };
}

export const searchGooglePlaces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => searchInput.parse(input))
  .handler(async ({ data }): Promise<{ places: GooglePlace[] }> => {
    const target = placesRequestTarget();

    const response = await fetch(target.url, {
      method: "POST",
      headers: target.headers,
      body: JSON.stringify({
        includedTypes: includedTypesForGroups(data.groups),
        maxResultCount: GOOGLE_PLACES_RESULT_LIMIT,
        rankPreference: "DISTANCE",
        languageCode: "pt-BR",
        regionCode: "BR",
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
          throw new Error("A chave do Google Places está restrita por endereço de site. Para a chave do servidor, use restrição por API (e opcionalmente por IP), não por endereço de site.");
        }
        if (reason === "API_KEY_SERVICE_BLOCKED") {
          throw new Error("A chave do Google Places não permite a Places API (New). Habilite essa API para a chave do servidor no Google Cloud Console.");
        }
      }
      throw new Error(`O Google não conseguiu buscar os lugares agora [${response.status}]: ${errorBody}`);
    }

    const payload = nearbyResponseSchema.parse(await response.json());
    const places = (payload.places ?? []).map((place) => {
      const types = place.types ?? [];
      return {
        id: place.id,
        name: place.displayName?.text ?? "Lugar sem nome",
        address: place.formattedAddress ?? null,
        lat: place.location.latitude,
        lng: place.location.longitude,
        group_key: groupForPlaceTypes(place.primaryType, types),
        types,
        rating: place.rating ?? null,
        ratingCount: place.userRatingCount ?? null,
        mapsUrl: place.googleMapsUri ?? null,
        priceLevel: googlePriceLevel(place.priceLevel),
      };
    });
    return { places };
  });
