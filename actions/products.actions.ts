"use server";

import { revalidatePath } from "next/cache";
import { formatApiErrorBody, formatAxiosErrorMessage, getErrorBody } from "@/lib/api/drf-error";
import axios from "@/lib/auth/api-helper";
import {
  fetchExportFile,
  type ExportFile,
  type ExportFormat,
} from "@/lib/export/fetch-export";
import { pluriel } from "@/lib/accord";

const API_BASE_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8005/api/v1";

// =============================================================================
// TYPES
// =============================================================================

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  parent?: string | null;
  parent_name?: string;
  image?: string | null;
  is_active: boolean;
  sort_order: number;
  children_count?: number;
  products_count?: number;
  created_at?: string;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  logo?: string | null;
  is_active: boolean;
  products_count?: number;
  created_at?: string;
}

export interface Unit {
  id: string;
  name: string;
  symbol: string;
  base_unit?: string | null;
  base_unit_name?: string;
  conversion_factor: string;
  created_at?: string;
}

export interface ProductImage {
  id: string;
  image: string;
  alt_text?: string;
  sort_order: number;
  is_primary: boolean;
}

export interface ProductVariant {
  id: string;
  name: string;
  sku: string;
  barcode?: string;
  cost_price?: string | null;
  selling_price?: string | null;
  attributes: Record<string, string>;
  image?: string | null;
  is_active: boolean;
  effective_price?: string;
}

/**
 * Forme sous laquelle un produit est vendu.
 * `retail_only` est le comportement historique de tous les produits existants.
 */
export type SellingMode =
  | "retail_only"
  | "wholesale_only"
  | "wholesale_and_retail";

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  barcode?: string;
  short_description?: string;
  category?: string | null;
  category_name?: string;
  brand?: string | null;
  brand_name?: string;
  unit?: string | null;
  unit_name?: string;
  unit_symbol?: string;
  /** Forme sous laquelle le produit est vendu */
  selling_mode?: SellingMode;
  /** Unité de gros (paquet, carton, casier…) */
  packaging_unit?: string | null;
  packaging_unit_name?: string;
  packaging_unit_symbol?: string;
  /** Nombre d'unités de détail dans un conditionnement */
  units_per_package?: number | null;
  allow_auto_unpacking?: boolean;
  /** Phrase de confirmation calculée par le backend */
  packaging_summary?: string | null;
  cost_price: string;
  selling_price: string;
  /**
   * Prix d'un conditionnement entier lorsque `selling_mode` n'est pas
   * `retail_only`. En vente au détail seule, conserve son sens historique de
   * prix de gros indicatif à la pièce.
   */
  wholesale_price?: string | null;
  /** Prix d'achat d'un contenant entier (confort de saisie) */
  package_cost_price?: string | null;
  tax_rate: string;
  is_taxable: boolean;
  price_with_tax?: string;
  profit_margin?: string;
  track_inventory: boolean;
  has_expiry_date: boolean;
  /**
   * Les quatre seuils de stock, en CHAÎNE.
   *
   * ⚠ Ce sont des `DecimalField(max_digits=15, decimal_places=3)` depuis que
   * « alerter sous 2,5 kg » est possible : DRF les sérialise donc en chaîne,
   * comme tous les décimaux de la plateforme. Le type resté `number` ne
   * l'aurait signalé nulle part, et `stock <= product.reorder_point` aurait
   * comparé un nombre à du texte.
   *
   * Le payload d'ÉCRITURE, lui, reste en nombres : DRF les coerce très bien
   * en entrée. C'est `UpdateProductData` juste en dessous.
   */
  min_stock_level: string;
  max_stock_level?: string | null;
  reorder_point: string;
  reorder_quantity: string;
  weight?: string | null;
  dimensions?: Record<string, number>;
  image?: string | null;
  images?: ProductImage[];
  is_active: boolean;
  is_featured: boolean;
  is_sellable: boolean;
  is_purchasable: boolean;
  expiry_tracking: boolean;
  batch_tracking: boolean;
  serial_tracking: boolean;
  attributes?: Record<string, string>;
  variants?: ProductVariant[];
  stock_quantity?: number | null;
  /**
   * Quantité en lots PÉRIMÉS dans l'entrepôt filtré (`?warehouse=`), en
   * chaîne à trois décimales. Elle est comprise dans `stock_quantity` mais ne
   * se vend pas (`lot_perime`). `null` hors d'un entrepôt unique.
   */
  stock_expired?: string | null;
  /** Emplacement (rayon, allée) dans l'entrepôt filtré (?warehouse=) */
  stock_location?: string | null;
  /** Nom de l'entrepôt du stock affiché */
  warehouse_name?: string | null;
  /**
   * Conditionnements scellés disponibles. `null` hors périmètre d'un entrepôt
   * unique : le nombre de paquets n'est pas dérivable d'un stock multi-entrepôts.
   * Ne jamais traiter `null` comme `0`.
   */
  stock_packages?: number | null;
  /** Unités hors emballage scellé, `null` dans les mêmes conditions */
  stock_loose?: string | null;
  /** Stock prêt à afficher : « 1 paquet + 10 bouteilles » */
  stock_display?: string | null;
  stock_by_warehouse?: Array<{
    warehouse_id: string;
    warehouse_name: string;
    quantity: string;
    available: string;
    reserved: string;
    /** DISPONIBLE prêt à afficher : c'est le sens historique de ce champ */
    display?: string;
    packages?: number;
    loose?: string;
    /** Total en rayon, dans les mêmes termes : « 3 casiers + 7 bouteilles » */
    quantity_display?: string;
    quantity_packages?: number;
    quantity_loose?: string;
    /** Réservé en unité de détail nommée, jamais traduit en contenants */
    reserved_display?: string;
  }>;
  created_at?: string;
  updated_at?: string;
}

