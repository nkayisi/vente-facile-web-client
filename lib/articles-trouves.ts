/**
 * Les articles qu'une recherche a rapportés, gardés pour le reste de l'écran
 * (son stock, ses prix, son conditionnement), rangés par identifiant.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LA PAGE LA PLUS RÉCENTE REMPLACE CE QU'ON SAVAIT.                       │
 * │                                                                          │
 * │ La fiche d'un article dépend du périmètre de la recherche : son stock   │
 * │ est celui de L'ENTREPÔT cherché. Garder la première fiche lue faisait,  │
 * │ après un changement d'entrepôt, proposer l'article avec le stock de     │
 * │ l'ancien.                                                                │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Rend `avant` tel quel quand rien ne change (une identité stable évite un
 * rendu pour rien).
 */
export function retenirArticles<T extends { id: string }>(
  avant: T[],
  resultats: readonly T[]
): T[] {
  if (resultats.length === 0) return avant;
  const neufs = new Map(resultats.map((p) => [p.id, p]));
  let change = false;
  const gardes = avant.map((p) => {
    const frais = neufs.get(p.id);
    if (!frais) return p;
    neufs.delete(p.id);
    if (frais !== p) change = true;
    return frais;
  });
  if (neufs.size > 0) change = true;
  return change ? [...gardes, ...neufs.values()] : avant;
}
