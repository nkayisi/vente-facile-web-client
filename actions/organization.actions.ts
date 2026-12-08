"use server";

import { cookies } from "next/headers";
import axios from "@/lib/auth/api-helper";
import { formatAxiosErrorMessage, getErrorBody } from "@/lib/api/drf-error";
import { NOM_COOKIE_SUSPENSION } from "@/lib/auth/suspension";

const API_BASE_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8005/api/v1";

// Types pour les organisations
export type BusinessType = "boutique" | "supermarket" | "pharmacy" | "depot" | "restaurant" | "other";

export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  is_main: boolean;
  is_active: boolean;
  created_at: string;
}

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  decimal_places: number;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  business_type: BusinessType;
  business_type_display: string;
  logo?: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  tax_id?: string;
  rccm?: string;
  id_nat?: string;
  currency: string;
  timezone: string;
  is_active: boolean;
  default_currency_info?: CurrencyInfo;
  /**
   * Plafond de remise par ligne et sur le total, RÉSOLU par le serveur.
   *
   * Le POS le codait en dur à 50, valeur qui n'est que le DÉFAUT : un marchand
   * qui l'abaisse à 20 voyait le comptoir accepter 45 %, puis le serveur
   * refuser la vente entière après l'annonce du prix au client. Absent de la
   * réponse (backend antérieur), on retombe sur le même défaut que lui.
   */
  max_sale_discount_percent?: string | number;
  created_at: string;
}

export interface CreateOrganizationData {
  name: string;
  business_type: BusinessType;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  tax_id?: string;
  rccm?: string;
  id_nat?: string;
  currency?: string;
  timezone?: string;
}

interface OrganizationResponse {
  success: boolean;
  message?: string;
  data?: Organization;
  errors?: Record<string, string[]>;
}

interface OrganizationsListResponse {
  success: boolean;
  message?: string;
  data?: Organization[];
  errors?: Record<string, string>;
  errorCode?: string;
}

/**
 * Server Action pour récupérer les organisations de l'utilisateur
 */
/**
 * Efface le signal de suspension une fois que `OrganizationChecker` l'a traité.
 *
 * ⚠ Le cookie n'est qu'un TRANSPORT : resté posé, il serait relu à chaque rendu
 * du layout, et un rechargement dans les dix minutes rejouerait une suspension
 * déjà montrée. L'effacer re-rend le layout avec un signal vide, sans effet.
 */
export async function acquitterSuspension(): Promise<void> {
  (await cookies()).delete(NOM_COOKIE_SUSPENSION);
}

export async function getUserOrganizations(accessToken: string): Promise<OrganizationsListResponse> {
  try {
    console.log("[Server Action] Fetching user organizations");

    const response = await axios.get(`${API_BASE_URL}/organizations/`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
    });

    console.log("[Server Action] Organizations fetched successfully:", response.data.results?.length || 0);

    return {
      success: true,
      data: response.data.results || [],
    };
  } catch (error: unknown) {
    console.error("[Server Action] Get organizations error:", getErrorBody(error) || (error as Error)?.message);

    const errorCode = getErrorBody(error)?.code;
    const errorMessage = getErrorBody(error)?.detail || (error as Error)?.message || "Impossible de récupérer les organisations";

    return {
      success: false,
      message: errorMessage,
      errorCode: errorCode,
    };
  }
}

/**
 * Server Action pour créer une organisation
 */
