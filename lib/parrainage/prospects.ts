/**
 * Le carnet de prospects, côté écran : les statuts, la relance en retard, et le
 * préremplissage de l'inscription d'un prospect.
 *
 * Module pur.
 */
import type { Prospect, StatutProspect } from "./types";

export const STATUTS_PROSPECT: Record<StatutProspect, string> = {
  new: "Nouveau",
  interested: "Intéressé",
  follow_up: "À revoir",
  converted: "Inscrit",
  lost: "Perdu",
};

/** Ce qu'une saisie peut choisir : « inscrit » vient de l'inscription, jamais d'un clic. */
export const STATUTS_SAISIS: StatutProspect[] = ["new", "interested", "follow_up", "lost"];

const TYPES = ["boutique", "supermarket", "pharmacy", "depot", "restaurant", "other"];

/** Une relance dont la date est arrivée (aujourd'hui compris), sur un prospect encore ouvert. */
export function relanceEchue(p: Pick<Prospect, "status" | "follow_up_on">, aujourdhui: string): boolean {
  if (!p.follow_up_on || p.status === "converted" || p.status === "lost") return false;
  return p.follow_up_on <= aujourdhui;
}

export interface Preremplissage {
  first_name: string;
  last_name: string;
  phone: string;
  organization_name: string;
  business_type?: string;
}

/**
 * Ce que l'inscription d'un prospect reprend de sa fiche. Le contact devient le
 * vendeur (premier mot : prénom, le reste : nom) ; un type inconnu est laissé
 * au choix de la page plutôt que deviné. Le téléphone noté devient celui du
 * VENDEUR, le seul que l'inscription demande (il sert aussi à la boutique) ; la
 * ville n'est plus demandée (le propriétaire la renseigne dans ses paramètres).
 */
export function prefill(p: Prospect): Preremplissage {
  const mots = p.contact_name.trim().split(/\s+/).filter(Boolean);
  return {
    first_name: mots[0] ?? "",
    last_name: mots.slice(1).join(" "),
    phone: p.phone,
    organization_name: p.shop_name,
    business_type: TYPES.includes(p.business_type) ? p.business_type : undefined,
  };
}
