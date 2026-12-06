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

export function groupForPlaceTypes(primaryType?: string, types: readonly string[] = []): GroupKey {
  const ordered = primaryType ? [primaryType, ...types] : types;
  for (const type of ordered) {
    for (const group of GROUP_PRIORITY) {
      if (PLACE_TYPES_BY_GROUP[group].includes(type)) return group;
    }
  }
  return "entretenimento";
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
