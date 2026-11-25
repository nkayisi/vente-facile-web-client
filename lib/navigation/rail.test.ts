import { describe, expect, it } from "vitest";

import { estPageAuRail } from "./rail";

describe("estPageAuRail", () => {
  it("réduit la barre au point de vente", () => {
    expect(estPageAuRail("/dashboard/sales/pos")).toBe(true);
    expect(estPageAuRail("/dashboard/sales/pos/autre")).toBe(true);
  });

  it("laisse la barre ouverte partout ailleurs", () => {
    expect(estPageAuRail("/dashboard/sales")).toBe(false);
    expect(estPageAuRail("/dashboard/sales/registers")).toBe(false);
    expect(estPageAuRail("/dashboard")).toBe(false);
    expect(estPageAuRail(null)).toBe(false);
  });

  it("compare des segments, pas une sous-chaîne", () => {
    expect(estPageAuRail("/dashboard/sales/posx")).toBe(false);
  });
});
