import { describe, expect, it } from "vitest";

import { filtresDExport, type EntreesExport } from "./filtres-export";

const base: EntreesExport = {
  onglet: "sales",
  fenetre: { period: "last_30_days" },
  groupBy: "day",
  portee: { warehouse: "w-nord" },
  sujet: "u-sujet",
  groupByActivite: "hour",
  date: "2026-11-25",
};

describe("filtres du document d'un onglet", () => {
  it("porte le périmètre de l'écran", () => {
    const f = filtresDExport(base);
    expect(f.warehouse).toBe("w-nord");
    expect(f.period).toBe("last_30_days");
  });

  it("n'envoie JAMAIS le sujet de « Par utilisateur » sur un autre onglet", () => {
    // Le défaut : le sujet choisi une fois bornait l'export des ventes à lui.
    expect(filtresDExport(base).user).toBeUndefined();
    expect(filtresDExport({ ...base, portee: { user: "u-filtre" } }).user).toBe("u-filtre");
  });

  it("« Par utilisateur » : son sujet remplace le filtre, l'entrepôt s'applique", () => {
    const f = filtresDExport({
      ...base,
      onglet: "user-activity",
      portee: { warehouse: "w-nord", user: "u-filtre" },
    });
    expect(f.user).toBe("u-sujet");
    expect(f.group_by).toBe("hour");
    expect(f.warehouse).toBe("w-nord");
  });

  it("la date du rapport journalier voyage, une date vide non", () => {
    expect(filtresDExport({ ...base, onglet: "daily-cash" }).date).toBe("2026-11-25");
    expect(filtresDExport({ ...base, date: "" }).date).toBeUndefined();
  });
});
