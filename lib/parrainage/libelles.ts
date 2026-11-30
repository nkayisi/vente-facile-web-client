/**
 * Les mots du parrainage, en un seul endroit : un écran ne recopie pas une
 * table de libellés, il la lit ici.
 */

export const SOURCES: Record<string, string> = {
  registration: "Inscription avec le code",
  agent_registration: "Inscrit par l'agent",
  partner_registration: "Inscrit par le partenaire",
  admin_attach: "Rattaché par l'administration",
  admin_correction: "Corrigé par l'administration",
};

export const GENRES_DE_LIGNE: Record<string, string> = {
  normal: "Commission",
  catch_up: "Rattrapage",
  reversal: "Contrepassation",
};

export const ISSUES: Record<string, string> = {
  commissioned: "Commission due",
  outside_contract: "Hors contrat",
  partner_inactive: "Partenaire fermé",
  agent_inactive: "Agent désactivé",
  zero_amount: "Montant nul",
  outside_period: "Hors période",
  not_eligible: "Aucun taux sur cette source",
};

/** D'où vient une commission : un abonnement payé, ou un appareil vendu. */
export const ORIGINES: Record<string, string> = {
  subscription: "Abonnement",
  equipment: "Matériel",
};

export const ANOMALIES: Record<string, string> = {
  attribution_failed: "Rattachement impossible à l'inscription",
  evaluation_failed: "Évaluation d'un paiement impossible",
  payment_no_longer_completed: "Paiement qui n'est plus encaissé",
  equipment_double_payment: "Vente de matériel payée deux fois",
  equipment_payment_mismatch: "Paiement de matériel différent de la vente",
  equipment_evaluation_failed: "Commission de matériel impossible",
};

export const EVENEMENTS: Record<string, string> = {
  shop_registered: "Boutique inscrite",
  first_payment: "Paiement reçu",
  trial_expiring: "Essai qui se termine",
  payout_received: "Versement reçu",
  payout_requested: "Versement demandé",
  payout_refused: "Demande de versement refusée",
  stock_received: "Matériel reçu",
  equipment_sale_settled: "Vente de matériel réglée",
  equipment_payment_failed: "Paiement Mobile Money échoué",
};

/** Le matériel : genres d'article, mouvements du stock, états et canaux d'une vente. */
export const GENRES_ARTICLE: Record<string, string> = {
  terminal: "Terminal POS",
  printer: "Imprimante Bluetooth",
  other: "Autre",
};

export const MOUVEMENTS_STOCK: Record<string, string> = {
  issue: "Remis par l'administration",
  return: "Repris par l'administration",
  transfer: "Transfert",
  sale: "Vendu",
  sale_cancel: "Vente annulée",
  adjustment: "Ajustement",
};

export const STATUTS_VENTE: Record<string, string> = {
  awaiting_payment: "À régler",
  confirmed: "Réglée",
  cancelled: "Annulée",
};

export const TON_VENTE: Record<string, Ton> = {
  awaiting_payment: "attention",
  confirmed: "succes",
  cancelled: "neutre",
};

export const CANAUX_VENTE: Record<string, string> = {
  admin_cash: "Espèces remises à l'administration",
  mobile_money: "Mobile Money",
};

export const STATUTS_PAIEMENT: Record<string, string> = {
  pending: "En attente",
  completed: "Encaissé",
  failed: "Échoué",
};

export const STATUTS_ABONNEMENT: Record<string, string> = {
  trial: "En essai",
  active: "Actif",
  past_due: "En retard",
  expired: "Expiré",
  cancelled: "Annulé",
  suspended: "Suspendu",
};

/** Le ton d'une pastille, par sens (la couleur dit le sens, jamais la donnée). */
export type Ton = "neutre" | "succes" | "attention" | "danger" | "info";

export const TON_ABONNEMENT: Record<string, Ton> = {
  trial: "info",
  active: "succes",
  past_due: "attention",
  expired: "danger",
  cancelled: "neutre",
  suspended: "danger",
};

