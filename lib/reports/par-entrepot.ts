/**
 * Ce que le total du rapport par entrepôt porte et qu'aucune ligne ne porte.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ L'ÉCART EST UNE LIGNE DU TABLEAU, JAMAIS UNE PHRASE.                     │
 * │                                                                          │
 * │ Une vente sans entrepôt, une charge d'établissement payée hors de tout   │
 * │ tiroir n'entrent dans aucune ligne : les imputer à un dépôt gonflerait   │
 * │ celui-là, à tous ferait dépasser le total. Une ligne « Sans entrepôt »   │
 * │ fait retomber la colonne sur son total, sans un mot d'explication.       │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ EN CENTIMES : une soustraction de flottants laisse un reste de l'ordre de
 * 1e-11, et l'écran écrirait une ligne « Sans entrepôt » à 0 $ sous un rapport
 * parfaitement équilibré. Module PUR.
 */
type Montant = string | number | null | undefined;

const centimes = (v: Montant): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

/** `total - Σ lignes`, au centime ; zéro quand tout est réparti. */
export function ecartHorsEntrepot(total: Montant, lignes: readonly Montant[]): number {
  const somme = lignes.reduce<number>((s, v) => s + centimes(v), 0);
  return (centimes(total) - somme) / 100;
}

/** Les colonnes d'argent du rapport, dans l'ordre du tableau. */
export const COLONNES_D_ARGENT = [
  "sales_total",
  "gross_profit",
  "charges_total",
  "net_profit",
  "cash_net",
  "stock_value",
] as const;

export type ColonneDArgent = (typeof COLONNES_D_ARGENT)[number];

/**
 * La ligne « Sans entrepôt » : l'écart de chaque colonne, ou `null` quand
 * toutes retombent déjà sur leur total.
 */
export function ligneSansEntrepot(
  total: Partial<Record<ColonneDArgent, Montant>>,
  lignes: readonly Partial<Record<ColonneDArgent, Montant>>[],
): Record<ColonneDArgent, number> | null {
  const ecarts = Object.fromEntries(
    COLONNES_D_ARGENT.map((c) => [c, ecartHorsEntrepot(total[c], lignes.map((l) => l[c]))]),
  ) as Record<ColonneDArgent, number>;
  return COLONNES_D_ARGENT.some((c) => ecarts[c] !== 0) ? ecarts : null;
}
