import { describe, expect, it } from "vitest";

import { affichage, ALPHABET, cle, normaliserSaisie, TAILLE_MAX } from "./code";

describe("code de parrainage", () => {
  it("s'affiche en majuscules, sans séparateurs", () => {
    expect(affichage(" awa-2026 ")).toBe("AWA2026");
    expect(affichage("jean limete")).toBe("JEANLIMETE");
  });

  it("ramène les confusions à une seule clé", () => {
    expect(cle("JEAN-LIMETE")).toBe(cle("jean 1imete"));
    expect(cle("PO1")).toBe("P01");
  });

  it("n'emploie au tirage aucun caractère qu'on confond", () => {
    for (const c of ["0", "O", "1", "I", "L"]) expect(ALPHABET).not.toContain(c);
  });
});

describe("saisie d'un code", () => {
  it("passe en majuscules à chaque frappe", () => {
    expect(normaliserSaisie("awa", 3)).toEqual({ valeur: "AWA", curseur: 3 });
  });

  it("garde le curseur à sa place quand on corrige au milieu", () => {
    // « aw|a » : le curseur était après le w, il y reste.
    expect(normaliserSaisie("awa2026", 2)).toEqual({ valeur: "AWA2026", curseur: 2 });
  });

  it("ne compte pas le séparateur qu'il vient de retirer", () => {
    // « awa-|2026 » : le tiret disparaît, le curseur reste entre A et 2.
    expect(normaliserSaisie("awa-2026", 4)).toEqual({ valeur: "AWA2026", curseur: 3 });
  });

  it("se borne à la taille maximale, curseur compris", () => {
    const { valeur, curseur } = normaliserSaisie("abcdefghijklmnop", 16);
    expect(valeur).toHaveLength(TAILLE_MAX);
    expect(curseur).toBe(TAILLE_MAX);
  });

  it("borne après avoir retiré les séparateurs, pas avant", () => {
    // Un code collé avec des espaces n'est pas coupé avant d'avoir été nettoyé.
    expect(normaliserSaisie("jean - limete", 13).valeur).toBe("JEANLIMETE");
  });
});
