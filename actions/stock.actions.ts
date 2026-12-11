"use server";

import { revalidatePath } from "next/cache";
import {
  codeDuCorps,
  formatAxiosErrorMessage,
  getErrorBody,
  isAxiosLikeError,
} from "@/lib/api/drf-error";
import { lireToutesLesPages } from "@/lib/api/pages";
import { annuaireDepuisListe } from "@/lib/stock/entrepots";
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

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  branch?: string | null;
  branch_name?: string;
  address?: string;
  manager?: string | null;
  manager_name?: string;
  is_default: boolean;
  is_active: boolean;
  stock_value?: string;
  /**
   * Nombre d'articles en stock dans cet entrepôt, ANNOTÉ par la liste. Absent
   * sur un serveur antérieur : on le lit alors au détail d'un seul entrepôt,
   * jamais par un appel par entrepôt.
   */
  stocked_products?: number;
  locations?: StockLocation[];
  created_at?: string;
  updated_at?: string;
}

export interface StockLocation {
  id: string;
  name: string;
  code: string;
  warehouse: string;
  warehouse_name?: string;
  parent?: string | null;
  parent_name?: string;
  is_active: boolean;
}

export interface Stock {
  id: string;
  product: string;
  product_name: string;
  product_sku: string;
  /** Photo du produit, absente pour la plupart d'entre eux */
  product_image?: string | null;
  variant?: string | null;
  variant_name?: string;
  warehouse: string;
  warehouse_name: string;
  location?: string | null;
  location_name?: string;
  quantity: string;
  reserved_quantity: string;
  available_quantity: string;
  /** Part du stock hors emballage scellé (produits vendus en gros) */
  loose_quantity?: string;
  /** Quantité prête à afficher : « 1 paquet + 10 bouteilles » */
  stock_display?: string;
  /** Conditionnements scellés, `null` pour un produit vendu à l'unité */
  stock_packages?: number | null;
  stock_loose?: string | null;
  /** Contenants scellés encore en rayon (compteur stocké) */
  package_quantity?: string;
  /** Disponible dans les mêmes termes : « 2 paquets + 3 bouteilles » */
  available_display?: string;
  available_packages?: number | null;
  available_loose?: string | null;
  /**
   * Réservé, en unité de détail nommée. Une réservation ne porte pas sur des
   * contenants précis : le serveur ne la traduit donc jamais en paquets.
   */
  reserved_display?: string;
  /** Unités de détail par contenant, `null` pour un produit vendu à l'unité */
  packaging_factor?: number | null;
  package_unit_symbol?: string | null;
  unit_symbol?: string | null;
  avg_cost: string;
  stock_value?: string;
  last_counted_at?: string;
  last_movement_at?: string;
}

/** `perime`, `bientot`, `ok`, `sans_date` : les valeurs du serveur et du noyau. */
export type EtatLot = "perime" | "bientot" | "ok" | "sans_date";

export interface StockBatch {
  id: string;
  product: string;
  product_name: string;
  product_sku?: string;
  variant?: string | null;
  variant_name?: string | null;
  warehouse: string;
  warehouse_name: string;
  warehouse_is_active?: boolean;
  location?: string | null;
  location_name?: string | null;
  batch_number: string;
  quantity: string;
  /** Restant du lot en unité de détail nommée : « 240 bouteilles » */
  quantity_display?: string;
  cost_price: string;
  manufacturing_date?: string | null;
  /** Un JOUR « AAAA-MM-JJ », jamais à lire par `new Date(...)`. */
  expiry_date?: string | null;
  is_expired: boolean;
  days_until_expiry?: number | null;
  /** À la fenêtre de l'établissement (`expiry_warning_days`). */
  etat?: EtatLot;
  received_at: string;
  notes?: string;
}

/** La part sans date d'un article périssable dans un entrepôt. */
export interface PartSansDate {
  product: string;
  product_name: string;
  product_sku: string;
  variant: string | null;
  variant_name: string | null;
  warehouse: string;
  warehouse_name: string;
  warehouse_is_active: boolean;
  quantity: string;
  quantity_display: string;
  stock: string;
  stock_display: string;
}

export interface FiltresLots {
  etat?: EtatLot;
  warehouse?: string;
  product?: string;
  category?: string;
  search?: string;
  page?: number;
  page_size?: number;
}

export type MovementType =
  | "purchase" | "sale" | "return_in" | "return_out"
  | "transfer_in" | "transfer_out" | "adjustment_in" | "adjustment_out"
  | "damage" | "expired" | "initial" | "production_in" | "production_out"
  // Produit par le serveur lors de l'ouverture d'un conditionnement. Ne change
  // pas la quantité totale : il déplace du scellé vers le vrac.
  | "unpack";

export interface StockMovement {
  id: string;
  product: string;
  product_name: string;
  product_sku?: string;
  variant?: string | null;
  warehouse: string;
  warehouse_name: string;
  batch?: string | null;
  batch_number?: string;
  movement_type: MovementType;
  movement_type_display: string;
  quantity: string;
  /** Quantité dans les termes de la saisie : « 10 cartons + 5 bouteilles » */
  quantity_display?: string;
  /** Unités par conditionnement au moment du mouvement, null si vente à l'unité */
  packaging_factor?: number | null;
  unit_cost: string;
  quantity_before: string;
  quantity_after: string;
  /**
   * Niveau de stock avant et après, en unité de détail nommée.
   * Le mouvement n'enregistre que des totaux à ces deux bornes : le serveur
   * n'y invente donc aucun partage scellé/vrac.
   */
  quantity_before_display?: string;
  quantity_after_display?: string;
  /** Saisie d'origine, figée sur le mouvement */
  input_package_quantity?: string;
  input_loose_quantity?: string;
  unit_symbol?: string | null;
  package_unit_symbol?: string | null;
  reference_type?: string;
  reference_id?: string;
  notes?: string;
  created_by?: string;
  created_by_name?: string;
  created_at: string;
}

export type TransferStatus = "draft" | "pending" | "in_transit" | "completed" | "cancelled";

export interface StockTransferItem {
  id: string;
  product: string;
  product_name: string;
  product_sku: string;
  variant?: string | null;
  batch?: string | null;
  quantity_requested: string;
  quantity_shipped?: string;
  quantity_received?: string;
  /** Contenants entiers demandés (produits vendus en gros) */
  package_quantity?: string;
  /** Unités demandées hors contenant */
  loose_quantity?: string;
  packaging_factor?: number | null;
  /** Demande prête à afficher : « 4 cartons + 3 bouteilles » */
  requested_display?: string;
  notes?: string;
}

