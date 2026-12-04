import { describe, expect, it } from "vitest";

import { CORPS_MINIMAL, corpsAjuste } from "./valeur-ajustee";

describe("corpsAjuste", () => {
  it("garde le corps voulu quand la valeur tient", () => {
    expect(corpsAjuste(24, 150, 120)).toBe(24);
    expect(corpsAjuste(24, 150, 150)).toBe(24);
  });

  it("réduit le corps dans la proportion du débordement", () => {
    // 200 px de texte pour 150 px de place : 24 × 0,75 = 18.
    expect(corpsAjuste(24, 150, 200)).toBe(18);
  });

  it("arrondit vers le bas, jamais vers le haut", () => {
    // 24 × 130 / 177 = 17,627… : 17,6 et non 17,7.
    expect(corpsAjuste(24, 130, 177)).toBe(17.6);
    expect(corpsAjuste(24, 130, 177) * (177 / 24)).toBeLessThanOrEqual(130);
  });

  it("ne descend jamais sous le corps minimal", () => {
    expect(corpsAjuste(24, 40, 400)).toBe(CORPS_MINIMAL);
  });

  it("ne touche à rien tant que la carte n'a pas de largeur", () => {
    expect(corpsAjuste(24, 0, 300)).toBe(24);
    expect(corpsAjuste(24, Number.NaN, 300)).toBe(24);
  });
});
