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
  hors_periode: "Hors période",
};

export const ANOMALIES: Record<string, string> = {
  attribution_failed: "Rattachement impossible à l'inscription",
  evaluation_failed: "Évaluation d'un paiement impossible",
  payment_no_longer_completed: "Paiement qui n'est plus encaissé",
};

export const EVENEMENTS: Record<string, string> = {
  shop_registered: "Boutique inscrite",
  first_payment: "Paiement reçu",
  trial_expiring: "Essai qui se termine",
  payout_received: "Versement reçu",
  payout_requested: "Versement demandé",
  payout_refused: "Demande de versement refusée",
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
};

/** Le ton d'un acte : ce qui retire ou annule se lit autrement que ce qui crée. */
export const TON_ACTE: Record<string, Ton> = {
  partner_close: "danger",
  agent_deactivate: "danger",
  payout_cancel: "danger",
  payout_request_refuse: "danger",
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
