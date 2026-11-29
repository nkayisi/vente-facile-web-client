/** Les initiales d'un nom, pour un avatar : deux lettres au plus, en majuscules. */
export function initiales(nom: string | null | undefined): string {
  const mots = (nom ?? "").trim().split(/\s+/).filter(Boolean);
  if (!mots.length) return "?";
  const lettres = mots.length === 1 ? mots[0].slice(0, 2) : mots[0][0] + mots[mots.length - 1][0];
  return lettres.toLocaleUpperCase("fr-FR");
}
