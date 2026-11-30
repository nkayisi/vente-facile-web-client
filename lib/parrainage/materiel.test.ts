import { describe, expect, it } from "vitest";

import {
  basculerAppareil,
  detailDuMouvement,
  deviseDeLaVente,
  devisesCommunes,
  lireAppareils,
  lireSaisieAppareils,
  nomDeLAcheteur,
  phraseAppareils,
  prixDans,
  raisonNonAjoutable,
  retirerAppareil,
  roleDuDetenteur,
  SAISIE_APPAREILS_VIDE,
  totalDesLignes,
} from "./materiel";

describe("un nombre d'appareils", () => {
  it("est un entier positif", () => {
    expect(lireAppareils("3")).toEqual({ nombre: 3 });
    expect(lireAppareils(" 12 ")).toEqual({ nombre: 12 });
  });

  it("refuse une fraction au lieu de l'arrondir, comme le serveur", () => {
    expect(lireAppareils("1,5").erreur).toBeDefined();
    expect(lireAppareils("2.0").erreur).toBeDefined();
    expect(lireAppareils("0").erreur).toBeDefined();
    expect(lireAppareils("").erreur).toBeDefined();
    expect(lireAppareils("-2").erreur).toBeDefined();
  });

  it("accepte un signe pour un ajustement seulement", () => {
    expect(lireAppareils("-2", { signe: true })).toEqual({ nombre: -2 });
    expect(lireAppareils("0", { signe: true }).erreur).toBeDefined();
  });

  it("s'accorde", () => {
    expect(phraseAppareils(1)).toBe("1 appareil");
    expect(phraseAppareils(4)).toBe("4 appareils");
    expect(phraseAppareils(-2)).toBe("-2 appareils");
  });
});

describe("les prix du catalogue", () => {
  const terminal = { prices: [{ currency: "USD", amount: "120.00" }, { currency: "CDF", amount: "336000" }] };
  const imprimante = { prices: [{ currency: "USD", amount: "40.00" }] };

  it("lit le prix d'une devise, ou rien quand l'article ne s'y vend pas", () => {
    expect(prixDans(terminal, "CDF")).toBe("336000");
    expect(prixDans(imprimante, "CDF")).toBeNull();
  });

  it("additionne le total sans virgule flottante", () => {
    expect(totalDesLignes([{ prix: "120.00", nombre: 2 }, { prix: "40.00", nombre: 1 }])).toBe("280.00");
    expect(totalDesLignes([{ prix: "0.10", nombre: 3 }])).toBe("0.30");
  });

  it("nomme l'acheteur, boutique ou client libre", () => {
    expect(nomDeLAcheteur({ organization: { name: "Pharmacie Bon Prix" }, name: "" })).toBe("Pharmacie Bon Prix");
    expect(nomDeLAcheteur({ organization: null, name: "Jean K." })).toBe("Jean K.");
  });
});

describe("le détenteur", () => {
  it("dit à qui l'agent appartient", () => {
    expect(roleDuDetenteur({ type: "partner", partner: null })).toBe("Partenaire");
    expect(roleDuDetenteur({ type: "agent", partner: { name: "Jean M." } })).toBe("Agent de Jean M.");
    expect(roleDuDetenteur({ type: "agent", partner: null })).toBe("Agent de Vente Facile");
  });
});

describe("le détail d'un mouvement", () => {
  const partenaire = { type: "partner" as const, name: "Jean M." };
  const agent = { type: "agent" as const, name: "Awa K." };
  const sortie = { kind: "transfer", units: -2, group_id: "g1", holder: partenaire };
  const entree = { kind: "transfer", units: 2, group_id: "g1", holder: agent };

  it("la ligne du partenaire nomme l'agent, lue sur l'autre ligne du transfert", () => {
    expect(detailDuMouvement(sortie, [entree, sortie], { partenaire: true })).toBe("remis à Awa K.");
    expect(detailDuMouvement(entree, [entree, sortie], { partenaire: true })).toBe("remis à Awa K.");
  });

  it("une reprise se dit dans l'autre sens", () => {
    const retour = { kind: "transfer", units: 3, group_id: "g2", holder: partenaire };
    const depart = { kind: "transfer", units: -3, group_id: "g2", holder: agent };
    expect(detailDuMouvement(retour, [retour, depart], { partenaire: true })).toBe("repris de Awa K.");
    expect(detailDuMouvement(depart, [retour, depart], { partenaire: true })).toBe("repris de Awa K.");
  });

  it("sans l'autre ligne dans la page, on ne devine pas", () => {
    expect(detailDuMouvement(sortie, [sortie], { partenaire: true })).toBeNull();
    // Un autre transfert ne prête pas son agent.
    const autre = { kind: "transfer", units: 1, group_id: "g9", holder: agent };
    expect(detailDuMouvement(sortie, [sortie, autre], { partenaire: true })).toBeNull();
  });

  it("l'agent n'a qu'un partenaire", () => {
    expect(detailDuMouvement(entree, [entree], { partenaire: false })).toBe("reçu de mon partenaire");
    expect(detailDuMouvement({ ...entree, units: -1 }, [], { partenaire: false })).toBe("rendu à mon partenaire");
  });

  it("une vente d'un agent porte son nom pour le partenaire, rien pour l'agent", () => {
    const vente = { kind: "sale", units: -1, group_id: null, holder: agent };
    expect(detailDuMouvement(vente, [vente], { partenaire: true })).toBe("Awa K.");
    expect(detailDuMouvement(vente, [vente], { partenaire: false })).toBeNull();
    expect(detailDuMouvement({ ...vente, holder: partenaire }, [], { partenaire: true })).toBeNull();
  });
});

