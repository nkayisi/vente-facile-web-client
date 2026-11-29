/**
 * Les périodes des tableaux de bord : leurs libellés, et la lecture d'une
 * évolution.
 *
 * Les BORNES ne se calculent pas ici : le serveur les rend (`period`), au jour
 * de Kinshasa. Ce module ne fait que les dire.
 */

export type ClePeriode = "30j" | "3m" | "12m";
export type Grain = "jour" | "semaine" | "mois";

/** `precedente` porte sa préposition : « par rapport aux 30 jours précédents ». */
export const PERIODES: Array<{ valeur: ClePeriode; libelle: string; precedente: string }> = [
  { valeur: "30j", libelle: "30 jours", precedente: "aux 30 jours précédents" },
  { valeur: "3m", libelle: "3 mois", precedente: "aux 3 mois précédents" },
  { valeur: "12m", libelle: "12 mois", precedente: "aux 12 mois précédents" },
];

export function lireClePeriode(brut: string | null | undefined): ClePeriode {
  return PERIODES.some((p) => p.valeur === brut) ? (brut as ClePeriode) : "30j";
}

export function precedenteDe(cle: ClePeriode): string {
  return PERIODES.find((p) => p.valeur === cle)?.precedente ?? "à la période précédente";
}

/** Un jour « AAAA-MM-JJ » lu à midi local : jamais la veille à l'ouest de Greenwich. */
function jourLocal(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T12:00:00`);
}

/** L'étiquette d'un seau sous l'axe : courte. */
export function etiquetteAxe(iso: string, grain: Grain): string {
  const d = jourLocal(iso);
  if (grain === "mois") return d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }).replace(".", "");
}

/** L'étiquette d'un seau dans l'infobulle : complète. */
export function etiquetteInfobulle(iso: string, grain: Grain): string {
  const d = jourLocal(iso);
  if (grain === "mois") return d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  if (grain === "semaine") return `Semaine du ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

const NOMBRE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 0 });

export type Sens = "hausse" | "baisse" | "stable";

export interface Evolution {
  texte: string;
  sens: Sens | null;
  /** La phrase pour un lecteur d'écran : la flèche ne se lit pas. */
  lecteur: string;
}

/**
 * Une évolution en pour cent. ⚠ Un précédent nul n'est pas « +100 % » : le
 * serveur rend `null`, et l'écran dit « nouveau » s'il y a quelque chose, rien
 * sinon. Un pourcentage inventé se lirait comme une mesure.
 */
export function evolution(variation: number | null, valeur: number | string, precedente: string): Evolution | null {
  if (variation === null || variation === undefined) {
    return Number(valeur) > 0 ? { texte: "Nouveau", sens: null, lecteur: "nouveau : rien sur la période précédente" } : null;
  }
  if (variation === 0) return { texte: "0 %", sens: "stable", lecteur: `stable par rapport ${precedente}` };
  const signe = variation > 0 ? "+" : "−";
  const texte = `${signe}${NOMBRE.format(Math.abs(variation))} %`;
  return {
    texte,
    sens: variation > 0 ? "hausse" : "baisse",
    lecteur: `${variation > 0 ? "en hausse" : "en baisse"} de ${NOMBRE.format(Math.abs(variation))} % par rapport ${precedente}`,
  };
}

/** L'écart entre deux taux, en points : un taux ne varie pas « de 20 % ». */
export function ecartEnPoints(points: number | null, precedente: string): Evolution | null {
  if (points === null || points === undefined) return null;
  if (points === 0) return { texte: "0 point", sens: "stable", lecteur: `stable par rapport ${precedente}` };
  const abs = NOMBRE.format(Math.abs(points));
  return {
    texte: `${points > 0 ? "+" : "−"}${abs} point${Math.abs(points) > 1 ? "s" : ""}`,
    sens: points > 0 ? "hausse" : "baisse",
    lecteur: `${points > 0 ? "en hausse" : "en baisse"} de ${abs} point${Math.abs(points) > 1 ? "s" : ""} par rapport ${precedente}`,
  };
}

/** Un pourcentage rendu par le serveur (une décimale), à la française. */
export function pourCent(valeur: number | null | undefined): string {
  return valeur === null || valeur === undefined ? "-" : `${NOMBRE.format(valeur)} %`;
}
