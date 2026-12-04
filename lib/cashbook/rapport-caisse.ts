/**
 * Les rapports de caisse : les dates de leurs fenêtres, leurs tableaux à une
 * colonne par devise, et le « Bilan de caisse » (Actif, Passif, Synthèse) mis
 * en lignes pour l'écran.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ RIEN N'EST CALCULÉ ICI.                                                  │
 * │                                                                          │
 * │ Le serveur rend le bilan DÉJÀ classé, trié, compté et converti           │
 * │ (`/cash-movements/bilan/`) : la fenêtre ne fait que placer ses cellules. │
 * │ Une addition écrite ici serait un second calcul de solde, c'est-à-dire   │
 * │ un second chiffre pour le même tiroir - et le document téléchargé ne     │
 * │ dirait plus la même chose que la fenêtre qui l'a déclenché.              │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Module PUR : il ne connaît ni React ni le réseau, et Vitest l'éprouve.
 */

import { jourISO } from "@/lib/stock/nombres";

// =============================================================================
// Les dates d'une fenêtre, en heure LOCALE
// =============================================================================

/**
 * Le jour local d'une date, `AAAA-MM-JJ` : `jourISO`, sous le nom que ce
 * module emploie. Une seconde écriture de la même règle finirait par diverger.
 */
export const jourLocal = jourISO;

/**
 * Un jour décalé de `n` jours, lu et écrit en heure LOCALE.
 *
 * ⚠ `new Date("2026-10-03")` se lit à minuit UTC : à l'ouest de Greenwich il
 * désigne la veille, et `toISOString()` rend la veille entre minuit et une
 * heure du matin à Kinshasa. On découpe et on recompose.
 */
export function decalerJour(jour: string, n: number): string {
  const [a, m, j] = jour.split("-").map(Number);
  const d = new Date(a, (m || 1) - 1, j || 1);
  d.setDate(d.getDate() + n);
  return jourLocal(d);
}

/** Le premier jour du mois d'une date, en heure locale. */
export function premierDuMois(d: Date = new Date()): string {
  return jourLocal(new Date(d.getFullYear(), d.getMonth(), 1));
}

// =============================================================================
// Le bilan de caisse
// =============================================================================

/** Les trois vues du bilan, dans l'ordre de la fenêtre et du menu Exporter. */
export const VUES_BILAN = [
  { value: "actif", label: "Actif", titre: "Actif de caisse" },
  { value: "passif", label: "Passif", titre: "Passif de caisse" },
  { value: "synthese", label: "Synthèse", titre: "Synthèse de caisse" },
] as const;

export type VueBilan = (typeof VUES_BILAN)[number]["value"];

/** Ce que dit chaque vue, sous ses onglets. */
export const AIDE_DE_VUE: Record<VueBilan, string> = {
  actif: "Ce qui est entré dans la caisse, par motif.",
  passif: "Ce qui est sorti de la caisse, par motif.",
  synthese:
    "Le report à nouveau, les entrées et les sorties par motif, le solde de la période et le solde de fin.",
};

/**
 * Les tris du bilan, ceux du serveur (`apps/cashbook/bilan.py::TRIS`), dans le
 * même ordre. « Autres entrées » et « Autres sorties » restent toujours en
 * dernier, quel que soit le tri.
 */
export const TRIS_BILAN = [
  { value: "alpha", label: "Ordre alphabétique" },
  { value: "montant_desc", label: "Montant décroissant" },
  { value: "montant_asc", label: "Montant croissant" },
  { value: "comptoir", label: "Comptoir d'abord" },
  { value: "nombre", label: "Nombre de mouvements" },
] as const;

export type TriDuBilan = (typeof TRIS_BILAN)[number]["value"];

export const TRI_PAR_DEFAUT: TriDuBilan = "alpha";

export function estTriDuBilan(valeur: unknown): valeur is TriDuBilan {
  return TRIS_BILAN.some((t) => t.value === valeur);
}

/** Les onglets qui proposent le bilan : il ne se tire pas sur une journée. */
export const ONGLETS_DU_BILAN = ["monthly", "annual", "custom"] as const;

export function ongletAvecBilan(onglet: string): boolean {
  return (ONGLETS_DU_BILAN as readonly string[]).includes(onglet);
}

/**
 * Le style d'une ligne : celui des documents (`style_field`).
 *
 * Il n'y a pas d'intertitre : l'Actif et le Passif sont une liste de motifs à
 * plat, suivie d'un seul total. Une catégorie « Les entrées » ou « Apport en
 * capital » regrouperait des motifs pour les sous-totaliser, et l'utilisateur
 * ne veut ni l'une ni les autres.
 */
export type StyleDeLigne = "line" | "detail" | "total" | "grand_total";

