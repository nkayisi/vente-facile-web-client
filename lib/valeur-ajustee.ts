/**
 * La règle de `ValeurAjustee` (`components/shared/ValeurAjustee.tsx`) : le
 * corps qui fait tenir une valeur dans sa carte. Module PUR.
 */

/** Le plus petit corps admis, en pixels : en deçà, un chiffre ne se lit plus. */
export const CORPS_MINIMAL = 11;

/**
 * Le corps qui fait tenir un texte de largeur `naturelle` dans `disponible`,
 * en partant de `base`. La largeur d'un texte est proportionnelle à son corps :
 * une seule mesure suffit. Arrondi au dixième INFÉRIEUR : arrondir au plus
 * proche laisserait parfois un pixel de trop. Jamais sous `CORPS_MINIMAL`.
 */
export function corpsAjuste(base: number, disponible: number, naturelle: number): number {
  if (!(disponible > 0) || !(naturelle > disponible)) return base;
  return Math.max(CORPS_MINIMAL, Math.floor(((base * disponible) / naturelle) * 10) / 10);
}
