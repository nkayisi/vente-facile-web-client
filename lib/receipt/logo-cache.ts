/**
 * Le logo des tickets, gardé par (établissement, logo) le temps de l'onglet.
 *
 * Chaque écran qui imprime monte son propre `useReceiptChrome` : sans mémoire
 * commune, chacun redemanderait le même logo. Et un reçu imprimé avant que son
 * chrome soit prêt (`chromeDeSecours`) peut reprendre celui qu'un autre écran a
 * déjà fait charger.
 *
 * ⚠ LA CLÉ PORTE L'ADRESSE DU LOGO : le serveur donne un nom NEUF à chaque
 * envoi (`apps/organizations/logo.py`), si bien qu'un logo changé ne peut pas
 * être servi depuis l'ancienne entrée.
 *
 * Module PUR : il n'importe aucune action serveur, pour rester testable.
 */
import type { LoadedLogo } from "./identity";

const memoire = new Map<string, LoadedLogo | null>();

/** La clé d'un logo, ou `null` quand l'établissement n'en a pas. */
export function cleDuLogo(
  organization: { id?: string | null; logo?: string | null } | null | undefined
): string | null {
  if (!organization?.id || !organization.logo) return null;
  return `${organization.id}|${organization.logo}`;
}

/**
 * Le logo mémorisé : un `LoadedLogo`, `null` (pas de logo à imprimer), ou
 * `undefined` tant qu'on ne sait pas encore.
 */
export function logoMemorise(cle: string | null): LoadedLogo | null | undefined {
  if (!cle) return null;
  return memoire.has(cle) ? (memoire.get(cle) ?? null) : undefined;
}

export function memoriserLogo(cle: string, logo: LoadedLogo | null): void {
  memoire.set(cle, logo);
}

/** Pour les tests. */
export function oublierLesLogos(): void {
  memoire.clear();
}
