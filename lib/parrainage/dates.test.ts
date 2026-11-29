import { describe, expect, it } from "vitest";

import { aujourdhui, estSansFin, jourCourt, joursAvant, periodeDuContrat } from "./dates";

describe("jourCourt", () => {
  it("lit un jour à midi local, donc sans le décaler", () => {
    expect(jourCourt("2026-11-28")).toContain("28");
  });
  it("laisse passer un instant complet", () => {
    expect(jourCourt("2026-11-28T10:00:00Z")).toContain("2026");
  });
  it("écrit un tiret sans valeur", () => {
    expect(jourCourt(null)).toBe("-");
  });
});

describe("joursAvant", () => {
  const ici = new Date(2026, 10, 27, 23, 30); // 27 novembre, tard le soir

  it("compte en jours du calendrier local, pas en heures", () => {
    expect(joursAvant("2026-11-28", ici)).toBe(1);
    expect(joursAvant("2026-11-27", ici)).toBe(0);
    expect(joursAvant("2026-11-20", ici)).toBe(-7);
  });

  it("traverse un changement de mois et d'année", () => {
    expect(joursAvant("2027-01-01", ici)).toBe(35);
  });

  it("ne devine rien sans date", () => {
    expect(joursAvant(null, ici)).toBeNull();
    expect(joursAvant("bientôt", ici)).toBeNull();
  });

  it("donne aujourd'hui en jour local", () => {
    expect(aujourdhui(ici)).toBe("2026-11-27");
  });
});

describe("periodeDuContrat", () => {
  it("dit un contrat sans fin en mots, jamais avec un tiret", () => {
    const phrase = periodeDuContrat("2026-01-01", null);
    expect(phrase).toMatch(/^depuis le .*2026, sans date de fin$/);
    expect(phrase).not.toContain("-");
  });

  it("dit un contrat daté du début à la fin", () => {
    expect(periodeDuContrat("2026-01-01", "2026-12-31")).toMatch(/^du .* au .*$/);
  });

  it("prend une majuscule en tête de phrase", () => {
    expect(periodeDuContrat("2026-01-01", null, { debutDePhrase: true })).toMatch(/^Depuis le /);
    expect(periodeDuContrat("2026-01-01", "2026-12-31", { debutDePhrase: true })).toMatch(/^Du /);
  });

  it("ne fabrique pas de date absente", () => {
    expect(periodeDuContrat(null, null)).toBe("dates non renseignées");
  });
});

describe("estSansFin", () => {
  it("exige un début et l'absence de fin", () => {
    expect(estSansFin("2026-01-01", null)).toBe(true);
    expect(estSansFin("2026-01-01", "")).toBe(true);
    expect(estSansFin("2026-01-01", "2026-12-31")).toBe(false);
    expect(estSansFin(null, null)).toBe(false);
  });
});
