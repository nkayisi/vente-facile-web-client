/**
 * Les entrées de l'espace d'un partenaire ou d'un agent, et où chacune vit.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ SUR UN TÉLÉPHONE, CINQ ONGLETS ET PAS UN DE PLUS.                       │
 * │                                                                          │
 * │ Accueil · Boutiques · Inscrire · Finance · Plus. « Inscrire » est au     │
 * │ CENTRE : c'est le geste qu'on fait debout, au marché. Ce n'est pas une   │
 * │ page : il ouvre la modale d'inscription. Le reste (matériel, agents,     │
 * │ prospects, notifications, compte) vit dans la feuille « Plus ».          │
 * │                                                                          │
 * │ SUR UN ÉCRAN LARGE, la barre du haut ne garde que les rubriques ; les    │
 * │ notifications sont une cloche, et « Mon compte » un menu à droite (Mon   │
 * │ compte, Mon affiche, Se déconnecter). « Inscrire » y vit sur la page     │
 * │ Boutiques, pas dans la barre.                                            │
 * │                                                                          │
 * │ ⚠ « Mon affiche » est une sous-page de « Mon compte » : la page Mon      │
 * │ compte y mène, et elle n'a sa place ni dans la barre ni dans « Plus ».   │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Module pur : la règle se teste sans rendre la coquille.
 */

export type Role = "partenaire" | "agent";

export type CleEntree =
  | "accueil"
  | "boutiques"
  | "materiel"
  | "finance"
  | "agents"
  | "prospects"
  | "notifications"
  | "compte"
  | "affiche";

export interface Entree {
  cle: CleEntree;
  href: string;
  titre: string;
  /** Une phrase sous le titre, dans la feuille « Plus » et le menu du compte. */
  description: string;
  /** Réservée au partenaire. */
  partenaireSeul?: boolean;
}

/** « Inscrire » : une ACTION (la modale), pas une page. */
export interface ActionInscrire {
  cle: "inscrire";
  titre: string;
}

export type OngletDuBas = (Entree & { genre: "lien" }) | (ActionInscrire & { genre: "action" });

export const ENTREES: Record<CleEntree, Entree> = {
  accueil: { cle: "accueil", href: "/parrainage", titre: "Accueil", description: "Mon tableau de bord" },
  boutiques: { cle: "boutiques", href: "/parrainage/boutiques", titre: "Boutiques", description: "Les boutiques que j'ai amenées" },
  materiel: {
    cle: "materiel",
    href: "/parrainage/materiel",
    titre: "Matériel",
    description: "Terminaux et imprimantes : mon stock, mes ventes",
  },
  finance: { cle: "finance", href: "/parrainage/finance", titre: "Finance", description: "Commissions, versements, relevés" },
  agents: {
    cle: "agents",
    href: "/parrainage/agents",
    titre: "Mes agents",
    description: "Mon équipe sur le terrain",
    partenaireSeul: true,
  },
  prospects: { cle: "prospects", href: "/parrainage/prospects", titre: "Prospects", description: "Les boutiques à convaincre" },
  notifications: {
    cle: "notifications",
    href: "/parrainage/notifications",
    titre: "Notifications",
    description: "Inscriptions, paiements, versements",
  },
  compte: { cle: "compte", href: "/parrainage/compte", titre: "Mon compte", description: "Mon code, mon affiche, mon mot de passe" },
  affiche: { cle: "affiche", href: "/parrainage/compte/affiche", titre: "Mon affiche", description: "Mon code en grand, à imprimer" },
};

export const INSCRIRE: ActionInscrire = { cle: "inscrire", titre: "Inscrire" };

/** Les rubriques de la barre du haut d'un écran large, dans l'ordre. */
const HAUT: CleEntree[] = ["accueil", "boutiques", "materiel", "prospects", "agents", "finance"];

/** Le menu « Mon compte » d'un écran large (la déconnexion s'y ajoute). */
const COMPTE: CleEntree[] = ["compte", "affiche"];

/** Ce que la feuille « Plus » d'un téléphone propose, dans l'ordre. */
const PLUS: CleEntree[] = ["materiel", "agents", "prospects", "notifications", "compte"];

function visibles(cles: CleEntree[], role: Role): Entree[] {
  return cles.map((c) => ENTREES[c]).filter((e) => !e.partenaireSeul || role === "partenaire");
}

/** La barre du haut d'un écran large : les rubriques que le rôle peut ouvrir. */
export function entreesDuHaut(role: Role): Entree[] {
  return visibles(HAUT, role);
}

/** Le menu « Mon compte » d'un écran large. */
export function entreesDuCompte(role: Role): Entree[] {
  return visibles(COMPTE, role);
}

/** Les quatre onglets du bas d'un téléphone, « Plus » non compris ; « Inscrire » au centre. */
export function ongletsDuBas(role: Role): OngletDuBas[] {
  const [accueil, boutiques, finance] = visibles(["accueil", "boutiques", "finance"], role);
  return [
    { ...accueil, genre: "lien" },
    { ...boutiques, genre: "lien" },
    { ...INSCRIRE, genre: "action" },
    { ...finance, genre: "lien" },
  ];
}

/** Ce que la feuille « Plus » propose (la déconnexion s'y ajoute). */
export function entreesDePlus(role: Role): Entree[] {
  return visibles(PLUS, role);
}

/** Toutes les pages de l'espace qu'une barre ou un menu propose. */
export function toutesLesEntrees(role: Role): Entree[] {
  const vues = new Map<string, Entree>();
  for (const e of [...entreesDuHaut(role), ...entreesDuCompte(role), ...entreesDePlus(role)]) vues.set(e.href, e);
  return [...vues.values()];
}

/** Une entrée est active sur sa page et sur les pages qui en descendent. */
export function estActive(href: string, chemin: string): boolean {
  if (href === "/parrainage") return chemin === href || chemin === `${href}/`;
  return chemin === href || chemin.startsWith(`${href}/`);
}

/** « Plus » est actif quand la page ouverte est l'une de ses entrées (l'affiche comprise, sous Mon compte). */
export function plusEstActif(role: Role, chemin: string): boolean {
  return entreesDePlus(role).some((e) => estActive(e.href, chemin));
}

/** Le menu « Mon compte » est actif sur Mon compte et ses sous-pages. */
export function compteEstActif(chemin: string): boolean {
  return estActive(ENTREES.compte.href, chemin);
}
