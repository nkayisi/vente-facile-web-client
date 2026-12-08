"use server";

import type { NatureDepense } from "@vente-facile/core";
import { revalidatePath } from "next/cache";
import axios from "@/lib/auth/api-helper";
import { formatAxiosErrorMessage, getErrorBody } from "@/lib/api/drf-error";
import {
  fetchExportFile,
  type ExportFile,
  type ExportFormat,
} from "@/lib/export/fetch-export";

const API_BASE_URL =
  process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8005/api/v1";

// =============================================================================
// TYPES
// =============================================================================

export interface IncomeCategory {
  id: string;
  name: string;
  code: string;
  description: string;
  color: string;
  icon: string;
  is_active: boolean;
  movement_count?: number;
  total_amount?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreateIncomeCategoryData {
  name: string;
  code?: string;
  description?: string;
  color?: string;
  icon?: string;
  is_active?: boolean;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  code: string;
  description: string;
  color: string;
  icon: string;
  is_active: boolean;
  /**
   * Ce que la catégorie fait au bénéfice : seule une `charge` réduit le
   * bénéfice net. Absente d'un serveur antérieur : elle vaut charge.
   */
  nature?: NatureDepense;
  nature_display?: string;
  /** Une nature que le nom évoque, à confirmer par le propriétaire. */
  nature_proposee?: NatureDepense | null;
  budget_monthly: string;
  expense_count?: number;
  total_spent?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreateExpenseCategoryData {
  name: string;
  code?: string;
  description?: string;
  color?: string;
  icon?: string;
  is_active?: boolean;
  budget_monthly?: string;
  /**
   * ⚠ En modification, ne l'envoyer QUE si elle a changé (`natureAEnvoyer`) :
   * c'est une écriture explicite de la nature qui tranche la proposition.
   */
  nature?: NatureDepense;
}

export interface Expense {
  id: string;
  reference: string;
  category: string;
  category_name: string;
  category_color: string;
  warehouse: string | null;
  warehouse_name: string | null;
  description: string;
  amount: string;
  /** Devise réelle de la dépense (peut différer de la devise principale). */
  currency: string;
  /** Unités de devise principale pour 1 unité de `currency`. Résolu serveur. */
  exchange_rate: string;
  status: "draft" | "pending" | "approved" | "paid" | "rejected" | "cancelled";
  beneficiary: string;
  payment_method: string | null;
  payment_method_name: string | null;
  payment_reference: string;
  expense_date: string;
  due_date: string | null;
  paid_date: string | null;
  is_recurring: boolean;
  recurrence_period: string;
  notes: string;
  attachment: string | null;
  created_by: string;
  created_by_name: string;
  approved_by: string | null;
  approved_by_name: string | null;
  cash_movements?: CashMovement[];
  created_at: string;
  updated_at?: string;
}

export interface CreateExpenseData {
  category: string;
  description: string;
  amount: string;
  /** Devise de saisie. Omise ⇒ devise principale. Le taux est résolu serveur. */
  currency?: string;
  warehouse?: string | null;
  beneficiary?: string;
  payment_method?: string;
  payment_reference?: string;
  expense_date: string;
  due_date?: string;
  is_recurring?: boolean;
  recurrence_period?: string;
  notes?: string;
}

export interface CashMovement {
  id: string;
  reference: string;
  direction: "in" | "out";
  direction_display: string;
  movement_type: string;
  movement_type_display: string;
  amount: string;
  signed_amount: string;
  description: string;
  payment_method: string | null;
  payment_method_name: string | null;
  income_category: string | null;
  income_category_name: string | null;
  income_category_color: string | null;
  expense_category: string | null;
  expense_category_name: string | null;
  expense_category_color: string | null;
  sale: string | null;
  sale_reference: string | null;
  expense: string | null;
  expense_reference: string | null;
  customer: string | null;
  customer_name: string | null;
  supplier: string | null;
  supplier_name: string | null;
  currency: string;
  exchange_rate: string;
  balance_after: string;
  /**
   * Le solde de SA devise après ce mouvement, calculé par le serveur sur la
   * journée entière (Σ entrées − Σ sorties). Porté par le seul rapport
   * journalier ; il remplace `balance_after`, faux après une vente rejouée
   * hors ligne, une annulation, ou pour un rôle borné.
   */
  running_balance?: string | null;
  movement_date: string;
  is_cancelled: boolean;
  notes?: string;
  cancelled_at?: string | null;
  cancelled_by?: string | null;
  cancelled_by_name?: string | null;
  cancel_reason?: string;
  created_by: string;
  created_by_name: string;
  created_at: string;
  /**
   * La caisse dont les billets sont sortis. Portée par les seuls mouvements
   * d'une fiche de dépense (`ExpenseCashMovementSerializer`), vide pour un
   * paiement qui ne touche à aucun tiroir.
   */
  register_name?: string | null;
}

export interface CreateCashMovementData {
  direction: "in" | "out";
  movement_type: string;
  amount: string;
  /** Devise de saisie. Omise ⇒ devise principale. Le taux est résolu serveur. */
  currency?: string;
  description: string;
  payment_method?: string;
  income_category?: string;
  expense_category?: string;
  customer?: string;
  supplier?: string;
  movement_date: string;
  notes?: string;
}

/** Solde + totaux du jour d'UNE devise (jamais de somme inter-devises). */
export interface CurrencyBalance {
  currency: string;
  balance: string;
  today_in: string;
  today_out: string;
  today_net: string;
}

/** Ouverture / entrées / sorties / clôture d'UNE devise sur une période. */
export interface CurrencyReportRow {
  currency: string;
  opening_balance: string;
  total_in: string;
  total_out: string;
  net: string;
  closing_balance: string;
}

export interface CashBalance {
  /** Solde de caisse ventilé PAR DEVISE (source de vérité pour l'affichage). */
  by_currency: CurrencyBalance[];
  /** Scalaires = devise principale uniquement (rétro-compat). */
  currency: string;
  balance: string;
  today_in: string;
  today_out: string;
  today_net: string;
}

export interface CashSummary {
  currency: string;
  total_in: string;
  total_out: string;
  net: string;
  count: number;
  by_currency: Array<{
    currency: string;
    total_in: string;
    total_out: string;
    net: string;
    count: number;
  }>;
  by_type: Array<{
    currency: string;
    movement_type: string;
    direction: string;
    total: string;
    count: number;
  }>;
  by_day: Array<{
    day: string;
    currency: string;
    total_in: string;
    total_out: string;
    count: number;
  }>;
}

/**
 * Une période du détail (un jour, ou un mois), DÉJÀ pivotée par le serveur :
 * chaque devise du rapport, zéros compris, son solde reporté.
 */
export interface PeriodeDeCaisse {
  key: string;
  label: string;
  by_currency: Record<
    string,
    { total_in: string; total_out: string; net: string; balance: string; count: number }
  >;
}

export interface DailyReport {
  date: string;
  currency: string;
  opening_balance: string;
  closing_balance: string;
  total_in: string;
  total_out: string;
  net: string;
  /** Les devises du rapport, une colonne chacune : la principale en tête. */
  currencies: string[];
  by_currency: CurrencyReportRow[];
  by_type: Array<{
    currency: string;
    movement_type: string;
    direction: string;
    total: string;
    count: number;
  }>;
  movements: {
    results: CashMovement[];
    count: number;
    page: number;
    page_size: number;
    total_pages: number;
  };
}

export interface MonthlyReport {
  year: number;
  month: number;
  currency: string;
  opening_balance: string;
  closing_balance: string;
  total_in: string;
  total_out: string;
  net: string;
  count: number;
  /** Les devises du rapport, une colonne chacune : la principale en tête. */
  currencies: string[];
  by_currency: CurrencyReportRow[];
  /** Le détail par période, une colonne par devise : ce que l'écran affiche. */
  periods: PeriodeDeCaisse[];
  by_day: Array<{
    day: string;
    currency: string;
    total_in: string;
    total_out: string;
    count: number;
  }>;
  by_type: Array<{
    currency: string;
    movement_type: string;
    direction: string;
    total: string;
    count: number;
  }>;
  expense_by_category: Array<{
    currency: string;
    expense__category__name: string;
    expense__category__color: string;
    total: string;
    count: number;
  }>;
}

export interface AnnualReport {
  year: number;
  currency: string;
  opening_balance: string;
  closing_balance: string;
  total_in: string;
  total_out: string;
  net: string;
  count: number;
  /** Les devises du rapport, une colonne chacune : la principale en tête. */
  currencies: string[];
  by_currency: CurrencyReportRow[];
  /** Le détail par période, une colonne par devise : ce que l'écran affiche. */
  periods: PeriodeDeCaisse[];
  by_month: Array<{
    month: string;
    currency: string;
    total_in: string;
    total_out: string;
    count: number;
  }>;
  by_type: Array<{
    currency: string;
    movement_type: string;
    direction: string;
    total: string;
    count: number;
  }>;
  expense_by_category: Array<{
    currency: string;
    expense__category__name: string;
    expense__category__color: string;
    total: string;
    count: number;
  }>;
}

export interface CustomReport {
  date_from: string;
  date_to: string;
  currency: string;
  opening_balance: string;
  closing_balance: string;
  total_in: string;
  total_out: string;
  net: string;
  count: number;
  /** Les devises du rapport, une colonne chacune : la principale en tête. */
  currencies: string[];
  by_currency: CurrencyReportRow[];
  /** Le détail par période, une colonne par devise : ce que l'écran affiche. */
  periods: PeriodeDeCaisse[];
  by_day: Array<{
    day: string;
    currency: string;
    total_in: string;
    total_out: string;
    count: number;
  }>;
  by_type: Array<{
    currency: string;
    movement_type: string;
    direction: string;
    total: string;
    count: number;
  }>;
  expense_by_category: Array<{
    currency: string;
    expense__category__name: string;
    expense__category__color: string;
    total: string;
    count: number;
  }>;
}

/** Le style d'une ligne du bilan, qui décide de son relief. */
export type StyleDeBilan = "line" | "detail" | "total" | "grand_total";

/** Une ligne d'une vue du bilan (Actif, Passif, Synthèse). */
export interface BilanRow {
  key: string;
  label: string;
  style: StyleDeBilan;
  /** Un montant par devise ; `null` par devise sur l'écart de conversion. */
  amounts: Record<string, string | null> | null;
  /** Le nombre de mouvements ; `null` sur un solde. */
  count: number | null;
  /** Le montant en devise principale ; `null` quand un taux manque. */
  converted: string | null;
}

/** Les valeurs d'un solde ou d'un total du bilan. */
export interface BilanValeurs {
  amounts: Record<string, string | null>;
  count: number | null;
  converted: string | null;
}

/** Les tris du bilan, alphabétique par défaut. */
export type TriBilan = "alpha" | "montant_desc" | "montant_asc" | "comptoir" | "nombre";

/** L'Actif, le Passif et la Synthèse d'une fenêtre, une colonne par devise. */
export interface CashBilan {
  scope: "monthly" | "annual" | "custom";
  label: string;
  date_from: string;
  date_to: string;
  primary_currency: string;
  currencies: string[];
  /** La devise de la colonne convertie : la principale. */
  converted_currency: string;
  /** La colonne convertie n'existe que dès deux devises dans la fenêtre. */
  show_converted: boolean;
  tri: TriBilan;
  tri_label: string;
  tris: { value: TriBilan; label: string }[];
  opening: BilanValeurs;
  total_in: BilanValeurs;
  total_out: BilanValeurs;
  net: BilanValeurs;
  closing: BilanValeurs;
  conversion_gap: string | null;
  labels: { opening: string; net: string; closing: string };
  vues: { actif: BilanRow[]; passif: BilanRow[]; synthese: BilanRow[] };
}

/** Total des dépenses d'UNE devise (montant brut, jamais additionné aux autres). */
export interface ExpenseCurrencyTotal {
  currency: string;
  total: string;
  count: number;
}

export interface ExpenseStats {
  /** Code de la devise principale (celle de `total` / `total_primary`). */
  currency: string;
  /** Ventilation par devise : le détail réel, sans conversion. */
  by_currency: ExpenseCurrencyTotal[];
  /** Total converti en devise principale (chiffre comptable). */
  total_primary: string;
  /** Alias rétro-compat de `total_primary`. */
  total: string;
  count: number;
  by_category: Array<{
    currency: string;
    category__name: string;
    category__color: string;
    total: string;
    count: number;
  }>;
  by_month: Array<{
    month: string;
    currency: string;
    total: string;
    count: number;
  }>;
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

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// =============================================================================
// INCOME CATEGORIES
// =============================================================================

export async function getIncomeCategories(
  accessToken: string,
  organizationId: string,
  filters?: { is_active?: string; search?: string; page_size?: number }
): Promise<ApiResponse<PaginatedResponse<IncomeCategory>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.is_active) params.append("is_active", filters.is_active);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(
      `${API_BASE_URL}/income-categories/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    // Une LECTURE ne revalide rien : appelée à chaque frappe d'une recherche,
    // `revalidatePath` faisait re-rendre la page entière à chaque caractère.
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération des catégories",
    };
  }
}

export async function createIncomeCategory(
  accessToken: string,
  organizationId: string,
  data: CreateIncomeCategoryData
): Promise<ApiResponse<IncomeCategory>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/income-categories/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || getErrorBody(error)?.name?.[0] || "Erreur lors de la création",
    };
  }
}

export async function updateIncomeCategory(
  accessToken: string,
  organizationId: string,
  categoryId: string,
  data: Partial<CreateIncomeCategoryData>
): Promise<ApiResponse<IncomeCategory>> {
  try {
    const response = await axios.patch(
      `${API_BASE_URL}/income-categories/${categoryId}/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la mise à jour",
    };
  }
}


