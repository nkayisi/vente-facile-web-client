import { describe, expect, it } from "vitest";

import { estPositif, produitDecimal, sommeDecimale, totauxParDevise } from "./montants";

describe("sommeDecimale", () => {
  it("additionne sans erreur de virgule flottante", () => {
    expect(sommeDecimale("0.10", "0.20")).toBe("0.30");
  });
  it("garde une contrepassation négative", () => {
    expect(sommeDecimale("1200.00", "50.00", "-300.00")).toBe("950.00");
  });
  it("rend un total négatif", () => {
    expect(sommeDecimale("10", "-25")).toBe("-15");
  });
  it("aligne des précisions différentes", () => {
    expect(sommeDecimale("1", "0.5", "0.25")).toBe("1.75");
  });
  it("lit une valeur absente comme zéro", () => {
    expect(sommeDecimale(undefined, "", "3.00")).toBe("3.00");
  });
  it("garde les grands montants en francs", () => {
    expect(sommeDecimale("12500000", "9999999")).toBe("22499999");
  });
});

describe("totauxParDevise", () => {
  it("ne mêle jamais deux devises, et range les devises dans un ordre stable", () => {
    expect(
      totauxParDevise([
        { currency: "USD", montant: "1.10" },
        { currency: "CDF", montant: "2500" },
        { currency: "USD", montant: "0.20" },
      ]),
    ).toEqual([
      { currency: "CDF", total: "2500" },
      { currency: "USD", total: "1.30" },
    ]);
  });

  it("garde une devise dont le total vaut zéro", () => {
    expect(totauxParDevise([{ currency: "USD", montant: "0.00" }])).toEqual([{ currency: "USD", total: "0.00" }]);
  });

  it("rend une liste vide sans entrée", () => {
    expect(totauxParDevise([])).toEqual([]);
  });
});

describe("estPositif", () => {
  it.each([
    ["0.01", true],
    ["12500000", true],
    ["0.00", false],
    ["0", false],
    ["-3.00", false],
    ["", false],
    [null, false],
  ])("%s → %s", (valeur, attendu) => {
    expect(estPositif(valeur as string | null)).toBe(attendu);
  });
});

describe("produitDecimal", () => {
  it("multiplie un prix par un nombre d'appareils, aux décimales du prix", () => {
    expect(produitDecimal("120.50", 3)).toBe("361.50");
    expect(produitDecimal("0.10", 3)).toBe("0.30");
    expect(produitDecimal("45000", 2)).toBe("90000");
    expect(produitDecimal("120.00", 0)).toBe("0.00");
  });
});
