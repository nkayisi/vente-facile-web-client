/**
 * Assemblage de l'identité imprimée à partir des données de l'API.
 *
 * Deux sources distinctes que le reçu doit croiser : `Organization` porte le
 * logo, l'adresse et les mentions légales ; `OrganizationSettings` porte
 * l'en-tête, le pied et la largeur de papier. À quoi s'ajoute la caisse, qui
 * peut surcharger en-tête et pied : ces deux champs étaient réglables depuis la
 * page des caisses mais aucun générateur ne les lisait.
 */

import type { Organization } from "@/actions/organization.actions";
import type { OrganizationSettings } from "@/actions/settings.actions";
import type { LoadedLogo, OrgIdentity, ReceiptChrome } from "./identity";
import { cleDuLogo, logoMemorise } from "./logo-cache";
import type { PaperWidth } from "./tokens";

export interface ChromeSources {
  organization: Pick<
    Organization,
    "name" | "logo" | "email" | "phone" | "address" | "city" | "country"
  > &
    Partial<Pick<Organization, "tax_id" | "rccm" | "id_nat">>;
  settings?: OrganizationSettings | null;
  /** En-tête et pied propres à la caisse, prioritaires sur ceux de l'org. */
  register?: { receipt_header?: string | null; receipt_footer?: string | null } | null;
  /**
   * Le logo de l'établissement, déjà chargé.
   *
   * ⚠ IL N'Y A PLUS DE LOGO DE REPLI (2026-11-25). Celui de Vente Facile était
   * imprimé quand celui du marchand manquait - et masquait ainsi toutes les
   * pannes de son chargement. Un établissement sans logo imprime sans logo.
   */
  logo?: LoadedLogo | null;
}

export function buildOrgIdentity(sources: ChromeSources): OrgIdentity {
  const org = sources.organization;
  return {
    name: org.name || "Vente Facile",
    address: org.address || undefined,
    city: org.city || undefined,
    country: org.country || undefined,
    phone: org.phone || undefined,
    email: org.email || undefined,
    rccm: org.rccm || undefined,
    idNat: org.id_nat || undefined,
    taxId: org.tax_id || undefined,
    logo: sources.logo || undefined,
  };
}

export function buildChrome(sources: ChromeSources): ReceiptChrome {
  return {
    org: buildOrgIdentity(sources),
    header:
      sources.register?.receipt_header?.trim() ||
      sources.settings?.receipt_header ||
      undefined,
    footer:
      sources.register?.receipt_footer?.trim() ||
      sources.settings?.receipt_footer ||
      undefined,
  };
}

/**
 * Le même chrome, avec l'en-tête et le pied d'une CAISSE précise.
 *
 * Pour l'écran qui imprime pour plusieurs caisses à la fois - le parc de
 * caisses et son ticket Z - où le chrome du hook ne peut pas savoir d'avance
 * laquelle. Même préséance que `buildChrome` : la caisse prime, sinon ce que le
 * chrome portait déjà (les réglages de l'établissement).
 */
export function chromeDeLaCaisse(
  chrome: ReceiptChrome,
  register?: ChromeSources["register"]
): ReceiptChrome {
  return {
    ...chrome,
    header: register?.receipt_header?.trim() || chrome.header,
    footer: register?.receipt_footer?.trim() || chrome.footer,
  };
}

/**
 * Largeur de papier réglée par l'organisation. Repli : 58 mm.
 *
 * La comparaison est FAITE SUR UN NOMBRE, jamais sur la valeur brute :
 * `receipt_paper_width` est un `PositiveIntegerField` SANS `choices` côté
 * serveur (le « 58 ou 80 » de son aide n'est pas une contrainte). Une valeur
 * sérialisée en chaîne - ce qu'un changement de sérialiseur suffit à produire -
 * échouait alors l'égalité stricte et retombait sur 58 en silence, chez un
 * marchand qui imprime en 80.
 */
export function paperWidthOf(settings?: OrganizationSettings | null): PaperWidth {
  return Number(settings?.receipt_paper_width) === 80 ? 80 : 58;
}

/**
 * L'identité minimale d'un reçu imprimé avant que le chrome soit prêt.
 *
 * Un écran qui imprime sans attendre le chrome (un encaissement client) passait
 * `{ org: { name } }`. Il reprend le logo de l'établissement s'il a déjà été
 * chargé par un autre écran, et n'en imprime aucun sinon.
 */
export function chromeDeSecours(
  organization: { id?: string | null; name?: string | null; logo?: string | null } | null | undefined
): ReceiptChrome {
  const logo = logoMemorise(cleDuLogo(organization));
  return {
    org: { name: organization?.name || "Vente Facile", logo: logo || undefined },
  };
}
