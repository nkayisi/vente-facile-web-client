import { getProducts, type Product, type ProductFilters } from "@/actions/products.actions";
import type {
  AsyncSearchResult,
  ContexteDeRecherche,
} from "@/components/ui/searchable-select-async";

/**
 * Où l'on cherche un article. C'est OBLIGATOIRE, et c'est le but :
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UN ARTICLE N'EST DISPONIBLE QUE LÀ OÙ ON L'A RENDU DISPONIBLE.          │
 * │                                                                          │
 * │ Toute recherche d'articles est celle d'un entrepôt. Le typage force      │
 * │ chaque appelant à dire lequel : un sélecteur qui oublierait le sien      │
 * │ proposerait un article que le serveur refusera ensuite.                  │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * - `{ entrepot }` : les articles DISPONIBLES dans cet entrepôt, stock de cet
 *   entrepôt compris. Vide : rien n'est cherché (le champ attend son entrepôt).
 * - `{ horsAssortiment }` : le catalogue MOINS cet entrepôt, pour y ajouter un
 *   article (exige le droit de gérer l'assortiment).
 * - `{ liste: true }` : le défaut du membre, ses entrepôts (une liste, un filtre).
 */
export type PerimetreRecherche =
  | { entrepot: string }
  | { horsAssortiment: string }
  | { liste: true };

export interface ProductSearchHandlerOptions {
  perimetre: PerimetreRecherche;
  /** Filtres API additionnels (ex. `track_inventory: true`) */
  extraFilters?: Partial<Omit<ProductFilters, "warehouse" | "hors_assortiment">>;
  pageSize?: number;
  /** Libellé affiché dans le select (défaut : `nom (SKU)`) */
  formatLabel?: (product: Product) => string;
  /** Appelé avec les produits bruts retournés par l’API (pour cache local) */
  onResults?: (products: Product[]) => void;
}

const defaultLabel = (p: Product) => `${p.name} (${p.sku})`;

/** Les filtres de l'API qui disent le périmètre, ou `null` si rien n'est à chercher. */
export function filtresDuPerimetre(
  perimetre: PerimetreRecherche
): Pick<ProductFilters, "warehouse" | "hors_assortiment"> | null {
  if ("entrepot" in perimetre) return perimetre.entrepot ? { warehouse: perimetre.entrepot } : null;
  if ("horsAssortiment" in perimetre) {
    return perimetre.horsAssortiment ? { hors_assortiment: perimetre.horsAssortiment } : null;
  }
  return {};
}

/**
 * Fabrique une fonction compatible avec `SearchableSelectAsync.onSearch` : recherche produits via l’API,
 * page par page (« Voir plus »).
 */
export function createProductSearchHandler(
  accessToken: string,
  organizationId: string,
  options: ProductSearchHandlerOptions
): (query: string, contexte?: ContexteDeRecherche) => Promise<AsyncSearchResult> {
  const pageSize = options.pageSize ?? 30;
  const formatLabel = options.formatLabel ?? defaultLabel;
  const extra = options.extraFilters ?? {};
  const perimetre = filtresDuPerimetre(options.perimetre);

  return async (query: string, contexte?: ContexteDeRecherche) => {
    if (perimetre === null) return [];
    const page = contexte?.page ?? 1;
    const result = await getProducts(accessToken, organizationId, {
      search: query,
      page,
      page_size: pageSize,
      is_active: true,
      ...extra,
      ...perimetre,
    });
    if (result.success && result.data) {
      const results = result.data.results || [];
      options.onResults?.(results);
      // Le total du SERVEUR : la liste dit quand elle n'affiche qu'une partie,
      // et « Voir plus » demande la page suivante du même terme.
      return {
        options: results.map(p => ({ value: p.id, label: formatLabel(p) })),
        total: result.data.count,
        suivante: Boolean(result.data.next),
        ailleurs: result.data.ailleurs,
      };
    }
    return [];
  };
}