/** La classe d'une ligne selon son style : en relief, comme dans le document. */
export function classeDeLigne(style: StyleDeLigne): string {
  switch (style) {
    case "detail":
      return "text-muted-foreground";
    case "total":
      return "bg-muted/30 font-semibold";
    case "grand_total":
      return "border-t-2 bg-muted/50 font-bold";
    default:
      return "";
  }
}

/** Une sous-ligne (« Encaissé », « Dont monnaie rendue ») se lit en retrait. */
export function retraitDeLigne(style: StyleDeLigne): string {
  return style === "detail" ? "pl-8 italic" : "";
}

/**
 * Le ton d'un montant de ligne : vert à l'Actif, rouge au Passif, neutre sur
 * un solde, un total ou un intertitre. Un montant négatif (la monnaie rendue)
 * reste dans le ton de sa rubrique : c'est son signe qui le dit.
 */
export function tonDuMontant(
  vue: VueBilan,
  style: StyleDeLigne,
  valeur: string | null | undefined
): string {
  if (style !== "line" || !valeur || Number(valeur) === 0) return "";
  if (vue === "actif") return "text-green-600";
  if (vue === "passif") return "text-red-600";
  return "";
}

// =============================================================================
// Les tableaux des quatre rapports : une colonne par devise
// =============================================================================

/** Une valeur de cellule : un montant, ou rien (la cellule reste VIDE). */
export type Valeur = string | number | null | undefined;

/**
 * Les cellules d'argent d'une ligne : `montants[devise][cle]`, où `cle` est
 * `in`, `out` ou `balance`.
 *
 * ⚠ AUCUNE COLONNE « DEVISE » ET AUCUNE SOMME ENTRE DEVISES : chaque monnaie
 * a ses colonnes, et une cellule qui ne la concerne pas reste VIDE, pas à
 * zéro. C'est la règle des documents, écran compris.
 */
export type MontantsParDevise = Record<string, Record<string, Valeur>>;

/** Les colonnes d'argent d'un rapport, répétées pour chaque devise. */
export const COLONNES_DE_CAISSE = [
  { cle: "in", intitule: "Entrées", ton: "entree" },
  { cle: "out", intitule: "Sorties", ton: "sortie" },
  { cle: "balance", intitule: "Solde", ton: null },
] as const;

/** L'en-tête d'une colonne d'argent : « Entrées USD ». */
export function enteteDeColonne(intitule: string, devise: string): string {
  return `${intitule} ${devise}`;
}

/** Une période du détail, telle que le serveur la rend (`periods`). */
export interface PeriodePivotee {
  key: string;
  label: string;
  by_currency: Record<string, { total_in: Valeur; total_out: Valeur; balance: Valeur }>;
}

/** Une quantité nulle se tait : la cellule d'une devise immobile reste vide. */
function siNonNul(v: Valeur): Valeur {
  if (v === null || v === undefined || v === "") return null;
  return Number(v) === 0 ? null : v;
}

/**
 * Les cellules d'une période (un jour, un mois) : les entrées et les sorties
 * de chaque devise, vides quand elle n'a pas bougé, et son SOLDE, toujours
 * écrit (il est reporté d'une période à l'autre par le serveur).
 */
export function cellulesDeLaPeriode(p: PeriodePivotee): MontantsParDevise {
  return Object.fromEntries(
    Object.entries(p.by_currency).map(([devise, c]) => [
      devise,
      { in: siNonNul(c.total_in), out: siNonNul(c.total_out), balance: c.balance },
    ])
  );
}

/** Un mouvement du journal du jour. */
export interface MouvementDuJournal {
  currency: string;
  direction: string;
  amount: string;
  running_balance?: string | null;
  balance_after?: string | null;
}

/**
 * Les cellules d'un mouvement du journal : seules celles de SA devise sont
 * remplies. Le solde est celui que le serveur a calculé sur la journée
 * entière (`running_balance`) ; `balance_after` n'est qu'un repli, pour un
 * serveur qui ne le rendrait pas.
 */
export function cellulesDuMouvement(m: MouvementDuJournal): MontantsParDevise {
  return {
    [m.currency]: {
      in: m.direction === "in" ? m.amount : null,
      out: m.direction === "out" ? m.amount : null,
      balance: m.running_balance ?? m.balance_after ?? null,
    },
  };
}

/**
 * Les devises d'un rapport : celles que le serveur nomme (`currencies`), ou, à
 * défaut, celles de son tableau de soldes. Jamais une liste vide : un rapport
 * vide compte dans la devise principale.
 */
export function devisesDuRapport(
  rapport: { currencies?: string[]; by_currency?: { currency: string }[] },
  principale: string
): string[] {
  if (rapport.currencies && rapport.currencies.length > 0) return rapport.currencies;
  const deSoldes = (rapport.by_currency ?? []).map((r) => r.currency);
  return deSoldes.length > 0 ? deSoldes : [principale];
}
