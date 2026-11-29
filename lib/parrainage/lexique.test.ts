import { describe, expect, it } from "vitest";

import { LEXIQUE, MOTS_ECARTES, RUBRIQUES, definition, termesPour, type CleTerme } from "./lexique";

const CLES = Object.keys(LEXIQUE) as CleTerme[];

describe("le lexique des chiffres", () => {
  it("donne à chaque terme un titre et une définition, pour les deux rôles", () => {
    for (const cle of CLES) {
      expect(LEXIQUE[cle].titre.trim(), cle).not.toBe("");
      for (const role of ["partenaire", "agent"] as const) {
        expect(definition(cle, role).trim().length, `${cle} (${role})`).toBeGreaterThan(10);
      }
    }
  });

  it("n'emploie ni jargon ni mot remplacé dans un titre", () => {
    for (const cle of CLES) expect(LEXIQUE[cle].titre, cle).not.toMatch(MOTS_ECARTES);
  });

  it("n'emploie pas « argent » ni « nouvelles » dans une définition", () => {
    for (const cle of CLES) {
      for (const role of ["partenaire", "agent"] as const) expect(definition(cle, role), cle).not.toMatch(/argent|nouvelles/i);
    }
  });

  it("explique chaque terme une fois, et seulement les termes du lexique", () => {
    const expliques = RUBRIQUES.flatMap((r) => r.termes);
    expect([...expliques].sort()).toEqual([...CLES].sort());
  });

  it("ne parle pas à l'agent des agents à payer", () => {
    const finances = RUBRIQUES[1].termes;
    expect(termesPour("agent", finances)).not.toContain("a_payer_agents");
    expect(termesPour("partenaire", finances)).toContain("a_payer_agents");
  });

  it("dit au partenaire que son équipe compte dans ses inscriptions", () => {
    expect(definition("inscrites", "partenaire")).toContain("mon équipe");
    expect(definition("inscrites", "agent")).not.toContain("équipe");
  });
});
