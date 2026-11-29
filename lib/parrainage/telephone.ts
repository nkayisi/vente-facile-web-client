/**
 * Joindre une boutique : un numéro au format international, un lien d'appel,
 * un lien WhatsApp avec un message prérempli selon la raison de la relance.
 *
 * ⚠ La RDC par défaut (+243) : un numéro local « 0812 345 678 » devient
 * « +243812345678 ». Un numéro qui porte déjà son indicatif reste tel quel.
 * Un numéro illisible rend `null` : mieux vaut pas de bouton qu'un bouton qui
 * appelle un mauvais numéro.
 *
 * Module pur : rien n'est envoyé, on fabrique des liens que le téléphone ouvre.
 */
export const INDICATIF_PAR_DEFAUT = "243";

export function versInternational(brut: string | null | undefined, indicatif = INDICATIF_PAR_DEFAUT): string | null {
  if (!brut) return null;
  const nettoye = brut.trim().replace(/[\s().-]/g, "");
  if (!nettoye) return null;
  let chiffres: string;
  if (nettoye.startsWith("+")) chiffres = nettoye.slice(1);
  else if (nettoye.startsWith("00")) chiffres = nettoye.slice(2);
  else if (nettoye.startsWith("0")) chiffres = indicatif + nettoye.slice(1);
  else if (nettoye.length === 9) chiffres = indicatif + nettoye;
  else chiffres = nettoye;
  if (!/^\d{9,15}$/.test(chiffres)) return null;
  return `+${chiffres}`;
}

export function lienAppel(brut: string | null | undefined): string | null {
  const numero = versInternational(brut);
  return numero ? `tel:${numero}` : null;
}

export function lienWhatsApp(brut: string | null | undefined, message?: string): string | null {
  const numero = versInternational(brut);
  if (!numero) return null;
  const base = `https://wa.me/${numero.slice(1)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export type RaisonRelance = "trial_ending" | "past_due" | "inactive";

/** Le message prérempli : la raison la plus urgente parle, les autres attendent l'appel. */
export function messageDeRelance(raisons: RaisonRelance[], boutique: string): string {
  if (raisons.includes("trial_ending")) {
    return `Bonjour ${boutique}, votre essai Vente Facile se termine bientôt. Je passe vous aider à choisir votre abonnement : quand êtes-vous disponible ?`;
  }
  if (raisons.includes("past_due")) {
    return `Bonjour ${boutique}, votre abonnement Vente Facile attend son paiement. Je peux vous aider à le régler par Mobile Money : quand puis-je passer ?`;
  }
  return `Bonjour ${boutique}, je n'ai pas vu de vente sur votre caisse Vente Facile depuis un moment. Tout va bien ? Je peux passer vous aider.`;
}
