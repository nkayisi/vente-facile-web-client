/**
 * Le produit du catalogue, vu par la carte du comptoir.
 *
 * Les règles de la carte (état du stock, libellé du bandeau, lieu) vivent dans
 * `@vente-facile/core/pos`, que le terminal applique aussi. Ce module ne fait
 * que PROJETER le produit renvoyé par l'API sur le type que ces règles lisent.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ « AUCUN STOCK » N'EST PAS « ÉPUISÉ ».                                   │
 * │                                                                          │
 * │ La liste renvoie `stock_quantity` à zéro pour un article suivi qui n'a   │
 * │ AUCUNE ligne de stock dans le dépôt de la caisse (l'annotation coalesce │
 * │ à 0). Le serveur le dit pourtant ailleurs : `warehouse_name` est nul     │
 * │ exactement dans ce cas. On en tire `null`, que la carte écrit « Aucun   │
 * │ stock » - un article jamais reçu ici, pas un article vendu jusqu'au     │
 * │ dernier.                                                                 │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
import type { ArticleDeCarte } from "@/lib/pos";

/** Ce que la carte lit d'un produit de catalogue. */
export interface ProduitDeCarte {
  track_inventory: boolean;
  stock_quantity?: number | string | null;
  stock_packages?: number | string | null;
  stock_loose?: number | string | null;
  warehouse_name?: string | null;
  stock_location?: string | null;
  reorder_point?: string | null;
  selling_mode?: string | null;
  units_per_package?: number | null;
  unit_name?: string | null;
  unit_symbol?: string | null;
  packaging_unit_name?: string | null;
  packaging_unit_symbol?: string | null;
}

const nombre = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * @param verrou Référence de l'inventaire qui bloque l'article dans ce dépôt.
 * @param caisseAUnDepot La session porte-t-elle un entrepôt ? Sans entrepôt,
 *   rien ne permet de dire qu'une ligne manque : on lit le stock tel quel.
 */
export function versArticleDeCarte(
  p: ProduitDeCarte,
  verrou: string | null,
  caisseAUnDepot: boolean,
): ArticleDeCarte {
  const sansLigne = p.track_inventory && caisseAUnDepot && !p.warehouse_name;
  return {
    verrou_inventaire: verrou,
    track_inventory: p.track_inventory,
    stock_quantity: sansLigne ? null : (nombre(p.stock_quantity) ?? 0),
    stock_packages: sansLigne ? null : nombre(p.stock_packages),
    stock_loose: sansLigne ? null : nombre(p.stock_loose),
    reorder_point: p.reorder_point ?? null,
    selling_mode: p.selling_mode ?? null,
    units_per_package: p.units_per_package ?? null,
    unit_name: p.unit_name ?? null,
    unit_symbol: p.unit_symbol ?? null,
    packaging_unit_name: p.packaging_unit_name ?? null,
    packaging_unit_symbol: p.packaging_unit_symbol ?? null,
    emplacement: p.stock_location ?? null,
  };
}
