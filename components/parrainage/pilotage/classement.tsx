/**
 * Les cinq titulaires qui ont le plus de boutiques payantes sur la période. La
 * barre est RELATIVE au premier : elle montre l'écart entre eux, pas une part
 * du total. Les gains s'écrivent une devise par ligne.
 */
import type { LucideIcon } from "lucide-react";
import Link from "next/link";

import { Personne } from "@/components/parrainage/commun/personne";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { compte, montant } from "@/lib/admin/format";
import type { MembreDuClassement } from "@/lib/parrainage/types";

export function Classement({
  titre,
  icone: Icone,
  membres,
  lienDe,
  chargement,
}: {
  titre: string;
  icone: LucideIcon;
  membres: MembreDuClassement[] | undefined;
  lienDe: (m: MembreDuClassement) => string;
  chargement?: boolean;
}) {
  const premier = Math.max(1, ...(membres ?? []).map((m) => m.shops_paying));
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icone className="h-4 w-4 text-primary" aria-hidden /> {titre}
        </CardTitle>
        <CardDescription>Par boutiques qui ont payé sur la période.</CardDescription>
      </CardHeader>
      <CardContent>
        {chargement ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : !membres?.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Aucune boutique n&apos;a encore payé sur cette période.</p>
        ) : (
          <ol className="space-y-3">
            {membres.map((m, i) => (
              <li key={m.id}>
                <Link href={lienDe(m)} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/60">
                  <span className="w-5 shrink-0 text-center text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Personne taille="sm" nom={m.name} detail={m.partner_name ? `agent de ${m.partner_name}` : undefined} />
                      <span className="shrink-0 text-right text-xs tabular-nums">
                        {m.earned.length ? m.earned.map((g) => <span key={g.currency} className="block font-medium">{montant(g.amount, g.currency)}</span>) : <span className="text-muted-foreground">-</span>}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <div className="h-full rounded-full bg-chart-1" style={{ width: `${(m.shops_paying / premier) * 100}%` }} />
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {compte(m.shops_paying, "a payé", "ont payé")} · {compte(m.shops_registered, "inscrite", "inscrites")}
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
