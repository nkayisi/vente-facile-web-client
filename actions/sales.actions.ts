"use server";

import { revalidatePath } from "next/cache";
import {
  fetchExportFile,
  type ExportFile,
  type ExportFormat,
} from "@/lib/export/fetch-export";
import { formatApiErrorBody, formatAxiosErrorMessage } from "@/lib/api/drf-error";
import axios from "@/lib/auth/api-helper";

const API_BASE_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8005/api/v1";

// =============================================================================
// TYPES
// =============================================================================

export type SaleStatus = "draft" | "pending" | "completed" | "partially_paid" | "cancelled" | "refunded";
export type SaleType = "retail" | "wholesale" | "credit";
export type SessionStatus = "open" | "closed";
/**
 * Types de moyens de paiement, alignés sur `PaymentMethod.MethodType`.
 *
 * `loyalty` et `advance` ne sont pas de l'argent physique : le backend les
 * exclut des mouvements de caisse (les points ont été gagnés, l'avance est
 * entrée au tiroir quand elle a été enregistrée). Ils manquaient ici, si bien
 * que les filtrer côté client était signalé comme une comparaison impossible.
 */
export type PaymentMethodType =
  | "cash"
  | "card"
  | "mobile_money"
  | "bank_transfer"
  | "check"
  | "credit"
  | "loyalty"
  | "advance"
  | "other";
export type ReturnStatus = "draft" | "pending" | "approved" | "completed" | "rejected";
export type ReturnType = "full" | "partial" | "exchange";
export type QuotationStatus = "draft" | "sent" | "accepted" | "rejected" | "expired" | "converted";

export interface Register {
  /** Fonds que la prochaine ouverture reprendra si rien n'est saisi (dernière clôture). */
  inherited_opening_balances?: CurrencyAmount[];
  id: string;
  name: string;
  code: string;
  branch: string;
  branch_name: string;
  warehouse: string;
  warehouse_name: string;
  is_active: boolean;
  receipt_header: string;
  receipt_footer: string;
  current_session: {
    id: string;
    opened_by: string;
    opening_balance: string;
    opened_at: string;
  } | null;
  created_at: string;
}

export interface RegisterSessionCurrencyBalance {
  currency: string;
  opening_balance: string;
  expected_balance: string | null;
  counted_balance: string | null;
  difference: string | null;
}

export interface RegisterSession {
  id: string;
  register: string;
  register_name: string;
  warehouse: string | null;
  warehouse_name: string | null;
  opened_by: string;
  opened_by_name: string;
  closed_by: string | null;
  closed_by_name: string | null;
  status: SessionStatus;
  opening_balance: string;
  closing_balance: string | null;
  expected_balance: string | null;
  counted_balance: string | null;
  difference: string | null;
  /** Soldes de caisse ventilés par devise (multi-devise RDC). */
  currency_balances?: RegisterSessionCurrencyBalance[];
  /** Ce que le tiroir d'une session OUVERTE doit contenir, par devise (calcul de la clôture). */
  expected_balances?: {
    currency: string;
    opening: string;
    cash_in: string;
    cash_out: string;
    expected: string;
  }[];
  opened_at: string;
  closed_at: string | null;
  sales_count: number;
  sales_total: string;
  notes: string;
  /** Ce qui est entré, par moyen ET par devise du billet (montant remis). */
  payments_summary?: { method: string; currency?: string; total: string }[];
}

export interface PaymentMethod {
  id: string;
  name: string;
  code: string;
  method_type: PaymentMethodType;
  method_type_display: string;
  is_active: boolean;
  is_default: boolean;
  requires_reference: boolean;
  icon: string;
}

/** Un sous-total de vente, dans UNE devise d'annonce. */
export interface SaleCurrencyTotal {
  currency: string;
  subtotal: string;
  tax_amount: string;
  discount_amount: string;
  total: string;
  exchange_rate: string;
}

export interface SaleItem {
  id: string;
  product: string;
  /**
   * Devise dans laquelle le prix de cette ligne a été annoncé au client.
   * Vide : celle de la facture, ce que toute vente a fait jusqu'ici.
   */
  price_currency?: string;
  price_exchange_rate?: string;
  product_name: string;
  product_sku: string;
  variant: string | null;
  variant_name: string | null;
  batch: string | null;
  description: string;
  /** Quantité totale, toujours exprimée en unité de détail */
  quantity: string;
  unit_price: string;
  cost_price: string;
  /** Part vendue en conditionnements entiers ("0.000" pour une vente à l'unité) */
  package_quantity?: string;
  package_unit_price?: string | null;
  /** Contenu d'un conditionnement figé au moment de la vente */
  packaging_factor?: number | null;
  /** Part vendue à l'unité, dérivée par le serveur */
  loose_quantity?: string;
  /** Ligne prête à imprimer : « 2 paquets + 3 bouteilles » */
  quantity_display?: string;
  package_unit_name?: string | null;
  unit_name?: string | null;
  /**
   * Ce qui a DÉJÀ été rendu sur cette ligne, retours rejetés exclus.
   *
   * Calculé par le SERVEUR (`returned_quantity_expression`), qui s'en sert
   * aussi pour refuser un retour de trop : l'écran propose une borne, et c'est
   * la même définition qui la fait respecter. Un BROUILLON consomme - il est
   * approuvable - un retour REJETÉ non, la marchandise est encore là.
   */
  returned_quantity?: string;
  /** Ce qu'il RESTE à rendre. Jamais négatif. */
  returnable_quantity?: string;
  discount_amount: string;
  discount_percentage: string;
  tax_rate: string;
  tax_amount: string;
  subtotal: string;
  total: string;
  notes: string;
}

