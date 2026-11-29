/**
 * Qui a le droit d'être où : marchand, réseau de parrainage, administration.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UN COMPTE DU RÉSEAU NE TIENT PAS DE BOUTIQUE (décision du 2026-11-26).   │
 * │                                                                          │
 * │ Sans cet aiguillage, un partenaire qui tape `/dashboard` y entrerait, et │
 * │ `OrganizationChecker`, ne lui trouvant aucun établissement, l'enverrait  │
 * │ créer une boutique que le serveur refuserait. Inversement, un marchand   │
 * │ qui tape `/parrainage` n'y a rien à faire. Ce module ne décide rien que  │
 * │ le serveur ne refuse déjà : c'est un AIGUILLAGE, pas une garde.          │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Module PUR : le middleware le lit, et Vitest l'éprouve.
 */
import { getDefaultRedirectPath } from "./redirect";

export interface SessionDEspace {
  isStaff?: boolean;
  espace?: string | null;
  /** Une prise en main par le support : on regarde un marchand, jamais le réseau. */
  impersonation?: unknown;
}

/** Les surfaces d'un marchand, fermées au réseau. */
const SURFACES_MARCHAND = ["/dashboard", "/payment", "/onboarding"];
const ESPACE = "/parrainage";

function sous(chemin: string, prefixe: string): boolean {
  return chemin === prefixe || chemin.startsWith(`${prefixe}/`);
}

/**
 * Rend la page où renvoyer ce compte, ou `null` s'il est à sa place.
 */
export function destinationDEspace(chemin: string, session: SessionDEspace): string | null {
  const reseau = session.espace === "parrainage" && !session.isStaff && !session.impersonation;
  if (reseau) {
    if (SURFACES_MARCHAND.some((p) => sous(chemin, p)) || sous(chemin, "/admin")) return ESPACE;
    return null;
  }
  if (sous(chemin, ESPACE)) return getDefaultRedirectPath(session.isStaff, null);
  return null;
}
