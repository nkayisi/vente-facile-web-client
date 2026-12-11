"use server";

import axios from "@/lib/auth/api-helper";
import type { AgingBucket } from "@/lib/reports/aging";
import { codeDuCorps, formatApiErrorBody, getErrorBody } from "@/lib/api/drf-error";
import {
  fetchExportFile,
  type ExportFile,
  type ExportFormat,
} from "@/lib/export/fetch-export";

const API_BASE_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8005/api/v1";

function getHeaders(accessToken: string, organizationId: string) {
  return {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    "X-Organization-ID": organizationId,
  };
}

// =============================================================================
// TYPES
// =============================================================================

export interface SalesStats {
  total_sales: string;
  total_orders: number;
  average_order_value: string;
  /**
   * ⚠ UNE CHAÎNE, et non un nombre. Le serveur a corrigé son `IntegerField` :
   * une journée à 0,5 kg de farine vendu s'affichait « 0 article vendu ». DRF
   * sérialise un `DecimalField` en CHAÎNE, et le type resté `number` ne le
   * signalerait nulle part - c'est le défaut qui est tombé en production sur
   * cette page même, sous la forme « r.toFixed is not a function ».
   */
  total_items_sold: string;
  completed_sales: number;
  pending_sales: number;
  cancelled_sales: number;
  sales_growth: string | null;
  orders_growth: string | null;
}

export interface StockStats {
  total_products: number;
  total_stock_value: string;
  low_stock_count: number;
  out_of_stock_count: number;
  /** Lots qui approchent de leur date, à la fenêtre de l'établissement. */
  expiring_soon_count: number;
  /** Lots déjà périmés et encore en rayon. Absent d'un serveur antérieur. */
  expired_count?: number;
}

export interface CashbookStats {
  /** Devise principale : celle de tous les montants scalaires ci-dessous. */
  currency?: string;
  /** Solde toutes devises confondues, converti en devise principale. */
  current_balance: string;
  /** Détail réel du tiroir : le solde de chaque devise, sans conversion. */
  balance_by_currency?: Array<{ currency: string; balance: string }>;
  total_income: string;
  total_expenses: string;
  net_flow: string;
  pending_expenses: number;
}

export interface CustomerStats {
  total_customers: number;
  active_customers: number;
  new_customers_period: number;
  total_receivables: string;
  customers_with_debt: number;
}

export interface DashboardSummary {
  sales: SalesStats;
  stock: StockStats;
  cashbook: CashbookStats;
  customers: CustomerStats;
}

export interface SalesByPeriod {
  period: string;
  total: string;
  count: number;
}

export interface SalesByCategory {
  category_id: string | null;
  category_name: string;
  total_revenue: string;
  /** `DecimalField` serveur, donc une CHAÎNE. Voir `TopProduct.quantity_sold`. */
  quantity_sold: string;
  percentage: string;
}

export interface SalesByPaymentMethod {
  payment_method: string;
  payment_method_name: string;
  total: string;
  count: number;
  percentage: string;
}

export interface TopProduct {
  product_id: string;
  product_name: string;
  product_sku: string;
  /**
   * ⚠ UNE CHAÎNE, ET CE N'EST PAS UN DÉTAIL DE TYPAGE.
   *
   * Le champ était un `IntegerField` ; il est passé en `DecimalField(15, 3)`
   * côté serveur pour cesser de tronquer une vente de 0,5 kg à « 0 ». DRF
   * sérialise un décimal en CHAÎNE (`COERCE_DECIMAL_TO_STRING`, laissé à son
   * défaut parce que toute la plateforme lit les décimaux ainsi), si bien que
   * `5` est devenu `"5.000"`.
   *
   * Le déclarer `number` ne faisait pas qu'être inexact : `stock + quantity_sold`
   * CONCATÉNAIT, et le `.toFixed()` qui suivait plantait la page entière. On
   * coerce donc au point de calcul, jamais en faisant mentir le type.
   */
  quantity_sold: string;
  /**
   * Quantité vendue dans les termes de la vente : « 10 casiers + 5 bouteilles ».
   * Somme des contenants réellement facturés, jamais une division du total.
   */
  quantity_display?: string;
  packages_sold?: string | null;
  loose_sold?: string | null;
  /** Unités de détail par contenant, `null` pour un produit vendu à l'unité */
  packaging_factor?: number | null;
  total_revenue: string;
}