export interface StockTransfer {
  id: string;
  reference: string;
  source_warehouse: string;
  source_warehouse_name: string;
  destination_warehouse: string;
  destination_warehouse_name: string;
  status: TransferStatus;
  status_display: string;
  notes?: string;
  items?: StockTransferItem[];
  items_count?: number;
  requested_by?: string;
  requested_by_name?: string;
  approved_by?: string;
  approved_by_name?: string;
  requested_at: string;
  shipped_at?: string;
  received_at?: string;
  created_at?: string;
  updated_at?: string;
}

export type AdjustmentType = "count" | "damage" | "theft" | "expired" | "correction" | "other";
export type AdjustmentStatus = "draft" | "pending" | "approved" | "rejected";

export interface StockAdjustmentItem {
  id?: string;
  product: string;
  product_name?: string;
  product_sku?: string;
  variant?: string | null;
  batch?: string | null;
  /**
   * ┌──────────────────────────────────────────────────────────────────────┐
   * │ DES CHAÎNES, et le type disait `number`.                             │
   * │                                                                      │
   * │ Ce sont des `DecimalField(max_digits=15, decimal_places=3)` du        │
   * │ modèle, exposés par un `ModelSerializer` : DRF les sérialise en       │
   * │ CHAÎNE comme tout le reste. `pnpm check:api-decimals` ne les voyait   │
   * │ pas, parce qu'il ne lisait que les champs DÉCLARÉS - il lit désormais │
   * │ aussi les hérités, et c'est ce qui a nommé ces six lignes.            │
   * │                                                                      │
   * │ Le coût était mesuré sur la fiche d'ajustement :                      │
   * │ `item.quantity_difference || 0` paraissait défensif, mais `"0.000"`   │
   * │ est TRUTHY - le garde-fou ne gardait rien, l'écart s'affichait         │
   * │ « -0.500 » au point anglais, et `diff` restait une chaîne dans         │
   * │ `diff * item.unit_cost`.                                              │
   * │                                                                      │
   * │ ⚠ Ce type ne sert qu'à la LECTURE : la page de création porte son     │
   * │ propre type local, où ces champs sont bien des nombres.               │
   * └──────────────────────────────────────────────────────────────────────┘
   */
  quantity_counted: string;
  quantity_expected: string;
  quantity_difference?: string;
  /** Contenants scellés comptés (produits vendus en gros) */
  counted_package_quantity?: string | null;
  /** Unités comptées hors contenant */
  counted_loose_quantity?: string | null;
  packaging_factor?: number | null;
  /** Comptage prêt à afficher : « 3 cartons + 2 bouteilles » */
  counted_display?: string;
  expected_display?: string;
  /** Écart ventilé par canal : « -2 casiers, +5 bouteilles » */
  difference_display?: string;
  /** Part vrac du stock théorique, relevée à la création de l'ajustement */
  expected_loose_quantity?: string | null;
  unit_name?: string | null;
  package_unit_name?: string | null;
  unit_cost: string;
  notes?: string;
}

export interface StockAdjustment {
  id: string;
  reference: string;
  warehouse: string;
  warehouse_name: string;
  adjustment_type: AdjustmentType;
  adjustment_type_display: string;
  status: AdjustmentStatus;
  status_display: string;
  reason?: string;
  items?: StockAdjustmentItem[];
  items_count?: number;
  total_difference?: string;
  created_by?: string;
  created_by_name?: string;
  approved_by?: string;
  approved_by_name?: string;
  approved_at?: string;
  created_at: string;
  updated_at?: string;
}

export interface WarehouseStockSummary {
  total_products: number;
  total_quantity: number;
  total_value: number;
  low_stock_count: number;
  out_of_stock_count: number;
}

// Create/Update types
export interface CreateWarehouseData {
  name: string;
  code: string;
  branch?: string | null;
  address?: string;
  manager?: string | null;
  is_default?: boolean;
  is_active?: boolean;
  /**
   * L'assortiment du nouvel entrepôt : vide (le défaut), ou la copie de celui
   * d'un autre entrepôt, appliquée dans la même écriture que la création.
   */
  assortiment_initial?: { mode: "vide" } | { mode: "copie"; depuis: string };
}

export interface CreateStockLocationData {
  name: string;
  code: string;
  warehouse: string;
  parent?: string | null;
  is_active?: boolean;
}

export interface CreateStockMovementData {
  product: string;
  variant?: string | null;
  warehouse: string;
  batch?: string | null;
  movement_type: MovementType;
  /**
   * Quantité en unité de base. Optionnelle si la saisie est faite en
   * conditionnements (`package_quantity` / `loose_quantity`) : le serveur fait
   * alors la conversion, seule source de vérité.
   */
  quantity?: number;
  /** Nombre de conditionnements entiers saisis */
  package_quantity?: number;
  /** Nombre d'unités saisies hors conditionnement */
  loose_quantity?: number;
  /** Prix d'achat d'une unité de détail */
  unit_cost?: number;
  /**
   * Prix d'achat d'un conditionnement entier. Peut coexister avec `unit_cost` :
   * le serveur en tire un coût unitaire pondéré par les quantités saisies.
   */
  package_unit_cost?: number;
  /**
   * Reporte les prix saisis sur la fiche produit. Sans ce drapeau, les prix ne
   * valorisent que ce mouvement.
   */
  update_product_prices?: boolean;
  /** Nouveau prix de vente au détail, envoyé seulement si le report est demandé */
  selling_price?: number;
  /** Nouveau prix de vente du conditionnement, même condition */
  wholesale_price?: number;
  notes?: string;
  location?: string;
  expiry_date?: string;
}

export interface CreateStockTransferData {
  source_warehouse: string;
  destination_warehouse: string;
  notes?: string;
  items: {
    product: string;
    variant?: string | null;
    batch?: string | null;
    /**
     * Quantité en unité de détail. Optionnelle quand la demande est saisie en
     * contenants : le serveur fait la conversion, seule source de vérité.
     */
    quantity_requested?: number;
    /** Contenants entiers demandés */
    package_quantity?: number;
    /** Unités demandées hors contenant */
    loose_quantity?: number;
    notes?: string;
  }[];
}

export interface CreateStockAdjustmentData {
  warehouse: string;
  adjustment_type: AdjustmentType;
  reason?: string;
  items: {
    product: string;
    variant?: string | null;
    batch?: string | null;
    /**
     * Quantité comptée en unité de détail. Optionnelle quand le comptage est
     * saisi en contenants : le serveur recompose le total.
     */
    quantity_counted?: number;
    /** Contenants scellés comptés */
    counted_package_quantity?: number;
    /** Unités comptées hors contenant */
    counted_loose_quantity?: number;
    quantity_expected: number;
    unit_cost?: number;
    /** Coût d'un contenant entier ; converti en coût unitaire par le serveur */
    package_unit_cost?: number;
    notes?: string;
  }[];
}

