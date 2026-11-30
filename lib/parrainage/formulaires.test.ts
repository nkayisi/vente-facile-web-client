import { describe, expect, it } from "vitest";

import type { DonneesCompte } from "@/components/parrainage/admin/formulaire-compte";

import { aucunTaux, corpsDesTaux, corpsDuCompte, lireTaux } from "./formulaires";

const BASE: DonneesCompte = {
  email: " jean@vf.test ", first_name: "Jean", last_name: "Mukendi", phone: "", zone: "", id_number: "",
  rate: "20,5", equipment_rate: "", contract_start: "2026-01-01", contract_end: "2026-12-31", sans_fin: false, code: "",
  payout_method: "", mm_number: "", mm_operator: "", bank_name: "", bank_account: "", account_holder: "",
};

describe("corpsDuCompte", () => {
  it("envoie la fin d'un contrat daté", () => {
    expect(corpsDuCompte(BASE, "partenaire").contract_end).toBe("2026-12-31");
  });

  it("envoie null pour un contrat sans date de fin, même si une date avait été saisie", () => {
    expect(corpsDuCompte({ ...BASE, sans_fin: true }, "partenaire").contract_end).toBeNull();
  });

  it("n'envoie jamais une fin vide", () => {
    expect(corpsDuCompte({ ...BASE, contract_end: "" }, "agent").contract_end).toBeNull();
  });

  it("garde le début, et nettoie le reste", () => {
    const corps = corpsDuCompte(BASE, "partenaire");
    expect(corps.contract_start).toBe("2026-01-01");
    expect(corps.email).toBe("jean@vf.test");
    expect(corps.rate).toBe("20.5");
  });
});

describe("les deux taux", () => {
  it("lit un taux vide comme « rien sur cette source »", () => {
    expect(lireTaux("")).toBeNull();
    expect(lireTaux("  ")).toBeNull();
    expect(lireTaux("12,5")).toBe("12.5");
  });

  it("envoie toujours les deux clés, un taux retiré valant null", () => {
    expect(corpsDesTaux("20", "")).toEqual({ rate: "20", equipment_rate: null });
    expect(corpsDesTaux("", "10")).toEqual({ rate: null, equipment_rate: "10" });
  });

  it("refuse un compte sans aucun taux, accepte l'un ou l'autre", () => {
    expect(aucunTaux("", " ")).toBe(true);
    expect(aucunTaux("20", "")).toBe(false);
    expect(aucunTaux("", "5")).toBe(false);
  });

  it("met le taux matériel dans le corps d'un compte", () => {
    const corps = corpsDuCompte({ ...BASE, rate: "", equipment_rate: "8" }, "agent");
    expect([corps.rate, corps.equipment_rate]).toEqual([null, "8"]);
  });
});
