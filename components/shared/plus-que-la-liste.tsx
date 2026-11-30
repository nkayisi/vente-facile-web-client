/**
 * « 20 résultats affichés sur 142 : précisez la recherche pour trouver les autres. »
 *
 * Une liste de choix montre une PAGE de ce que le serveur trouve. Sans cette
 * phrase, le 21ᵉ résultat existe et ne se trouve pas, et l'écran ne le dit pas :
 * on conclut qu'il n'existe pas, et on crée son doublon. Rien quand tout est là.
 */
import { compte } from "@/lib/admin/format";
import { cn } from "@/lib/utils";

export function PlusQueLaListe({
  montres,
  total,
  className,
}: {
  montres: number;
  /** Le compte du SERVEUR ; `null` ou `undefined` : inconnu, donc rien à dire. */
  total: number | null | undefined;
  className?: string;
}) {
  if (total == null || total <= montres) return null;
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      {compte(montres, "résultat affiché", "résultats affichés")} sur {total} : précisez la recherche pour trouver les autres.
    </p>
  );
}