/**
 * ⚠ IL N'Y A PAS DE `deleteIncomeCategory` NI DE `deleteExpenseCategory`, ET
 * CE N'EST PAS UN OUBLI.
 *
 * Elles ont existé, sans le moindre appelant, et elles ont été retirées plutôt
 * que laissées en embuscade. Trois raisons qui se cumulent :
 *
 *  1. `ExpenseCategory` est `PROTECT`-référencée par `Expense` : supprimer une
 *     rubrique employée lève `ProtectedError`, donc un 500 - et toute rubrique
 *     qui vaut la peine d'être gérée est employée.
 *  2. `IncomeCategory` est `SET_NULL` : la suppression réussit et orpheline
 *     l'historique EN SILENCE. Les rapports par rubrique changent alors
 *     rétroactivement.
 *  3. Aucune des deux tables n'émet de pierre tombale au tirage
 *     (`apps/sync/pull.py`) : une suppression côté serveur n'atteindrait JAMAIS
 *     un terminal, où la rubrique resterait proposée à la saisie, pour toujours.
 *
 * Le levier est `is_active`, que `update*Category` porte : la rubrique quitte
 * les formulaires, l'historique la garde.
 */

// =============================================================================
// EXPENSE CATEGORIES
// =============================================================================

export async function getExpenseCategories(
  accessToken: string,
  organizationId: string,
  filters?: { is_active?: string; search?: string; page_size?: number; a_confirmer?: boolean }
): Promise<ApiResponse<PaginatedResponse<ExpenseCategory>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.is_active) params.append("is_active", filters.is_active);
    if (filters?.a_confirmer) params.append("a_confirmer", "1");
    if (filters?.search) params.append("search", filters.search);
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(
      `${API_BASE_URL}/expense-categories/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    // Une LECTURE ne revalide rien : appelée à chaque frappe d'une recherche,
    // `revalidatePath` faisait re-rendre la page entière à chaque caractère.
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération des catégories",
    };
  }
}

export async function createExpenseCategory(
  accessToken: string,
  organizationId: string,
  data: CreateExpenseCategoryData
): Promise<ApiResponse<ExpenseCategory>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/expense-categories/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || getErrorBody(error)?.name?.[0] || "Erreur lors de la création",
    };
  }
}

export async function updateExpenseCategory(
  accessToken: string,
  organizationId: string,
  categoryId: string,
  data: Partial<CreateExpenseCategoryData>
): Promise<ApiResponse<ExpenseCategory>> {
  try {
    const response = await axios.patch(
      `${API_BASE_URL}/expense-categories/${categoryId}/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la mise à jour",
    };
  }
}


