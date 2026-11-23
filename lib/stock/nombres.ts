/**
 * Lire un nombre TAPÉ À LA MAIN, au back-office.
 *
 * La lecture (`lireNombre`) vit dans `@vente-facile/core`, partagée avec le
 * terminal : les deux surfaces en tenaient chacune une copie. Ce module ne
 * garde que ce qui est propre au back-office : la phrase par défaut d'un refus,
 * la lecture d'un champ obligatoire, et le jour local des champs date.
 *
 * ⚠ `parseFloat("12 500")` rend **DOUZE**, en silence : toute saisie en texte
 * libre passe par `lireNombre`.
 */
import { lireNombre, type MotifRefus } from "@vente-facile/core";

export { lireNombre, type LectureNombre, type MotifRefus } from "@vente-facile/core";

export function phraseDeRefus(motif: MotifRefus): string {
  return motif === "negatif"
    ? "Ce nombre ne peut pas être négatif."
    : "Ce nombre n'est pas lisible.";
}

/**
 * Lit une saisie en EXIGEANT une valeur.
 *
 * Commodité pour les champs obligatoires : une saisie vide y est un refus, et
 * c'est l'appelant qui dit si le vide est permis. Les confondre ferait
 * enregistrer zéro là où personne n'a rien tapé - et zéro, sur une quantité,
 * est le constat d'un rayon vide.
 */
export function lireNombreRequis(
  saisie: string
): { ok: true; valeur: number } | { ok: false; phrase: string } {
  const lu = lireNombre(saisie);
  if (!lu.ok) return { ok: false, phrase: phraseDeRefus(lu.motif) };
  if (lu.valeur === null) return { ok: false, phrase: "Indiquez une valeur." };
  return { ok: true, valeur: lu.valeur };
}

/**
 * Le jour LOCAL, au format que les champs date et l'API attendent.
 *
 * ⚠ `new Date().toISOString().slice(0, 10)` donne le jour UTC : entre 23 h et
 * minuit à Kinshasa, il rend la VEILLE. C'est la dette de fuseau que le backend
 * a dû refermer sur une vingtaine de sites, et quatre pages du back-office
 * l'ont encore.
 */
export function jourISO(d: Date = new Date()): string {
  const mois = String(d.getMonth() + 1).padStart(2, "0");
  const jour = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mois}-${jour}`;
}
