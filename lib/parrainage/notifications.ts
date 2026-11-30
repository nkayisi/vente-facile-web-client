/**
 * Les notifications de l'espace : leur phrase, et leur rangement par jour.
 *
 * Module pur, partagé par l'accueil (les cinq dernières) et la page Notifications.
 * ⚠ Une notification de paiement n'écrit jamais son montant : pour un agent, le
 * serveur ne le donne même pas (c'est l'assiette de sa commission).
 */
import { montant } from "@/lib/admin/format";

import { aujourdhui, jourCourt } from "./dates";
import { EVENEMENTS } from "./libelles";
import type { Evenement } from "./types";

/** Un montant qui ne se coupe pas avant son symbole (« 0,4 » puis « $ » seul à la ligne). */
function insecable(texte: string): string {
  return texte.replace(/\s(?=\S+$)/, "\u00a0");
}

export function phraseDeNotification(e: Evenement): string {
  const boutique = e.payload.organization ?? "une boutique";
  switch (e.kind) {
    case "shop_registered":
      return `${boutique} s'est inscrite${e.payload.agent ? ` (par ${e.payload.agent})` : ""}.`;
    case "first_payment":
      return `${boutique} a payé son abonnement.`;
    case "trial_expiring":
      return `L'essai de ${boutique} se termine le ${e.payload.trial_end ? jourCourt(e.payload.trial_end) : "bientôt"} : c'est le moment de passer la voir.`;
    case "payout_received":
      return `Vous avez reçu un versement de ${insecable(montant(e.payload.amount, e.payload.currency))}.`;
    case "payout_requested":
      return `${e.payload.agent ?? "Un de vos agents"} vous demande un versement de ${insecable(montant(e.payload.amount, e.payload.currency))}.`;
    case "payout_refused":
      return `Votre demande de versement de ${insecable(montant(e.payload.amount, e.payload.currency))} a été refusée${e.payload.reason ? ` : ${e.payload.reason}` : ""}.`;
    case "stock_received": {
      const n = Number(e.payload.units ?? 0);
      return `Vous avez reçu ${n} ${n > 1 ? "appareils" : "appareil"} « ${e.payload.item ?? "matériel"} ».`;
    }
    case "equipment_sale_settled": {
      const reglee = `La vente ${e.payload.number ?? ""} est réglée (${insecable(montant(e.payload.total, e.payload.currency))})`;
      // ⚠ Une vente hors contrat, ou d'un vendeur sans taux matériel, ne rapporte
      // rien : on n'annonce une commission que si le serveur en a écrit une. Un
      // événement d'avant l'issue (sans `outcome`) garde l'ancienne phrase.
      const commission = !e.payload.outcome || e.payload.outcome === "commissioned";
      return commission ? `${reglee} : sa commission est comptée.` : `${reglee}.`;
    }
    case "equipment_payment_failed":
      return `Le paiement Mobile Money de la vente ${e.payload.number ?? ""} n'a pas abouti : vous pouvez le relancer.`;
    default:
      return EVENEMENTS[e.kind] ?? e.kind;
  }
}

/** « Aujourd'hui », « Hier », sinon le jour en toutes lettres. */
export function libelleDuJour(jour: string, maintenant: Date = new Date()): string {
  if (jour === aujourdhui(maintenant)) return "Aujourd'hui";
  const veille = new Date(maintenant);
  veille.setDate(veille.getDate() - 1);
  if (jour === aujourdhui(veille)) return "Hier";
  const [a, m, j] = jour.split("-").map(Number);
  const texte = new Date(a, m - 1, j, 12).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(a !== maintenant.getFullYear() ? { year: "numeric" } : {}),
  });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/** Les notifications rangées par jour LOCAL, dans l'ordre reçu (le plus récent d'abord). */
export function parJour<T extends { created_at: string }>(
  liste: T[],
  maintenant: Date = new Date(),
): Array<{ jour: string; libelle: string; elements: T[] }> {
  const groupes: Array<{ jour: string; libelle: string; elements: T[] }> = [];
  for (const e of liste) {
    const jour = aujourdhui(new Date(e.created_at));
    const dernier = groupes[groupes.length - 1];
    if (dernier && dernier.jour === jour) dernier.elements.push(e);
    else groupes.push({ jour, libelle: libelleDuJour(jour, maintenant), elements: [e] });
  }
  return groupes;
}
