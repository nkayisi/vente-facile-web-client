/**
 * Ce que dit la boîte d'encaissement une fois la vente enregistrée.
 *
 * Miroir de `mobile/vf-marchand/src/features/pos/apres-vente-libelles.ts` :
 * les deux comptoirs disent la même chose de la même vente. Seul le transport
 * diffère - le navigateur ouvre un PDF dans un onglet, ou le télécharge quand
 * l'onglet est bloqué.
 */

/** Ce qu'est devenu le reçu. */
export type EtatDuRecu = "opened" | "downloaded" | "failed";

export function titreDeLaVente(credit: boolean): string {
  return credit ? "Vente à crédit enregistrée" : "Vente enregistrée";
}

/**
 * La ligne d'état du reçu : elle dit au caissier OÙ chercher son papier.
 *
 * ⚠ Un reçu ouvert dans un onglet n'est pas « imprimé » : rien n'est sorti de
 * l'imprimante tant que le caissier ne l'a pas envoyé depuis l'onglet.
 */
export function phraseDuRecu(etat: EtatDuRecu): string {
  switch (etat) {
    case "opened":
      return "Reçu ouvert dans un onglet : imprimez-le depuis cet onglet.";
    case "downloaded":
      return "Reçu téléchargé : l'onglet n'a pas pu s'ouvrir, ouvrez le fichier pour l'imprimer.";
    case "failed":
      return "Le reçu n'a pas pu être généré. La vente est bien enregistrée : imprimez-le ci-dessous.";
  }
}

/**
 * Le bouton d'impression. Après un échec, « Imprimer » et non « Réimprimer » :
 * rien n'est sorti, le prochain reçu est l'ORIGINAL, pas un duplicata.
 */
export function libelleBoutonImpression(etat: EtatDuRecu): string {
  return etat === "failed" ? "Imprimer le reçu" : "Réimprimer (duplicata)";
}

/** Le prochain reçu porte-t-il la pastille DUPLICATA ? */
export function estUnDuplicata(etat: EtatDuRecu): boolean {
  return etat !== "failed";
}