/** Emballage ouvert automatiquement pour servir une vente au détail. */
export interface UnpackingNotice {
  product: string;
  product_name: string;
  packages_opened: number;
  message: string;
}

export interface Payment {
  id: string;
  payment_method: string;
  payment_method_name: string;
  /** Valeur imputée à la facture, dans la devise de la vente. */
  amount: string;
  /** Montant réellement remis par le client, dans `currency`. */
  tendered_amount: string | null;
  currency: string;
  exchange_rate: string;
  /** Référence EXTERNE saisie au comptoir : transaction mobile money, chèque. */
  reference: string;
  /** Numéro du reçu remis au client, alloué par le serveur (RGL-2026-00042). */
  receipt_number: string;
  status: string;
  received_by: string;
  received_by_name: string;
  paid_at: string;
  notes: string;
}

export interface Sale {
  id: string;
  reference: string;
  /**
   * Les sous-totaux par devise d'annonce, rendus sur le DÉTAIL seulement.
   *
   * ⚠ ILS NE S'ADDITIONNENT PAS : `total` reste celui de la facture, somme
   * convertie au taux figé de chaque ligne. Les deux coexistent parce qu'ils
   * ne répondent pas à la même question - l'un est ce qui a été dit au
   * client, l'autre ce qu'il doit.
   */
  currency_totals?: SaleCurrencyTotal[];
  session: string | null;
  register: string | null;
  register_name: string | null;
  warehouse: string | null;
  warehouse_name: string | null;
  customer: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  sale_type: SaleType;
  sale_type_display: string;
  status: SaleStatus;
  status_display: string;
  price_list: string | null;
  subtotal: string;
  tax_amount: string;
  discount_amount: string;
  discount_percentage: string;
  /** Montant déduit via points de fidélité (déjà inclus dans discount_amount). */
  loyalty_redemption_amount: string;
  total: string;
  amount_paid: string;
  amount_due: string;
  change_amount: string;
  /** Devise dans laquelle la monnaie a été rendue (choix caissier). */
  change_currency: string;
  currency: string;
  exchange_rate: string;
  notes: string;
  internal_notes: string;
  sold_by: string;
  sold_by_name: string;
  sale_date: string;
  due_date: string | null;
  is_pos: boolean;
  receipt_printed: boolean;
  items_count: number;
  items?: SaleItem[];
  payments?: Payment[];
  /**
   * Emballages ouverts automatiquement pour servir cette vente. Le caissier en
   * est informé sans être interrompu ; la notice reste consultable ensuite.
   */
  unpacking_notices?: UnpackingNotice[];
  /**
   * Fidélité, telle qu'elle a réellement été écrite au registre. Le reçu doit
   * lire ces valeurs et ne jamais rejouer le pourcentage du programme.
   *
   * ⚠ DES CHAÎNES, pas des nombres : la cagnotte est de l'argent, et tout
   * montant de la plateforme voyage en chaîne - voir `_money_out` dans
   * `apps/sales/serializers.py`.
   */
  loyalty_earned?: string;
  loyalty_used?: string;
  loyalty_balance?: string;
  loyalty_program_active?: boolean;
  /**
   * Part de cette facture encore réglable avec la cagnotte, dans sa devise, déjà
   * bornée par le reste à payer. Calculée par le serveur avec la fonction qu'il
   * applique lui-même : ne jamais rejouer le plafond du programme côté client,
   * l'écran proposerait un maximum que `resolve_redemption` refuserait.
   * Absente des réponses de LISTE, qui ne portent aucun champ de fidélité.
   */
  loyalty_max_redeemable?: string;
  created_at: string;
  updated_at: string;
}

export interface SaleReturnItem {
  id: string;
  original_item: string;
  product_name: string;
  quantity: string;
  unit_price: string;
  total: string;
  reason: string;
  restock: boolean;
}

