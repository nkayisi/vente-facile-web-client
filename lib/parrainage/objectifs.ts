/**
 * Les objectifs mensuels, côté écran : le nom d'un mois, l'avancement d'une
 * cible, les mois qu'on peut encore viser.
 *
 * ⚠ Un mois passé est figé au serveur : on ne propose que le mois en cours et
 * les deux suivants. Les mois se calculent en heure LOCALE, jamais en UTC.
 *
 * Module pur.
 */
const MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

/** « 2026-11 » ou « 2026-11-01 » devient « novembre 2026 ». */
export function nomDuMois(iso: string, { majuscule = false } = {}): string {
  const [a, m] = iso.split("-").map(Number);
  const texte = `${MOIS[(m ?? 1) - 1]} ${a}`;
  return majuscule ? texte.charAt(0).toUpperCase() + texte.slice(1) : texte;
}

/** « 2026-11 » : le mois en cours, en heure locale. */
export function moisCourant(maintenant: Date = new Date()): string {
  return `${maintenant.getFullYear()}-${String(maintenant.getMonth() + 1).padStart(2, "0")}`;
}

/** Le mois en cours et les ``n - 1`` suivants. */
export function moisAViser(n = 3, maintenant: Date = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(maintenant.getFullYear(), maintenant.getMonth() + i, 1);
    return moisCourant(d);
  });
}

/** Les jours qui restent dans le mois, aujourd'hui compris. */
export function joursRestantsDuMois(maintenant: Date = new Date()): number {
  const dernier = new Date(maintenant.getFullYear(), maintenant.getMonth() + 1, 0).getDate();
  return dernier - maintenant.getDate() + 1;
}

export interface Avancement {
  /** De 0 à 100 : une barre ne déborde pas, même au-delà de la cible. */
  pourcent: number;
  atteint: boolean;
  /** Ce qui manque encore (0 une fois atteint). */
  reste: number;
}

/** Une cible à 0 n'en est pas une : ``null``. */
export function avancement(fait: number, cible: number): Avancement | null {
  if (cible <= 0) return null;
  return {
    pourcent: Math.min(100, Math.round((fait / cible) * 100)),
    atteint: fait >= cible,
    reste: Math.max(0, cible - fait),
  };
}
