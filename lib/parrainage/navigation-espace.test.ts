import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  ENTREES,
  compteEstActif,
  entreesDePlus,
  entreesDuCompte,
  entreesDuHaut,
  estActive,
  ongletsDuBas,
  plusEstActif,
  toutesLesEntrees,
} from "./navigation-espace";

const RACINE = join(__dirname, "..", "..");
const ROLES = ["partenaire", "agent"] as const;

describe("la navigation de l'espace", () => {
  it("garde cinq onglets en bas, « Inscrire » au centre et en action", () => {
    for (const role of ROLES) {
      const bas = ongletsDuBas(role);
      // Quatre onglets plus « Plus » : cinq, jamais davantage.
      expect(bas.map((e) => e.cle)).toEqual(["accueil", "boutiques", "inscrire", "finance"]);
      // « Inscrire » ouvre la modale : ce n'est pas une page.
      expect(bas[2].genre).toBe("action");
      expect(bas.filter((e) => e.genre === "lien")).toHaveLength(3);
    }
  });

  it("ne garde en haut que les rubriques : ni Inscrire, ni Mon affiche, ni Notifications, ni Mon compte", () => {
    expect(entreesDuHaut("partenaire").map((e) => e.cle)).toEqual(["accueil", "boutiques", "materiel", "prospects", "agents", "finance"]);
    expect(entreesDuHaut("agent").map((e) => e.cle)).toEqual(["accueil", "boutiques", "materiel", "prospects", "finance"]);
  });

  it("met Mon compte et Mon affiche dans le menu du compte", () => {
    for (const role of ROLES) expect(entreesDuCompte(role).map((e) => e.cle)).toEqual(["compte", "affiche"]);
  });

  it("met dans « Plus » le matériel, les agents, les prospects, les notifications et le compte, jamais l'affiche", () => {
    expect(entreesDePlus("partenaire").map((e) => e.cle)).toEqual(["materiel", "agents", "prospects", "notifications", "compte"]);
    expect(entreesDePlus("agent").map((e) => e.cle)).toEqual(["materiel", "prospects", "notifications", "compte"]);
  });

  it("ne propose « Mes agents » qu'au partenaire", () => {
    expect(entreesDePlus("agent").map((e) => e.cle)).not.toContain("agents");
    expect(entreesDuHaut("agent").map((e) => e.cle)).not.toContain("agents");
  });

  it("appelle les rubriques par leur nom : Finance et Notifications", () => {
    expect(ENTREES.finance.titre).toBe("Finance");
    expect(ENTREES.notifications.titre).toBe("Notifications");
    for (const e of Object.values(ENTREES)) {
      expect(`${e.titre} ${e.description}`, e.cle).not.toMatch(/argent|nouvelles/i);
    }
  });

  it("ne propose que des pages qui existent", () => {
    // Une entrée sans page mènerait à un 404 depuis la barre d'un marchand.
    for (const e of toutesLesEntrees("partenaire")) {
      const chemin = e.href === "/parrainage" ? "app/parrainage/page.tsx" : `app${e.href}/page.tsx`;
      expect(existsSync(join(RACINE, chemin)), `${e.href} n'a pas de page`).toBe(true);
    }
  });

  it("n'a plus de page d'inscription : c'est une modale", () => {
    expect(existsSync(join(RACINE, "app/parrainage/inscrire/page.tsx"))).toBe(false);
  });

  it("allume l'accueil sur lui seul, une rubrique sur ses sous-pages", () => {
    expect(estActive("/parrainage", "/parrainage")).toBe(true);
    expect(estActive("/parrainage", "/parrainage/boutiques")).toBe(false);
    expect(estActive("/parrainage/finance", "/parrainage/finance")).toBe(true);
    expect(estActive("/parrainage/agents", "/parrainage/agents/abc")).toBe(true);
    // Un préfixe de mot n'est pas une sous-page.
    expect(estActive("/parrainage/finance", "/parrainage/financex")).toBe(false);
  });

  it("allume « Plus » et le menu du compte sur l'affiche, une sous-page de Mon compte", () => {
    expect(plusEstActif("partenaire", ENTREES.affiche.href)).toBe(true);
    expect(compteEstActif(ENTREES.affiche.href)).toBe(true);
    expect(compteEstActif(ENTREES.compte.href)).toBe(true);
    expect(compteEstActif("/parrainage/finance")).toBe(false);
  });

  it("allume « Plus » quand la page ouverte est l'une de ses entrées", () => {
    expect(plusEstActif("partenaire", "/parrainage/agents")).toBe(true);
    expect(plusEstActif("agent", "/parrainage/agents")).toBe(false);
    expect(plusEstActif("agent", "/parrainage/finance")).toBe(false);
    expect(plusEstActif("agent", "/parrainage/notifications")).toBe(true);
    // Le matériel est pour les deux rôles : un agent vend aussi des appareils.
    expect(plusEstActif("agent", "/parrainage/materiel")).toBe(true);
  });
});