/**
 * Les actes du journal du parrainage (`apps/partners/journal.py::Acte`).
 *
 * ⚠ Un acte absent d'ici s'afficherait sous son code technique : le test les
 * croise avec la source du serveur, dans les deux sens.
 */
export const ACTES: Record<string, string> = {
  partner_create: "Partenaire créé",
  partner_edit: "Partenaire modifié",
  partner_terms: "Conditions du partenaire",
  partner_close: "Partenaire fermé",
  partner_reopen: "Partenaire rouvert",
  document_upload: "Pièce déposée",
  document_view: "Pièce consultée",
  agent_create: "Agent créé",
  agent_edit: "Agent modifié",
  agent_terms: "Conditions de l'agent",
  agent_deactivate: "Agent désactivé",
  code_set: "Code posé",
  settings_edit: "Réglage du parrainage",
  attribution_create: "Établissement rattaché",
  attribution_correct: "Rattachement corrigé",
  payout_create: "Versement enregistré",
  payout_cancel: "Versement annulé",
  anomaly_resolve: "Anomalie résolue",
  vendor_register: "Vendeur inscrit",
  objective_set: "Objectif fixé",
  prospect_create: "Prospect ajouté",
  prospect_edit: "Prospect modifié",
  prospect_convert: "Prospect inscrit",
  payout_request: "Versement demandé",
  payout_request_cancel: "Demande annulée",
  payout_request_settle: "Demande réglée",
  payout_request_refuse: "Demande refusée",
  equipment_item_create: "Article créé",
  equipment_item_edit: "Article modifié",
  equipment_price_set: "Prix d'un article",
  equipment_stock_issue: "Matériel remis",
  equipment_stock_return: "Matériel repris",
  equipment_stock_transfer: "Matériel transféré",
  equipment_stock_adjust: "Stock ajusté",
  equipment_sale_declare: "Vente déclarée",
  equipment_sale_record: "Vente enregistrée",
  equipment_sale_collect: "Vente encaissée",
  equipment_sale_cancel: "Vente annulée",
  equipment_sale_buyer: "Acheteur lié",
  equipment_payment_initiate: "Paiement Mobile Money lancé",
};

/** Le ton d'un acte : ce qui retire ou annule se lit autrement que ce qui crée. */
export const TON_ACTE: Record<string, Ton> = {
  partner_close: "danger",
  agent_deactivate: "danger",
  payout_cancel: "danger",
  payout_request_refuse: "danger",
  equipment_sale_cancel: "danger",
  equipment_stock_adjust: "attention",
  equipment_sale_collect: "succes",
  attribution_correct: "attention",
  document_view: "attention",
  partner_reopen: "succes",
  payout_create: "succes",
  anomaly_resolve: "succes",
};

/** Les rôles d'un acteur du journal. */
export const ROLES_ACTEUR: Record<string, string> = {
  admin: "Administration",
  partenaire: "Partenaire",
  agent: "Agent",
  systeme: "Système",
};

export const OPERATEURS: Array<[string, string]> = [
  ["airtel", "Airtel Money"],
  ["orange", "Orange Money"],
  ["mpesa", "M-Pesa"],
  ["africell", "Afrimoney"],
];

/** « 12 jours actifs sur 30 · dernière vente le 24 nov. » : l'usage, jamais un montant. */
export function lectureUsage(jours: number | null, derniereVente: string | null): string {
  if (jours === null || jours === undefined) return "-";
  const actifs = jours === 0 ? "Aucun jour actif sur 30" : `${jours} jour${jours > 1 ? "s" : ""} actif${jours > 1 ? "s" : ""} sur 30`;
  if (!derniereVente) return `${actifs} · aucune vente`;
  const date = new Date(derniereVente).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
  return `${actifs} · dernière vente le ${date}`;
}