export async function createOrganization(
  accessToken: string,
  data: CreateOrganizationData
): Promise<OrganizationResponse> {
  try {
    console.log("[Server Action] Creating organization:", {
      name: data.name,
      business_type: data.business_type,
      city: data.city,
    });

    const response = await axios.post(
      `${API_BASE_URL}/organizations/`,
      {
        name: data.name,
        business_type: data.business_type,
        email: data.email,
        phone: data.phone,
        address: data.address,
        city: data.city,
        country: data.country,
        tax_id: data.tax_id || "",
        rccm: data.rccm || "",
        id_nat: data.id_nat || "",
        currency: data.currency || "CDF",
        timezone: data.timezone || "Africa/Kinshasa",
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    console.log("[Server Action] Organization created successfully:", response.data.id);

    return {
      success: true,
      message: "Organisation créée avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Server Action] Create organization error:", getErrorBody(error) || (error as Error)?.message);

    // Gérer les erreurs de validation du backend
    const errorData = getErrorBody(error);
    if (errorData) {
      return {
        success: false,
        message: errorData.detail || "Erreur lors de la création de l'organisation",
        errors: errorData,
      };
    }

    return {
      success: false,
      message: (error as Error)?.message || "Une erreur est survenue lors de la création de l'organisation",
    };
  }
}

/**
 * Server Action pour récupérer le détail complet d'une organisation.
 * Contrairement à la liste (OrganizationListSerializer, allégée), ce endpoint
 * renvoie tous les champs (email, phone, address, etc.) via OrganizationDetailSerializer.
 */
export async function getOrganization(
  accessToken: string,
  organizationId: string
): Promise<OrganizationResponse> {
  try {
    const response = await axios.get(`${API_BASE_URL}/organizations/${organizationId}/`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Organization-ID": organizationId,
      },
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    console.error("[Server Action] Get organization error:", getErrorBody(error) || (error as Error)?.message);
    return {
      success: false,
      message:
        getErrorBody(error)?.detail ||
        (error as Error)?.message ||
        "Impossible de récupérer les informations de l'établissement",
    };
  }
}

// Champs modifiables de l'établissement. business_type (type d'activité), slug et
// currency (devise principale) sont volontairement exclus : non modifiables après création.
export interface UpdateOrganizationData {
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
  tax_id?: string;
  rccm?: string;
  id_nat?: string;
  timezone?: string;
}

/**
 * Server Action pour modifier les informations d'une organisation (établissement).
 * Utilise PATCH /organizations/{id}/ (OrganizationUpdateSerializer côté backend).
 * Nécessite le rôle manager+ (IsTenantAdmin).
 */
export async function updateOrganization(
  accessToken: string,
  organizationId: string,
  data: UpdateOrganizationData
): Promise<OrganizationResponse> {
  try {
    console.log("[Server Action] Updating organization:", organizationId);

    const response = await axios.patch(
      `${API_BASE_URL}/organizations/${organizationId}/`,
      data,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Organization-ID": organizationId,
        },
      }
    );

    console.log("[Server Action] Organization updated successfully:", response.data.id);

    return {
      success: true,
      message: "Établissement mis à jour avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Server Action] Update organization error:", getErrorBody(error) || (error as Error)?.message);

    const errorData = getErrorBody(error);
    if (errorData) {
      return {
        success: false,
        message: errorData.detail || "Erreur lors de la mise à jour de l'établissement",
        errors: errorData,
      };
    }

    return {
      success: false,
      message: (error as Error)?.message || "Une erreur est survenue lors de la mise à jour de l'établissement",
    };
  }
}

/**
 * Le logo prêt à imprimer, rendu par le SERVEUR en dataURL PNG.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LE NAVIGATEUR NE CHARGE PLUS LE LOGO LUI-MÊME.                          │
 * │                                                                          │
 * │ Il le dessinait dans un `canvas` depuis son URL publique, ce qui exige   │
 * │ les en-têtes CORS de `/media/` - or le navigateur n'appelle plus jamais  │
 * │ l'API en direct, et rien n'oblige la production à les porter. L'échec    │
 * │ rendait `null`, et le logo de la plateforme était imprimé à la place :   │
 * │ un logo envoyé ne sortait nulle part, sans que rien ne le dise.          │
 * │ `GET /organizations/{id}/receipt-logo/` rend l'image déjà réduite, en    │
 * │ PNG sur fond blanc : aucune origine à croiser, aucun format à deviner.   │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * `null` veut dire « pas de logo » : le ticket sort sans logo.
 */
export interface ReceiptLogo {
  dataUrl: string;
  format: "PNG";
  aspectRatio: number;
}