export interface SaleReturn {
  id: string;
  reference: string;
  original_sale: string;
  original_sale_reference: string;
  return_type: ReturnType;
  status: ReturnStatus;
  status_display: string;
  total_amount: string;
  refund_amount: string;
  reason: string;
  created_by: string;
  created_by_name: string;
  approved_by: string | null;
  approved_by_name: string | null;
  return_date: string;
  approved_at: string | null;
  items?: SaleReturnItem[];
  created_at: string;
}

export interface QuotationItem {
  id: string;
  product: string;
  product_name: string;
  product_sku: string;
  variant: string | null;
  description: string;
  quantity: string;
  unit_price: string;
  discount_percentage: string;
  tax_rate: string;
  total: string;
}

export interface Quotation {
  id: string;
  reference: string;
  customer: string | null;
  customer_name: string | null;
  /** L'entrepôt du devis : il borne qui le voit (« Voir tout » dans ses entrepôts). */
  warehouse?: string | null;
  warehouse_name?: string | null;
  status: QuotationStatus;
  status_display: string;
  subtotal: string;
  tax_amount: string;
  discount_amount: string;
  total: string;
  valid_until: string;
  notes: string;
  terms: string;
  created_by: string;
  created_by_name: string;
  converted_sale: string | null;
  items?: QuotationItem[];
  items_count: number;
  created_at: string;
  updated_at: string;
}

export interface SalesStats {
  summary: {
    total_sales: string;
    total_tax: string;
    total_discount: string;
    count: number;
    average: string;
  };
  by_payment_method: { payment_method__name: string; total: string; count: number }[];
  by_type: { sale_type: string; total: string; count: number }[];
}

// Create/Update types
export interface CreateRegisterData {
  name: string;
  code: string;
  /**
   * Succursale : optionnelle. Le champ a été retiré de l'UI - le backend la
   * dérive de l'entrepôt (ou de la succursale principale) si elle est absente.
   */
  branch?: string;
  warehouse: string;
  is_active?: boolean;
  receipt_header?: string;
  receipt_footer?: string;
}

export interface CurrencyAmount {
  currency: string;
  amount: string | number;
}

export interface OpenSessionData {
  register: string;
  /** Fonds d'ouverture par devise (sinon hérités de la dernière session fermée). */
  opening_balances?: CurrencyAmount[];
}

export interface CloseSessionData {
  /** Compat mono-devise : compté pour la devise principale. */
  counted_balance?: string | number;
  /** Comptage réel PAR devise (ex. [{currency:"USD", amount:20}]). */
  counted_balances?: CurrencyAmount[];
  /** Note explicative - obligatoire côté backend si un écart est non nul. */
  notes?: string;
}

export interface CreatePaymentMethodData {
  name: string;
  code: string;
  method_type: PaymentMethodType;
  is_active?: boolean;
  is_default?: boolean;
  requires_reference?: boolean;
  icon?: string;
}

export interface CreateSaleItemData {
  product: string;
  variant?: string;
  batch?: string;
  /**
   * Quantité en unité de détail. Optionnelle pour un produit vendu en gros :
   * le serveur la calcule alors depuis `package_quantity` et `loose_quantity`.
   */
  quantity?: number;
  unit_price?: number;
  /** Nombre de conditionnements entiers vendus */
  package_quantity?: number;
  /** Nombre d'unités vendues hors conditionnement */
  loose_quantity?: number;
  /** Prix d'un conditionnement, dans la devise de la facture */
  package_unit_price?: number;
  discount_percentage?: number;
  tax_rate?: number;
  notes?: string;
}

export interface CreatePaymentData {
  payment_method: string;
  /** Montant réellement remis, dans `currency`. Prioritaire sur `amount`. */
  tendered_amount?: number;
  /** Rétro-compat : traité comme le montant remis si `tendered_amount` absent. */
  amount?: number;
  /** Devise du règlement (par défaut = devise de la vente). */
  currency?: string;
  /** Taux : devise de la vente pour 1 unité de `currency`. */
  exchange_rate?: number;
  reference?: string;
  notes?: string;
}

export interface CreateSaleData {
  register?: string;
  warehouse?: string;
  customer?: string;
  sale_type?: SaleType;
  price_list?: string;
  discount_percentage?: number;
  /** Remise globale en montant fixe (prioritaire sur discount_percentage) */
  global_discount_amount?: number;
  /** Devise de la facture (par défaut = devise principale de l'org). */
  currency?: string;
  /** Taux : devise principale pour 1 unité de la devise de facture. */
  exchange_rate?: number;
  /** Devise de la monnaie rendue (choix caissier). */
  change_currency?: string;
  notes?: string;
  internal_notes?: string;
  due_date?: string;
  is_pos?: boolean;
  items: CreateSaleItemData[];
  payments?: CreatePaymentData[];
  /** Part de cagnotte à employer, en devise PRINCIPALE. */
  loyalty_amount_used?: number;
}