export interface TopCustomer {
  customer_id: string;
  customer_name: string;
  total_purchases: string;
  order_count: number;
  current_balance: string;
}

export interface CashFlowByPeriod {
  period: string;
  income: string;
  expenses: string;
  net: string;
}

export interface ReportFilters {
  /**
   * Les CALENDAIRES suivent le calendrier (« Ce mois » part du 1er) ; les
   * GLISSANTES comptent en arrière depuis aujourd'hui, inclus. Seules les
   * secondes s'emboîtent quel que soit le quantième, et c'est pourquoi le
   * défaut du serveur est `last_30_days` : `month` ouvrait la page sur une
   * fenêtre de deux jours les 2 du mois, donc sur « Aucune donnée ».
   */
  period?:
    | "today"
    | "week"
    | "month"
    | "quarter"
    | "year"
    | "last_7_days"
    | "last_30_days"
    | "last_12_months";
  date_from?: string;
  date_to?: string;
  group_by?: "day" | "week" | "month";
  /**
   * Le PÉRIMÈTRE, commun aux huit onglets.
   *
   * ⚠ Le serveur REFUSE (400) un entrepôt hors périmètre plutôt que de
   * l'ignorer : ignorer en silence rendrait un écran qui affiche « Dépôt B »
   * au-dessus des chiffres de A, et personne ne pourrait s'en apercevoir.
   */
  warehouse?: string;
  /**
   * ⚠ À ne pas confondre avec le `user` de `getUserActivityReport`, qui est le
   * SUJET de cet onglet et n'a pas de « tous ». Celui-ci est un filtre.
   */
  user?: string;
  limit?: number;
  page?: number;
  page_size?: number;
}

/**
 * Les paramètres de requête d'un rapport, en UN SEUL endroit.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ IL Y AVAIT DIX-SEPT `new URLSearchParams()` RECOPIÉS DANS CE FICHIER.   │
 * │                                                                          │
 * │ Ajouter une clé à la main dix-sept fois, c'est garantir qu'un onglet en  │
 * │ manquera - et un onglet qui ignore le filtre affiché à deux centimètres  │
 * │ est exactement le défaut que ce lot referme.                             │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
function buildReportParams(
  // ⚠ `group_by` est élargi : l'onglet « Par utilisateur » accepte `hour`, que
  // les sept autres n'ont pas. Le typer étroitement ici obligerait son
  // appelant à recopier le builder, ce que ce builder existe pour éviter.
  filters?: Omit<ReportFilters, "group_by"> & { group_by?: string },
  extra?: Record<string, string | number | undefined>
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters?.period) params.append("period", filters.period);
  if (filters?.date_from) params.append("date_from", filters.date_from);
  if (filters?.date_to) params.append("date_to", filters.date_to);
  if (filters?.group_by) params.append("group_by", filters.group_by);
  if (filters?.warehouse) params.append("warehouse", filters.warehouse);
  if (filters?.user) params.append("user", filters.user);
  if (filters?.page) params.append("page", String(filters.page));
  if (filters?.page_size) params.append("page_size", String(filters.page_size));
  for (const [cle, valeur] of Object.entries(extra ?? {})) {
    if (valeur !== undefined && valeur !== "") params.set(cle, String(valeur));
  }
  return params;
}

export interface PaginatedResponse<T> {
  results: T[];
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
}

// =============================================================================
// API ACTIONS
// =============================================================================

export async function getDashboardSummary(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<DashboardSummary>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/summary/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get dashboard summary error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du résumé" };
  }
}

export interface UserActivityReport {
  user: { id: string; name: string; email: string; role: string };
  period: { start: string; end: string; group_by: string };
  sales: {
    count: number;
    total: number | string;
    by_payment_method: { method: string; total: number | string }[];
  };
  expenses: { count: number; total: number | string };
  cash: { cash_in: number | string; cash_out: number | string; net: number | string };
  breakdown: { bucket: string; count: number; total: number | string }[];
}

/**
 * Rapport d'activité d'un utilisateur sur une période (admin / gérant).
 * group_by : "hour" | "day".
 */
