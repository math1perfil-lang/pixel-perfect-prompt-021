import type { GroupKey } from "./constants";
import type { LatLng } from "./geo";

export const GOOGLE_PLACES_RESULT_LIMIT = 20;
export const MAX_NEARBY_RADIUS_KM = 50;

/** Types supported by Places API (New) Nearby Search, grouped for RULIS. */
export const PLACE_TYPES_BY_GROUP: Record<GroupKey, readonly string[]> = {
  natureza: ["beach", "hiking_area", "park", "national_park", "garden", "marina", "wildlife_park"],
  gastronomia: ["restaurant", "bar", "cafe", "bakery", "meal_takeaway"],
  entretenimento: ["movie_theater", "bowling_alley", "amusement_center", "amusement_park", "night_club", "tourist_attraction"],
  esporte: ["sports_club", "gym", "stadium", "skateboard_park"],
  cultura: ["art_gallery", "museum", "cultural_center", "performing_arts_theater", "historical_landmark"],
  social: ["event_venue", "bar", "night_club"],
  familia: ["playground", "zoo", "aquarium", "water_park", "park"],
};

const GROUP_PRIORITY: readonly GroupKey[] = [
  "natureza",
  "cultura",
  "esporte",
  "familia",
  "entretenimento",
  "gastronomia",
  "social",
];

export function includedTypesForGroups(groups: readonly GroupKey[]): string[] {
  const selected = groups.length > 0 ? groups : GROUP_PRIORITY;
  return [...new Set(selected.flatMap((group) => PLACE_TYPES_BY_GROUP[group]))];
}

/** Groups a single Google type belongs to, in RULIS priority order. */
function groupsForType(type: string): GroupKey[] {
  return GROUP_PRIORITY.filter((group) => PLACE_TYPES_BY_GROUP[group].includes(type));
}

/**
 * Decides the single RULIS group of a place.
 * 1. The place's main (primary) type decides; Google's order of the other types is ignored.
 * 2. If the person filtered by groups (`preferred`), the place keeps a preferred group it genuinely matches
 *    (by its main type first, then by any of its types), so a "Natureza" search never returns a "Cultura" dot.
 * 3. Otherwise the highest-priority matching group wins.
 */
export function groupForPlaceTypes(primaryType?: string, types: readonly string[] = [], preferred: readonly GroupKey[] = []): GroupKey {
  const primaryPool = primaryType ? groupsForType(primaryType) : [];
  const allPool = [...new Set(types.flatMap(groupsForType))].sort((a, b) => GROUP_PRIORITY.indexOf(a) - GROUP_PRIORITY.indexOf(b));

  if (preferred.length > 0) {
    const fromPrimary = primaryPool.find((group) => preferred.includes(group));
    if (fromPrimary) return fromPrimary;
    const fromAll = allPool.find((group) => preferred.includes(group));
    if (fromAll) return fromAll;
  }
  return primaryPool[0] ?? allPool[0] ?? "entretenimento";
}

export function googlePriceLevel(value?: string): number | null {
  switch (value) {
    case "PRICE_LEVEL_FREE":
      return 0;
    case "PRICE_LEVEL_INEXPENSIVE":
      return 1;
    case "PRICE_LEVEL_MODERATE":
      return 2;
    case "PRICE_LEVEL_EXPENSIVE":
      return 3;
    case "PRICE_LEVEL_VERY_EXPENSIVE":
      return 4;
    default:
      return null;
  }
}

type Money = { currencyCode?: string | undefined; units?: string | undefined };

/** "R$ 100–150", "a partir de R$ 200" ou "até R$ 60": a média de gasto por pessoa que o Google informa (quando informa). */
export function formatPriceRange(range: { startPrice?: Money | undefined; endPrice?: Money | undefined } | undefined): string | null {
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

/** Sem faixa em reais, só uma ideia do nível de preço, em palavras (nunca "R$R$R$"). */
export function priceLevelWords(level: number | null): string | null {
  if (level == null) return null;
  return ["Gratuito", "Preço baixo", "Preço médio", "Preço alto", "Preço muito alto"][level] ?? null;
}

export function clampNearbyRadiusKm(value: number): number {
  return Math.min(MAX_NEARBY_RADIUS_KM, Math.max(0.5, value));
}

export type GooglePlace = {
  id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  group_key: GroupKey;
  types: string[];
  rating: number | null;
  ratingCount: number | null;
  mapsUrl: string | null;
  priceLevel: number | null;
  /** Média de gasto por pessoa informada pelo Google, já formatada ("R$ 100–150"). */
  priceRange: string | null;
  /** Resource name of the first Google photo (places/…/photos/…), used for the thumbnail. */
  photoName: string | null;
};

export type MapSearchArea = {
  center: LatLng;
  viewportRadiusKm: number;
};

/** Everything the in-app place profile shows, as provided by Google Places. */
export type PlaceDetails = {
  id: string;
  name: string;
  typeLabel: string | null;
  group_key: GroupKey;
  address: string | null;
  lat: number | null;
  lng: number | null;
  rating: number | null;
  ratingCount: number | null;
  priceLevel: number | null;
  /** Média de gasto por pessoa informada pelo Google, já formatada ("R$ 100–150"). */
  priceRange: string | null;
  summary: string | null;
  openNow: boolean | null;
  weekdayHours: string[];
  phone: string | null;
  website: string | null;
  mapsUrl: string | null;
  features: string[];
  reviews: { author: string; authorUrl: string | null; rating: number | null; when: string | null; text: string }[];
  photos: { url: string; credit: string | null; creditUrl: string | null }[];
};
