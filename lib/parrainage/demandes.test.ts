import { describe, expect, it } from "vitest";

import { duInsuffisant, montantAProposer, plusPetit, reglableParLAdmin } from "./demandes";

describe("les demandes de versement", () => {
  it("compare des montants sans virgule flottante", () => {
    expect(plusPetit("0.1", "0.30000000000000004")).toBe(true);
    expect(plusPetit("12500000", "12500000.00")).toBe(false);
    expect(plusPetit("-1", "0")).toBe(true);
    expect(plusPetit("3", "-2")).toBe(false);
  });

  it("propose le demandé, ou le reste dû s'il a fondu", () => {
    expect(montantAProposer({ amount: "8.00", due_now: "8.00" })).toBe("8.00");
    expect(montantAProposer({ amount: "8.00", due_now: "12.00" })).toBe("8.00");
    expect(montantAProposer({ amount: "8.00", due_now: "3.00" })).toBe("3.00");
    expect(montantAProposer({ amount: "8.00", due_now: "0.00" })).toBe("0");
    expect(montantAProposer({ amount: "8.00", due_now: null })).toBe("8.00");
  });

  it("signale un dû tombé sous le demandé, jamais l'inverse", () => {
    expect(duInsuffisant({ amount: "8.00", due_now: "3.00" })).toBe(true);
    expect(duInsuffisant({ amount: "8.00", due_now: "8.00" })).toBe(false);
    expect(duInsuffisant({ amount: "8.00", due_now: null })).toBe(false);
  });

  it("l'administration ne règle pas à la place d'un partenaire actif", () => {
    expect(reglableParLAdmin({ status: "pending", debtor: null })).toBe(true);
    expect(reglableParLAdmin({ status: "pending", debtor: { id: "p", name: "Jean", is_open: false } })).toBe(true);
    expect(reglableParLAdmin({ status: "pending", debtor: { id: "p", name: "Jean", is_open: true } })).toBe(false);
    expect(reglableParLAdmin({ status: "settled", debtor: null })).toBe(false);
  });
});
