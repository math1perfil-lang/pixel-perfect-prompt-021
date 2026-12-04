import { describe, expect, it } from "vitest";
import {
  GOOGLE_PLACES_RESULT_LIMIT,
  clampNearbyRadiusKm,
  groupForPlaceTypes,
  includedTypesForGroups,
} from "@/lib/google-places";

describe("Descoberta de lugares reais no Google", () => {
  it("usa apenas tipos de gastronomia quando essa categoria é selecionada", () => {
    const types = includedTypesForGroups(["gastronomia"]);
    expect(types).toContain("restaurant");
    expect(types).toContain("cafe");
    expect(types).not.toContain("park");
  });

  it("inclui praias, trilhas, cinemas, museus e boliches na busca geral", () => {
    expect(includedTypesForGroups([])).toEqual(
      expect.arrayContaining(["beach", "hiking_area", "movie_theater", "museum", "bowling_alley"]),
    );
  });

  it("mantém a categoria do tipo principal do estabelecimento", () => {
    expect(groupForPlaceTypes("restaurant", ["park", "restaurant"])).toBe("gastronomia");
  });

  it("limita cada busca a 20 lugares e 50 km", () => {
    expect(GOOGLE_PLACES_RESULT_LIMIT).toBe(20);
    expect(clampNearbyRadiusKm(60)).toBe(50);
    expect(clampNearbyRadiusKm(0.1)).toBe(0.5);
  });
});
