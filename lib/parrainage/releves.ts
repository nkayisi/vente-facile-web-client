/**
 * Les relevés de l'espace, rangés par MOIS.
 *
 * Le serveur rend un relevé par (mois, devise) ; le document téléchargé, lui,
 * couvre le mois entier, toutes devises ventilées. Une carte par mois évite de
 * proposer deux fois le même fichier sous deux cartes.
 */
import type { Releve } from "./types";

export interface MoisDeReleve {
  mois: string;
  releves: Releve[];
}

/** Garde l'ordre du serveur (le plus récent d'abord) ; les devises d'un mois par code. */
export function relevesParMois(lignes: Releve[]): MoisDeReleve[] {
  const parMois = new Map<string, Releve[]>();
  for (const r of lignes) {
    const cle = r.month.slice(0, 7);
    const liste = parMois.get(cle);
    if (liste) liste.push(r);
    else parMois.set(cle, [r]);
  }
  return [...parMois.entries()].map(([mois, releves]) => ({
    mois,
    releves: [...releves].sort((a, b) => a.currency.localeCompare(b.currency)),
  }));
}
