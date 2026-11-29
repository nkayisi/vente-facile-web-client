/**
 * Le lien d'inscription d'un code, et le message qui l'accompagne.
 *
 * ⚠ L'ADRESSE EST CELLE DU SITE PUBLIC (`URL_SITE`), JAMAIS
 * `window.location.origin`. Un QR imprimé sur une affiche vit des mois : pris
 * depuis un poste de développement ou une préproduction, il enverrait les
 * vendeurs sur un site qu'ils ne peuvent pas joindre, et rien ne le dirait.
 *
 * Module pur : il ne fait que fabriquer des chaînes.
 */
import { URL_SITE } from "@/lib/seo/site";

import { affichage } from "./code";

/** La page d'inscription, le code prérempli. */
export function lienInscription(code: string, site: string = URL_SITE): string {
  return `${site}/auth/register?code=${encodeURIComponent(affichage(code))}`;
}

/** Le message qu'on envoie à un vendeur. */
export function messagePartage(code: string, site: string = URL_SITE): string {
  const c = affichage(code);
  return `Inscrivez votre boutique sur Vente Facile avec mon code ${c} : ${lienInscription(c, site)}`;
}

/** WhatsApp sans destinataire : le vendeur choisit à qui l'envoyer. */
export function lienPartageWhatsApp(code: string, site: string = URL_SITE): string {
  return `https://wa.me/?text=${encodeURIComponent(messagePartage(code, site))}`;
}
