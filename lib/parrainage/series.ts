/**
 * Les séries des tableaux de bord, mises en forme pour un graphique.
 *
 * ⚠ UNE DEVISE PAR GRAPHIQUE : on ne prend jamais deux devises dans la même
 * série. Et les seaux vides sont GARDÉS à zéro : un trou dans l'axe se lirait
 * comme une journée manquante.
 */

/** La série d'une devise, en nombres, de la longueur des seaux (zéros compris). */
export function serieDeLaDevise(series: Record<string, string[]> | undefined, devise: string, longueur: number): number[] {
  const brute = series?.[devise] ?? [];
  return Array.from({ length: longueur }, (_, i) => Number(brute[i] ?? 0));
}

/** Les devises présentes dans plusieurs séries, dans un ordre stable. */
export function devisesDesSeries(...series: Array<Record<string, string[]> | undefined>): string[] {
  return [...new Set(series.flatMap((s) => Object.keys(s ?? {})))].sort();
}

/** Des lignes { seau, cle1, cle2… } pour recharts, une par seau. */
export function lignesDuGraphique(seaux: string[], colonnes: Record<string, number[]>): Array<Record<string, number | string>> {
  return seaux.map((seau, i) => {
    const ligne: Record<string, number | string> = { seau };
    for (const [cle, valeurs] of Object.entries(colonnes)) ligne[cle] = valeurs[i] ?? 0;
    return ligne;
  });
}

/** Une série est-elle entièrement nulle ? Un graphique de zéros se lit comme une panne. */
export function toutANul(...colonnes: number[][]): boolean {
  return colonnes.every((c) => c.every((v) => !v));
}