export type UserActivityFilters = Omit<ReportFilters, "group_by"> & {
  group_by?: "hour" | "day";
};

export async function getUserActivityReport(
  accessToken: string,
  organizationId: string,
  userId: string,
  filters?: UserActivityFilters
): Promise<ApiResponse<UserActivityReport>> {
  try {
    // ⚠ Le `user` de CET onglet est son SUJET, pas un filtre : il écrase donc
    // celui du périmètre, et c'est voulu - le serveur n'a qu'un paramètre.
    const params = buildReportParams(filters, { user: userId });

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/user_activity/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get user activity error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du rapport utilisateur" };
  }
}

export async function getSalesStats(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<SalesStats>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/sales/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get sales stats error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des statistiques de ventes" };
  }
}

export async function getSalesByPeriod(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<PaginatedResponse<SalesByPeriod>>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/sales_by_period/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get sales by period error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des ventes par période" };
  }
}

export async function getSalesByCategory(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<PaginatedResponse<SalesByCategory>>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/sales_by_category/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get sales by category error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des ventes par catégorie" };
  }
}

export async function getSalesByPaymentMethod(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<PaginatedResponse<SalesByPaymentMethod>>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/sales_by_payment_method/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get sales by payment method error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des ventes par méthode de paiement" };
  }
}

export async function getTopProducts(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<PaginatedResponse<TopProduct>>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/top_products/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get top products error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des meilleurs produits" };
  }
}

export async function getTopCustomers(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<PaginatedResponse<TopCustomer>>> {
  try {
    const params = buildReportParams(filters, { limit: filters?.limit });

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/top_customers/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get top customers error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des meilleurs clients" };
  }
}

export async function getStockStats(
  accessToken: string,
  organizationId: string
): Promise<ApiResponse<StockStats>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/stock/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get stock stats error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des statistiques de stock" };
  }
}

export async function getCashbookStats(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<CashbookStats>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/cashbook/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get cashbook stats error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des statistiques de caisse" };
  }
}

export async function getCashFlow(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<PaginatedResponse<CashFlowByPeriod>>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/cash_flow/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get cash flow error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du flux de trésorerie" };
  }
}

export async function getCustomerStats(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<CustomerStats>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/customers/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get customer stats error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des statistiques clients" };
  }
}

// =============================================================================
// CRÉANCES CLIENTS (BALANCE ÂGÉE)
// =============================================================================

// Les tranches et leurs libellés vivent dans `lib/reports/aging.ts` : un
// fichier `"use server"` n'exporte que des fonctions asynchrones, et l'objet
// des libellés faisait échouer le rendu de TOUT le tableau de bord.
// Le TYPE, lui, peut rester ici : il est effacé à la compilation.

/**
 * Une ligne par devise. Les montants ne s'additionnent JAMAIS entre devises :
 * seul `total_primary` du rapport porte une conversion, et il est nommé
 * explicitement comme tel.
 */
export interface ReceivablesByCurrency extends Record<AgingBucket, string> {
  currency: string;
  total: string;
}

export interface ReceivablesDebtor {
  customer_id: string;
  customer_name: string;
  /**
   * Le téléphone du client, rendu par le serveur.
   *
   * On relance au téléphone, pas par la pensée : cet écran n'en portait aucun,
   * et il fallait ouvrir la fiche du client pour en trouver un.
   */
  customer_phone: string;
  currency: string;
  amount_due: string;
  invoice_count: number;
  /** Ancienneté de la plus vieille facture, en jours (négatif = pas échue). */
  oldest_days: number;
  overdue_amount: string;
}

