import { describe, expect, it } from "vitest";

import { avancement, joursRestantsDuMois, moisAViser, moisCourant, nomDuMois } from "./objectifs";

describe("objectifs", () => {
  it("nomme un mois en français", () => {
    expect(nomDuMois("2026-11-01")).toBe("novembre 2026");
    expect(nomDuMois("2026-08", { majuscule: true })).toBe("Août 2026");
  });

  it("vise le mois en cours et les suivants, en passant l'année", () => {
    const d = new Date(2026, 10, 30, 23, 30);
    expect(moisCourant(d)).toBe("2026-11");
    expect(moisAViser(3, d)).toEqual(["2026-11", "2026-12", "2027-01"]);
  });

  it("compte les jours restants, aujourd'hui compris", () => {
    expect(joursRestantsDuMois(new Date(2026, 10, 28))).toBe(3);
    expect(joursRestantsDuMois(new Date(2024, 1, 1))).toBe(29);
  });

  it("borne la barre, dit ce qui manque", () => {
    expect(avancement(3, 4)).toEqual({ pourcent: 75, atteint: false, reste: 1 });
    expect(avancement(6, 4)).toEqual({ pourcent: 100, atteint: true, reste: 0 });
    expect(avancement(2, 0)).toBeNull();
  });
});