export interface CreateProductData {
  name: string;
  sku: string;
  barcode?: string;
  short_description?: string;
  category?: string | null;
  brand?: string | null;
  unit?: string | null;
  selling_mode?: SellingMode;
  packaging_unit?: string | null;
  units_per_package?: number | null;
  allow_auto_unpacking?: boolean;
  cost_price: number;
  selling_price: number;
  wholesale_price?: number | null;
  package_cost_price?: number | null;
  tax_rate?: number;
  is_taxable?: boolean;
  track_inventory?: boolean;
  has_expiry_date?: boolean;
  min_stock_level?: number;
  max_stock_level?: number | null;
  reorder_point?: number;
  reorder_quantity?: number;
  is_active?: boolean;
  is_featured?: boolean;
  image?: File | null;
  /**
   * Les entrepôts où l'article sera DISPONIBLE, au moins un. Exigé à la
   * création ; la modification passe par les gestes de disponibilité.
   */
  warehouses?: string[];
}

export interface UpdateProductData extends Partial<Omit<CreateProductData, "warehouses">> { }

export interface ProductFilters {
  search?: string;
  category?: string;
  brand?: string;
  warehouse?: string;
  is_active?: boolean;
  is_featured?: boolean;
  in_stock?: boolean;
  /**
   * Le catalogue MOINS ce qui est disponible dans cet entrepôt : ce qu'on peut
   * y ajouter. Exige le droit de gérer l'assortiment et un entrepôt d'action.
   */
  hors_assortiment?: string;
  /** `nulle_part` : les articles disponibles dans aucun entrepôt (propriétaire). */
  disponibilite?: "nulle_part";
  /** Seulement les articles vendables (pas les consommables ni les matières). */
  is_sellable?: boolean;
  /** Seulement les articles suivis en stock : un service ne s'approvisionne pas. */
  track_inventory?: boolean;
  ordering?: string;
  page?: number;
  page_size?: number;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: Record<string, string[]>;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
  /**
   * Une recherche DANS un entrepôt : combien d'articles y correspondent
   * ailleurs, sans y être disponibles. « Créer cet article » n'est proposé
   * que si c'est zéro.
   */
  ailleurs?: number;
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

function getHeaders(accessToken: string, organizationId?: string) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
  if (organizationId) {
    headers["X-Organization-ID"] = organizationId;
  }
  return headers;
}

// =============================================================================
// PRODUCTS ACTIONS
// =============================================================================