export async function getReceiptLogo(
  accessToken: string,
  organizationId: string
): Promise<{ success: boolean; data: ReceiptLogo | null }> {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/organizations/${organizationId}/receipt-logo/`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "X-Organization-ID": organizationId,
        },
      }
    );
    const corps = response.data as {
      path?: string | null;
      data_url?: string;
      width?: number;
      height?: number;
    };
    if (!corps?.path || !corps.data_url || !corps.width || !corps.height) {
      return { success: true, data: null };
    }
    return {
      success: true,
      data: { dataUrl: corps.data_url, format: "PNG", aspectRatio: corps.width / corps.height },
    };
  } catch (error: unknown) {
    console.error("[Organization] Receipt logo error:", getErrorBody(error) || (error as Error)?.message);
    // Un logo indisponible ne doit jamais empêcher d'imprimer : le ticket
    // sortira sans logo, et le prochain écran réessaiera.
    return { success: false, data: null };
  }
}

/**
 * Envoie le logo de l'établissement (propriétaire seulement).
 *
 * Le serveur le réécrit en PNG d'au plus 600 px, sous un nom neuf : c'est ce
 * nom qui fait recharger le logo des tickets, sur le web comme au terminal.
 */
export async function uploadOrganizationLogo(
  accessToken: string,
  organizationId: string,
  logo: File
): Promise<OrganizationResponse> {
  try {
    const formData = new FormData();
    formData.append("logo", logo);
    const response = await axios.patch(
      `${API_BASE_URL}/organizations/${organizationId}/`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "multipart/form-data",
          "X-Organization-ID": organizationId,
        },
      }
    );
    return { success: true, message: "Logo enregistré", data: response.data };
  } catch (error: unknown) {
    const body = getErrorBody(error);
    console.error("[Organization] Upload logo error:", body || (error as Error)?.message);
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Le logo n'a pas pu être enregistré"),
      errors: body as OrganizationResponse["errors"],
    };
  }
}

/** Retire le logo : les tickets sortent alors sans logo. */
export async function removeOrganizationLogo(
  accessToken: string,
  organizationId: string
): Promise<OrganizationResponse> {
  try {
    const response = await axios.patch(
      `${API_BASE_URL}/organizations/${organizationId}/`,
      { logo: null },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Organization-ID": organizationId,
        },
      }
    );
    return { success: true, message: "Logo retiré", data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      message: formatAxiosErrorMessage(error, "Le logo n'a pas pu être retiré"),
      errors: getErrorBody(error) as OrganizationResponse["errors"],
    };
  }
}

/**
 * Server Action pour changer l'organisation active
 */
export async function switchOrganization(
  accessToken: string,
  organizationId: string
): Promise<OrganizationResponse> {
  try {
    console.log("[Server Action] Switching to organization:", organizationId);

    const response = await axios.post(
      `${API_BASE_URL}/organizations/${organizationId}/switch/`,
      {},
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    console.log("[Server Action] Organization switched successfully");

    return {
      success: true,
      message: "Organisation changée avec succès",
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Server Action] Switch organization error:", getErrorBody(error) || (error as Error)?.message);

    return {
      success: false,
      message: (error as Error)?.message || "Impossible de changer d'organisation",
    };
  }
}

export interface BranchFilters {
  search?: string;
  is_active?: boolean;
  page?: number;
  page_size?: number;
}

/**
 * Server Action pour récupérer une succursale par ID.
 * Utilisé par ``useInitialOption`` pour la pré-sélection en édition.
 */
export async function getBranch(
  accessToken: string,
  organizationId: string,
  branchId: string
): Promise<{ success: boolean; data?: Branch; message?: string }> {
  try {
    const response = await axios.get(`${API_BASE_URL}/branches/${branchId}/`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Organization-ID": organizationId,
      },
    });
    return { success: true, data: response.data };
  } catch (error: unknown) {
    return {
      success: false,
      message: (error as Error)?.message || "Succursale introuvable",
    };
  }
}

/**
 * Server Action pour récupérer les succursales d'une organisation
 */
export async function getBranches(
  accessToken: string,
  organizationId: string,
  filters?: BranchFilters
): Promise<{ success: boolean; data?: Branch[]; message?: string }> {
  try {
    const params = new URLSearchParams();
    if (filters?.search) params.append("search", filters.search);
    if (filters?.is_active !== undefined) params.append("is_active", String(filters.is_active));
    if (filters?.page) params.append("page", String(filters.page));
    if (filters?.page_size) params.append("page_size", String(filters.page_size));

    const queryString = params.toString();
    const response = await axios.get(
      `${API_BASE_URL}/branches/${queryString ? `?${queryString}` : ""}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Organization-ID": organizationId,
        },
      });

    const data = Array.isArray(response.data)
      ? response.data
      : response.data.results || [];

    return {
      success: true,
      data,
    };
  } catch (error: unknown) {
    console.error("[Server Action] Get branches error:", getErrorBody(error) || (error as Error)?.message);

    return {
      success: false,
      message: (error as Error)?.message || "Impossible de récupérer les succursales",
    };
  }
}

