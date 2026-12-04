import { describe, expect, it } from "vitest";

import {
  cellulesDeLaPeriode,
  cellulesDuMouvement,
  classeDeLigne,
  decalerJour,
  devisesDuRapport,
  estTriDuBilan,
  jourLocal,
  ongletAvecBilan,
  premierDuMois,
  retraitDeLigne,
  tonDuMontant,
  TRIS_BILAN,
  VUES_BILAN,
} from "./rapport-caisse";

describe("les dates d'une fenêtre", () => {
  it("écrit le jour local, jamais celui de Greenwich", () => {
    // 00 h 30 le 3 octobre à Kinshasa : `toISOString()` dirait le 2.
    expect(jourLocal(new Date(2026, 9, 3, 0, 30))).toBe("2026-10-03");
  });

  it("décale un jour en heure locale, en passant le mois et l'année", () => {
    expect(decalerJour("2026-10-01", -1)).toBe("2026-09-30");
    expect(decalerJour("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("donne le premier du mois", () => {
    expect(premierDuMois(new Date(2026, 1, 28))).toBe("2026-02-01");
  });
});

describe("le bilan", () => {
  it("propose Actif, Passif, Synthèse, dans cet ordre", () => {
    expect(VUES_BILAN.map((v) => v.label)).toEqual(["Actif", "Passif", "Synthèse"]);
  });

  it("propose les cinq tris du serveur, alphabétique en tête", () => {
    expect(TRIS_BILAN.map((t) => t.value)).toEqual([
      "alpha",
      "montant_desc",
      "montant_asc",
      "comptoir",
      "nombre",
    ]);
    expect(estTriDuBilan("nombre")).toBe(true);
    expect(estTriDuBilan("au_hasard")).toBe(false);
  });

  it("ne se propose pas sur la journée", () => {
    expect(ongletAvecBilan("daily")).toBe(false);
    expect(ongletAvecBilan("monthly")).toBe(true);
    expect(ongletAvecBilan("annual")).toBe(true);
    expect(ongletAvecBilan("custom")).toBe(true);
  });
});

describe("la présentation", () => {
  it("met en relief les intertitres et les totaux, pas les lignes", () => {
    expect(classeDeLigne("line")).toBe("");
    expect(classeDeLigne("total")).toContain("font-semibold");
    expect(classeDeLigne("grand_total")).toContain("font-bold");
  });

  it("met une sous-ligne en retrait, en sourdine", () => {
    expect(retraitDeLigne("detail")).toContain("pl-");
    expect(retraitDeLigne("line")).toBe("");
    expect(classeDeLigne("detail")).toContain("text-muted-foreground");
  });

  it("colore les lignes de l'actif et du passif, jamais un solde ni un zéro", () => {
    expect(tonDuMontant("actif", "line", "120.00")).toContain("green");
    expect(tonDuMontant("passif", "line", "120.00")).toContain("red");
    expect(tonDuMontant("synthese", "line", "120.00")).toBe("");
    expect(tonDuMontant("actif", "total", "120.00")).toBe("");
    expect(tonDuMontant("actif", "line", "0.00")).toBe("");
    expect(tonDuMontant("actif", "line", null)).toBe("");
  });
});

describe("les tableaux des rapports : une colonne par devise", () => {
  it("ne remplit que les colonnes de la devise d'un mouvement", () => {
    expect(
      cellulesDuMouvement({ currency: "USD", direction: "in", amount: "20.00", running_balance: "120.00" })
    ).toEqual({ USD: { in: "20.00", out: null, balance: "120.00" } });
    expect(
      cellulesDuMouvement({ currency: "CDF", direction: "out", amount: "500", running_balance: "1000" })
    ).toEqual({ CDF: { in: null, out: "500", balance: "1000" } });
  });

  it("lit le solde calculé par le serveur, le solde stocké n'étant qu'un repli", () => {
    const m = { currency: "USD", direction: "in", amount: "5", balance_after: "999" };
    expect(cellulesDuMouvement({ ...m, running_balance: "105" }).USD.balance).toBe("105");
    expect(cellulesDuMouvement(m).USD.balance).toBe("999");
  });

  it("laisse vides les entrées et sorties d'une devise immobile, pas son solde", () => {
    const cellules = cellulesDeLaPeriode({
      key: "2026-10-03",
      label: "03/10/2026",
      by_currency: {
        CDF: { total_in: "500.00", total_out: "0.00", balance: "500.00" },
        USD: { total_in: "0.00", total_out: "0.00", balance: "40.00" },
      },
    });
    expect(cellules.CDF).toEqual({ in: "500.00", out: null, balance: "500.00" });
    expect(cellules.USD).toEqual({ in: null, out: null, balance: "40.00" });
  });

  it("prend les devises du serveur, sinon celles des soldes, jamais aucune", () => {
    expect(devisesDuRapport({ currencies: ["USD", "CDF"] }, "CDF")).toEqual(["USD", "CDF"]);
    expect(devisesDuRapport({ by_currency: [{ currency: "CDF" }] }, "USD")).toEqual(["CDF"]);
    expect(devisesDuRapport({}, "CDF")).toEqual(["CDF"]);
  });
});