// =============================================================================
// EXPENSES
// =============================================================================

export interface ExpenseFilters {
  status?: string;
  category?: string;
  currency?: string;
  date_from?: string;
  date_to?: string;
  search?: string;
  is_recurring?: string;
  page?: number;
  page_size?: number;
  warehouse?: string;
  user?: string;
}

export async function getExpenses(
  accessToken: string,
  organizationId: string,
  filters?: ExpenseFilters
): Promise<ApiResponse<PaginatedResponse<Expense>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.user) params.append("user", filters.user);
    if (filters?.currency) params.append("currency", filters.currency);
    if (filters?.category) params.append("category", filters.category);
    if (filters?.date_from) params.append("date_from", filters.date_from);
    if (filters?.date_to) params.append("date_to", filters.date_to);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.is_recurring) params.append("is_recurring", filters.is_recurring);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(
      `${API_BASE_URL}/expenses/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération des dépenses",
    };
  }
}

export async function getExpense(
  accessToken: string,
  organizationId: string,
  expenseId: string
): Promise<ApiResponse<Expense>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/expenses/${expenseId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération de la dépense",
    };
  }
}

export async function createExpense(
  accessToken: string,
  organizationId: string,
  data: CreateExpenseData
): Promise<ApiResponse<Expense>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/expenses/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    const errorData = getErrorBody(error);
    let errorMsg = "Erreur lors de la création de la dépense";
    if (errorData?.detail) errorMsg = errorData.detail;
    else if (errorData?.description) errorMsg = errorData.description[0];
    else if (errorData?.amount) errorMsg = errorData.amount[0];
    return { success: false, error: errorMsg };
  }
}

export async function updateExpense(
  accessToken: string,
  organizationId: string,
  expenseId: string,
  data: Partial<CreateExpenseData>
): Promise<ApiResponse<Expense>> {
  try {
    const response = await axios.patch(
      `${API_BASE_URL}/expenses/${expenseId}/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la mise à jour",
    };
  }
}

