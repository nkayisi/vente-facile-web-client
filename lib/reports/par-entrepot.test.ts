import { describe, expect, it } from "vitest";

import { ecartHorsEntrepot, ligneSansEntrepot } from "./par-entrepot";

describe("l'écart hors entrepôt", () => {
  it("nomme la charge d'établissement que le total retire et qu'aucune ligne ne porte", () => {
    expect(ecartHorsEntrepot("44.00", ["34.00", "0.00"])).toBe(10);
  });

  it("un rapport équilibré n'a AUCUN écart, même quand les flottants en laissent un", () => {
    // 0.1 + 0.2 vaut 0.30000000000000004 : soustrait de 0.3, un reste de
    // 5e-17 ferait écrire « 0 $ hors entrepôt ».
    expect(ecartHorsEntrepot("0.30", ["0.10", "0.20"])).toBe(0);
    expect(ecartHorsEntrepot("315585.30", ["315585.30"])).toBe(0);
  });

  it("une valeur absente compte pour zéro, sans fabriquer d'écart", () => {
    expect(ecartHorsEntrepot(null, [])).toBe(0);
  });
});

describe("la ligne « Sans entrepôt »", () => {
  it("porte l'écart de chaque colonne, pour que la colonne retombe sur son total", () => {
    const ligne = ligneSansEntrepot(
      { sales_total: "100.00", gross_profit: "40.00", charges_total: "44.00", net_profit: "-4.00" },
      [{ sales_total: "100.00", gross_profit: "40.00", charges_total: "34.00", net_profit: "6.00" }],
    );
    expect(ligne).toEqual({
      sales_total: 0,
      gross_profit: 0,
      charges_total: 10,
      net_profit: -10,
      cash_net: 0,
      stock_value: 0,
    });
  });

  it("n'existe pas quand tout est réparti", () => {
    expect(
      ligneSansEntrepot({ sales_total: "0.30" }, [{ sales_total: "0.10" }, { sales_total: "0.20" }]),
    ).toBeNull();
  });
});
