/**
 * Les règles d'une liste du module : tri par le serveur, filtres, page.
 *
 * Le tri est une CLÉ nommée par le serveur (`?tri=nom`, `-nom` pour l'ordre
 * inverse) : il porte sur toute la liste, pas sur la page affichée.
 */

/** Un clic sur une colonne : croissant, puis décroissant, puis l'ordre par défaut. */
export function basculerTri(courant: string, cle: string): string {
  if (courant === cle) return `-${cle}`;
  if (courant === `-${cle}`) return "";
  return cle;
}

/** Le sens d'une colonne pour `aria-sort`. */
export function sensDe(courant: string, cle: string): "ascending" | "descending" | "none" {
  if (courant === cle) return "ascending";
  if (courant === `-${cle}`) return "descending";
  return "none";
}

type Valeur = string | number | boolean | null | undefined;

/** Les paramètres envoyés : une valeur vide n'est pas un filtre, elle n'est pas envoyée. */
export function paramsDeListe(entrees: Record<string, Valeur>): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {};
  for (const [cle, valeur] of Object.entries(entrees)) {
    const propre = typeof valeur === "string" ? valeur.trim() : valeur;
    if (propre === undefined || propre === null || propre === "" || propre === "tous") continue;
    if (cle === "page" && propre === 1) continue;
    params[cle] = propre;
  }
  return params;
}
