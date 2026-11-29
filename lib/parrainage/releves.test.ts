import { describe, expect, it } from "vitest";

import { relevesParMois } from "./releves";
import type { Releve } from "./types";

const r = (month: string, currency: string): Releve =>
  ({ id: `${month}-${currency}`, month, currency, opening: "0", commissions: "0", catch_up: "0", reversals: "0", payouts: "0", closing: "0", closed_at: "", creditor: null }) as unknown as Releve;

describe("relevesParMois", () => {
  it("une carte par mois, dans l'ordre du serveur, devises triées", () => {
    const groupes = relevesParMois([r("2026-10-01", "USD"), r("2026-10-01", "CDF"), r("2026-09-01", "USD")]);
    expect(groupes.map((g) => g.mois)).toEqual(["2026-10", "2026-09"]);
    expect(groupes[0].releves.map((x) => x.currency)).toEqual(["CDF", "USD"]);
  });

  it("rien, rien", () => {
    expect(relevesParMois([])).toEqual([]);
  });
});
