/**
 * Un JOUR (« 2026-11-28 ») se lit à midi local, jamais à minuit UTC.
 *
 * ⚠ `new Date("2026-11-28")` est minuit à Greenwich : à l'ouest de Greenwich,
 * l'écran annoncerait le 27. Une fin de contrat ou une date de versement
 * avancée d'un jour fait douter de tout le reste.
 */
import { dateCourte } from "@/lib/admin/format";

const JOUR = /^\d{4}-\d{2}-\d{2}$/;

export function jourCourt(valeur: string | null | undefined): string {
  if (!valeur) return "-";
  return dateCourte(JOUR.test(valeur) ? `${valeur}T12:00:00` : valeur);
}

/** Le jour local d'aujourd'hui, en « AAAA-MM-JJ » (jamais `toISOString`, qui est UTC). */
export function aujourdhui(maintenant: Date = new Date()): string {
  const m = String(maintenant.getMonth() + 1).padStart(2, "0");
  const j = String(maintenant.getDate()).padStart(2, "0");
  return `${maintenant.getFullYear()}-${m}-${j}`;
}

/**
 * Les jours qui restent jusqu'à un jour donné, bornes comprises comme au
 * serveur : 0 le jour même (le contrat court encore), négatif une fois passé.
 */
export function joursAvant(jour: string | null | undefined, maintenant: Date = new Date()): number | null {
  if (!jour || !JOUR.test(jour)) return null;
  const [a, m, j] = jour.split("-").map(Number);
  const cible = Date.UTC(a, m - 1, j);
  const ici = Date.UTC(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  return Math.round((cible - ici) / 86_400_000);
}

/**
 * La période d'un contrat, dite en mots.
 *
 * ⚠ Une fin absente n'est pas un oubli : c'est un contrat à DURÉE INDÉTERMINÉE.
 * « Du 1 janv. au - » le ferait lire comme une donnée manquante.
 */
export function periodeDuContrat(
  debut: string | null | undefined,
  fin: string | null | undefined,
  { debutDePhrase = false }: { debutDePhrase?: boolean } = {},
): string {
  const phrase = !debut && !fin
    ? "dates non renseignées"
    : !fin
      ? `depuis le ${jourCourt(debut)}, sans date de fin`
      : !debut
        ? `jusqu'au ${jourCourt(fin)}`
        : `du ${jourCourt(debut)} au ${jourCourt(fin)}`;
  return debutDePhrase ? phrase.charAt(0).toUpperCase() + phrase.slice(1) : phrase;
}

/** Un contrat qui a un début et pas de fin : à durée indéterminée. */
export function estSansFin(debut: string | null | undefined, fin: string | null | undefined): boolean {
  return Boolean(debut) && !fin;
}
