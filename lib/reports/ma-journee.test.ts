import { describe, expect, it } from "vitest";

import { CHOIX_TOUS, type MembrePerimetre } from "@vente-facile/core";
import { buildDayReport } from "@vente-facile/core/receipt";

import type { MyDayReport } from "@/actions/reports.actions";

import {
  jourEnLettres,
  montreLeVendeur,
  parametresDeMaJournee,
  ticketDeLaJournee,
} from "./ma-journee";

const MOI = "u-moi";

function membre(m: Partial<MembrePerimetre>): MembrePerimetre {
  return {
    role: "manager",
    permissions: ["dashboard.view", "sales.view"],
    affectes: [{ id: "wh-a", name: "Boutique A" }],
    consulteTout: false,
    ...m,
  } as MembrePerimetre;
}

describe("la portée de Ma journée, traduite en paramètres", () => {
  it("rien choisi n'envoie RIEN : le serveur applique « mes opérations »", () => {
    expect(parametresDeMaJournee(membre({}), { entrepot: null, utilisateur: null }, MOI)).toEqual({});
  });

  it("le gérant qui choisit son entrepôt voit toute sa journée", () => {
    expect(
      parametresDeMaJournee(membre({}), { entrepot: "wh-a", utilisateur: null }, MOI),
    ).toEqual({ warehouse: "wh-a" });
  });

  it("« Toute l'équipe » sans entrepôt part en all_users", () => {
    expect(
      parametresDeMaJournee(membre({}), { entrepot: null, utilisateur: CHOIX_TOUS }, MOI),
    ).toEqual({ all_users: "1" });
  });

  it("un collègue part avec son identifiant", () => {
    expect(
      parametresDeMaJournee(membre({}), { entrepot: null, utilisateur: "u-b" }, MOI),
    ).toEqual({ user: "u-b" });
  });

  it("un entrepôt hors périmètre est écarté avant de partir", () => {
    expect(
      parametresDeMaJournee(membre({}), { entrepot: "wh-z", utilisateur: null }, MOI),
    ).toEqual({});
  });

  it("le caissier n'envoie jamais rien, quoi qu'il reste dans l'état de l'écran", () => {
    const caissier = membre({ role: "cashier", consulteTout: true });
    expect(
      parametresDeMaJournee(caissier, { entrepot: "wh-a", utilisateur: CHOIX_TOUS }, MOI),
    ).toEqual({});
  });
});

describe("la date de la journée", () => {
  it("se lit sans fuseau, première lettre en capitale", () => {
    expect(jourEnLettres("2026-11-23")).toBe("Lundi 23 novembre 2026");
  });
});

function rapport(p: Partial<MyDayReport> = {}): MyDayReport {
  return {
    date: "2026-11-23",
    as_of: "14:07",
    currency: "USD",
    scope: { kind: "moi", label: "Mes opérations", user: MOI, warehouse: null, all_warehouses: false },
    can_list_sales: true,
    sales: {
      count: 2,
      total: "700.00",
      on_credit: "150.00",
      on_credit_count: 1,
      lines: [
        { id: "1", reference: "VT-1", time: "09:10", customer: null, seller: "A", status: "completed", currency: "USD", total: "500.00", amount_due: "0.00" },
        { id: "2", reference: "VT-2", time: "10:20", customer: "Awa", seller: "A", status: "pending", currency: "CDF", total: "460000.00", amount_due: "345000.00" },
      ],
      truncated: false,
    },
    payments: {
      count: 1,
      total: "520.00",
      change: "20.00",
      net: "500.00",
      by_method: [{ method: "Espèces", count: 1, total: "520.00" }],
    },
    expenses: { count: 0, total: "0.00", paid: "0.00" },
    cash: { cash_in: "500.00", cash_out: "0.00", net: "500.00" },
    hours: [],
    stock: null,
    ...p,
  };
}

describe("le ticket de la journée", () => {
  const chrome = { org: { name: "NekaShop" } } as never;

  it("garde la devise de chaque vente et marque le crédit", () => {
    const t = ticketDeLaJournee(rapport(), chrome);
    expect(t.lines?.map((l) => [l.reference, l.currency, l.note])).toEqual([
      ["VT-1", "USD", undefined],
      ["VT-2", "CDF", "crédit"],
    ]);
    expect(t.sales.onCredit).toBe(150);
  });

  it("écrit la monnaie rendue en ligne négative sous les moyens", () => {
    const t = ticketDeLaJournee(rapport(), chrome);
    expect(t.payments).toEqual([
      { method: "Espèces", total: 520 },
      { method: "Monnaie rendue", total: -20 },
    ]);
  });

  it("n'a pas de section des ventes pour qui ne lit pas les ventes", () => {
    const t = ticketDeLaJournee(
      rapport({ can_list_sales: false, sales: { ...rapport().sales, lines: null } }),
      chrome,
    );
    expect(t.lines).toBeNull();
  });

  it("se rend en blocs sans numéro de document", () => {
    const blocs = buildDayReport(ticketDeLaJournee(rapport(), chrome));
    expect(JSON.stringify(blocs)).toContain("RAPPORT DE LA JOURN");
    expect(JSON.stringify(blocs)).not.toContain("N°");
  });
});

describe("la colonne du vendeur", () => {
  it("disparaît sur « mes opérations » et sur une personne", () => {
    expect(montreLeVendeur(rapport())).toBe(false);
    expect(
      montreLeVendeur(rapport({ scope: { kind: "membre", label: "B", user: "u-b", warehouse: null, all_warehouses: false } })),
    ).toBe(false);
  });

  it("paraît sur l'équipe", () => {
    expect(
      montreLeVendeur(rapport({ scope: { kind: "equipe", label: "x", user: null, warehouse: "wh-a", all_warehouses: false } })),
    ).toBe(true);
  });
});