export async function getProducts(
  accessToken: string,
  organizationId: string,
  filters?: ProductFilters
): Promise<ApiResponse<PaginatedResponse<Product>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.search) params.append("search", filters.search);
    if (filters?.category) params.append("category", filters.category);
    if (filters?.brand) params.append("brand", filters.brand);
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.is_active !== undefined) params.append("is_active", String(filters.is_active));
    if (filters?.is_featured !== undefined) params.append("is_featured", String(filters.is_featured));
    if (filters?.in_stock !== undefined) params.append("in_stock", String(filters.in_stock));
    if (filters?.track_inventory !== undefined) params.append("track_inventory", String(filters.track_inventory));
    if (filters?.hors_assortiment) params.append("hors_assortiment", filters.hors_assortiment);
    if (filters?.disponibilite) params.append("disponibilite", filters.disponibilite);
    if (filters?.is_sellable !== undefined)
      params.append("is_sellable", String(filters.is_sellable));
    if (filters?.ordering) params.append("ordering", filters.ordering);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(`${API_BASE_URL}/products/?${params.toString()}`, {
      headers: getHeaders(accessToken, organizationId),
    });

    return {
      success: true,
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Get products error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la récupération des produits"),
    };
  }
}

export async function getProduct(
  accessToken: string,
  organizationId: string,
  productId: string
): Promise<ApiResponse<Product>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/products/${productId}/`, {
      headers: getHeaders(accessToken, organizationId),
    });

    return {
      success: true,
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Get product error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Produit non trouvé"),
    };
  }
}

/**
 * Fetchers par ID pour les référentiels (utilisés par ``useInitialOption``
 * lors de l'édition d'une entité qui référence une catégorie / marque /
 * unité hors de la première page de résultats de la recherche async).
 */
export async function getCategory(
  accessToken: string,
  organizationId: string,
  categoryId: string
): Promise<ApiResponse<Category>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/categories/${categoryId}/`, {
      headers: getHeaders(accessToken, organizationId),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Catégorie introuvable"),
    };
  }
}

export async function getBrand(
  accessToken: string,
  organizationId: string,
  brandId: string
): Promise<ApiResponse<Brand>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/brands/${brandId}/`, {
      headers: getHeaders(accessToken, organizationId),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Marque introuvable"),
    };
  }
}

export async function getUnit(
  accessToken: string,
  organizationId: string,
  unitId: string
): Promise<ApiResponse<Unit>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/units/${unitId}/`, {
      headers: getHeaders(accessToken, organizationId),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Unité introuvable"),
    };
  }
}

export async function createProduct(
  accessToken: string,
  organizationId: string,
  data: CreateProductData
): Promise<ApiResponse<Product>> {
  try {
    const response = await axios.post(`${API_BASE_URL}/products/`, data, {
      headers: getHeaders(accessToken, organizationId),
    });

    revalidatePath("/dashboard/products");

    return {
      success: true,
      message: "Produit créé avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    const body = getErrorBody(error);
    console.error("[Products] Create product error:", body || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la création du produit"),
      errors: body as ApiResponse<Product>["errors"],
    };
  }
}

/**
 * Envoie la photo d'un produit.
 *
 * Séparée de la création : celle-ci transmet du JSON, or un fichier exige un
 * envoi multipart. Appeler cette action juste après avoir créé le produit
 * évite de basculer toute la création en multipart pour un champ facultatif.
 */
export async function uploadProductImage(
  accessToken: string,
  organizationId: string,
  productId: string,
  image: File
): Promise<ApiResponse<Product>> {
  try {
    const formData = new FormData();
    formData.append("image", image);

    const response = await axios.patch(
      `${API_BASE_URL}/products/${productId}/`,
      formData,
      {
        headers: {
          ...getHeaders(accessToken, organizationId),
          "Content-Type": "multipart/form-data",
        },
      }
    );

    revalidatePath("/dashboard/products");
    revalidatePath(`/dashboard/products/${productId}`);

    return {
      success: true,
      message: "Photo enregistrée",
      data: response.data,
    };
  } catch (error: unknown) {
    const body = getErrorBody(error);
    console.error("[Products] Upload image error:", body || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "La photo n'a pas pu être enregistrée"),
      errors: body as ApiResponse<Product>["errors"],
    };
  }
}

export async function updateProduct(
  accessToken: string,
  organizationId: string,
  productId: string,
  data: UpdateProductData
): Promise<ApiResponse<Product>> {
  try {
    const response = await axios.patch(`${API_BASE_URL}/products/${productId}/`, data, {
      headers: getHeaders(accessToken, organizationId),
    });

    revalidatePath("/dashboard/products");
    revalidatePath(`/dashboard/products/${productId}`);

    return {
      success: true,
      message: "Produit mis à jour avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    const body = getErrorBody(error);
    console.error("[Products] Update product error:", body || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la mise à jour du produit"),
      errors: body as ApiResponse<Product>["errors"],
    };
  }
}

export async function deleteProduct(
  accessToken: string,
  organizationId: string,
  productId: string
): Promise<ApiResponse<void>> {
  try {
    await axios.delete(`${API_BASE_URL}/products/${productId}/`, {
      headers: getHeaders(accessToken, organizationId),
    });

    revalidatePath("/dashboard/products");

    return {
      success: true,
      message: "Produit supprimé avec succès",
    };
  } catch (error: unknown) {
    console.error("[Products] Delete product error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la suppression du produit"),
    };
  }
}