export interface AddPaymentData {
  /** Requis dès que `amount` est renseigné ; inutile pour un règlement en cagnotte. */
  payment_method?: string;
  /** Montant réellement remis, dans `currency`. */
  amount?: number;
  /**
   * Part de cagnotte à employer sur cette facture, en devise PRINCIPALE.
   * Contrairement au POS (où la remise précède l'émission), le total de la
   * facture ne bouge pas : la cagnotte s'impute comme un moyen de paiement.
   * Cumulable avec `amount`.
   */
  loyalty_amount_used?: number;
  /** Devise du paiement (par défaut = devise de la vente). */
  currency?: string;
  /** Taux : devise de la vente pour 1 unité de `currency`. */
  exchange_rate?: number;
  /** Devise de la monnaie rendue si ce paiement solde la vente. */
  change_currency?: string;
  reference?: string;
  notes?: string;
}

export interface CreateSaleReturnItemData {
  original_item: string;
  quantity: number;
  reason?: string;
  restock?: boolean;
}

export interface CreateSaleReturnData {
  original_sale: string;
  return_type: ReturnType;
  reason: string;
  items: CreateSaleReturnItemData[];
}

export interface CreateQuotationItemData {
  product: string;
  variant?: string;
  description?: string;
  quantity: number;
  unit_price?: number;
  discount_percentage?: number;
  tax_rate?: number;
}

export interface CreateQuotationData {
  customer?: string;
  /** Facultatif ; à défaut, le serveur prend l'unique ou le principal du créateur. */
  warehouse?: string;
  valid_until: string;
  notes?: string;
  terms?: string;
  items: CreateQuotationItemData[];
}

// Filters
export interface SaleFilters {
  status?: SaleStatus;
  /** Plusieurs statuts en une liste : `["pending", "partially_paid"]`. */
  status_in?: SaleStatus[];
  sale_type?: SaleType;
  customer?: string;
  register?: string;
  is_pos?: boolean;
  date_from?: string;
  date_to?: string;
  search?: string;
  page?: number;
  page_size?: number;
  /** Factures encore dues dont l'échéance (`due_date`) est dépassée. */
  overdue?: boolean;
  ordering?: string;
  /** Le dépôt de la vente. Le serveur borne déjà par rôle : ceci RESTREINT. */
  warehouse?: string;
  /** Le VENDEUR (`sold_by`). Sans `sales.view_all`, la liste est déjà bornée. */
  user?: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  errors?: Record<string, string[]>;
}

// =============================================================================
// HELPERS
// =============================================================================

function getHeaders(accessToken: string, organizationId: string) {
  return {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    "X-Organization-ID": organizationId,
  };
}

type AxiosLikeError = {
  response?: { data?: unknown; status?: number };
  message?: string;
};

function asAxiosError(error: unknown): AxiosLikeError {
  if (error && typeof error === "object") {
    return error as AxiosLikeError;
  }
  return {};
}

function salesResponseData(error: unknown): unknown {
  return asAxiosError(error).response?.data;
}

function salesValidationErrors(error: unknown): Record<string, string[]> | undefined {
  const data = salesResponseData(error);
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return data as Record<string, string[]>;
  }
  return undefined;
}

function logSalesError(context: string, error: unknown) {
  const err = asAxiosError(error);
  console.error(`[Sales] ${context}:`, err.response?.data ?? err.message ?? error);
}

function salesErrorMessage(error: unknown, fallback: string, field?: string): string {
  const data = salesResponseData(error);
  if (field && data && typeof data === "object" && !Array.isArray(data)) {
    const value = (data as Record<string, unknown>)[field];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return formatApiErrorBody(data as Record<string, unknown>, fallback);
  }
  return formatAxiosErrorMessage(error, fallback);
}

// =============================================================================
// REGISTER ACTIONS
// =============================================================================

