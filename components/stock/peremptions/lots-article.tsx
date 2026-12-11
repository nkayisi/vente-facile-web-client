"use client";

/**
 * Les lots d'un article, sur sa fiche : par entrepôt, avec leur date et leur
 * état, plus la part qui n'a pas de date.
 *
 * Les lots VIDES ne sont pas listés (`porteurs`) : ils sont la trace d'une
 * marchandise sortie, pas du stock. Chaque ligne mène à l'écran Péremptions,
 * où se font les gestes (retirer, corriger, dater).
 */

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";
import {
  dateFrDuJour, joursRestants, phraseJoursRestants, type EtatPeremption,
} from "@vente-facile/core";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useOrganization } from "@/components/auth/organization-checker";
import { getLots, getPartsSansDate } from "@/actions/stock.actions";
import { jourISO } from "@/lib/stock/nombres";

/** Au-delà, la fiche renvoie à l'écran Péremptions plutôt que de tout lister. */
const PLAFOND = 50;

const TON: Record<EtatPeremption, string> = {
  perime: "bg-destructive/10 text-destructive",
  bientot: "bg-warning/15 text-warning",
  ok: "bg-success/15 text-success",
  sans_date: "bg-muted text-muted-foreground",
};

export function LotsArticle({ productId }: { productId: string }) {
  const { data: session } = useSession();
  const { organization } = useOrganization();
  const jeton = session?.accessToken;
  const organisation = organization?.id;

  const lots = useQuery({
    queryKey: ["lots-article", organisation, productId],
    enabled: Boolean(jeton && organisation),
    queryFn: async () => {
      const r = await getLots(jeton!, organisation!, { product: productId, page_size: PLAFOND });
      if (!r.success || !r.data) throw new Error(r.message ?? "Impossible de lire les lots.");
      return r.data;
    },
  });

  const sansDate = useQuery({
    queryKey: ["parts-sans-date-article", organisation, productId],
    enabled: Boolean(jeton && organisation),
    queryFn: async () => {
      const r = await getPartsSansDate(jeton!, organisation!, { product: productId, page_size: PLAFOND });
      if (!r.success || !r.data) return [];
      return r.data.results;
    },
  });

  const lignes = lots.data?.results ?? [];
  const parts = sansDate.data ?? [];
  if (lots.isPending || (lignes.length === 0 && parts.length === 0 && !lots.isError)) {
    return null;
  }

  const aujourdhui = jourISO();
  const total = lots.data?.count ?? lignes.length;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-lg">Lots</CardTitle>
        <Link
          href="/dashboard/stock/peremptions"
          className="text-sm font-medium text-primary hover:underline"
        >
          Péremptions
        </Link>
      </CardHeader>
      <CardContent className="space-y-3">
        {lots.isError ? (
          <p className="text-sm text-destructive">{(lots.error as Error).message}</p>
        ) : null}

        {parts.length > 0 && (
          <div className="space-y-2">
            {parts.map((part) => (
              <div
                key={`${part.variant ?? ""}-${part.warehouse}`}
                className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{part.warehouse_name}</p>
                  <Badge variant="secondary" className={TON.sans_date}>Sans date</Badge>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">{part.quantity_display}</p>
              </div>
            ))}
          </div>
        )}

        {lignes.length > 0 && (
          <div className="space-y-2">
            {lignes.map((lot) => {
              const etat: EtatPeremption = lot.etat ?? "sans_date";
              const reste = lot.expiry_date ? joursRestants(lot.expiry_date, aujourdhui) : null;
              return (
                <Link
                  key={lot.id}
                  href={`/dashboard/stock/peremptions?lot=${lot.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 p-3 transition-colors hover:bg-muted"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="truncate font-medium">
                      {lot.warehouse_name}
                      <span className="ml-2 font-mono text-xs text-muted-foreground">{lot.batch_number}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {lot.expiry_date ? (
                        <>
                          <span className="inline-flex items-center gap-1 tabular-nums text-muted-foreground">
                            <CalendarClock className="h-3 w-3" />
                            {dateFrDuJour(lot.expiry_date)}
                          </span>
                          {reste !== null && (
                            <Badge variant="secondary" className={TON[etat]}>
                              {phraseJoursRestants(reste)}
                            </Badge>
                          )}
                        </>
                      ) : (
                        <Badge variant="secondary" className={TON.sans_date}>Sans date</Badge>
                      )}
                    </div>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">
                    {lot.quantity_display || lot.quantity}
                  </p>
                </Link>
              );
            })}
            {total > lignes.length && (
              <p className="text-xs text-muted-foreground tabular-nums">
                {lignes.length} lots affichés sur {total}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