export async function deleteExpense(
  accessToken: string,
  organizationId: string,
  expenseId: string
): Promise<ApiResponse<null>> {
  try {
    await axios.delete(
      `${API_BASE_URL}/expenses/${expenseId}/`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la suppression",
    };
  }
}

export async function submitExpense(
  accessToken: string,
  organizationId: string,
  expenseId: string
): Promise<ApiResponse<Expense>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/expenses/${expenseId}/submit/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la soumission",
    };
  }
}

export async function approveExpense(
  accessToken: string,
  organizationId: string,
  expenseId: string
): Promise<ApiResponse<Expense>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/expenses/${expenseId}/approve/`,
      {},
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de l'approbation",
    };
  }
}

export async function rejectExpense(
  accessToken: string,
  organizationId: string,
  expenseId: string,
  reason?: string
): Promise<ApiResponse<Expense>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/expenses/${expenseId}/reject/`,
      { reason },
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors du rejet",
    };
  }
}

export async function payExpense(
  accessToken: string,
  organizationId: string,
  expenseId: string,
  data?: { payment_method?: string; payment_reference?: string }
): Promise<ApiResponse<Expense>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/expenses/${expenseId}/pay/`,
      data || {},
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors du paiement",
    };
  }
}

export async function cancelExpense(
  accessToken: string,
  organizationId: string,
  expenseId: string,
  reason?: string
): Promise<ApiResponse<Expense>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/expenses/${expenseId}/cancel/`,
      { reason },
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de l'annulation",
    };
  }
}