export async function getRegisters(
  accessToken: string,
  organizationId: string,
  filters?: { is_active?: boolean; branch?: string; search?: string }
): Promise<ApiResponse<Register[]>> {
  try {
    const params = new URLSearchParams();
    if (filters?.is_active !== undefined) params.append("is_active", String(filters.is_active));
    if (filters?.branch) params.append("branch", filters.branch);
    if (filters?.search) params.append("search", filters.search);

    const response = await axios.get(
      `${API_BASE_URL}/registers/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return { success: true, data };
  } catch (error: unknown) {
    console.error("[Sales] Get registers error:", error);
    return { success: false, message: "Erreur lors de la récupération des caisses" };
  }
}

export async function getRegister(
  accessToken: string,
  organizationId: string,
  registerId: string
): Promise<ApiResponse<Register>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/registers/${registerId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Get register error", error);
    return { success: false, message: "Erreur lors de la récupération de la caisse" };
  }
}

export async function createRegister(
  accessToken: string,
  organizationId: string,
  data: CreateRegisterData
): Promise<ApiResponse<Register>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/registers/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Create register error", error);
    return {
      success: false,
      message: "Erreur lors de la création de la caisse",
      errors: salesValidationErrors(error),
    };
  }
}

export async function updateRegister(
  accessToken: string,
  organizationId: string,
  registerId: string,
  data: Partial<CreateRegisterData>
): Promise<ApiResponse<Register>> {
  try {
    const response = await axios.patch(
      `${API_BASE_URL}/registers/${registerId}/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Update register error", error);
    return {
      success: false,
      message: "Erreur lors de la mise à jour de la caisse",
      errors: salesValidationErrors(error),
    };
  }
}

export async function deleteRegister(
  accessToken: string,
  organizationId: string,
  registerId: string
): Promise<ApiResponse<void>> {
  try {
    await axios.delete(
      `${API_BASE_URL}/registers/${registerId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true };
  } catch (error: unknown) {
    logSalesError("Delete register error", error);
    return { success: false, message: "Erreur lors de la suppression de la caisse" };
  }
}

// =============================================================================
// REGISTER SESSION ACTIONS
// =============================================================================

export async function getRegisterSessions(
  accessToken: string,
  organizationId: string,
  filters?: {
    status?: SessionStatus;
    register?: string;
    /** Conservé : le back-office l'emploie déjà. `user` en est l'alias. */
    opened_by?: string;
    warehouse?: string;
    user?: string;
  }
): Promise<ApiResponse<RegisterSession[]>> {
  try {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.user) params.append("user", filters.user);
    if (filters?.register) params.append("register", filters.register);
    if (filters?.opened_by) params.append("opened_by", filters.opened_by);

    const response = await axios.get(
      `${API_BASE_URL}/register-sessions/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return { success: true, data };
  } catch (error: unknown) {
    logSalesError("Get sessions error", error);
    return { success: false, message: "Erreur lors de la récupération des sessions" };
  }
}

export async function getRegisterSession(
  accessToken: string,
  organizationId: string,
  sessionId: string
): Promise<ApiResponse<RegisterSession>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/register-sessions/${sessionId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Get session error", error);
    return { success: false, message: "Erreur lors de la récupération de la session" };
  }
}

export async function getCurrentSession(
  accessToken: string,
  organizationId: string
): Promise<ApiResponse<RegisterSession>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/register-sessions/current/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    if (asAxiosError(error).response?.status === 404) {
      return { success: false, message: "Aucune session ouverte" };
    }
    logSalesError("Get current session error", error);
    return { success: false, message: "Erreur lors de la récupération de la session" };
  }
}

export async function openSession(
  accessToken: string,
  organizationId: string,
  data: OpenSessionData
): Promise<ApiResponse<RegisterSession>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/register-sessions/open/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Open session error", error);
    return {
      success: false,
      message: salesErrorMessage(error, "Erreur lors de l'ouverture de la session", "error"),
    };
  }
}

export async function closeSession(
  accessToken: string,
  organizationId: string,
  sessionId: string,
  data: CloseSessionData = {}
): Promise<ApiResponse<RegisterSession>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/register-sessions/${sessionId}/close/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Close session error", error);
    return {
      success: false,
      message: salesErrorMessage(error, "Erreur lors de la fermeture de la session", "error"),
    };
  }
}

// =============================================================================
// PAYMENT METHOD ACTIONS
// =============================================================================

