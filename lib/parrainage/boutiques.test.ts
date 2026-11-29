import { describe, expect, it } from "vitest";

import { agentsDesBoutiques, comptesDesPuces, filtrerBoutiques } from "./boutiques";
import type { EtablissementAmene } from "./types";

let n = 0;
function boutique(p: { statut?: string | null; jours?: number | null; ouverte?: boolean; agent?: { id: string; name: string } | null }): EtablissementAmene {
  n += 1;
  return {
    id: `b${n}`,
    organization: { id: `o${n}`, name: `Boutique ${n}`, city: "", phone: "", created_at: "2026-11-01T10:00:00Z" },
    since: "2026-11-01T10:00:00Z",
    is_open: p.ouverte ?? true,
    subscription: p.statut ? { status: p.statut, plan: null } : null,
    usage: { active_days_30: p.jours === undefined ? 5 : p.jours, last_sale: null },
    earned: [],
    agent: p.agent ?? null,
  };
}

const AWA = { id: "a1", name: "Awa K." };
const LISTE = [
  boutique({ statut: "trial" }),
  boutique({ statut: "active", agent: AWA }),
  boutique({ statut: "past_due", jours: 0, agent: AWA }),
  boutique({ statut: "active", jours: null }),
  boutique({ statut: "active", jours: 0, ouverte: false }),
];

describe("les puces des boutiques", () => {
  it("compte chaque puce, et une boutique peut être dans deux", () => {
    expect(comptesDesPuces(LISTE)).toEqual({ tous: 5, essai: 1, payantes: 2, retard: 1, inactives: 1 });
  });

  it("garde une boutique close dans « Toutes » seulement", () => {
    expect(filtrerBoutiques(LISTE, "payantes").map((b) => b.is_open)).toEqual([true, true]);
    expect(filtrerBoutiques(LISTE, "inactives")).toHaveLength(1);
  });

  it("ne lit jamais un usage inconnu comme une boutique inactive", () => {
    expect(filtrerBoutiques(LISTE, "inactives").every((b) => b.usage.active_days_30 === 0)).toBe(true);
  });

  it("filtre par agent, et « moi » veut dire inscrite par le partenaire", () => {
    expect(comptesDesPuces(LISTE, "a1").tous).toBe(2);
    expect(comptesDesPuces(LISTE, "moi").tous).toBe(3);
    expect(agentsDesBoutiques(LISTE)).toEqual([AWA]);
  });
});
