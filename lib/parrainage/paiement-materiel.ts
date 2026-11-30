/**
 * Suivre un paiement Mobile Money d'une vente de matériel, depuis l'espace.
 *
 * On redemande l'état toutes les 12 secondes pendant 3 minutes, comme la page
 * de paiement d'un abonnement. Au-delà, on s'arrête de demander, et on le DIT :
 *
 * ⚠ « DÉLAI DÉPASSÉ » N'EST PAS UN ÉCHEC. Le serveur continue de vérifier seul
 * (rappel de l'opérateur, puis rapprochement périodique) : si le client a
 * validé sur son téléphone, la vente sera réglée sans rien refaire. On
 * n'écrit donc jamais « réessayez » : relancer un paiement pendant qu'un autre
 * attend ferait payer deux fois.
 *
 * Module pur, testé.
 */

export const INTERVALLE_SONDE_MS = 12_000;
export const DUREE_SUIVI_MS = 3 * 60_000;

export type EtatSuivi = "attente" | "regle" | "echoue" | "delai";

export function etatDuSuivi({
  paiement,
  vente,
  ecouleMs,
}: {
  paiement: "pending" | "completed" | "failed";
  vente: "awaiting_payment" | "confirmed" | "cancelled";
  ecouleMs: number;
}): EtatSuivi {
  if (paiement === "completed" || vente === "confirmed") return "regle";
  if (paiement === "failed") return "echoue";
  if (ecouleMs >= DUREE_SUIVI_MS) return "delai";
  return "attente";
}

export const PHRASES_SUIVI: Record<EtatSuivi, { titre: string; texte: string }> = {
  attente: {
    titre: "En attente de confirmation",
    texte: "Le client confirme sur son téléphone, avec son code Mobile Money. Gardez cet écran ouvert.",
  },
  // ⚠ Pas « la commission est comptée » : une vente hors contrat, ou d'un vendeur
  // sans taux matériel, est réglée sans rien rapporter. La fiche de la vente le dit.
  regle: { titre: "Vente réglée", texte: "Le paiement est reçu : la vente est réglée." },
  echoue: {
    titre: "Paiement non abouti",
    texte: "L'opérateur n'a pas validé ce paiement. Vous pouvez en lancer un nouveau, ou remettre les espèces à Vente Facile.",
  },
  delai: {
    titre: "Toujours en attente",
    texte: "L'opérateur n'a pas encore répondu. Vente Facile continue de vérifier : si le client a validé, la vente sera réglée sans rien refaire.",
  },
};

/** Un numéro Mobile Money : au moins 9 chiffres (les espaces sont acceptés). */
export function numeroValide(saisie: string): boolean {
  return saisie.replace(/\D/g, "").length >= 9;
}