export async function getExpenseStats(
  accessToken: string,
  organizationId: string,
  filters?: { date_from?: string; date_to?: string }
): Promise<ApiResponse<ExpenseStats>> {
  try {
    const params = new URLSearchParams();
    if (filters?.date_from) params.append("date_from", filters.date_from);
    if (filters?.date_to) params.append("date_to", filters.date_to);

    const response = await axios.get(
      `${API_BASE_URL}/expenses/stats/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération des statistiques",
    };
  }
}

// =============================================================================
// CASH MOVEMENTS
// =============================================================================

export interface CashMovementFilters {
  direction?: string;
  movement_type?: string;
  currency?: string;
  date_from?: string;
  date_to?: string;
  search?: string;
  is_cancelled?: string;
  page?: number;
  page_size?: number;
  warehouse?: string;
  user?: string;
}

export async function getCashMovements(
  accessToken: string,
  organizationId: string,
  filters?: CashMovementFilters
): Promise<ApiResponse<PaginatedResponse<CashMovement>>> {
  try {
    const params = new URLSearchParams();
    if (filters?.direction) params.append("direction", filters.direction);
    if (filters?.warehouse) params.append("warehouse", filters.warehouse);
    if (filters?.user) params.append("user", filters.user);
    // ⚠ `currency` était DÉCLARÉ dans le type et jamais ajouté aux paramètres :
    // le filtre de devise du livre de caisse était inerte depuis son écriture,
    // et la page le passait pourtant. Même classe de défaut, un cran plus tôt.
    if (filters?.currency) params.append("currency", filters.currency);
    if (filters?.movement_type) params.append("movement_type", filters.movement_type);
    if (filters?.date_from) params.append("date_from", filters.date_from);
    if (filters?.date_to) params.append("date_to", filters.date_to);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.is_cancelled) params.append("is_cancelled", filters.is_cancelled);
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const response = await axios.get(
      `${API_BASE_URL}/cash-movements/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération des mouvements",
    };
  }
}

