import { describe, expect, it } from "vitest";

import { lienAppel, lienWhatsApp, messageDeRelance, versInternational } from "./telephone";

describe("joindre une boutique", () => {
  it("met un numéro local de la RDC au format international", () => {
    expect(versInternational("0812 345 678")).toBe("+243812345678");
    expect(versInternational("812345678")).toBe("+243812345678");
    expect(versInternational("+243 81-234-5678")).toBe("+243812345678");
    expect(versInternational("00243812345678")).toBe("+243812345678");
  });

  it("garde l'indicatif d'un autre pays", () => {
    expect(versInternational("+237 6 99 00 11 22")).toBe("+237699001122");
  });

  it("ne fabrique aucun lien pour un numéro illisible", () => {
    for (const brut of ["", "   ", "bureau", "12", null, undefined]) {
      expect(versInternational(brut)).toBeNull();
      expect(lienAppel(brut)).toBeNull();
      expect(lienWhatsApp(brut, "x")).toBeNull();
    }
  });

  it("prépare un lien WhatsApp sans le +, message encodé", () => {
    expect(lienWhatsApp("0812345678", "Bonjour & merci")).toBe("https://wa.me/243812345678?text=Bonjour%20%26%20merci");
    expect(lienAppel("0812345678")).toBe("tel:+243812345678");
  });

  it("parle de la raison la plus urgente", () => {
    expect(messageDeRelance(["past_due", "trial_ending"], "Chez Awa")).toMatch(/essai/);
    expect(messageDeRelance(["inactive", "past_due"], "Chez Awa")).toMatch(/paiement/);
    expect(messageDeRelance(["inactive"], "Chez Awa")).toMatch(/pas vu de vente/);
  });
});