export async function getPaymentMethods(
  accessToken: string,
  organizationId: string,
  filters?: { is_active?: boolean; method_type?: PaymentMethodType; search?: string; page_size?: number }
): Promise<ApiResponse<PaymentMethod[]>> {
  try {
    const params = new URLSearchParams();
    if (filters?.is_active !== undefined) params.append("is_active", String(filters.is_active));
    if (filters?.method_type) params.append("method_type", filters.method_type);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(
      `${API_BASE_URL}/payment-methods/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return { success: true, data };
  } catch (error: unknown) {
    logSalesError("Get payment methods error", error);
    return { success: false, message: "Erreur lors de la récupération des méthodes de paiement" };
  }
}

export async function createPaymentMethod(
  accessToken: string,
  organizationId: string,
  data: CreatePaymentMethodData
): Promise<ApiResponse<PaymentMethod>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/payment-methods/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Create payment method error", error);
    return {
      success: false,
      message: "Erreur lors de la création de la méthode de paiement",
      errors: salesValidationErrors(error),
    };
  }
}

export async function updatePaymentMethod(
  accessToken: string,
  organizationId: string,
  methodId: string,
  data: Partial<CreatePaymentMethodData>
): Promise<ApiResponse<PaymentMethod>> {
  try {
    const response = await axios.patch(
      `${API_BASE_URL}/payment-methods/${methodId}/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Update payment method error", error);
    return {
      success: false,
      message: "Erreur lors de la mise à jour de la méthode de paiement",
      errors: salesValidationErrors(error),
    };
  }
}

export async function deletePaymentMethod(
  accessToken: string,
  organizationId: string,
  methodId: string
): Promise<ApiResponse<void>> {
  try {
    await axios.delete(
      `${API_BASE_URL}/payment-methods/${methodId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true };
  } catch (error: unknown) {
    logSalesError("Delete payment method error", error);
    return { success: false, message: "Erreur lors de la suppression de la méthode de paiement" };
  }
}

// =============================================================================
// SALE ACTIONS
// =============================================================================

export async function getSales(
  accessToken: string,
  organizationId: string,
  filters?: SaleFilters
): Promise<ApiResponse<PaginatedResponse<Sale>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.status_in?.length) params.append("status_in", filters.status_in.join(","));
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.user) params.append("user", filters.user);
    if (filters?.sale_type) params.append("sale_type", filters.sale_type);
    if (filters?.customer) params.append("customer", filters.customer);
    if (filters?.register) params.append("register", filters.register);
    if (filters?.is_pos !== undefined) params.append("is_pos", String(filters.is_pos));
    if (filters?.date_from) params.append("date_from", filters.date_from);
    if (filters?.date_to) params.append("date_to", filters.date_to);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));
    if (filters?.overdue) params.append("overdue", "true");
    if (filters?.ordering) params.append("ordering", filters.ordering);

    const response = await axios.get(
      `${API_BASE_URL}/sales/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data: PaginatedResponse<Sale> = Array.isArray(response.data)
      ? { count: response.data.length, next: null, previous: null, results: response.data }
      : response.data;

    return { success: true, data };
  } catch (error: unknown) {
    logSalesError("Get sales error", error);
    return { success: false, message: "Erreur lors de la récupération des ventes" };
  }
}

/** Le résumé de la liste filtrée, PAR DEVISE : jamais une somme entre devises. */
export interface SalesSummary {
  count: number;
  by_status: Partial<Record<SaleStatus, number>>;
  by_currency: { currency: string; count: number; amount_due: string; amount_paid: string }[];
}

/**
 * `GET /sales/pending-summary/` : mêmes filtres que la liste (statuts,
 * recherche, périmètre), donc les relevés portent sur toute la liste filtrée,
 * pas sur la page affichée.
 */
export async function getSalesSummary(
  accessToken: string,
  organizationId: string,
  filters?: Pick<SaleFilters, "status_in" | "search" | "warehouse" | "user" | "overdue">
): Promise<ApiResponse<SalesSummary>> {
  try {
    const params = new URLSearchParams();
    if (filters?.status_in?.length) params.append("status_in", filters.status_in.join(","));
    if (filters?.search) params.append("search", filters.search);
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.user) params.append("user", filters.user);
    if (filters?.overdue) params.append("overdue", "true");
    const response = await axios.get(`${API_BASE_URL}/sales/pending-summary/?${params.toString()}`, {
      headers: getHeaders(accessToken, organizationId),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Get sales summary error", error);
    return { success: false, message: "Erreur lors de la lecture des relevés" };
  }
}

export async function getSale(
  accessToken: string,
  organizationId: string,
  saleId: string
): Promise<ApiResponse<Sale>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/sales/${saleId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Get sale error", error);
    return { success: false, message: "Erreur lors de la récupération de la vente" };
  }
}

export async function getTodaySales(
  accessToken: string,
  organizationId: string
): Promise<ApiResponse<Sale[]>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/sales/today/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return { success: true, data };
  } catch (error: unknown) {
    logSalesError("Get today sales error", error);
    return { success: false, message: "Erreur lors de la récupération des ventes du jour" };
  }
}

export async function getSalesStats(
  accessToken: string,
  organizationId: string,
  period: "today" | "week" | "month" = "today"
): Promise<ApiResponse<SalesStats>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/sales/stats/?period=${period}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Get sales stats error", error);
    return { success: false, message: "Erreur lors de la récupération des statistiques" };
  }
}

export async function createSale(
  accessToken: string,
  organizationId: string,
  data: CreateSaleData
): Promise<ApiResponse<Sale>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/sales/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    // Une vente complétée modifie aussi stock & cashbook ; on invalide les
    // routes qui les affichent pour éviter l'affichage de valeurs stale.
    revalidatePath("/dashboard/sales");
    revalidatePath("/dashboard/stock");
    revalidatePath("/dashboard/cashbook");

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Create sale error", error);
    return {
      success: false,
      message: salesErrorMessage(error, "Erreur lors de la création de la vente", "items"),
      errors: salesValidationErrors(error),
    };
  }
}

