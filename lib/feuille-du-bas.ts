/**
 * Les règles du geste d'une FEUILLE DU BAS : sur un téléphone, toute boîte de
 * dialogue du back-office monte depuis le bas de l'écran, et on la ferme en la
 * tirant vers le bas par sa poignée, comme une feuille native.
 *
 * Module PUR : le composant (`components/ui/feuille-du-bas.tsx`) ne fait que
 * lire le doigt et appliquer ce qu'il rend.
 */

/** Au-delà de cette distance, une feuille se ferme quelle que soit sa taille. */
export const DISTANCE_MAX = 160;

/** Un geste plus vif que ceci (px/ms) ferme dès qu'il a vraiment bougé. */
export const VITESSE_DE_RENVOI = 0.5;

/** Le mouvement minimal d'un geste vif : un tremblement n'est pas un renvoi. */
export const MOUVEMENT_MINIMAL = 16;

/** La largeur sous laquelle une boîte devient une feuille du bas (`max-sm`). */
export const REQUETE_TELEPHONE = "(max-width: 639.98px)";

/**
 * Le décalage appliqué à la feuille pour un déplacement BRUT du doigt.
 *
 * Vers le bas, la feuille suit le doigt. Vers le haut, elle RÉSISTE : elle est
 * déjà au plus haut, et ne cède que quelques pixels, pour dire qu'elle a senti
 * le geste sans faire croire qu'elle peut grandir.
 */
export function decalageDuGeste(brut: number): number {
  if (!Number.isFinite(brut) || brut === 0) return 0;
  if (brut > 0) return brut;
  return -Math.min(-brut, 80) / 5;
}

/**
 * Le geste ferme-t-il la feuille ? Un quart de sa hauteur (plafonné), ou un
 * mouvement vif vers le bas. Une feuille repoussée vers le haut ne se ferme
 * jamais.
 */
export function doitFermer({
  decalage,
  vitesse,
  hauteur,
}: {
  decalage: number;
  /** En pixels par milliseconde, positive vers le bas. */
  vitesse: number;
  hauteur: number;
}): boolean {
  if (!(decalage > 0)) return false;
  if (vitesse > VITESSE_DE_RENVOI && decalage >= MOUVEMENT_MINIMAL) return true;
  const seuil = Math.min(Math.max(hauteur, 0) * 0.25, DISTANCE_MAX);
  return decalage > seuil;
}
