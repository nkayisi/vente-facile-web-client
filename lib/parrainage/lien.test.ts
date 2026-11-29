import { describe, expect, it } from "vitest";

import { lienInscription, lienPartageWhatsApp, messagePartage } from "./lien";

const SITE = "https://vente-facile.net";

describe("lien d'inscription", () => {
  it("met le code en majuscules et l'encode", () => {
    expect(lienInscription("awa-2026", SITE)).toBe("https://vente-facile.net/auth/register?code=AWA2026");
  });

  it("le message porte le code et le lien", () => {
    expect(messagePartage("jean2026", SITE)).toBe(
      "Inscrivez votre boutique sur Vente Facile avec mon code JEAN2026 : https://vente-facile.net/auth/register?code=JEAN2026",
    );
  });

  it("WhatsApp sans destinataire, message encodé", () => {
    const lien = lienPartageWhatsApp("JEAN2026", SITE);
    expect(lien.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(lien.slice("https://wa.me/?text=".length))).toBe(messagePartage("JEAN2026", SITE));
  });
});