// Types pour le dashboard
export interface DashboardCardData {
  value: string | number;
  variation: number;
  previous?: string | number;
  new_count?: number;
  margin?: number;
}

/**
 * Le bénéfice BRUT de la période : CA hors taxe, après remises et retours, moins
 * le coût des articles vendus. Toute vente émise compte, crédit compris.
 *
 * ⚠ Une dépense ne le touche jamais : c'est le même chiffre que l'onglet
 * « Bénéfices » des rapports. La marge vaut `null` sans chiffre d'affaires.
 */
export interface GrossProfitCardData {
  value: string | number;
  margin: number | null;
  revenue_ht?: string;
  returns_count?: number;
  lines_without_cost?: number;
}

export interface SalesEvolutionData {
  date: string;
  total: string;
  count: number;
}

export interface PaymentMethodData {
  name: string;
  value: string;
  count: number;
}

/**
 * Encaissements d'une période, ventilés par DEVISE du billet reçu.
 *
 * `native_total` est le montant tel que le caissier l'a compté, dans cette
 * devise ; `primary_total` le même ramené en principale. C'est ce second qui
 * donne la PART : 7 728 FC et 132 775 $ ne sont pas comparables tels quels, et
 * un anneau bâti sur les montants natifs donnerait au franc la part du lion.
 */
export interface CurrencyBreakdownData {
  code: string;
  native_total: string;
  primary_total: string;
  count: number;
}

export interface TopProductData {
  id: string;
  name: string;
  sku: string;
  quantity: number;
  /** Quantité vendue ventilée : « 10 casiers + 5 bouteilles » */
  quantity_display?: string;
  /** Unités de détail par contenant, `null` pour un produit vendu à l'unité */
  packaging_factor?: number | null;
  revenue: string;
}

export interface DashboardStats {
  cards: {
    total_sales: DashboardCardData;
    total_customers: DashboardCardData;
    units_sold: DashboardCardData;
    gross_profit: GrossProfitCardData;
  };
  charts: {
    sales_evolution: SalesEvolutionData[];
    by_payment_method: PaymentMethodData[];
    by_currency: CurrencyBreakdownData[];
    top_products: TopProductData[];
  };
  inventory: {
    low_stock_count: number;
    stock_value: string;
  };
  period: string;
  /**
   * Devise de lecture de TOUT l'écran : chaque montant y est converti au taux
   * figé sur sa vente. Le serveur l'expose plutôt que de la laisser deviner,
   * faute de quoi le tableau de bord étiquetterait des montants convertis avec
   * le symbole que son contexte porte, sans jamais savoir s'ils le sont.
   */
  currency: string;
  date_range: {
    start: string;
    end: string;
  };
}

export type DashboardPeriod = "day" | "week" | "month" | "year";

/**
 * Server Action pour récupérer les statistiques du dashboard
 */