/**
 * L'article d'un code scanné, sous la forme d'une carte du point de vente.
 *
 * Le serveur cherche le code-barres, celui d'une variante, puis le SKU, parmi
 * les articles DISPONIBLES dans l'entrepôt de la caisse (`warehouse`), stock de
 * cet entrepôt compris. Un article qui existe ailleurs rend `ailleurs` : le
 * comptoir le dit, sans jamais proposer de le créer.
 *
 * ⚠ Le code est ENCODÉ : un QR peut porter une adresse, donc des `&` et des
 * `?` qui couperaient la requête.
 */
export async function searchProductByBarcode(
  accessToken: string,
  organizationId: string,
  barcode: string,
  options: { warehouse?: string } = {}
): Promise<
  ApiResponse<Product> & { introuvable?: boolean; ailleurs?: { id: string; name: string } }
> {
  try {
    const params = new URLSearchParams({ barcode, sellable: "true" });
    if (options.warehouse) params.set("warehouse", options.warehouse);
    const response = await axios.get(`${API_BASE_URL}/products/search-barcode/?${params.toString()}`, {
      headers: getHeaders(accessToken, organizationId),
    });

    return {
      success: true,
      data: response.data,
    };
  } catch (error: unknown) {
    const corps = getErrorBody(error);
    // Un code inconnu n'est pas une panne : c'est la réponse attendue d'un
    // article qui n'existe pas encore, et l'écran propose de le créer.
    if (corps?.code === "produit_introuvable") {
      return { success: false, introuvable: true, message: corps.detail };
    }
    // L'article existe, mais pas dans l'entrepôt de la caisse.
    if (corps?.code === "article_ailleurs") {
      return { success: false, ailleurs: corps.article, message: corps.detail };
    }
    console.error("[Products] Search barcode error:", corps || (error as Error)?.message);
    return {
      success: false,
      message: corps?.detail || corps?.error || "La recherche du code a échoué",
    };
  }
}

export async function bulkUpdateProducts(
  accessToken: string,
  organizationId: string,
  ids: string[],
  data: { is_active?: boolean; is_featured?: boolean; category?: string; brand?: string }
): Promise<ApiResponse<{ updated: number }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/products/bulk-update/`,
      { ids, ...data },
      { headers: getHeaders(accessToken, organizationId) }
    );

    return {
      success: true,
      message: `${pluriel(response.data.updated, "produit mis", "produits mis")} à jour`,
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Bulk update error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la mise à jour en masse"),
    };
  }
}

export async function bulkDeleteProducts(
  accessToken: string,
  organizationId: string,
  ids: string[]
): Promise<ApiResponse<{ deleted: number }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/products/bulk-delete/`,
      { ids },
      { headers: getHeaders(accessToken, organizationId) }
    );

    return {
      success: true,
      message: `${pluriel(response.data.deleted, "produit supprimé", "produits supprimés")}`,
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Bulk delete error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la suppression en masse"),
    };
  }
}

// =============================================================================
// CATEGORIES ACTIONS
// =============================================================================

export interface CategoryFilters {
  search?: string;
  is_active?: boolean;
  parent?: string | null;
  warehouse?: string;
  with_stock?: boolean;
  /** Exclut la catégorie {id} et tous ses descendants (édition d'un parent). */
  exclude_descendants_of?: string;
  page?: number;
  page_size?: number;
}

export async function getCategories(
  accessToken: string,
  organizationId: string,
  filters?: CategoryFilters
): Promise<ApiResponse<PaginatedResponse<Category>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.search) params.append("search", filters.search);
    if (filters?.is_active !== undefined) params.append("is_active", String(filters.is_active));
    if (filters?.parent !== undefined) {
      if (filters.parent === null) {
        params.append("parent__isnull", "true");
      } else {
        params.append("parent", filters.parent);
      }
    }
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.with_stock !== undefined) params.append("with_stock", String(filters.with_stock));
    if (filters?.exclude_descendants_of)
      params.append("exclude_descendants_of", filters.exclude_descendants_of);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(`${API_BASE_URL}/categories/?${params.toString()}`, {
      headers: getHeaders(accessToken, organizationId),
    });

    return {
      success: true,
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Get categories error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la récupération des catégories"),
    };
  }
}

