import { describe, expect, it } from "vitest";

import { DUREE_SUIVI_MS, PHRASES_SUIVI, etatDuSuivi, numeroValide } from "./paiement-materiel";

describe("le suivi d'un paiement Mobile Money", () => {
  it("attend, puis dit réglé dès que l'opérateur confirme", () => {
    expect(etatDuSuivi({ paiement: "pending", vente: "awaiting_payment", ecouleMs: 1000 })).toBe("attente");
    expect(etatDuSuivi({ paiement: "completed", vente: "confirmed", ecouleMs: 1000 })).toBe("regle");
  });

  it("dit réglé quand la vente l'est, même si la tentative suivie a échoué entre-temps", () => {
    // Réglée en espèces à l'administration pendant qu'on attendait.
    expect(etatDuSuivi({ paiement: "pending", vente: "confirmed", ecouleMs: 1000 })).toBe("regle");
  });

  it("distingue un échec d'un délai dépassé", () => {
    expect(etatDuSuivi({ paiement: "failed", vente: "awaiting_payment", ecouleMs: 1000 })).toBe("echoue");
    expect(etatDuSuivi({ paiement: "pending", vente: "awaiting_payment", ecouleMs: DUREE_SUIVI_MS })).toBe("delai");
  });

  it("ne dit jamais « réessayez » sur un délai dépassé", () => {
    expect(PHRASES_SUIVI.delai.texte).not.toMatch(/réessay/i);
    expect(PHRASES_SUIVI.attente.texte).not.toMatch(/réessay/i);
  });

  it("exige un numéro d'au moins neuf chiffres", () => {
    expect(numeroValide("0812 345 678")).toBe(true);
    expect(numeroValide("08123")).toBe(false);
  });
});