export interface ReceivablesReport {
  as_of: string;
  buckets: AgingBucket[];
  by_currency: ReceivablesByCurrency[];
  by_customer: ReceivablesDebtor[];
  invoice_count: number;
  debtor_count: number;
  total_primary: string;
  overdue_primary: string;
  primary_currency: string;
}

export async function getReceivablesReport(
  accessToken: string,
  organizationId: string
): Promise<ApiResponse<ReceivablesReport>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/receivables/`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get receivables error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des créances" };
  }
}

// =============================================================================
// RAPPORT FINANCIER PAR ENTREPÔT
// =============================================================================

/**
 * Une ligne du rapport par entrepôt.
 *
 * ⚠ `result` valait les ventes TTC moins TOUTES les dépenses, brouillons
 * compris : c'est le défaut que les marchands ont signalé. Il vaut désormais
 * le bénéfice NET (brut moins charges payées), et `expenses_*` les seules
 * charges, pour les terminaux déjà en service qui lisent encore ces noms.
 */
export interface WarehouseReportRow {
  warehouse_id: string;
  warehouse_name: string;
  warehouse_code: string;
  sales_count: number;
  /** Facturé TTC. */
  sales_total: string;
  gross_profit: string;
  charges_count: number | null;
  charges_total: string | null;
  expenses_count: number | null;
  expenses_total: string | null;
  cash_in: string;
  cash_out: string;
  cash_net: string;
  stock_value: string;
  net_profit: string | null;
  result: string | null;
}

export interface WarehouseReport {
  currency: string;
  period: { start: string; end: string };
  warehouses: WarehouseReportRow[];
  /**
   * ⚠ LE TOTAL PEUT DÉPASSER LA SOMME DES LIGNES, et ce n'est pas une erreur.
   *
   * Une vente sans entrepôt, une charge d'établissement, un apport sans tiroir
   * n'entrent dans aucune ligne : les imputer à un dépôt gonflerait celui-là,
   * les imputer à tous ferait dépasser le total. L'écran DIT l'écart plutôt
   * que de laisser le lecteur refaire l'addition.
   */
  total: Omit<WarehouseReportRow, "warehouse_id" | "warehouse_name" | "warehouse_code"> & {
    /** Pourquoi le net n'est pas calculé (filtre utilisateur, vendeur borné). */
    net_profit_unavailable_reason?: string | null;
  };
}

export async function getWarehouseReport(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<WarehouseReport>> {
  try {
    const params = buildReportParams(filters);
    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/by-warehouse/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get warehouse report error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du rapport par entrepôt" };
  }
}

// =============================================================================
// RAPPORT JOURNALIER DE CAISSE
// =============================================================================

export interface DailyCashReport {
  date: string;
  opening_balance: string;
  closing_balance: string;
  total_sales: string;
  total_sales_count: number;
  cash_sales: string;
  mobile_money_sales: string;
  card_sales: string;
  credit_sales: string;
  debt_collections: string;
  expenses: string;
  expenses_count: number;
  net_cash_flow: string;
}

export interface DailyCashMovement {
  id: string;
  time: string;
  type: string;
  type_display: string;
  description: string;
  reference: string | null;
  amount: string;
  direction: string;
  balance_after: string;
}

export interface DailyCashReportResponse {
  report: DailyCashReport;
  movements: PaginatedResponse<DailyCashMovement>;
}

export async function getDailyCashReport(
  accessToken: string,
  organizationId: string,
  date?: string,
  page?: number,
  /** Le périmètre de la page : sans lui, ce rapport montrait tous les dépôts. */
  scope?: Pick<ReportFilters, "warehouse" | "user">
): Promise<ApiResponse<DailyCashReportResponse>> {
  try {
    const params = buildReportParams(scope, { date, page, page_size: 20 });

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/daily_cash_report/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get daily cash report error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du rapport journalier" };
  }
}

// =============================================================================
// BÉNÉFICES ET MARGES
// =============================================================================

/** Une catégorie de charge et ce qu'elle a coûté sur la période. */
export interface ChargeParCategorie {
  category_id: string;
  name: string;
  amount: string;
  count: number;
}

/** Une sortie de caisse qui ne réduit PAS le bénéfice (achat, retrait…). */
export interface SortieHorsBenefice {
  key: string;
  label: string;
  amount: string;
  count: number;
}

/**
 * Le bénéfice de la période, brut et net séparés.
 *
 * ⚠ Les noms d'origine gardent leur place avec un sens corrigé : CA et coût
 * NETS des retours, `total_expenses` = les seules CHARGES payées (jamais un
 * achat de marchandises, un retrait du propriétaire, un équipement, ni une
 * dépense non payée). Le net vaut `null` sous un filtre utilisateur et pour
 * qui ne voit que ses ventes : la raison est dans
 * `net_profit_unavailable_reason`.
 */
export interface ProfitMargins {
  currency?: string;
  total_revenue: string;
  total_cost: string;
  gross_profit: string;
  gross_margin_percentage: string | null;
  sales_revenue?: string;
  sales_cost?: string;
  sales_count?: number;
  returns_revenue?: string;
  returns_cost_restocked?: string;
  returns_count?: number;
  lines_without_cost?: number;
  total_expenses: string | null;
  charges_count?: number | null;
  charges_by_category?: ChargeParCategorie[];
  hors_benefice?: SortieHorsBenefice[];
  charges_non_reparties?: string | null;
  charges_etablissement_exclues?: boolean;
  net_profit: string | null;
  net_margin_percentage: string | null;
  net_profit_unavailable_reason?: string | null;
}

export interface ProductProfit {
  product_id: string;
  product_name: string;
  product_sku: string;
  /** Quantité vendue (décimale possible, API en string) */
  quantity_sold: number | string;
  /** La même, ventilée gros/détail : « 10 casiers + 5 bouteilles » */
  quantity_display?: string;
  /** Unités de détail par contenant, `null` pour un produit vendu à l'unité */
  packaging_factor?: number | null;
  /** Quantité rendue par des retours approuvés sur la période. */
  quantity_returned?: string;
  total_revenue: string;
  total_cost: string;
  profit: string;
  /** `null` quand le produit n'a pas de CA à rapporter (tout est revenu). */
  margin_percentage: string | null;
}

export async function getProfitMargins(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<ProfitMargins>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/profit_margins/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get profit margins error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des marges" };
  }
}

export async function getProductProfits(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<PaginatedResponse<ProductProfit>>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/product_profits/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get product profits error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des bénéfices par produit" };
  }
}

// =============================================================================
// STOCKS DÉTAILLÉS
// =============================================================================

export interface StockDetail {
  product_id: string;
  product_name: string;
  product_sku: string;
  category_name: string | null;
  current_stock: string;
  /** Stock dans les termes du marchand : « 12 cartons + 3 bouteilles » */
  stock_display?: string;
  /** Contenants scellés et unités isolées, lus sur les compteurs du stock */
  stock_packages?: string | null;
  stock_loose?: string | null;
  reserved_stock: string;
  /** Réservé en unité de détail nommée, jamais traduit en contenants */
  reserved_display?: string;
  available_stock: string;
  /** Disponible dans les mêmes termes que `stock_display` */
  available_display?: string;
  /** Unités de détail par contenant, `null` pour un produit vendu à l'unité */
  packaging_factor?: number | null;
  min_stock_level: string | null;
  cost_price: string | null;
  stock_value: string;
  status: "available" | "low_stock" | "out_of_stock";
}

export interface StockMovementSummary {
  total_in: string;
  total_out: string;
  sales_out: string;
  adjustments_in: string;
  adjustments_out: string;
  transfers_in: string;
  transfers_out: string;
  returns_in: string;
}

export async function getStockDetails(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters & { status?: "low" | "out" | "available" }
): Promise<ApiResponse<PaginatedResponse<StockDetail>>> {
  try {
    const params = buildReportParams(filters, { status: filters?.status });

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/stock_details/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get stock details error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des détails du stock" };
  }
}

export async function getStockMovementsSummary(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<StockMovementSummary>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/stock_movements_summary/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get stock movements summary error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération du résumé des mouvements" };
  }
}

// Approvisionnements par produit (dictionnaire product_id -> quantity)
/**
 * Approvisionnement d'un produit sur la période.
 *
 * `quantity` reste le total en unité de détail ; `display` le rend dans les
 * termes de la réception (« 10 cartons + 5 bouteilles »), reconstitué depuis la
 * saisie figée sur chaque mouvement et non depuis une division du total.
 */
export interface ProductSupply {
  quantity: number;
  display: string;
  packages: number | null;
  loose: number | null;
}

export type ProductSupplies = Record<string, ProductSupply>;

export async function getProductSupplies(
  accessToken: string,
  organizationId: string,
  filters?: ReportFilters
): Promise<ApiResponse<ProductSupplies>> {
  try {
    const params = buildReportParams(filters);

    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/product_supplies/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Reports] Get product supplies error:", getErrorBody(error) || (error as Error)?.message);
    return { success: false, message: "Erreur lors de la récupération des approvisionnements" };
  }
}

// =============================================================================
// EXPORT
// =============================================================================

/**
 * Les huit onglets, tels que le serveur les nomme.
 *
 * Ce sont les clés de `TAB_BUILDERS` (`backend/apps/reports/exports.py`) : une
 * faute de frappe ici répondrait 400 en nommant les huit onglets, ce qui est
 * exactement ce qu'on veut d'un refus.
 */
export type ReportTab =
  | "overview"
  | "daily-cash"
  | "sales"
  | "products"
  | "customers"
  | "stock"
  | "profits"
  | "user-activity"
  /**
   * Les créances ne sont pas un onglet de la page : elles ont leur propre
   * rubrique. Elles passent par le même registre pour porter la même marque
   * que les huit autres documents, et le terminal reçoit le même fichier.
   */
  | "receivables"
  | "by-warehouse";

export interface ReportExportFilters
  extends Omit<ReportFilters, "limit" | "page" | "page_size" | "group_by"> {
  /** Élargi comme celui du builder : « Par utilisateur » accepte `hour`. */
  group_by?: string;
  /**
   * Le filtre du PÉRIMÈTRE, sauf sur « Par utilisateur » où il est le SUJET de
   * l'onglet : le serveur n'a qu'un paramètre pour les deux, c'est donc à
   * l'appelant de ne passer que le bon (`filtresExport` de la page).
   */
  user?: string;
  /** La date propre au rapport journalier. */
  date?: string;
  /** Le filtre d'état de l'onglet Stock. */
  status?: string;
}

/**
 * Télécharge un onglet de « Rapports & Statistiques ».
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LE DOCUMENT EST FABRIQUÉ PAR LE SERVEUR, ET C'EST TOUT L'INTÉRÊT.        │
 * │                                                                          │
 * │ Le back-office traçait sa propre mise en page, puis a ouvert un onglet   │
 * │ pour appeler `window.print()` : le marchand tombait sur la boîte         │
 * │ d'impression du navigateur, et rien ne se téléchargeait. Le terminal,    │
 * │ lui, produisait un vrai fichier. Un même rapport donnait donc deux       │
 * │ documents.                                                               │
 * │                                                                          │
 * │ Ici les deux surfaces ne font plus que télécharger des octets, et        │
 * │ l'export porte le PÉRIMÈTRE ENTIER là où les deux clients n'exportaient  │
 * │ que les vingt lignes affichées.                                          │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Aucune pagination transmise : `page` et `page_size` produiraient un fichier
 * qui ne dit pas ce que son titre annonce.
 */
export async function exportStatistics(
  accessToken: string,
  organizationId: string,
  format: ExportFormat,
  tab: ReportTab,
  filters: ReportExportFilters = {}
): Promise<ExportFile> {
  return fetchExportFile(
    "/reports/statistics/export/",
    accessToken,
    organizationId,
    format,
    {
      tab,
      period: filters.period,
      date_from: filters.date_from,
      date_to: filters.date_to,
      group_by: filters.group_by,
      warehouse: filters.warehouse,
      user: filters.user,
      date: filters.date,
      status: filters.status,
    }
  );
}

// =============================================================================
// MA JOURNÉE
// =============================================================================

/**
 * La portée de « Ma journée » : les paramètres de `parametresDeLaJournee`
 * (`@vente-facile/core`). Sans aucun : mes opérations.
 */
export interface MyDayScopeParams {
  warehouse?: string;
  all_warehouses?: "1";
  user?: string;
  all_users?: "1";
}

/** Une vente du jour. Les montants restent dans la devise de SA facture. */
export interface MyDaySaleLine {
  id: string;
  reference: string;
  /** Heure locale, « 14:07 ». */
  time: string;
  customer: string | null;
  seller: string | null;
  status: string;
  currency: string;
  total: string;
  amount_due: string;
}

export interface MyDayStockLine {
  id: string;
  time: string;
  product: string;
  type: string;
  label: string;
  /** Déjà lisible : « 2 BOITES + 5 AMPOULES ». */
  quantity: string;
  direction: "in" | "out";
  warehouse: string | null;
  author: string | null;
}

/**
 * La journée, telle que `/reports/statistics/my-day/` la rend. Les relevés sont
 * en devise PRINCIPALE (`currency`), convertis au taux figé de chaque pièce.
 */
export interface MyDayReport {
  date: string;
  as_of: string;
  currency: string;
  scope: {
    kind: "moi" | "equipe" | "membre";
    label: string;
    user: string | null;
    warehouse: string | null;
    all_warehouses: boolean;
  };
  can_list_sales: boolean;
  sales: {
    count: number;
    total: string;
    on_credit: string;
    on_credit_count: number;
    /** `null` : le lecteur n'a pas le droit de lire les ventes. */
    lines: MyDaySaleLine[] | null;
    truncated: boolean;
  };
  payments: {
    count: number;
    /** Les billets REMIS, tous moyens confondus. */
    total: string;
    /** La monnaie rendue : elle sort de la caisse. */
    change: string;
    /** Ce qui reste au tiroir : remis moins monnaie rendue. */
    net: string;
    by_method: { method: string; count: number; total: string }[];
  };
  expenses: { count: number; total: string; paid: string };
  cash: { cash_in: string; cash_out: string; net: string };
  /** Seaux d'une heure, vides compris, jusqu'à l'heure courante. */
  hours: { hour: string; count: number; total: string }[];
  /** `null` : le lecteur n'a pas le droit de lire les mouvements de stock. */
  stock: {
    count: number;
    by_type: { type: string; label: string; count: number }[];
    lines: MyDayStockLine[];
    truncated: boolean;
  } | null;
}

export interface MyDayResponse {
  success: boolean;
  data?: MyDayReport;
  /** La phrase du serveur : un refus de portée se lit tel quel. */
  message?: string;
  code?: string;
}

function parametresDePortee(portee: MyDayScopeParams): URLSearchParams {
  const params = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(portee)) {
    if (valeur) params.set(cle, valeur);
  }
  return params;
}

export async function getMyDay(
  accessToken: string,
  organizationId: string,
  portee: MyDayScopeParams = {}
): Promise<MyDayResponse> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/reports/statistics/my-day/?${parametresDePortee(portee).toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    return { success: true, data: response.data };
  } catch (error: unknown) {
    const corps = getErrorBody(error);
    return {
      success: false,
      message: formatApiErrorBody(corps, "La journée n'a pas pu être chargée."),
      code: codeDuCorps(corps),
    };
  }
}

/** Le rapport de la journée : la même portée que l'écran, trois formats. */
export async function exportMyDay(
  accessToken: string,
  organizationId: string,
  format: ExportFormat,
  portee: MyDayScopeParams = {}
): Promise<ExportFile> {
  return fetchExportFile(
    "/reports/statistics/my-day-export/",
    accessToken,
    organizationId,
    format,
    { ...portee }
  );
}