export async function getCategoryTree(
  accessToken: string,
  organizationId: string
): Promise<ApiResponse<Category[]>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/categories/tree/`, {
      headers: getHeaders(accessToken, organizationId),
    });

    return {
      success: true,
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Get category tree error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la récupération de l'arborescence"),
    };
  }
}

export async function createCategory(
  accessToken: string,
  organizationId: string,
  data: { name: string; slug?: string; description?: string; parent?: string | null; is_active?: boolean }
): Promise<ApiResponse<Category>> {
  try {
    const slug = data.slug || data.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    const response = await axios.post(
      `${API_BASE_URL}/categories/`,
      { ...data, slug },
      { headers: getHeaders(accessToken, organizationId) }
    );

    revalidatePath("/dashboard/products");

    return {
      success: true,
      message: "Catégorie créée avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Create category error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la création de la catégorie"),
      errors: getErrorBody(error),
    };
  }
}

export async function updateCategory(
  accessToken: string,
  organizationId: string,
  categoryId: string,
  data: Partial<{ name: string; slug: string; description: string; parent: string | null; is_active: boolean }>
): Promise<ApiResponse<Category>> {
  try {
    const response = await axios.patch(`${API_BASE_URL}/categories/${categoryId}/`, data, {
      headers: getHeaders(accessToken, organizationId),
    });

    revalidatePath("/dashboard/products");

    return {
      success: true,
      message: "Catégorie mise à jour avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Update category error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la mise à jour de la catégorie"),
      errors: getErrorBody(error),
    };
  }
}

export async function deleteCategory(
  accessToken: string,
  organizationId: string,
  categoryId: string
): Promise<ApiResponse<void>> {
  try {
    await axios.delete(`${API_BASE_URL}/categories/${categoryId}/`, {
      headers: getHeaders(accessToken, organizationId),
    });

    revalidatePath("/dashboard/products");

    return {
      success: true,
      message: "Catégorie supprimée avec succès",
    };
  } catch (error: unknown) {
    console.error("[Products] Delete category error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la suppression de la catégorie"),
    };
  }
}

// =============================================================================
// BRANDS ACTIONS
// =============================================================================

export interface BrandFilters {
  search?: string;
  is_active?: boolean;
  page?: number;
  page_size?: number;
}

export async function getBrands(
  accessToken: string,
  organizationId: string,
  filters?: BrandFilters
): Promise<ApiResponse<PaginatedResponse<Brand>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.search) params.append("search", filters.search);
    if (filters?.is_active !== undefined) params.append("is_active", String(filters.is_active));
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(`${API_BASE_URL}/brands/?${params.toString()}`, {
      headers: getHeaders(accessToken, organizationId),
    });

    return {
      success: true,
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Get brands error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la récupération des marques"),
    };
  }
}

export async function createBrand(
  accessToken: string,
  organizationId: string,
  data: { name: string; slug?: string; is_active?: boolean }
): Promise<ApiResponse<Brand>> {
  try {
    const slug = data.slug || data.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    const response = await axios.post(
      `${API_BASE_URL}/brands/`,
      { ...data, slug },
      { headers: getHeaders(accessToken, organizationId) }
    );

    revalidatePath("/dashboard/products");
    revalidatePath("/dashboard/products/brands");

    return {
      success: true,
      message: "Marque créée avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Create brand error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la création de la marque"),
      errors: getErrorBody(error),
    };
  }
}

export async function updateBrand(
  accessToken: string,
  organizationId: string,
  brandId: string,
  data: Partial<{ name: string; slug: string; is_active: boolean }>
): Promise<ApiResponse<Brand>> {
  try {
    const response = await axios.patch(`${API_BASE_URL}/brands/${brandId}/`, data, {
      headers: getHeaders(accessToken, organizationId),
    });

    revalidatePath("/dashboard/products");
    revalidatePath("/dashboard/products/brands");

    return {
      success: true,
      message: "Marque mise à jour avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Update brand error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la mise à jour de la marque"),
      errors: getErrorBody(error),
    };
  }
}

export async function deleteBrand(
  accessToken: string,
  organizationId: string,
  brandId: string
): Promise<ApiResponse<void>> {
  try {
    await axios.delete(`${API_BASE_URL}/brands/${brandId}/`, {
      headers: getHeaders(accessToken, organizationId),
    });

    revalidatePath("/dashboard/products");
    revalidatePath("/dashboard/products/brands");

    return {
      success: true,
      message: "Marque supprimée avec succès",
    };
  } catch (error: unknown) {
    console.error("[Products] Delete brand error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la suppression de la marque"),
    };
  }
}

// =============================================================================
// UNITS ACTIONS
// =============================================================================

export interface UnitFilters {
  search?: string;
  page?: number;
  page_size?: number;
}

export async function getUnits(
  accessToken: string,
  organizationId: string,
  filters?: UnitFilters
): Promise<ApiResponse<PaginatedResponse<Unit>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(`${API_BASE_URL}/units/?${params.toString()}`, {
      headers: getHeaders(accessToken, organizationId),
    });

    return {
      success: true,
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Get units error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la récupération des unités"),
    };
  }
}

export async function createUnit(
  accessToken: string,
  organizationId: string,
  data: { name: string; symbol: string; base_unit?: string | null; conversion_factor?: number }
): Promise<ApiResponse<Unit>> {
  try {
    const response = await axios.post(`${API_BASE_URL}/units/`, data, {
      headers: getHeaders(accessToken, organizationId),
    });

    revalidatePath("/dashboard/products/units");

    return {
      success: true,
      message: "Unité créée avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Create unit error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la création de l'unité"),
      errors: getErrorBody(error),
    };
  }
}

export async function updateUnit(
  accessToken: string,
  organizationId: string,
  unitId: string,
  data: Partial<{ name: string; symbol: string; base_unit: string | null; conversion_factor: number }>
): Promise<ApiResponse<Unit>> {
  try {
    const response = await axios.patch(`${API_BASE_URL}/units/${unitId}/`, data, {
      headers: getHeaders(accessToken, organizationId),
    });

    revalidatePath("/dashboard/products/units");

    return {
      success: true,
      message: "Unité mise à jour avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Update unit error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la mise à jour de l'unité"),
      errors: getErrorBody(error),
    };
  }
}

export async function deleteUnit(
  accessToken: string,
  organizationId: string,
  unitId: string
): Promise<ApiResponse<void>> {
  try {
    await axios.delete(`${API_BASE_URL}/units/${unitId}/`, {
      headers: getHeaders(accessToken, organizationId),
    });

    revalidatePath("/dashboard/products/units");

    return {
      success: true,
      message: "Unité supprimée avec succès",
    };
  } catch (error: unknown) {
    console.error("[Products] Delete unit error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la suppression de l'unité"),
    };
  }
}

// =============================================================================
// IMPORT / EXPORT
// =============================================================================

export interface ImportResult {
  success: boolean;
  /** Chaîne ou objet (ex. détail quota) renvoyé par l’API */
  error?: string | Record<string, unknown>;
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{
    row: number;
    name: string;
    errors: string[];
  }>;
  /**
   * Produits créés sous un code DÉRIVÉ, leur SKU étant déjà porté par un autre
   * article. Ni une erreur ni un succès muet : le fichier du marchand dit
   * « COCA-33 » et la base dira « COCA-33-2 ». Le taire lui ferait chercher un
   * produit qu'il ne retrouverait ni à la recherche, ni à la douchette.
   *
   * Facultatif : un backend antérieur à cette règle ne renvoie pas la clé.
   */
  renamed?: Array<{
    row: number;
    name: string;
    requested_sku: string;
    assigned_sku: string;
  }>;
}

export interface DuplicateCheckResult {
  has_duplicate: boolean;
  duplicates: {
    sku: { id: string; name: string } | null;
    barcode: { id: string; name: string } | null;
  };
}

export async function downloadImportTemplate(
  accessToken: string,
  organizationId: string
): Promise<{ data: number[]; contentType: string } | null> {
  try {
    const response = await axios.get(`${API_BASE_URL}/products/import-template/`, {
      headers: getHeaders(accessToken, organizationId),
      responseType: 'arraybuffer',
    });

    // Vérifier le content-type de la réponse
    const contentType = response.headers['content-type'] || '';

    // Si c'est du JSON, c'est une erreur
    if (contentType.includes('application/json')) {
      const text = new TextDecoder().decode(response.data);
      const errorData = JSON.parse(text);
      console.error("[Products] Download template error:", errorData);
      throw new Error(
        formatApiErrorBody(errorData as Record<string, unknown>, "Erreur lors du téléchargement")
      );
    }

    // Convertir ArrayBuffer en tableau de nombres pour la sérialisation
    const uint8Array = new Uint8Array(response.data);
    return {
      data: Array.from(uint8Array),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    };
  } catch (error: unknown) {
    console.error("[Products] Download template error:", getErrorBody(error) || (error as Error)?.message);
    throw error;
  }
}

export async function importProducts(
  accessToken: string,
  organizationId: string,
  file: File,
  warehouses: string[]
): Promise<ApiResponse<ImportResult>> {
  try {
    const formData = new FormData();
    formData.append('file', file);
    // Les articles CRÉÉS par le fichier deviennent disponibles dans ces
    // entrepôts ; une ligne écartée (article déjà existant) n'y touche pas.
    // Au moins un, exigé par le serveur.
    for (const w of warehouses) formData.append('warehouses', w);

    const response = await axios.post(`${API_BASE_URL}/products/import/`, formData, {
      headers: {
        ...getHeaders(accessToken, organizationId),
        'Content-Type': 'multipart/form-data',
      },
    });

    const body = response.data as Record<string, unknown> | undefined;
    if (body && body.success === false) {
      return {
        success: false,
        message: formatApiErrorBody(body, "Erreur lors de l'importation"),
        data: body as unknown as ImportResult,
      };
    }

    return {
      success: true,
      message: "Importation terminée",
      data: response.data,
    };
  } catch (error: unknown) {
    const raw = (error as { response?: { data?: unknown } }).response?.data;
    const logLine =
      typeof raw === "string" && /^\s*</.test(raw)
        ? "[Products] Import: le backend a renvoyé une page HTML (erreur 500 typique). Voir docker compose logs vente_facile_backend_dev."
        : raw ?? (error as Error).message;
    console.error("[Products] Import error:", logLine);
    const data = (error as any)?.response?.data;
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de l'importation"),
      data: data as unknown as ImportResult | undefined,
    };
  }
}

/**
 * Télécharge le catalogue, sur le PÉRIMÈTRE FILTRÉ.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ DEUX ACTIONS, DEUX ENDPOINTS, ET AUCUN FILTRE.                          │
 * │                                                                          │
 * │ `exportProductsExcel` et `exportProductsPdf` appelaient deux routes      │
 * │ séparées qui n'acceptaient pas `export_format`, ne rendaient pas de CSV, │
 * │ et sortaient TOUT l'établissement quels que soient les filtres de la     │
 * │ page. Le catalogue portait en outre sa propre marque, dessinée à part.   │
 * │                                                                          │
 * │ Il passe par le tuyau commun : un endpoint, trois formats, et le fichier │
 * │ dit ce que l'écran montrait quand on l'a demandé.                         │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
export async function exportProducts(
  accessToken: string,
  organizationId: string,
  format: ExportFormat,
  filters: Omit<ProductFilters, "page" | "page_size"> = {}
): Promise<ExportFile> {
  return fetchExportFile("/products/export/", accessToken, organizationId, format, {
    search: filters.search,
    category: filters.category,
    brand: filters.brand,
    is_active:
      filters.is_active === undefined ? undefined : String(filters.is_active),
    ordering: filters.ordering,
  });
}

export async function checkProductDuplicate(
  accessToken: string,
  organizationId: string,
  sku?: string,
  barcode?: string,
  excludeId?: string
): Promise<ApiResponse<DuplicateCheckResult>> {
  try {
    const response = await axios.post(`${API_BASE_URL}/products/check-duplicate/`, {
      sku,
      barcode,
      exclude_id: excludeId,
    }, {
      headers: getHeaders(accessToken, organizationId),
    });

    return {
      success: true,
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Products] Check duplicate error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Erreur lors de la vérification des doublons"),
    };
  }
}

// =============================================================================
// DISPONIBILITÉ (l'assortiment de chaque entrepôt)
// =============================================================================

/** Un entrepôt sur la fiche d'un article, dans le périmètre de lecture du membre. */
export interface DisponibiliteEntrepot {
  id: string;
  name: string;
  is_active: boolean;
  disponible: boolean;
  depuis: string | null;
  /** Le membre peut rendre disponible ou retirer ICI (droit + entrepôt d'action actif). */
  gerable: boolean;
  /** Le stock de l'article dans cet entrepôt (chaîne décimale). */
  stock: string;
  /** Ce qui interdit le retrait, nommé : stock, réservé, transfert en route, inventaire. */
  bloquants: Array<{ code: string; message: string }>;
}

export interface DisponibiliteArticle {
  product: { id: string; name: string };
  peut_gerer: boolean;
  entrepots: DisponibiliteEntrepot[];
  /** Disponible dans des entrepôts que le membre ne lit pas. */
  autres: number;
  nulle_part: boolean;
}

export interface RefusDeRetrait {
  product: { id: string; name: string };
  warehouse: { id: string; name: string };
  code: string;
  message: string;
}

export interface EvenementDisponibilite {
  id: string;
  action: "ajout" | "retrait";
  action_label: string;
  origine: string;
  origine_label: string;
  warehouse: { id: string; name: string };
  user: string | null;
  reference: string;
  created_at: string;
}

function refusDuCorps(error: unknown) {
  const corps = getErrorBody(error);
  return {
    message: formatAxiosErrorMessage(error, "Le geste n'a pas pu être enregistré"),
    refus: (corps?.refus as RefusDeRetrait[] | undefined) ?? [],
  };
}

export async function getProductAvailability(
  accessToken: string,
  organizationId: string,
  productId: string
): Promise<ApiResponse<DisponibiliteArticle>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/products/${productId}/availability/`, {
      headers: getHeaders(accessToken, organizationId),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "La disponibilité n'a pas pu être lue"),
    };
  }
}

