import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY_BASE = "https://connector-gateway.lovable.dev/google_maps/places/v1";

export type PlaceSearchResult = {
  id: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  rating: number | null;
  ratingCount: number | null;
  type: string | null;
  photoName: string | null;
  mapsUrl: string | null;
};

const input = z.object({
  query: z.string().trim().min(2).max(120),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const responseSchema = z.object({
  places: z
    .array(
      z.object({
        id: z.string(),
        displayName: z.object({ text: z.string() }).optional(),
        formattedAddress: z.string().optional(),
        shortFormattedAddress: z.string().optional(),
        location: z.object({ latitude: z.number(), longitude: z.number() }).optional(),
        rating: z.number().optional(),
        userRatingCount: z.number().optional(),
        primaryTypeDisplayName: z.object({ text: z.string() }).optional(),
        googleMapsUri: z.string().optional(),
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
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.primaryTypeDisplayName",
  "places.googleMapsUri",
  "places.photos",
].join(",");

/**
 * Busca livre de locais em qualquer cidade ("trilhas em Garopaba", "restaurantes em Balneário Camboriú").
 * O ponto de partida só dá preferência aos resultados mais próximos; não limita a busca.
 */
export const searchPlacesText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data }): Promise<{ places: PlaceSearchResult[] }> => {
    const lovableKey = process.env["LOVABLE_API_KEY"];
    const connectionKey = process.env["GOOGLE_MAPS_API_KEY_1"];
    if (!lovableKey || !connectionKey) throw new Error("A conexão com o Google Maps não está configurada.");

    const response = await fetch(`${GATEWAY_BASE}/places:searchText`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": connectionKey,
        "Content-Type": "application/json",
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify({
        textQuery: data.query,
        languageCode: "pt-BR",
        regionCode: "BR",
        maxResultCount: 15,
        locationBias: { circle: { center: { latitude: data.lat, longitude: data.lng }, radius: 30000 } },
      }),
    });
    if (!response.ok) {
      console.error(`Text search failed [${response.status}]: ${await response.text()}`);
      throw new Error(`O Google não conseguiu buscar agora [${response.status}].`);
    }

    const payload = responseSchema.parse(await response.json());
    return {
      places: (payload.places ?? []).map((p) => ({
        id: p.id,
        name: p.displayName?.text ?? "Lugar sem nome",
        address: p.shortFormattedAddress ?? p.formattedAddress ?? null,
        lat: p.location?.latitude ?? null,
        lng: p.location?.longitude ?? null,
        rating: p.rating ?? null,
        ratingCount: p.userRatingCount ?? null,
        type: p.primaryTypeDisplayName?.text ?? null,
        photoName: p.photos?.[0]?.name ?? null,
        mapsUrl: p.googleMapsUri ?? null,
      })),
    };
  });
