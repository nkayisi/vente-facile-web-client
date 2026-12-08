import { describe, expect, it } from "vitest";

import type { ProfitMargins } from "@/actions/reports.actions";

import { etatDuNet, margeBrute } from "./benefice";

const base: ProfitMargins = {
  total_revenue: "135.00",
  total_cost: "30.00",
  gross_profit: "105.00",
  gross_margin_percentage: "77.78",
  total_expenses: "30.00",
  net_profit: "75.00",
  net_margin_percentage: "55.56",
  returns_count: 0,
  lines_without_cost: 0,
};

describe("le bénéfice à l'écran", () => {
  it("rend le net et ses charges quand il est calculé", () => {
    expect(etatDuNet(base)).toEqual({ calcule: true, net: 75, marge: 55.56, charges: 30 });
  });

  it("dit pourquoi le net n'est pas calculé, et ne l'invente jamais à zéro", () => {
    const pm = {
      ...base,
      total_expenses: null,
      net_profit: null,
      net_margin_percentage: null,
      net_profit_unavailable_reason: "Le bénéfice net ne se calcule pas pour un vendeur.",
    };
    expect(etatDuNet(pm)).toEqual({
      calcule: false,
      motif: "Le bénéfice net ne se calcule pas pour un vendeur.",
    });
  });

  it("un motif l'emporte toujours sur un nombre", () => {
    // Un serveur qui rendrait les deux : on ne montre pas un net qu'il dit
    // ne pas savoir calculer.
    const pm = { ...base, net_profit_unavailable_reason: "Vous ne voyez que vos propres ventes." };
    expect(etatDuNet(pm).calcule).toBe(false);
  });

  it("une marge sans chiffre d'affaires n'est pas zéro", () => {
    expect(margeBrute({ ...base, gross_margin_percentage: null })).toBeNull();
  });
});