// Filter types
export interface WarehouseFilters {
  is_active?: boolean;
  is_default?: boolean;
  branch?: string;
  search?: string;
  /**
   * Une seule page, de cette taille (les recherches d'un sélecteur). Absent :
   * TOUTES les pages - voir `getWarehouses`.
   */
  page_size?: number;
  /**
   * Tous les entrepôts LISIBLES, et pas seulement le défaut. Une liste de
   * CHOIX (le filtre « Entrepôt ») en a besoin : sous la case « Consulter tous
   * les entrepôts », le défaut du serveur ne rend que les entrepôts du membre.
   */
  all_warehouses?: boolean;
}

export interface StockFilters {
  warehouse?: string;
  product?: string;
  search?: string;
  ordering?: string;
  /** Catégorie du produit ; le backend y inclut les sous-catégories */
  category?: string;
  brand?: string;
  /** État de réassort, évalué côté serveur sur le point de réapprovisionnement */
  status?: StockStatusFilter;
}

/**
 * Les états de réassort acceptés par `StockFilter.filter_status`.
 *
 * ⚠ `low` et `available` sont des ALERTES et se RECOUVRENT avec `out` :
 * `low` compte les rayons vides, `available` les rayons bas. `out`, `low_only`
 * et `healthy` PARTITIONNENT le stock, et ce sont ceux qu'un écran doit
 * employer dès qu'il pose deux nombres côte à côte.
 */
export type StockStatusFilter =
  | "out"
  | "low"
  | "available"
  | "reserved"
  | "low_only"
  | "healthy";

export interface StockMovementFilters {
  warehouse?: string;
  product?: string;
  movement_type?: MovementType;
  search?: string;
  page?: number;
  page_size?: number;
  /** Catégorie du produit ; le backend y inclut les sous-catégories */
  category?: string;
  /** Bornes INCLUSIVES, au format AAAA-MM-JJ */
  date_from?: string;
  date_to?: string;
  /** Raccourci « AAAA-MM » pour un mois entier */
  month?: string;
  /** Sens du mouvement, pour ne garder que les entrées ou que les sorties */
  direction?: "in" | "out";
}

export interface StockTransferFilters {
  status?: TransferStatus;
  source_warehouse?: string;
  destination_warehouse?: string;
  search?: string;
  page?: number;
  page_size?: number;
}

export interface StockAdjustmentFilters {
  status?: AdjustmentStatus;
  adjustment_type?: AdjustmentType;
  warehouse?: string;
  search?: string;
  page?: number;
  page_size?: number;
}

// Response types
interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: Record<string, string[]>;
  /** Le code nommé d'un refus (`consultation_seule`, `entrepot_principal`…). */
  code?: string;
  /** Le statut HTTP d'un refus : un 404 ne se dit pas comme une panne. */
  status?: number;
}

interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

function getHeaders(accessToken: string, organizationId: string) {
  return {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    "X-Organization-ID": organizationId,
  };
}

// =============================================================================
// WAREHOUSE ACTIONS
// =============================================================================

/** La plus grande page que le serveur accepte (`max_page_size`). */
const TAILLE_PAGE_ENTREPOTS = 200;
/** Garde de boucle : au-delà, un abonnement n'autorise de toute façon pas autant d'entrepôts. */
const PAGES_ENTREPOTS_MAX = 20;

/** Le statut HTTP d'un refus, quand il y en a un (un 404 ne se dit pas comme un 500). */
function statutDe(error: unknown): number | undefined {
  return isAxiosLikeError(error) ? error.response.status : undefined;
}

/**
 * Ce qu'un refus porte : la phrase, le corps (erreurs de champ), le code nommé
 * et le statut. Un écran qui ne reçoit que la phrase ne peut ni relire ses
 * droits (`consultation_seule`), ni distinguer « introuvable » d'une panne.
 */
function refus(error: unknown, repli: string) {
  const corps = getErrorBody(error);
  return {
    success: false as const,
    message: formatAxiosErrorMessage(error, repli),
    errors: corps as Record<string, string[]> | undefined,
    code: codeDuCorps(corps),
    status: statutDe(error),
  };
}

/**
 * Les entrepôts du périmètre de LECTURE, toutes pages lues.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LA LISTE S'ARRÊTAIT À VINGT, ET LE PAGE_SIZE PARTAIT DANS LE VIDE.      │
 * │                                                                          │
 * │ Seule la PREMIÈRE page était gardée (20 entrepôts, la pagination par     │
 * │ défaut), et le `page_size` que posait le sélecteur n'était jamais        │
 * │ transmis - un `as never` le masquait au compilateur. Au-delà de vingt,   │
 * │ un entrepôt existant n'apparaissait ni dans la page Stock, ni dans la    │
 * │ boîte d'affectation d'un membre, ni dans une commande : on le croyait    │
 * │ perdu. C'est l'une des causes de « l'entrepôt ne s'affiche pas ».        │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ Le serveur borne cette liste au périmètre de lecture du demandeur :
 * l'entrepôt d'un autre n'y figure que si le propriétaire lui a ouvert la
 * consultation de tous. Les inactifs y sont, avec leur `is_active`.
 */
export async function getWarehouses(
  accessToken: string,
  organizationId: string,
  filters?: WarehouseFilters
): Promise<ApiResponse<Warehouse[]>> {
  try {
    const params = new URLSearchParams();
    if (filters?.is_active !== undefined) params.append("is_active", String(filters.is_active));
    if (filters?.is_default !== undefined) params.append("is_default", String(filters.is_default));
    if (filters?.branch) params.append("branch", filters.branch);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.all_warehouses) params.append("all_warehouses", "1");

    const unePage = filters?.page_size !== undefined;
    params.set("page_size", String(unePage ? filters!.page_size : TAILLE_PAGE_ENTREPOTS));

    const entrepots = await lireToutesLesPages<Warehouse>(
      async (page) => {
        params.set("page", String(page));
        const response = await axios.get(
          `${API_BASE_URL}/warehouses/?${params.toString()}`,
          { headers: getHeaders(accessToken, organizationId) }
        );
        return response.data;
      },
      { pagesMax: PAGES_ENTREPOTS_MAX, unePage },
    );

    return { success: true, data: entrepots };
  } catch (error: unknown) {
    console.error("[stock] Get warehouses error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des entrepôts" };
  }
}

/** Une entrée de l'annuaire : un nom, rien d'autre. */
export interface WarehouseDirectoryEntry {
  id: string;
  name: string;
  is_active: boolean;
}

/**
 * L'ANNUAIRE des entrepôts de l'établissement : la destination d'un transfert.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ ON EXPÉDIE PARTOUT, ON NE LIT PAS PARTOUT.                              │
 * │                                                                          │
 * │ Un transfert part de SES entrepôts vers n'importe quel entrepôt actif.   │
 * │ La liste de lecture ne montre que les siens : le magasinier ne pouvait   │
 * │ donc expédier qu'à lui-même. L'annuaire rend tous les entrepôts, mais    │
 * │ leurs NOMS seuls - ni adresse, ni stock, ni valeur.                      │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ REPLI SUR UN SERVEUR ANTÉRIEUR : `/warehouses/directory/` y répond 404. On
 * se rabat alors sur la liste de lecture (ses entrepôts seulement), et
 * `degrade` le dit : l'écran peut l'annoncer plutôt que de faire croire que
 * l'établissement n'a pas d'autre entrepôt.
 */
