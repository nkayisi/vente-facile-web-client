/**
 * Les boutiques rattachées EN CE MOMENT : combien ont déjà payé, combien sont
 * abonnées aujourd'hui, et la répartition des autres.
 *
 * C'est un ÉTAT, pas un flux : il ne suit pas la période choisie, et le dit.
 */
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { compte } from "@/lib/admin/format";
import type { EntonnoirPilotage } from "@/lib/parrainage/types";
import { cn } from "@/lib/utils";

function part(n: number, total: number) {
  return total ? Math.round((n / total) * 100) : 0;
}

export function Entonnoir({ donnees, chargement }: { donnees: EntonnoirPilotage | undefined; chargement?: boolean }) {
  const total = donnees?.open ?? 0;
  const etapes = donnees
    ? [
        { libelle: "Toutes les boutiques", n: donnees.open, ton: "bg-primary/25" },
        { libelle: "Ont déjà payé", n: donnees.ever_paid, ton: "bg-primary/55" },
        { libelle: "Abonnées aujourd'hui", n: donnees.active, ton: "bg-primary" },
      ]
    : [];
  const autres = donnees
    ? [
        { libelle: "En essai", n: donnees.trial },
        { libelle: "En retard", n: donnees.past_due },
        { libelle: "Abonnement arrêté", n: donnees.lapsed },
        { libelle: "Sans abonnement", n: donnees.none },
      ]
    : [];
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-base">Parcours des boutiques</CardTitle>
        <CardDescription>Toutes les boutiques à ce jour, quelle que soit la période choisie.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {chargement ? (
          <Skeleton className="h-40 w-full" />
        ) : !total ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Aucune boutique pour l&apos;instant.</p>
        ) : (
          <>
            <ol className="space-y-3">
              {etapes.map((e) => (
                <li key={e.libelle} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span>{e.libelle}</span>
                    <span className="tabular-nums">
                      <span className="font-semibold">{e.n}</span>
                      <span className="ml-1.5 text-xs text-muted-foreground">{part(e.n, total)} %</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <div className={cn("h-full rounded-full", e.ton)} style={{ width: `${Math.max(part(e.n, total), e.n ? 3 : 0)}%` }} />
                  </div>
                </li>
              ))}
            </ol>
            <dl className="grid grid-cols-2 gap-2 border-t pt-3 text-xs">
              {autres.map((a) => (
                // Le libellé passe à la ligne, le nombre ne bouge pas : à 87 px de
                // case, « Perdues » poussait le chiffre hors du cadre.
                <div key={a.libelle} className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2 py-1.5">
                  <dt className="min-w-0 leading-tight text-muted-foreground">{a.libelle}</dt>
                  <dd className="shrink-0 font-semibold tabular-nums">{a.n}</dd>
                </div>
              ))}
            </dl>
            <p className="sr-only">{compte(total, "boutique au total", "boutiques au total")}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
