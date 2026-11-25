/**
 * Réexport depuis `@vente-facile/core`.
 *
 * Les blocs d'en-tête et de pied décrivent le document : ils vivent dans le
 * paquet partagé, avec le reste du modèle de ticket. Le logo, lui, arrive du
 * SERVEUR déjà construit (`getReceiptLogo`) : le navigateur ne charge plus
 * aucune image, donc plus aucun `canvas` ni en-tête CORS n'est en jeu.
 */

export {
  orgHeaderBlocks,
  footerBlocks,
} from "@vente-facile/core/receipt";

export type {
  OrgIdentity,
  LoadedLogo,
  ReceiptChrome,
} from "@vente-facile/core/receipt";
