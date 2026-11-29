/**
 * Les boutiques de l'espace : les puces (avec leur compte) et le filtre par agent.
 *
 * La liste de l'espace n'est PAS paginée (ce sont les boutiques d'une personne) :
 * la recherche et le tri passent par le serveur, les puces et le filtre par agent
 * se font ici, ce qui donne leur compte sans une requête par puce.
 *
 * ⚠ Une boutique qui n'est PLUS rattachée (rattachement clos) reste dans
 * « Toutes » - c'est son histoire - mais n'entre dans aucune autre puce : on ne
 * relance pas une boutique qui n'est plus la sienne.
 */
import type { EtablissementAmene } from "./types";

export type PuceBoutique = "tous" | "essai" | "payantes" | "retard" | "inactives";

export const PUCES_BOUTIQUES: Array<{ valeur: PuceBoutique; libelle: string }> = [
  { valeur: "tous", libelle: "Toutes" },
  { valeur: "essai", libelle: "En essai" },
  { valeur: "payantes", libelle: "Abonnées" },
  { valeur: "retard", libelle: "En retard" },
  { valeur: "inactives", libelle: "Sans vente (30 j)" },
];

/** Ce que veut dire chaque puce, pour une boutique. */
export function dansLaPuce(b: EtablissementAmene, puce: PuceBoutique): boolean {
  if (puce === "tous") return true;
  if (!b.is_open) return false;
  switch (puce) {
    case "essai":
      return b.subscription?.status === "trial";
    case "payantes":
      return b.subscription?.status === "active";
    case "retard":
      return b.subscription?.status === "past_due";
    case "inactives":
      // `null` n'est pas zéro : un usage inconnu n'est pas une boutique inactive.
      return b.usage.active_days_30 === 0;
  }
}

/** « moi » : les boutiques que le partenaire a inscrites lui-même ; sinon l'identifiant d'un agent. */
export function deLAgent(b: EtablissementAmene, agent: string): boolean {
  if (agent === "tous") return true;
  if (agent === "moi") return !b.agent;
  return b.agent?.id === agent;
}

export function filtrerBoutiques(liste: EtablissementAmene[], puce: PuceBoutique, agent = "tous"): EtablissementAmene[] {
  return liste.filter((b) => deLAgent(b, agent) && dansLaPuce(b, puce));
}

/** Le compte de chaque puce, sous le filtre d'agent courant. */
export function comptesDesPuces(liste: EtablissementAmene[], agent = "tous"): Record<PuceBoutique, number> {
  const comptes = { tous: 0, essai: 0, payantes: 0, retard: 0, inactives: 0 } as Record<PuceBoutique, number>;
  for (const b of liste) {
    if (!deLAgent(b, agent)) continue;
    for (const { valeur } of PUCES_BOUTIQUES) if (dansLaPuce(b, valeur)) comptes[valeur] += 1;
  }
  return comptes;
}

/** Les agents présents dans la liste, par nom, pour le filtre du partenaire. */
export function agentsDesBoutiques(liste: EtablissementAmene[]): Array<{ id: string; name: string }> {
  const vus = new Map<string, string>();
  for (const b of liste) if (b.agent) vus.set(b.agent.id, b.agent.name);
  return [...vus].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
}
