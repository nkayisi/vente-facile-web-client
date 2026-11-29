/**
 * Un QR code en UN SEUL tracé SVG.
 *
 * `uqr` rend une matrice de booléens (`true` = module noir). On la traduit en
 * un chemin : chaque suite horizontale de modules noirs devient un rectangle,
 * si bien qu'un QR de 33 × 33 tient en quelques centaines de commandes au lieu
 * de mille rectangles. Le rendu est le même au serveur et au navigateur, et il
 * se teste sous Vitest sans DOM.
 *
 * ⚠ La marge blanche (« zone de silence ») est COMPRISE dans `taille` : un
 * lecteur de QR la réclame, et l'ôter rend le code illisible sur fond sombre.
 */
import { encode } from "uqr";

export type NiveauCorrection = "L" | "M" | "Q" | "H";

export interface TraceQr {
  /** Côté du carré, marge comprise, en modules. */
  taille: number;
  /** Le chemin des modules noirs, en coordonnées de modules. */
  d: string;
}

export function cheminQr(texte: string, { ecc = "M", marge = 2 }: { ecc?: NiveauCorrection; marge?: number } = {}): TraceQr {
  const { data } = encode(texte, { ecc, border: marge });
  const morceaux: string[] = [];
  data.forEach((rangee, y) => {
    let x = 0;
    while (x < rangee.length) {
      if (!rangee[x]) {
        x += 1;
        continue;
      }
      const debut = x;
      while (x < rangee.length && rangee[x]) x += 1;
      morceaux.push(`M${debut} ${y}h${x - debut}v1h${debut - x}z`);
    }
  });
  return { taille: data.length, d: morceaux.join("") };
}

/** Les modules noirs d'un tracé, pour le test (une case par module). */
export function modulesDuTrace(trace: TraceQr): boolean[][] {
  const grille = Array.from({ length: trace.taille }, () => Array<boolean>(trace.taille).fill(false));
  for (const m of trace.d.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
    const [x, y, l] = [Number(m[1]), Number(m[2]), Number(m[3])];
    for (let i = 0; i < l; i += 1) grille[y][x + i] = true;
  }
  return grille;
}