export async function getDashboardStats(
  accessToken: string,
  organizationId: string,
  period: DashboardPeriod = "month",
  perimeter?: { warehouse?: string; user?: string }
): Promise<{ success: boolean; data?: DashboardStats; message?: string }> {
  try {
    console.log("[Server Action] Fetching dashboard stats for period:", period);

    const response = await axios.get(
      `${API_BASE_URL}/organizations/${organizationId}/dashboard/`,
      {
        params: {
          period,
          ...(perimeter?.warehouse ? { warehouse: perimeter.warehouse } : {}),
          ...(perimeter?.user ? { user: perimeter.user } : {}),
        },
        headers: {
          Authorization: `Bearer ${accessToken}`,
          // ┌──────────────────────────────────────────────────────────────┐
          // │ L'EN-TÊTE MANQUAIT, ET C'EST CE QUI LAISSAIT LE TROU OUVERT.│
          // │                                                              │
          // │ Sans lui, `_get_membership` rend `None` côté serveur, et un  │
          // │ périmètre adossé à ce helper rendrait le queryset INTACT -   │
          // │ tout en faisant passer un test qui, lui, envoie l'en-tête.   │
          // │ Le serveur résout désormais le membership par l'URL, mais    │
          // │ l'en-tête reste la bonne pratique : les deux chemins doivent │
          // │ répondre pareil.                                             │
          // └──────────────────────────────────────────────────────────────┘
          "X-Organization-ID": organizationId,
          "Content-Type": "application/json",
        },
      }
    );

    console.log("[Server Action] Dashboard stats fetched successfully");

    return {
      success: true,
      data: response.data,
    };
  } catch (error: unknown) {
    console.error("[Server Action] Get dashboard stats error:", getErrorBody(error) || (error as Error)?.message);

    return {
      success: false,
      message: (error as Error)?.message || "Impossible de récupérer les statistiques du dashboard",
    };
  }
}

// =============================================================================
// REMISE À ZÉRO D'UN ESSAI
// =============================================================================

export interface TrialResetResult {
  dry_run: boolean;
  /** Ce qui a été (ou serait) effacé, par modèle : `{"sales.Sale": 12}`. */
  deleted: Record<string, number>;
  total: number;
  /** Ce qui RESTE, déclaré par le serveur : c'est la moitié du contrat. */
  kept: string[];
}

/**
 * Efface les OPÉRATIONS d'un établissement d'essai, et garde sa configuration.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ TROIS VERROUS CÔTÉ SERVEUR, ET L'ÉCRAN N'EN REMPLACE AUCUN.             │
 * │                                                                          │
 * │ Propriétaire seul, abonnement en essai, et la `confirmation` doit être   │
 * │ le NOM de l'établissement. Un refus est un 400 qui NOMME ce qu'il        │
 * │ attend : l'écran le rend tel quel plutôt que de le retraduire.           │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * `dryRun` rend les mêmes comptes SANS rien effacer, et sans exiger la
 * confirmation : c'est ce qu'on montre avant de la demander.
 */
export async function resetTrialData(
  accessToken: string,
  organizationId: string,
  options: { confirmation?: string; dryRun?: boolean } = {}
): Promise<{ success: boolean; message?: string; data?: TrialResetResult }> {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/organizations/${organizationId}/reset-trial/`,
      {
        confirmation: options.confirmation ?? "",
        dry_run: Boolean(options.dryRun),
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Organization-ID": organizationId,
        },
      }
    );

    return { success: true, data: response.data };
  } catch (error: unknown) {
    // Le message du serveur PRIME : il nomme le nom à saisir, ou dit pourquoi
    // l'essai est requis. Le remplacer par une phrase générique retirerait la
    // seule information utile.
    const corps = getErrorBody(error) as { detail?: string } | undefined;
    console.error("[Organization] Reset trial error:", corps || (error as Error)?.message);
    return {
      success: false,
      message: corps?.detail ?? "La remise à zéro n'a pas pu être effectuée",
    };
  }
}