export async function addPaymentToSale(
  accessToken: string,
  organizationId: string,
  saleId: string,
  data: AddPaymentData
): Promise<ApiResponse<Sale>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/sales/${saleId}/add-payment/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    revalidatePath("/dashboard/sales");
    revalidatePath(`/dashboard/sales/${saleId}`);
    revalidatePath("/dashboard/cashbook");
    revalidatePath("/dashboard/stock");

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Add payment error", error);
    return {
      success: false,
      message: salesErrorMessage(error, "Erreur lors de l'ajout du paiement", "error"),
    };
  }
}

export async function cancelSale(
  accessToken: string,
  organizationId: string,
  saleId: string
): Promise<ApiResponse<{ status: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/sales/${saleId}/cancel/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    revalidatePath("/dashboard/sales");
    revalidatePath(`/dashboard/sales/${saleId}`);
    revalidatePath("/dashboard/cashbook");
    revalidatePath("/dashboard/stock");

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Cancel sale error", error);
    return {
      success: false,
      message: salesErrorMessage(error, "Erreur lors de l'annulation de la vente", "error"),
    };
  }
}

export async function markReceiptPrinted(
  accessToken: string,
  organizationId: string,
  saleId: string
): Promise<ApiResponse<Sale>> {
  try {
    const response = await axios.post(
      // Le backend expose l'action en `mark-receipt-printed` (tirets, cf.
      // url_path). Utiliser des underscores renvoyait un 404 → toast d'erreur.
      `${API_BASE_URL}/sales/${saleId}/mark-receipt-printed/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Mark receipt printed error", error);
    return {
      success: false,
      message: salesErrorMessage(error, "Erreur lors de la mise à jour du reçu", "error"),
    };
  }
}

// =============================================================================
// SALE RETURN ACTIONS
// =============================================================================

export async function getSaleReturns(
  accessToken: string,
  organizationId: string,
  filters?: {
    status?: ReturnStatus;
    return_type?: ReturnType;
    search?: string;
    /** Les retours d'UNE vente : c'est ce que sa fiche vient chercher. */
    original_sale?: string;
    /** Hérité de la VENTE d'origine : un retour n'a pas d'entrepôt à lui. */
    warehouse?: string;
    user?: string;
    page?: number;
    page_size?: number;
  }
): Promise<ApiResponse<PaginatedResponse<SaleReturn>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.user) params.append("user", filters.user);
    if (filters?.return_type) params.append("return_type", filters.return_type);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.original_sale) params.append("original_sale", filters.original_sale);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(
      `${API_BASE_URL}/sale-returns/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    // ⚠ `count` et `next` étaient JETÉS, et l'appelant n'avait donc aucun moyen
    // de savoir qu'il ne tenait qu'une page : la liste s'arrêtait à la première
    // sans le dire, et son compteur annonçait le nombre de lignes RENDUES.
    const data: PaginatedResponse<SaleReturn> = Array.isArray(response.data)
      ? { count: response.data.length, next: null, previous: null, results: response.data }
      : response.data;

    return { success: true, data };
  } catch (error: unknown) {
    logSalesError("Get sale returns error", error);
    return { success: false, message: "Erreur lors de la récupération des retours" };
  }
}

export async function getSaleReturn(
  accessToken: string,
  organizationId: string,
  returnId: string
): Promise<ApiResponse<SaleReturn>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/sale-returns/${returnId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Get sale return error", error);
    return { success: false, message: "Erreur lors de la récupération du retour" };
  }
}

export async function createSaleReturn(
  accessToken: string,
  organizationId: string,
  data: CreateSaleReturnData
): Promise<ApiResponse<SaleReturn>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/sale-returns/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Create sale return error", error);
    return {
      success: false,
      message: "Erreur lors de la création du retour",
      errors: salesValidationErrors(error),
    };
  }
}

export async function approveSaleReturn(
  accessToken: string,
  organizationId: string,
  returnId: string
): Promise<ApiResponse<{ status: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/sale-returns/${returnId}/approve/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Approve return error", error);
    return {
      success: false,
      message: salesErrorMessage(error, "Erreur lors de l'approbation du retour", "error"),
    };
  }
}

export async function rejectSaleReturn(
  accessToken: string,
  organizationId: string,
  returnId: string
): Promise<ApiResponse<{ status: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/sale-returns/${returnId}/reject/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Reject return error", error);
    return {
      success: false,
      message: salesErrorMessage(error, "Erreur lors du rejet du retour", "error"),
    };
  }
}

// =============================================================================
// QUOTATION ACTIONS
// =============================================================================

