import { encode } from "uqr";
import { describe, expect, it } from "vitest";

import { cheminQr, modulesDuTrace } from "./qr";

const LIEN = "https://vente-facile.net/auth/register?code=JEAN2026";

describe("cheminQr", () => {
  it("dessine exactement les modules noirs de la matrice", () => {
    const trace = cheminQr(LIEN, { ecc: "Q", marge: 4 });
    const attendu = encode(LIEN, { ecc: "Q", border: 4 }).data;
    expect(trace.taille).toBe(attendu.length);
    expect(modulesDuTrace(trace)).toEqual(attendu);
  });

  it("garde la zone de silence blanche", () => {
    const grille = modulesDuTrace(cheminQr(LIEN, { marge: 2 }));
    const bord = [...grille[0], ...grille[1], ...grille[grille.length - 1], ...grille.map((r) => r[0])];
    expect(bord.every((m) => !m)).toBe(true);
  });

  it("porte les trois repères de position", () => {
    const marge = 2;
    const grille = modulesDuTrace(cheminQr(LIEN, { marge }));
    const n = grille.length;
    // Le coin d'un repère est noir, la case juste à l'intérieur de son anneau aussi.
    for (const [x, y] of [[marge, marge], [n - marge - 7, marge], [marge, n - marge - 7]]) {
      expect(grille[y][x]).toBe(true);
      expect(grille[y + 1][x + 1]).toBe(false);
      expect(grille[y + 3][x + 3]).toBe(true);
    }
  });

  it("est déterministe", () => {
    expect(cheminQr(LIEN)).toEqual(cheminQr(LIEN));
  });
});
