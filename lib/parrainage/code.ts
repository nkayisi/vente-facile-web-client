/**
 * Les règles d'écriture d'un code de parrainage, miroir de
 * `backend/apps/partners/codes.py`.
 *
 * ⚠ COPIE TENUE À LA MAIN : `pnpm check:parrainage` exige que l'alphabet, les
 * bornes et les correspondances soient les mêmes des deux côtés. Le serveur reste
 * l'autorité ; ce module ne sert qu'à afficher ce qui partira.
 */

/** L'alphabet d'un code TIRÉ au sort : sans 0, O, 1, I ni L. */
export const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const TAILLE_GENEREE = 6;
export const TAILLE_MIN = 4;
export const TAILLE_MAX = 12;

/** Les lettres qu'on confond avec un chiffre, ramenées au chiffre. */
export const CORRESPONDANCES: Record<string, string> = { O: "0", I: "1", L: "1" };

/** Ce qu'on affiche : majuscules, sans espaces ni tirets. */
export function affichage(saisie: string): string {
  return saisie.toUpperCase().replace(/[\s\-_.]/g, "");
}

/** La clé canonique, celle qui décide de l'unicité. */
export function cle(saisie: string): string {
  return [...affichage(saisie)].map((c) => CORRESPONDANCES[c] ?? c).join("");
}

/**
 * La saisie d'un code, normalisée EN DIRECT : majuscules, séparateurs retirés,
 * bornée à `TAILLE_MAX`.
 *
 * Le curseur est recalculé sur la partie qui le précède : taper un tiret ou
 * corriger une lettre au milieu du code ne renvoie pas le curseur en bout de
 * champ, ce que ferait un simple remplacement de la valeur.
 */
export function normaliserSaisie(brut: string, curseur: number): { valeur: string; curseur: number } {
  const valeur = affichage(brut).slice(0, TAILLE_MAX);
  const avant = affichage(brut.slice(0, Math.max(0, curseur))).length;
  return { valeur, curseur: Math.min(avant, valeur.length) };
}