export async function getWarehouseDirectory(
  accessToken: string,
  organizationId: string,
): Promise<ApiResponse<{ entrepots: WarehouseDirectoryEntry[]; degrade: boolean }>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/warehouses/directory/`, {
      headers: getHeaders(accessToken, organizationId),
    });
    const liste: WarehouseDirectoryEntry[] = Array.isArray(response.data)
      ? response.data
      : response.data?.results ?? [];
    return { success: true, data: { entrepots: liste, degrade: false } };
  } catch (error: unknown) {
    if (statutDe(error) !== 404) {
      console.error("[stock] Get warehouse directory error:", getErrorBody(error) || (error as Error)?.message);
      return { success: false, message: "Erreur lors de la récupération des entrepôts" };
    }
    const lecture = await getWarehouses(accessToken, organizationId);
    if (!lecture.success || !lecture.data) {
      return { success: false, message: lecture.message };
    }
    return {
      success: true,
      data: { entrepots: annuaireDepuisListe(lecture.data), degrade: true },
    };
  }
}

/**
 * Le détail d'un entrepôt. `status` vaut 404 quand il n'existe pas OU qu'il est
 * hors du périmètre de lecture : le serveur ne distingue pas les deux, et c'est
 * voulu (dire « il existe, mais pas pour vous » révélerait son existence).
 */
export async function getWarehouse(
  accessToken: string,
  organizationId: string,
  warehouseId: string
): Promise<ApiResponse<Warehouse>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/warehouses/${warehouseId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Get warehouse error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de la récupération de l'entrepôt");
  }
}

/**
 * Créer un entrepôt : le PROPRIÉTAIRE seul.
 *
 * ⚠ LA RÉPONSE DOIT PORTER SON `id`. Le serializer d'écriture n'en rendait pas :
 * la page ajoutait l'entrepôt sans identifiant, et sa carte menait à
 * « introuvable ». Un serveur antérieur le rend encore sans : l'appelant relit
 * alors la liste au lieu d'y insérer un objet incomplet.
 */
export async function createWarehouse(
  accessToken: string,
  organizationId: string,
  data: CreateWarehouseData
): Promise<ApiResponse<Warehouse>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/warehouses/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    revalidatePath("/dashboard/stock");

    return { success: true, message: "Entrepôt créé avec succès", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Create warehouse error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de la création de l'entrepôt");
  }
}

/**
 * Modifier un entrepôt. Un gérant ne touche qu'au nom et à l'adresse de SES
 * entrepôts : l'appelant n'envoie que ce qui a changé (`champsModifies`), sans
 * quoi un PATCH qui renverrait `is_default` tel quel se ferait refuser.
 */
export async function updateWarehouse(
  accessToken: string,
  organizationId: string,
  warehouseId: string,
  data: Partial<CreateWarehouseData>
): Promise<ApiResponse<Warehouse>> {
  try {
    const response = await axios.patch(
      `${API_BASE_URL}/warehouses/${warehouseId}/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    revalidatePath("/dashboard/stock");
    revalidatePath(`/dashboard/stock/warehouses/${warehouseId}`);

    return { success: true, message: "Entrepôt mis à jour avec succès", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Update warehouse error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de la mise à jour de l'entrepôt");
  }
}

/**
 * Copier l'assortiment d'un autre entrepôt dans celui-ci. AJOUTE seulement :
 * copier ne retire jamais rien de l'entrepôt qu'on complète.
 */
export async function copyWarehouseAssortment(
  accessToken: string,
  organizationId: string,
  warehouseId: string,
  depuis: string
): Promise<ApiResponse<{ ajoutes: number }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/warehouses/${warehouseId}/assortment/copy/`,
      { depuis },
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath(`/dashboard/stock/warehouses/${warehouseId}`);
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return refus(error, "L'assortiment n'a pas pu être copié");
  }
}

/**
 * Supprimer un entrepôt : le propriétaire seul, et le serveur NOMME ce qui
 * bloque (principal, stock restant, session ouverte, transfert en route,
 * inventaire en cours, seul entrepôt actif d'un membre).
 */
export async function deleteWarehouse(
  accessToken: string,
  organizationId: string,
  warehouseId: string
): Promise<ApiResponse<void>> {
  try {
    await axios.delete(
      `${API_BASE_URL}/warehouses/${warehouseId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    revalidatePath("/dashboard/stock");

    return { success: true, message: "Entrepôt supprimé avec succès" };
  } catch (error: unknown) {
    console.error("[stock] Delete warehouse error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de la suppression de l'entrepôt");
  }
}

export async function getWarehouseStockSummary(
  accessToken: string,
  organizationId: string,
  warehouseId: string
): Promise<ApiResponse<WarehouseStockSummary>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/warehouses/${warehouseId}/stock-summary/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Get stock summary error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du résumé de stock" };
  }
}

// =============================================================================
// STOCK LOCATION ACTIONS
// =============================================================================

