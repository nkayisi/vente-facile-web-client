/**
 * Les pages où la barre latérale du tableau de bord se réduit à un rail.
 *
 * Seul le point de vente aujourd'hui : c'est l'écran où chaque colonne de la
 * grille d'articles compte, et où l'on ne navigue presque jamais. Partout
 * ailleurs, la barre reste ouverte.
 *
 * ⚠ Un PRÉFIXE de segment, pas une sous-chaîne : `/dashboard/sales/posx` n'est
 * pas le point de vente.
 */
const PAGES_AU_RAIL = ["/dashboard/sales/pos"] as const;

export function estPageAuRail(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return PAGES_AU_RAIL.some((page) => pathname === page || pathname.startsWith(`${page}/`));
}
