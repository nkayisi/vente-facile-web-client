import { describe, expect, it } from "vitest";

import { phrasesDesTaux, resumeDesTaux, sourceDeLaLigne, titreDeLaLigne, verbeDuPaiement } from "./commissions";

describe("l'origine d'une ligne de commission", () => {
  it("nomme l'acheteur libre d'un appareil, que la boutique ne nomme pas", () => {
    expect(titreDeLaLigne({ buyer: "Pharmacie du Coin", organization: null })).toBe("Pharmacie du Coin");
  });

  it("retombe sur la boutique quand l'acheteur manque", () => {
    expect(titreDeLaLigne({ buyer: "", organization: { id: "1", name: "Boutique Lumière" } })).toBe("Boutique Lumière");
    expect(titreDeLaLigne({ buyer: "", organization: null })).toBe("-");
  });

  it("dit la source, et le numéro de la vente pour le matériel", () => {
    expect(sourceDeLaLigne({ origin: "equipment", sale: { id: "s", number: "VM-2026-00042" } })).toBe("Matériel · VM-2026-00042");
    expect(sourceDeLaLigne({ origin: "subscription", sale: null })).toBe("Abonnement");
  });

  it("dit ce qui a fait naître la ligne", () => {
    expect(verbeDuPaiement({ origin: "equipment" })).toBe("Vente réglée le");
    expect(verbeDuPaiement({ origin: "subscription" })).toBe("Paiement du");
  });
});

describe("les deux taux", () => {
  it("n'écrit que les taux posés", () => {
    expect(resumeDesTaux("20.00", "10.00")).toBe("Abonnements 20 % · Matériel 10 %");
    expect(resumeDesTaux(null, "10.00")).toBe("Matériel 10 %");
    expect(resumeDesTaux(null, null)).toBe("-");
  });

  it("dit qu'une source ne rapporte rien, et ce qu'est une part", () => {
    expect(phrasesDesTaux("20.00", null, "paiement")).toEqual(["20 % de chaque abonnement payé", "Rien sur le matériel"]);
    expect(phrasesDesTaux(null, "40.00", "commission")[1]).toBe("40 % de la commission de son partenaire sur le matériel");
  });
});