export async function getStockLocations(
  accessToken: string,
  organizationId: string,
  warehouseId?: string
): Promise<ApiResponse<StockLocation[]>> {
  try {
    const params = new URLSearchParams();
    if (warehouseId) params.append("warehouse", warehouseId);

    const response = await axios.get(
      `${API_BASE_URL}/stock-locations/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return { success: true, data };
  } catch (error: unknown) {
    console.error("[stock] Get stock locations error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des emplacements" };
  }
}

export async function getLocationsByWarehouse(
  accessToken: string,
  organizationId: string,
  warehouseId: string
): Promise<ApiResponse<StockLocation[]>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/stock-locations/by-warehouse/${warehouseId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Get locations by warehouse error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des emplacements" };
  }
}

export async function createStockLocation(
  accessToken: string,
  organizationId: string,
  data: CreateStockLocationData
): Promise<ApiResponse<StockLocation>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-locations/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, message: "Emplacement créé avec succès", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Create stock location error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de la création de l'emplacement");
  }
}

// =============================================================================
// STOCK ACTIONS
// =============================================================================

export async function getStocks(
  accessToken: string,
  organizationId: string,
  filters?: StockFilters
): Promise<ApiResponse<Stock[]>> {
  try {
    const params = new URLSearchParams();
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.product) params.append("product", filters.product);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.ordering) params.append("ordering", filters.ordering);
    if (filters?.category) params.append("category", filters.category);
    if (filters?.brand) params.append("brand", filters.brand);
    if (filters?.status) params.append("status", filters.status);

    const response = await axios.get(
      `${API_BASE_URL}/stocks/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return { success: true, data };
  } catch (error: unknown) {
    console.error("[stock] Get stocks error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du stock" };
  }
}

/**
 * Ouvre un ou plusieurs conditionnements d'un produit dans un entrepôt donné.
 *
 * Le POS ne connaît que le produit ; l'endpoint travaille sur une ligne de
 * stock. On la résout d'abord, puis on ouvre. Deux allers-retours pour un geste
 * délibéré et rare, plutôt qu'une variante d'endpoint de plus.
 *
 * Le déconditionnement est un transfert entre les deux compteurs : la quantité
 * totale ne change pas, seul le partage scellé / vrac bouge.
 */
export async function unpackStock(
  accessToken: string,
  organizationId: string,
  productId: string,
  warehouseId: string,
  packages = 1
): Promise<ApiResponse<{ packages_opened: number; stock_display: string }>> {
  try {
    const headers = getHeaders(accessToken, organizationId);
    const params = new URLSearchParams({ product: productId, warehouse: warehouseId });
    const lookup = await axios.get(`${API_BASE_URL}/stocks/?${params.toString()}`, { headers });
    const rows = Array.isArray(lookup.data) ? lookup.data : lookup.data?.results || [];
    if (rows.length === 0) {
      return { success: false, message: "Aucun stock pour ce produit dans cet entrepôt" };
    }

    const response = await axios.post(
      `${API_BASE_URL}/stocks/${rows[0].id}/unpack/`,
      { packages },
      { headers }
    );

    revalidatePath("/dashboard/stock");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Unpack error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Impossible d'ouvrir le conditionnement"),
    };
  }
}

export async function getStockByProduct(
  accessToken: string,
  organizationId: string,
  productId: string
): Promise<ApiResponse<Stock[]>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/stocks/by-product/${productId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return { success: true, data };
  } catch (error: unknown) {
    console.error("[stock] Get stock by product error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du stock" };
  }
}

export async function getStockByWarehouse(
  accessToken: string,
  organizationId: string,
  warehouseId: string
): Promise<ApiResponse<Stock[]>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/stocks/by-warehouse/${warehouseId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return { success: true, data };
  } catch (error: unknown) {
    console.error("[stock] Get stock by warehouse error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du stock" };
  }
}

