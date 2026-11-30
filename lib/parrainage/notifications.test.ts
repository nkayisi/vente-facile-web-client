import { describe, expect, it } from "vitest";

import { libelleDuJour, parJour, phraseDeNotification } from "./notifications";
import type { Evenement } from "./types";

const ev = (kind: Evenement["kind"], payload: Evenement["payload"], created_at = "2026-11-27T10:00:00"): Evenement => ({
  id: kind,
  kind,
  payload,
  created_at,
  read_at: null,
});

describe("les notifications", () => {
  it("n'écrit jamais le montant d'un paiement, même s'il est là", () => {
    const p = phraseDeNotification(ev("first_payment", { organization: "Chez Awa", amount: "5.00", currency: "USD" }));
    expect(p).toBe("Chez Awa a payé son abonnement.");
    expect(p).not.toMatch(/5/);
  });

  it("ne coupe jamais un montant avant son symbole", () => {
    const p = phraseDeNotification(ev("payout_received", { amount: "0.40", currency: "USD" }));
    expect(p).toMatch(/0,4\u00a0\$\.$/);
  });

  it("dit qui demande un versement, et pourquoi on le refuse", () => {
    expect(phraseDeNotification(ev("payout_requested", { agent: "Awa K.", amount: "8.00", currency: "USD" }))).toMatch(/^Awa K\. vous demande un versement de 8\u00a0\$\.$/);
    expect(phraseDeNotification(ev("payout_refused", { amount: "8.00", currency: "USD", reason: "Déjà payé" }))).toMatch(/refusée : Déjà payé\.$/);
  });

  it("n'annonce une commission sur une vente réglée que si le serveur en a écrit une", () => {
    const reglee = (outcome?: string) =>
      phraseDeNotification(ev("equipment_sale_settled", { number: "VM-2026-00004", total: "40.00", currency: "USD", ...(outcome ? { outcome } : {}) }));
    expect(reglee("commissioned")).toMatch(/: sa commission est comptée\.$/);
    expect(reglee("not_eligible")).toMatch(/^La vente VM-2026-00004 est réglée \(40\u00a0\$\)\.$/);
    expect(reglee("outside_contract")).not.toMatch(/commission/);
    // Un événement d'avant l'issue garde l'ancienne phrase.
    expect(reglee()).toMatch(/commission est comptée/);
  });

  it("nomme l'agent qui a inscrit la boutique", () => {
    expect(phraseDeNotification(ev("shop_registered", { organization: "Dépôt", agent: "Awa K." }))).toBe("Dépôt s'est inscrite (par Awa K.).");
    expect(phraseDeNotification(ev("shop_registered", { organization: "Dépôt" }))).toBe("Dépôt s'est inscrite.");
  });

  it("dit aujourd'hui et hier, puis le jour", () => {
    const maintenant = new Date(2026, 10, 27, 9);
    expect(libelleDuJour("2026-11-27", maintenant)).toBe("Aujourd'hui");
    expect(libelleDuJour("2026-11-26", maintenant)).toBe("Hier");
    expect(libelleDuJour("2026-11-20", maintenant)).toMatch(/^Vendredi 20 novembre$/);
    expect(libelleDuJour("2025-12-31", maintenant)).toMatch(/2025/);
  });

  it("range par jour local sans changer l'ordre", () => {
    const maintenant = new Date(2026, 10, 27, 9);
    const groupes = parJour(
      [
        ev("first_payment", {}, "2026-11-27T08:00:00"),
        ev("shop_registered", {}, "2026-11-27T07:00:00"),
        ev("payout_received", {}, "2026-11-25T18:00:00"),
      ],
      maintenant,
    );
    expect(groupes.map((g) => [g.libelle, g.elements.length])).toEqual([
      ["Aujourd'hui", 2],
      [expect.stringMatching(/^Mercredi 25 novembre$/), 1],
    ]);
  });
});