export async function getQuotations(
  accessToken: string,
  organizationId: string,
  filters?: {
    status?: QuotationStatus;
    customer?: string;
    search?: string;
    /**
     * L'AUTEUR du devis. Pas d'`warehouse` : `Quotation` n'en porte aucun, ni
     * au serveur ni en base locale, et le dériver de la vente convertie ferait
     * disparaître tous les devis non convertis dès qu'un dépôt est choisi.
     */
    user?: string;
    page?: number;
    page_size?: number;
  }
): Promise<ApiResponse<PaginatedResponse<Quotation>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    // ⚠ Pas de `warehouse` : un devis n'est rattaché à aucun entrepôt.
    if (filters?.user) params.append("user", filters.user);
    if (filters?.customer) params.append("customer", filters.customer);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(
      `${API_BASE_URL}/quotations/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    // Même motif que les retours : sans `count`, la page ne sait pas qu'elle
    // en cache d'autres.
    const data: PaginatedResponse<Quotation> = Array.isArray(response.data)
      ? { count: response.data.length, next: null, previous: null, results: response.data }
      : response.data;

    return { success: true, data };
  } catch (error: unknown) {
    logSalesError("Get quotations error", error);
    return { success: false, message: "Erreur lors de la récupération des devis" };
  }
}

export async function getQuotation(
  accessToken: string,
  organizationId: string,
  quotationId: string
): Promise<ApiResponse<Quotation>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/quotations/${quotationId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Get quotation error", error);
    return { success: false, message: "Erreur lors de la récupération du devis" };
  }
}

export async function createQuotation(
  accessToken: string,
  organizationId: string,
  data: CreateQuotationData
): Promise<ApiResponse<Quotation>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/quotations/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Create quotation error", error);
    return {
      success: false,
      message: "Erreur lors de la création du devis",
      errors: salesValidationErrors(error),
    };
  }
}

export async function updateQuotation(
  accessToken: string,
  organizationId: string,
  quotationId: string,
  data: Partial<CreateQuotationData>
): Promise<ApiResponse<Quotation>> {
  try {
    const response = await axios.patch(
      `${API_BASE_URL}/quotations/${quotationId}/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Update quotation error", error);
    return {
      success: false,
      message: "Erreur lors de la mise à jour du devis",
      errors: salesValidationErrors(error),
    };
  }
}

export async function deleteQuotation(
  accessToken: string,
  organizationId: string,
  quotationId: string
): Promise<ApiResponse<void>> {
  try {
    await axios.delete(
      `${API_BASE_URL}/quotations/${quotationId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true };
  } catch (error: unknown) {
    logSalesError("Delete quotation error", error);
    return { success: false, message: "Erreur lors de la suppression du devis" };
  }
}

export async function convertQuotation(
  accessToken: string,
  organizationId: string,
  quotationId: string
): Promise<ApiResponse<{ status: string; sale_id: string; sale_reference: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/quotations/${quotationId}/convert/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Convert quotation error", error);
    return {
      success: false,
      message: salesErrorMessage(error, "Erreur lors de la conversion du devis", "error"),
    };
  }
}

export async function sendQuotation(
  accessToken: string,
  organizationId: string,
  quotationId: string
): Promise<ApiResponse<{ status: string }>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/quotations/${quotationId}/send/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    logSalesError("Send quotation error", error);
    return {
      success: false,
      message: salesErrorMessage(error, "Erreur lors de l'envoi du devis", "error"),
    };
  }
}

// =============================================================================
// EXPORT
// =============================================================================

/**
 * Exporte le journal des ventes, avec les filtres de la liste.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LES MÊMES FILTRES QUE L'ÉCRAN, ET SURTOUT PAS SA PAGE.                  │
 * │                                                                          │
 * │ `page` et `page_size` ne sont volontairement PAS transmis : le serveur   │
 * │ exporte le périmètre filtré en entier (`ExportableListMixin`), et lui    │
 * │ passer la page produirait un fichier qui ne dit pas ce que son titre     │
 * │ annonce. C'est le défaut corrigé sur les niveaux de stock, où l'export   │
 * │ ne couvrait pas le même périmètre que l'écran qui l'avait déclenché.     │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Aucune plomberie ici : `fetchExportFile` porte le corps commun à tous les
 * exports du back-office, et `ExportMenu` s'occupe du téléchargement.
 */
export async function exportSales(
  accessToken: string,
  organizationId: string,
  format: ExportFormat,
  filters: Omit<SaleFilters, "page" | "page_size"> = {}
): Promise<ExportFile> {
  return fetchExportFile("/sales/export/", accessToken, organizationId, format, {
    status: filters.status,
    sale_type: filters.sale_type,
    customer: filters.customer,
    register: filters.register,
    date_from: filters.date_from,
    date_to: filters.date_to,
    search: filters.search,
    overdue: filters.overdue ? "true" : undefined,
    ordering: filters.ordering,
    // ⚠ LE PÉRIMÈTRE CHOISI voyage aussi : la liste filtrée sur « Boutique
    // Nord » ou sur un vendeur exportait toutes les ventes du rôle, et le
    // document couvrait plus que l'écran qui l'a déclenché. `*` (« Tous ») est
    // traduit par le serveur (`ChoixTousMiddleware`).
    warehouse: filters.warehouse,
    user: filters.user,
  });
}
