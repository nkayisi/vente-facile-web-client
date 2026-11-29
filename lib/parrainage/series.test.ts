import { describe, expect, it } from "vitest";

import { devisesDesSeries, lignesDuGraphique, serieDeLaDevise, toutANul } from "./series";

describe("serieDeLaDevise", () => {
  it("garde les seaux vides à zéro et ne prend qu'une devise", () => {
    const series = { USD: ["1.50", "0", "2.00"], CDF: ["5000", "0", "0"] };
    expect(serieDeLaDevise(series, "USD", 3)).toEqual([1.5, 0, 2]);
    expect(serieDeLaDevise(series, "EUR", 3)).toEqual([0, 0, 0]);
    expect(serieDeLaDevise(undefined, "USD", 2)).toEqual([0, 0]);
  });
});

describe("devisesDesSeries", () => {
  it("réunit les devises dans un ordre stable", () => {
    expect(devisesDesSeries({ USD: [] }, { CDF: [], USD: [] }, undefined)).toEqual(["CDF", "USD"]);
  });
});

describe("lignesDuGraphique", () => {
  it("rend une ligne par seau", () => {
    expect(lignesDuGraphique(["2026-11-01", "2026-11-02"], { a: [1, 2], b: [0] })).toEqual([
      { seau: "2026-11-01", a: 1, b: 0 },
      { seau: "2026-11-02", a: 2, b: 0 },
    ]);
  });
});

describe("toutANul", () => {
  it("dit quand rien n'a bougé", () => {
    expect(toutANul([0, 0], [0])).toBe(true);
    expect(toutANul([0, 1])).toBe(false);
  });
});
