import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { ACTES, EVENEMENTS, lectureUsage } from "./libelles";

describe("lectureUsage", () => {
  it("accorde et dit l'absence de vente", () => {
    expect(lectureUsage(0, null)).toBe("Aucun jour actif sur 30 · aucune vente");
    expect(lectureUsage(1, null)).toBe("1 jour actif sur 30 · aucune vente");
    expect(lectureUsage(12, "2026-11-24T10:00:00Z")).toMatch(/^12 jours actifs sur 30 · dernière vente le 24 nov/);
  });

  it("ne lit jamais l'inconnu comme zéro", () => {
    expect(lectureUsage(null, null)).toBe("-");
  });
});

describe("ACTES", () => {
  // La source du serveur, lue telle quelle : une liste recopiée ici dériverait.
  const source = readFileSync(resolve(__dirname, "../../../backend/apps/partners/journal.py"), "utf8");
  const bloc = source.split("class Acte:")[1]?.split(/\n\S/)[0] ?? "";
  const codes = [...bloc.matchAll(/=\s*'([a-z_]+)'/g)].map((m) => m[1]);

  it("lit bien les actes du serveur (sinon le croisement ne prouverait rien)", () => {
    expect(codes.length).toBeGreaterThanOrEqual(15);
  });

  it("nomme chaque acte du serveur, et aucun qui n'existe pas", () => {
    expect(Object.keys(ACTES).sort()).toEqual([...codes].sort());
  });
});

describe("EVENEMENTS", () => {
  const source = readFileSync(resolve(__dirname, "../../../backend/apps/partners/models.py"), "utf8");
  const bloc = source.split("class PartnerEvent(")[1]?.split("class Kind(models.TextChoices):")[1]?.split(/\n\n/)[0] ?? "";
  const codes = [...bloc.matchAll(/=\s*'([a-z_]+)'/g)].map((m) => m[1]);

  it("lit bien les genres du serveur", () => {
    expect(codes.length).toBeGreaterThanOrEqual(6);
  });

  it("nomme chaque genre de nouvelle du serveur, et aucun qui n'existe pas", () => {
    expect(Object.keys(EVENEMENTS).sort()).toEqual([...codes].sort());
  });
});