export async function createCashMovement(
  accessToken: string,
  organizationId: string,
  data: CreateCashMovementData
): Promise<ApiResponse<CashMovement>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/cash-movements/`,
      data,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    const errorData = getErrorBody(error);
    let errorMsg = "Erreur lors de la création du mouvement";
    if (errorData?.detail) errorMsg = errorData.detail;
    else if (errorData?.movement_type) errorMsg = errorData.movement_type[0];
    return { success: false, error: errorMsg };
  }
}

export async function cancelCashMovement(
  accessToken: string,
  organizationId: string,
  movementId: string,
  reason?: string
): Promise<ApiResponse<CashMovement>> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/cash-movements/${movementId}/cancel/`,
      { reason },
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de l'annulation",
    };
  }
}

export async function getCashBalance(
  accessToken: string,
  organizationId: string
): Promise<ApiResponse<CashBalance>> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/cash-movements/balance/`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération du solde",
    };
  }
}

export async function getCashSummary(
  accessToken: string,
  organizationId: string,
  filters?: { date_from?: string; date_to?: string }
): Promise<ApiResponse<CashSummary>> {
  try {
    const params = new URLSearchParams();
    if (filters?.date_from) params.append("date_from", filters.date_from);
    if (filters?.date_to) params.append("date_to", filters.date_to);

    const response = await axios.get(
      `${API_BASE_URL}/cash-movements/summary/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération du résumé",
    };
  }
}