export async function getProductAvailabilityHistory(
  accessToken: string,
  organizationId: string,
  productId: string,
  page = 1
): Promise<ApiResponse<PaginatedResponse<EvenementDisponibilite>>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/products/${productId}/availability/history/?page=${page}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "L'historique n'a pas pu être lu"),
    };
  }
}

export async function makeProductAvailable(
  accessToken: string,
  organizationId: string,
  productId: string,
  warehouses: string[]
): Promise<ApiResponse<DisponibiliteArticle & { ajoutes: number; deja: number }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/products/${productId}/make-available/`,
      { warehouses },
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/products");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return { success: false, message: refusDuCorps(error).message };
  }
}

export async function withdrawProduct(
  accessToken: string,
  organizationId: string,
  productId: string,
  warehouses: string[]
): Promise<
  ApiResponse<DisponibiliteArticle & { retires: number; refus: RefusDeRetrait[] }> & {
    refus?: RefusDeRetrait[];
  }
> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/products/${productId}/withdraw/`,
      { warehouses },
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/products");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    const { message, refus } = refusDuCorps(error);
    return { success: false, message, refus };
  }
}

/** Rend disponibles ou retire plusieurs articles (au plus 200) dans plusieurs entrepôts. */
export async function bulkProductAvailability(
  accessToken: string,
  organizationId: string,
  corps: { products: string[]; warehouses: string[]; action: "ajout" | "retrait" }
): Promise<
  ApiResponse<{
    action: "ajout" | "retrait";
    ajoutes?: number;
    deja?: number;
    retires?: number;
    refus: RefusDeRetrait[];
  }>