export async function getLowStock(
  accessToken: string,
  organizationId: string
): Promise<ApiResponse<Stock[]>> {
  try {
    // ┌────────────────────────────────────────────────────────────────────┐
    // │ `low_only`, ET NON L'ACTION `low-stock/`.                          │
    // │                                                                    │
    // │ `low-stock/` est une ALERTE : son critère est                      │
    // │ `quantity <= reorder_point`, qui compte AUSSI les rayons vides.    │
    // │ Le concentrateur posait donc « Stock bas 2 » à côté de « En        │
    // │ rupture 2 » pour DEUX rayons, et le lecteur y voit quatre choses à │
    // │ traiter. Deux nombres côte à côte dans un même cadran ne doivent   │
    // │ pas compter les mêmes lignes.                                      │
    // │                                                                    │
    // │ `low_only` exclut les ruptures et les seuils à zéro. Il partitionne│
    // │ avec `out` et `healthy`, et c'est la même règle que celle du       │
    // │ terminal (`data/etats-stock.ts`).                                  │
    // └────────────────────────────────────────────────────────────────────┘
    const response = await axios.get(
      `${API_BASE_URL}/stocks/?status=low_only`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return { success: true, data };
  } catch (error: unknown) {
    console.error("[stock] Get low stock error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du stock bas" };
  }
}

// =============================================================================
// STOCK BATCH ACTIONS
// =============================================================================

function parametresDesLots(filtres: FiltresLots = {}) {
  const params = new URLSearchParams();
  if (filtres.etat) params.append("etat", filtres.etat);
  if (filtres.warehouse) params.append("warehouse", filtres.warehouse);
  if (filtres.product) params.append("product", filtres.product);
  if (filtres.category) params.append("category", filtres.category);
  if (filtres.search) params.append("search", filtres.search);
  if (filtres.page) params.append("page", String(filtres.page));
  if (filtres.page_size) params.append("page_size", String(filtres.page_size));
  return params;
}

/** Les lots qui portent une quantité, filtrés par état (page « Péremptions »). */
export async function getLots(
  accessToken: string,
  organizationId: string,
  filtres: FiltresLots = {}
): Promise<ApiResponse<PaginatedResponse<StockBatch>>> {
  try {
    const params = parametresDesLots(filtres);
    params.append("porteurs", "true");
    const response = await axios.get(`${API_BASE_URL}/stock-batches/?${params.toString()}`, {
      headers: getHeaders(accessToken, organizationId),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return refus(error, "Impossible de lire les lots.");
  }
}

/** Un lot, pour ouvrir la page sur lui depuis une alerte (`?lot=`). */
export async function getLot(
  accessToken: string,
  organizationId: string,
  id: string
): Promise<ApiResponse<StockBatch>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/stock-batches/${id}/`, {
      headers: getHeaders(accessToken, organizationId),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return refus(error, "Ce lot est introuvable.");
  }
}

/** La part sans date de chaque article périssable. */
export async function getPartsSansDate(
  accessToken: string,
  organizationId: string,
  filtres: FiltresLots = {}
): Promise<ApiResponse<PaginatedResponse<PartSansDate>>> {
  try {
    const params = parametresDesLots({ ...filtres, etat: undefined });
    const response = await axios.get(`${API_BASE_URL}/stock-batches/sans-date/?${params.toString()}`, {
      headers: getHeaders(accessToken, organizationId),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return refus(error, "Impossible de lire la marchandise sans date.");
  }
}

export interface LigneDatation {
  expiry_date: string;
  quantity: string;
  batch_number?: string;
}

/** « Renseigner les dates » : range une marchandise sans date en lots datés. */
export async function daterMarchandise(
  accessToken: string,
  organizationId: string,
  corps: { product: string; variant?: string | null; warehouse: string; lignes: LigneDatation[] }
): Promise<ApiResponse<StockBatch[]>> {
  try {
    const response = await axios.post(`${API_BASE_URL}/stock-batches/dater/`, corps, {
      headers: getHeaders(accessToken, organizationId),
    });
    revalidatePath("/dashboard/stock/peremptions");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return refus(error, "Les dates n'ont pas pu être enregistrées.");
  }
}

/** Corrige la date ou le numéro d'un lot. `expiry_date: null` retire la date. */
export async function corrigerLot(
  accessToken: string,
  organizationId: string,
  id: string,
  corps: { expiry_date?: string | null; batch_number?: string; motif?: string }
): Promise<ApiResponse<StockBatch>> {
  try {
    const response = await axios.patch(`${API_BASE_URL}/stock-batches/${id}/corriger/`, corps, {
      headers: getHeaders(accessToken, organizationId),
    });
    revalidatePath("/dashboard/stock/peremptions");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return refus(error, "La correction n'a pas pu être enregistrée.");
  }
}

/** Retire un lot du rayon (mouvement `expired` sur CE lot, pris exactement). */
export async function retirerLot(
  accessToken: string,
  organizationId: string,
  lot: Pick<StockBatch, "id" | "product" | "variant" | "warehouse">,
  quantite: string,
  notes?: string
): Promise<ApiResponse<StockMovement>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-movements/`,
      {
        product: lot.product,
        ...(lot.variant ? { variant: lot.variant } : {}),
        warehouse: lot.warehouse,
        batch: lot.id,
        movement_type: "expired",
        quantity: quantite,
        ...(notes ? { notes } : {}),
      },
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/stock/peremptions");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return refus(error, "Le lot n'a pas pu être retiré.");
  }
}

/** Le document des lots de l'onglet affiché (`etat=sans_date` : par article). */
export async function exportLots(
  accessToken: string,
  organizationId: string,
  format: ExportFormat,
  filtres: FiltresLots = {}
): Promise<ExportFile> {
  return fetchExportFile("/stock-batches/export/", accessToken, organizationId, format, {
    etat: filtres.etat,
    warehouse: filtres.warehouse,
    product: filtres.product,
    category: filtres.category,
    search: filtres.search,
    porteurs: "true",
  });
}

export async function getStockBatches(
  accessToken: string,
  organizationId: string,
  filters?: { warehouse?: string; product?: string }
): Promise<ApiResponse<StockBatch[]>> {
  try {
    const params = new URLSearchParams();
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.product) params.append("product", filters.product);

    const response = await axios.get(
      `${API_BASE_URL}/stock-batches/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return { success: true, data };
  } catch (error: unknown) {
    console.error("[stock] Get stock batches error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des lots" };
  }
}

// =============================================================================
// STOCK MOVEMENT ACTIONS
// =============================================================================

export async function getStockMovements(
  accessToken: string,
  organizationId: string,
  filters?: StockMovementFilters
): Promise<ApiResponse<PaginatedResponse<StockMovement>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.product) params.append("product", filters.product);
    if (filters?.movement_type) params.append("movement_type", filters.movement_type);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));
    if (filters?.category) params.append("category", filters.category);
    if (filters?.date_from) params.append("date_from", filters.date_from);
    if (filters?.date_to) params.append("date_to", filters.date_to);
    if (filters?.month) params.append("month", filters.month);
    if (filters?.direction) params.append("direction", filters.direction);

    const response = await axios.get(
      `${API_BASE_URL}/stock-movements/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Get stock movements error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des mouvements" };
  }
}

export async function createStockMovement(
  accessToken: string,
  organizationId: string,
  data: CreateStockMovementData
): Promise<ApiResponse<StockMovement>> {
  try {
    // Nettoyer les champs optionnels vides
    const cleanedData = { ...data };
    if (!cleanedData.location || cleanedData.location === "") {
      delete cleanedData.location;
    }
    if (!cleanedData.expiry_date || cleanedData.expiry_date === "") {
      delete cleanedData.expiry_date;
    }

    const response = await axios.post(
      `${API_BASE_URL}/stock-movements/`,
      cleanedData,
      { headers: getHeaders(accessToken, organizationId) }
    );

    revalidatePath("/dashboard/stock");

    return { success: true, message: "Mouvement créé avec succès", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Create stock movement error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de la création du mouvement");
  }
}

// =============================================================================
// STOCK TRANSFER ACTIONS
// =============================================================================

export async function getStockTransfers(
  accessToken: string,
  organizationId: string,
  filters?: StockTransferFilters
): Promise<ApiResponse<PaginatedResponse<StockTransfer>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.source_warehouse) params.append("source_warehouse", filters.source_warehouse);
    if (filters?.destination_warehouse) params.append("destination_warehouse", filters.destination_warehouse);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(
      `${API_BASE_URL}/stock-transfers/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Get stock transfers error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des transferts" };
  }
}

export async function getStockTransfer(
  accessToken: string,
  organizationId: string,
  transferId: string
): Promise<ApiResponse<StockTransfer>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/stock-transfers/${transferId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Get stock transfer error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du transfert" };
  }
}

export async function createStockTransfer(
  accessToken: string,
  organizationId: string,
  data: CreateStockTransferData
): Promise<ApiResponse<StockTransfer>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-transfers/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    revalidatePath("/dashboard/stock");

    return { success: true, message: "Transfert créé avec succès", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Create stock transfer error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de la création du transfert");
  }
}

export async function approveStockTransfer(
  accessToken: string,
  organizationId: string,
  transferId: string
): Promise<ApiResponse<{ status: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-transfers/${transferId}/approve/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, message: "Transfert approuvé", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Approve transfer error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de l'approbation du transfert");
  }
}

export async function shipStockTransfer(
  accessToken: string,
  organizationId: string,
  transferId: string
): Promise<ApiResponse<{ status: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-transfers/${transferId}/ship/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, message: "Transfert expédié", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Ship transfer error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de l'expédition du transfert");
  }
}

export async function receiveStockTransfer(
  accessToken: string,
  organizationId: string,
  transferId: string,
  /**
   * Quantités réellement déchargées. Pour un produit vendu en gros, le
   * magasinier compte en contenants : `package_quantity` / `loose_quantity`
   * priment alors sur `quantity_received`, que le serveur recompose.
   */
  items?: {
    id: string;
    quantity_received?: number;
    package_quantity?: number;
    loose_quantity?: number;
  }[]
): Promise<ApiResponse<{ status: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-transfers/${transferId}/receive/`,
      { items },
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, message: "Transfert reçu", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Receive transfer error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de la réception du transfert");
  }
}

export async function cancelStockTransfer(
  accessToken: string,
  organizationId: string,
  transferId: string
): Promise<ApiResponse<{ status: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-transfers/${transferId}/cancel/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, message: "Transfert annulé", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Cancel transfer error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de l'annulation du transfert");
  }
}

// =============================================================================
// STOCK ADJUSTMENT ACTIONS
// =============================================================================