describe("la devise d'une vente", () => {
  const terminal = { id: "t", name: "Terminal", units: 4, prices: [{ currency: "CDF", amount: "336000" }, { currency: "USD", amount: "120.00" }] };
  const autreTerminal = { id: "u", name: "Terminal 2", units: 1, prices: [{ currency: "USD", amount: "100.00" }, { currency: "CDF", amount: "280000" }] };
  const imprimante = { id: "i", name: "Imprimante", units: 2, prices: [{ currency: "USD", amount: "40.00" }] };
  const enFrancs = { id: "f", name: "Douchette", units: 3, prices: [{ currency: "CDF", amount: "50000" }] };

  it("ne garde que les devises où chaque appareil a un prix", () => {
    expect(devisesCommunes([terminal, autreTerminal])).toEqual(["CDF", "USD"]);
    expect(devisesCommunes([terminal, imprimante])).toEqual(["USD"]);
    expect(devisesCommunes([imprimante, enFrancs])).toEqual([]);
  });

  it("ne choisit jamais à la place de celui qui enregistre quand deux devises sont possibles", () => {
    expect(deviseDeLaVente([terminal], "")).toEqual({ etat: "a_choisir", choix: ["CDF", "USD"], devise: null });
    expect(deviseDeLaVente([terminal], "USD")).toEqual({ etat: "a_choisir", choix: ["CDF", "USD"], devise: "USD" });
    // Un choix qui n'est plus possible ne survit pas.
    expect(deviseDeLaVente([terminal], "EUR")).toEqual({ etat: "a_choisir", choix: ["CDF", "USD"], devise: null });
  });

  it("s'impose quand une seule devise reste, et se dit en conflit quand il n'y en a aucune", () => {
    expect(deviseDeLaVente([], "USD")).toEqual({ etat: "aucun_appareil" });
    expect(deviseDeLaVente([terminal, imprimante], "CDF")).toEqual({ etat: "imposee", devise: "USD" });
    expect(deviseDeLaVente([imprimante, enFrancs], "")).toEqual({ etat: "conflit" });
  });

  it("refuse un appareil qui n'a pas de prix dans la devise de la vente", () => {
    expect(raisonNonAjoutable(enFrancs, [], "")).toBeNull();
    expect(raisonNonAjoutable(enFrancs, [imprimante], "")).toMatch(/Pas de prix en USD/);
    expect(raisonNonAjoutable(enFrancs, [terminal], "")).toBeNull();
    expect(raisonNonAjoutable(enFrancs, [terminal], "USD")).toMatch(/Pas de prix en USD/);
    expect(raisonNonAjoutable({ prices: [] }, [], "")).toMatch(/Sans prix/);
  });

  it("ajoute un appareil à un, le retire au second choix", () => {
    const une = basculerAppareil(SAISIE_APPAREILS_VIDE, terminal);
    expect(une.nombres).toEqual({ t: "1" });
    expect(basculerAppareil(une, terminal)).toEqual({ ...SAISIE_APPAREILS_VIDE, devise: "" });
    expect(retirerAppareil(une, "t").choisis).toEqual([]);
  });

  it("n'est complète qu'avec une devise choisie, et totalise dans cette devise", () => {
    const saisie = { choisis: [terminal, autreTerminal], nombres: { t: "2", u: "1" }, devise: "" };
    expect(lireSaisieAppareils(saisie).complete).toBe(false);
    const enUsd = lireSaisieAppareils({ ...saisie, devise: "USD" });
    expect(enUsd.complete).toBe(true);
    expect(enUsd.totalDans("USD")).toBe("340.00");
    expect(enUsd.totalDans("CDF")).toBe("952000");
  });

  it("refuse plus d'appareils que le vendeur n'en détient", () => {
    const lu = lireSaisieAppareils({ choisis: [autreTerminal], nombres: { u: "2" }, devise: "USD" });
    expect(lu.fautive).toBe(true);
    expect(lu.lignes[0].trop).toBe(true);
    expect(lu.complete).toBe(false);
  });
});