export async function getDailyReport(
  accessToken: string,
  organizationId: string,
  date?: string,
  page?: number,
  pageSize?: number
): Promise<ApiResponse<DailyReport>> {
  try {
    const params = new URLSearchParams();
    if (date) params.append("date", date);
    if (page) params.append("page", page.toString());
    if (pageSize) params.append("page_size", pageSize.toString());

    const response = await axios.get(
      `${API_BASE_URL}/cash-movements/daily-report/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération du rapport",
    };
  }
}

export async function getMonthlyReport(
  accessToken: string,
  organizationId: string,
  year?: number,
  month?: number
): Promise<ApiResponse<MonthlyReport>> {
  try {
    const params = new URLSearchParams();
    if (year) params.append("year", year.toString());
    if (month) params.append("month", month.toString());

    const response = await axios.get(
      `${API_BASE_URL}/cash-movements/monthly-report/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération du rapport",
    };
  }
}

export async function getAnnualReport(
  accessToken: string,
  organizationId: string,
  year?: number
): Promise<ApiResponse<AnnualReport>> {
  try {
    const params = new URLSearchParams();
    if (year) params.append("year", year.toString());

    const response = await axios.get(
      `${API_BASE_URL}/cash-movements/annual-report/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: getErrorBody(error)?.detail || "Erreur lors de la récupération du rapport annuel",
    };
  }
}

export async function getCustomReport(
  accessToken: string,
  organizationId: string,
  dateFrom: string,
  dateTo: string
): Promise<ApiResponse<CustomReport>> {
  try {
    const params = new URLSearchParams();
    params.append("date_from", dateFrom);
    params.append("date_to", dateTo);

    const response = await axios.get(
      `${API_BASE_URL}/cash-movements/custom-report/?${params.toString()}`,
      { headers: getHeaders(accessToken, organizationId) }
    );
    revalidatePath("/dashboard/cashbook");
    return { success: true, data: response.data };
  } catch (error: unknown) {
    // Le refus d'une fenêtre est un message de CHAMP (`date_to` : « La date de
    // fin doit suivre la date de début. »), pas un `detail` : le lire seul
    // rendait un message générique qui ne disait pas quoi corriger.
    return {
      success: false,
      error: formatAxiosErrorMessage(error, "Erreur lors de la récupération du rapport personnalisé"),
    };
  }
}

/**
 * L'Actif, le Passif et la Synthèse d'un mois, d'une année ou d'une période :
 * `params` porte la portée, sa fenêtre et le tri. Les trois vues arrivent
 * ensemble.
 */
export async function getCashBilan(
  accessToken: string,
  organizationId: string,
  params: Record<string, string | undefined>
): Promise<ApiResponse<CashBilan>> {
  try {
    const response = await axios.get(`${API_BASE_URL}/cash-movements/bilan/`, {
      headers: getHeaders(accessToken, organizationId),
      params: Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== undefined && v !== "")
      ),
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      error: formatAxiosErrorMessage(error, "Le bilan n'a pas pu être chargé."),
    };
  }
}

/**
 * Télécharge un rapport de caisse, en PDF, classeur ou CSV.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LES QUATRE RAPPORTS ÉTAIENT DESSINÉS DANS LE NAVIGATEUR.                │
 * │                                                                          │
 * │ Quatre fonctions jsPDF, leurs styles et leur bandeau tenus en phase à la │
 * │ main avec ceux du serveur. Et le journalier ne portait que la PAGE       │
 * │ affichée, sous une synthèse qui annonçait toute la journée.              │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
export async function exportCashReport(
  accessToken: string,
  organizationId: string,
  format: ExportFormat,
  params: Record<string, string | undefined>
): Promise<ExportFile> {
  return fetchExportFile(
    "/cash-movements/export-report/",
    accessToken,
    organizationId,
    format,
    params
  );
}