> {
  try {
    const response = await axios.post(`${API_BASE_URL}/products/availability/bulk/`, corps, {
      headers: getHeaders(accessToken, organizationId),
    });
    revalidatePath("/dashboard/products");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return { success: false, message: refusDuCorps(error).message };
  }
}

/** Le compteur des articles disponibles nulle part (propriétaire seul). */
export async function getAvailabilitySummary(
  accessToken: string,
  organizationId: string
): Promise<ApiResponse<{ nulle_part: number; nulle_part_non_suivis: number }>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/products/availability/summary/`, {
      headers: getHeaders(accessToken, organizationId),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Le compteur n'a pas pu être lu"),
    };
  }
}

/** Les articles de `products` qui ne sont PAS disponibles dans `warehouse`. */
export async function checkAvailability(
  accessToken: string,
  organizationId: string,
  warehouse: string,
  products: string[]
): Promise<
  ApiResponse<{
    warehouse: { id: string; name: string };
    indisponibles: Array<{ id: string; name: string }>;
    peut_gerer_ici: boolean;
  }>
> {
  try {
    const params = new URLSearchParams({ warehouse, products: products.join(",") });
    const response = await axios.get(
      `${API_BASE_URL}/products/availability/check/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "La disponibilité n'a pas pu être vérifiée"),
    };
  }
}