export async function getStockAdjustments(
  accessToken: string,
  organizationId: string,
  filters?: StockAdjustmentFilters
): Promise<ApiResponse<PaginatedResponse<StockAdjustment>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.adjustment_type) params.append("adjustment_type", filters.adjustment_type);
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(
      `${API_BASE_URL}/stock-adjustments/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Get stock adjustments error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des ajustements" };
  }
}

export async function getStockAdjustment(
  accessToken: string,
  organizationId: string,
  adjustmentId: string
): Promise<ApiResponse<StockAdjustment>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/stock-adjustments/${adjustmentId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Get stock adjustment error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération de l'ajustement" };
  }
}

export async function createStockAdjustment(
  accessToken: string,
  organizationId: string,
  data: CreateStockAdjustmentData
): Promise<ApiResponse<StockAdjustment>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-adjustments/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    revalidatePath("/dashboard/stock");
    revalidatePath("/dashboard/inventory");

    return { success: true, message: "Ajustement créé avec succès", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Create stock adjustment error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de la création de l'ajustement");
  }
}

export async function approveStockAdjustment(
  accessToken: string,
  organizationId: string,
  adjustmentId: string
): Promise<ApiResponse<{ status: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-adjustments/${adjustmentId}/approve/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, message: "Ajustement approuvé et appliqué", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Approve adjustment error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors de l'approbation de l'ajustement");
  }
}

export async function rejectStockAdjustment(
  accessToken: string,
  organizationId: string,
  adjustmentId: string
): Promise<ApiResponse<{ status: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-adjustments/${adjustmentId}/reject/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, message: "Ajustement rejeté", data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Reject adjustment error:", getErrorBody(error) || (error as Error)?.message);
    return refus(error, "Erreur lors du rejet de l'ajustement");
  }
}


// =============================================================================
// EXPORTS DE RAPPORTS
// =============================================================================

/**
 * Exporte la situation de stock filtrée.
 *
 * Le fichier est bâti par le serveur, donc il porte TOUTES les lignes du
 * périmètre et non la seule page affichée : c'est précisément ce qu'un
 * inventaire valorisé doit contenir.
 */
export async function exportStockLevels(
  accessToken: string,
  organizationId: string,
  format: ExportFormat,
  filters: StockFilters & { group_by?: "category" | "none" } = {}
): Promise<ExportFile> {
  return fetchExportFile("/stocks/export/", accessToken, organizationId, format, {
    warehouse: filters.warehouse,
    category: filters.category,
    brand: filters.brand,
    status: filters.status,
    search: filters.search,
    group_by: filters.group_by ?? "category",
  });
}

/** Exporte le journal des mouvements, avec les filtres de la liste. */
export async function exportStockMovements(
  accessToken: string,
  organizationId: string,
  format: ExportFormat,
  filters: StockMovementFilters = {}
): Promise<ExportFile> {
  return fetchExportFile(
    "/stock-movements/export/",
    accessToken,
    organizationId,
    format,
    {
      warehouse: filters.warehouse,
      category: filters.category,
      movement_type: filters.movement_type,
      direction: filters.direction,
      date_from: filters.date_from,
      date_to: filters.date_to,
      month: filters.month,
      search: filters.search,
    }
  );
}

export interface SupplyExportFilters {
  warehouse?: string;
  category?: string;
  date_from?: string;
  date_to?: string;
  month?: string;
  /** `all` : toutes les entrées. `receipts` : seulement les réceptions fournisseur. */
  source?: "all" | "receipts";
  /** `product` : valeur d'achat par produit. `movement` : détail chronologique. */
  group_by?: "product" | "movement";
}

/**
 * Exporte le rapport d'approvisionnement valorisé.
 *
 * Porte sur les mouvements qui font entrer de la marchandise, avec le coût
 * d'achat et le fournisseur lorsque l'entrée provient d'une réception.
 */
export async function exportStockSupplies(
  accessToken: string,
  organizationId: string,
  format: ExportFormat,
  filters: SupplyExportFilters = {}
): Promise<ExportFile> {
  return fetchExportFile(
    "/stock-movements/supplies-export/",
    accessToken,
    organizationId,
    format,
    {
      warehouse: filters.warehouse,
      category: filters.category,
      date_from: filters.date_from,
      date_to: filters.date_to,
      month: filters.month,
      source: filters.source ?? "all",
      group_by: filters.group_by ?? "product",
    }
  );
}

// =============================================================================
// RÉQUISITIONS DE PRODUITS
// =============================================================================
//
// ┌──────────────────────────────────────────────────────────────────────────┐
// │ UNE RÉQUISITION N'EST PAS UNE COMMANDE D'ACHAT.                         │
// │                                                                          │
// │ `PurchaseOrder.supplier` est obligatoire côté serveur, alors qu'une      │
// │ réquisition dit « il nous manque ceci » sans qu'on sache encore chez qui │
// │ l'acheter - c'est même souvent la question qu'on se pose en la lisant.   │
// │ Elle n'achète rien et ne bouge aucun stock, même approuvée.              │
// └──────────────────────────────────────────────────────────────────────────┘

export interface RequisitionItem {
  id: string;
  product: string;
  product_name?: string;
  product_sku?: string | null;
  unit_name?: string | null;
  quantity_requested: string;
  /** Le stock AU MOMENT de la demande. Figé : il dit pourquoi on a demandé. */
  stock_at_request: string;
  reorder_point_at_request: string;
  notes?: string;
}

export interface Requisition {
  id: string;
  reference: string;
  warehouse: string;
  warehouse_name?: string;
  status: "draft" | "submitted" | "approved" | "rejected" | "cancelled";
  status_display?: string;
  notes?: string;
  requested_by?: string | null;
  requested_by_name?: string;
  requested_at: string;
  decided_by?: string | null;
  decided_by_name?: string;
  decided_at?: string | null;
  decision_notes?: string;
  items: RequisitionItem[];
}

/** Une ligne que le serveur propose : déjà sous son seuil. */
export interface RequisitionProposal {
  product: string;
  product_name: string;
  product_sku: string | null;
  unit_name: string | null;
  stock: number;
  reorder_point: number;
  /** Ce qu'il faudrait acheter pour remonter AU seuil. Une PROPOSITION. */
  suggested: number;
}

export interface RequisitionFilters {
  status?: string;
  warehouse?: string;
  search?: string;
  page?: number;
  page_size?: number;
}

export async function getRequisitions(
  accessToken: string,
  organizationId: string,
  filters?: RequisitionFilters
): Promise<ApiResponse<PaginatedResponse<Requisition>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(
      `${API_BASE_URL}/requisitions/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Get requisitions error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des réquisitions" };
  }
}

export async function getRequisition(
  accessToken: string,
  organizationId: string,
  id: string
): Promise<ApiResponse<Requisition>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/requisitions/${id}/`, {
      headers: getHeaders(accessToken, organizationId),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[stock] Get requisition error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération de la réquisition" };
  }
}

/**
 * Les articles déjà sous leur seuil, prêts à être réquisitionnés.
 *
 * `rupture` s'en tient aux rayons VIDES : c'est ce qu'on emporte au marché
 * quand on n'a pas le temps de tout racheter.
 */
export async function getRequisitionProposal(
  accessToken: string,
  organizationId: string,
  warehouse: string,
  rupture = false
): Promise<ApiResponse<{ warehouse: string; warehouse_name: string; items: RequisitionProposal[] }>> {
  try {
    const params = new URLSearchParams({ warehouse });
    if (rupture) params.append("rupture", "true");
    const response = await axios.get(
      `${API_BASE_URL}/requisitions/proposer/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    return { success: true, data: response.data };
  } catch (error: unknown) {
    const body = getErrorBody(error);
    console.error("[stock] Get requisition proposal error:", body || (error as Error)?.message);
    return { success: false, message: formatAxiosErrorMessage(error, "Erreur lors du calcul de la proposition") };
  }
}

