import { describe, expect, it } from "vitest";

import { ecartEnPoints, etiquetteAxe, etiquetteInfobulle, evolution, lireClePeriode, pourCent } from "./periodes";

describe("lireClePeriode", () => {
  it("retombe sur 30 jours pour une valeur inconnue", () => {
    expect(lireClePeriode("12m")).toBe("12m");
    expect(lireClePeriode("7j")).toBe("30j");
    expect(lireClePeriode(null)).toBe("30j");
  });
});

describe("etiquettes", () => {
  it("lit un jour à midi local, jamais la veille", () => {
    expect(etiquetteAxe("2026-03-01", "jour")).toBe("1 mars");
    expect(etiquetteAxe("2026-11-01", "mois")).toBe("nov");
    expect(etiquetteInfobulle("2026-11-01", "mois")).toBe("novembre 2026");
    expect(etiquetteInfobulle("2026-11-09", "semaine")).toBe("Semaine du 9 novembre");
  });
});

describe("evolution", () => {
  it("n'invente pas de pourcentage sur un précédent nul", () => {
    expect(evolution(null, 3, "aux 30 jours précédents")?.texte).toBe("Nouveau");
    expect(evolution(null, 0, "aux 30 jours précédents")).toBeNull();
  });

  it("signe, décimale française, et une phrase pour le lecteur d'écran", () => {
    const e = evolution(12.5, 9, "aux 30 jours précédents");
    expect(e?.texte).toBe("+12,5 %");
    expect(e?.sens).toBe("hausse");
    expect(e?.lecteur).toBe("en hausse de 12,5 % par rapport aux 30 jours précédents");
    expect(evolution(-50, 1, "x")?.texte).toBe("−50 %");
    expect(evolution(0, 2, "x")?.sens).toBe("stable");
  });
});

describe("ecartEnPoints", () => {
  it("parle en points et accorde", () => {
    expect(ecartEnPoints(1, "x")?.texte).toBe("+1 point");
    expect(ecartEnPoints(-3.5, "x")?.texte).toBe("−3,5 points");
    expect(ecartEnPoints(null, "x")).toBeNull();
  });
});

describe("pourCent", () => {
  it("rend un tiret pour l'inconnu", () => {
    expect(pourCent(33.3)).toBe("33,3 %");
    expect(pourCent(null)).toBe("-");
  });
});
