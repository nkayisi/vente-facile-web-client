import { describe, expect, it } from "vitest";

import { destinationDEspace } from "./aiguillage-espace";
import { getDefaultRedirectPath } from "./redirect";

describe("getDefaultRedirectPath", () => {
  it("envoie chacun chez lui", () => {
    expect(getDefaultRedirectPath(true, "parrainage")).toBe("/admin");
    expect(getDefaultRedirectPath(false, "parrainage")).toBe("/parrainage");
    expect(getDefaultRedirectPath(false, null)).toBe("/dashboard");
    expect(getDefaultRedirectPath(undefined, undefined)).toBe("/dashboard");
  });
});

describe("destinationDEspace", () => {
  const reseau = { espace: "parrainage" };
  const marchand = { espace: null };

  it("renvoie le réseau hors des surfaces d'un marchand", () => {
    for (const chemin of ["/dashboard", "/dashboard/sales/pos", "/payment/checkout", "/onboarding", "/admin"]) {
      expect(destinationDEspace(chemin, reseau)).toBe("/parrainage");
    }
  });

  it("laisse le réseau dans son espace", () => {
    expect(destinationDEspace("/parrainage", reseau)).toBeNull();
    expect(destinationDEspace("/parrainage/etablissements", reseau)).toBeNull();
  });

  it("ne confond pas un préfixe avec un mot plus long", () => {
    expect(destinationDEspace("/dashboardx", reseau)).toBeNull();
    expect(destinationDEspace("/parrainages", marchand)).toBeNull();
  });

  it("renvoie un marchand hors de l'espace du réseau", () => {
    expect(destinationDEspace("/parrainage", marchand)).toBe("/dashboard");
    expect(destinationDEspace("/parrainage/agents", { isStaff: true })).toBe("/admin");
    expect(destinationDEspace("/dashboard", marchand)).toBeNull();
  });

  it("une prise en main regarde un marchand, jamais le réseau", () => {
    expect(destinationDEspace("/dashboard", { espace: "parrainage", impersonation: {} })).toBeNull();
  });
});