/**
 * Crée une réquisition en BROUILLON.
 *
 * ⚠ LE STOCK ET LE SEUIL NE S'ENVOIENT PAS. Le serveur les relève lui-même à
 * la création : les laisser saisir permettrait d'écrire une pénurie qui
 * n'existe pas, sur un document qui sert à engager de l'argent.
 */
export async function createRequisition(
  accessToken: string,
  organizationId: string,
  data: {
    warehouse: string;
    notes?: string;
    items: { product: string; quantity_requested: string; notes?: string }[];
  }
): Promise<ApiResponse<Requisition>> {
  try {
    const response = await axios.post(`${API_BASE_URL}/requisitions/`, data, {
      headers: getHeaders(accessToken, organizationId),
    });
    revalidatePath("/dashboard/stock/requisitions");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    const body = getErrorBody(error);
    console.error("[stock] Create requisition error:", body || (error as Error)?.message);
    return { success: false, message: formatAxiosErrorMessage(error, "Erreur lors de la création de la réquisition"), errors: body };
  }
}

/**
 * Fait avancer une réquisition.
 *
 * Un refus y est DÉTERMINISTE (« déjà soumise », « déjà décidée ») : le
 * serveur rend 400 avec son motif, pas une erreur passagère à réessayer.
 */
export async function transitionRequisition(
  accessToken: string,
  organizationId: string,
  id: string,
  action: "submit" | "cancel" | "approve" | "reject",
  notes?: string
): Promise<ApiResponse<Requisition>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/requisitions/${id}/${action}/`,
      { notes: notes ?? "" },
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/stock/requisitions");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    const body = getErrorBody(error);
    console.error("[stock] Transition requisition error:", body || (error as Error)?.message);
    return { success: false, message: formatAxiosErrorMessage(error, "L'opération n'a pas pu être effectuée"), errors: body };
  }
}

/** Le bordereau, mis en page par le serveur comme tous les documents A4. */
export async function exportRequisition(
  accessToken: string,
  organizationId: string,
  id: string,
  format: ExportFormat
): Promise<ExportFile> {
  return fetchExportFile(`/requisitions/${id}/export/`, accessToken, organizationId, format);
}

// =============================================================================
// APPROVISIONNEMENT DE MASSE
// =============================================================================

/**
 * Une ligne de la feuille, telle que le serveur la pré-remplit.
 *
 * ⚠ LES NOMBRES VOYAGENT EN CHAÎNES, comme partout ailleurs : un stock en CDF
 * atteint sept chiffres, et un `number` JavaScript y perd ses unités. C'est ce
 * que `pnpm check:api-decimals` exige dès qu'un champ est un `DecimalField`.
 */
export interface SupplySheetLine {
  product: string;
  name: string;
  sku: string;
  selling_mode: string;
  /** `null` : l'article n'est pas vendu par conditionnement. */
  packaging_factor: number | null;
  retail_unit_label: string;
  package_unit_label: string;
  stock: string;
  stock_packages: string;
  stock_loose: string;
  /** « 15 CASIERS + 10 BOUTEILLES » : c'est lui qui se lit, pas `stock`. */
  stock_display: string;
  reorder_point: string;
  /** Périssable : la date de péremption devient obligatoire sur cette ligne. */
  has_expiry_date: boolean;
  cost_price: string;
  package_cost_price: string;
  selling_price: string;
  wholesale_price: string;
}

export interface SupplySheet {
  warehouse: string;
  warehouse_name: string;
  scope: string;
  count: number;
  /** La feuille est bornée : au-delà, l'écran doit le DIRE. */
  truncated: boolean;
  limit: number;
  /**
   * Les catégories et articles CHOISIS, nommés par le serveur.
   *
   * ⚠ Le périmètre voyage en identifiants dans l'URL : sans cet écho, les
   * puces d'un rechargement afficheraient des UUID nus.
   */
  selection: {
    categories: { id: string; name: string }[];
    products: { id: string; name: string }[];
  };
  lines: SupplySheetLine[];
}

export type SupplyScope = "all" | "category" | "product" | "low";

export async function getSupplySheet(
  accessToken: string,
  organizationId: string,
  filters: {
    warehouse: string;
    scope?: SupplyScope;
    categories?: string[];
    products?: string[];
    search?: string;
  }
): Promise<ApiResponse<SupplySheet>> {
  try {
    const params = new URLSearchParams({ warehouse: filters.warehouse });
    if (filters.scope) params.append("scope", filters.scope);
    if (filters.categories?.length)
      params.append("categories", filters.categories.join(","));
    if (filters.products?.length)
      params.append("products", filters.products.join(","));
    if (filters.search) params.append("search", filters.search);

    const response = await axios.get(
      `${API_BASE_URL}/stock-movements/supply-sheet/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error(
      "[stock] Get supply sheet error:",
      getErrorBody(error) || (error as Error)?.message
    );
    return {
      success: false,
      message:
        getErrorBody(error)?.detail ||
        "Erreur lors de la préparation de la feuille",
      errors: getErrorBody(error),
    };
  }
}

/** Une ligne saisie : ce que le serializer de mouvement accepte déjà. */
export type BulkSupplyLine = Omit<
  CreateStockMovementData,
  "warehouse" | "movement_type"
>;

export interface BulkSupplyResult {
  created: number;
  movements: StockMovement[];
}

export async function createBulkStockMovement(
  accessToken: string,
  organizationId: string,
  data: {
    warehouse: string;
    movement_type: MovementType;
    notes?: string;
    lines: BulkSupplyLine[];
  }
): Promise<ApiResponse<BulkSupplyResult>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/stock-movements/bulk/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/stock");
    return {
      success: true,
      message: `${pluriel(response.data.created, "entrée enregistrée", "entrées enregistrées")}`,
      data: response.data,
    };
  } catch (error: unknown) {
    const body = getErrorBody(error);
    console.error(
      "[stock] Bulk supply error:",
      body || (error as Error)?.message
    );
    return {
      success: false,
      // ⚠ LE CORPS D'ERREUR EST RENDU TEL QUEL, et c'est tout l'intérêt : il
      // porte `{lines: {3: {...}, 11: {...}}}`, donc l'écran peut afficher
      // chaque refus SUR sa ligne. Un message unique ferait lire « Indiquez une
      // quantité » sans savoir laquelle.
      message:
        body?.detail ||
        body?.movement_type?.[0] ||
        "Erreur lors de l'enregistrement de la livraison",
      errors: body,
    };
  }
}
