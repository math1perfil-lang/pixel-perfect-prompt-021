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

export const searchGooglePlaces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => searchInput.parse(input))
  .handler(async ({ data }): Promise<{ places: GooglePlace[] }> => {
    const lovableKey = process.env["LOVABLE_API_KEY"];
    const connectionKey = process.env["GOOGLE_MAPS_API_KEY_1"];
    if (!lovableKey || !connectionKey) {
      throw new Error("A conexão com o Google Maps não está configurada.");
    }

    const response = await fetch("https://connector-gateway.lovable.dev/google_maps/places/v1/places:searchNearby", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": connectionKey,
        "Content-Type": "application/json",
        "X-Goog-FieldMask": FIELD_MASK,
      },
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
