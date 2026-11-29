/**
 * Ce qui attend un geste de l'administration : les anomalies, les contrats qui
 * finissent sous trente jours (le temps de les prolonger avant qu'une commission
 * ne tombe hors contrat), les demandes de versement.
 */
import { AlertTriangle, CalendarClock, ChevronRight, HandCoins, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Pastille } from "@/components/parrainage/commun/pastille";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { jourCourt } from "@/lib/parrainage/dates";
import type { ContratQuiFinit } from "@/lib/parrainage/types";

function Ligne({ href, icone, titre, detail, compte }: { href: string; icone: ReactNode; titre: string; detail?: string; compte?: ReactNode }) {
  return (
    <Link href={href} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/60">
      {icone}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{titre}</span>
        {detail && <span className="block truncate text-xs text-muted-foreground">{detail}</span>}
      </span>
      {compte}
      <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
    </Link>
  );
}

export function CarteAttention({
  anomalies,
  contrats,
  demandes,
  chargement,
}: {
  anomalies: number | undefined;
  contrats: ContratQuiFinit[] | undefined;
  demandes?: number;
  chargement?: boolean;
}) {
  const rien = !anomalies && !contrats?.length && !demandes;
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-base">À traiter</CardTitle>
        <CardDescription>Ce qui attend un geste de l&apos;administration.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-1">
        {chargement ? (
          <Skeleton className="h-28 w-full" />
        ) : rien ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted-foreground">
            <ShieldCheck className="h-5 w-5 text-success" aria-hidden />
            Rien n&apos;attend : tout s&apos;est fait seul.
          </div>
        ) : (
          <>
            {Boolean(anomalies) && (
              <Ligne
                href="/admin/parrainage/suivi"
                icone={<AlertTriangle className="h-4 w-4 text-destructive" aria-hidden />}
                titre="Anomalies à résoudre"
                compte={<Pastille ton="danger">{anomalies}</Pastille>}
              />
            )}
            {Boolean(demandes) && (
              <Ligne
                href="/admin/parrainage/finance?onglet=demandes"
                icone={<HandCoins className="h-4 w-4 text-primary" aria-hidden />}
                titre="Demandes de versement"
                compte={<Pastille ton="info">{demandes}</Pastille>}
              />
            )}
            {(contrats ?? []).slice(0, 5).map((c) => (
              <Ligne
                key={`${c.type}-${c.id}`}
                href={c.type === "partner" ? `/admin/parrainage/partenaires/${c.id}` : `/admin/parrainage/agents/${c.id}`}
                icone={<CalendarClock className="h-4 w-4 text-warning" aria-hidden />}
                titre={c.name}
                detail={`Contrat jusqu'au ${jourCourt(c.end)}`}
                compte={<Pastille ton="attention">{c.days_left === 0 ? "aujourd'hui" : `${c.days_left} j`}</Pastille>}
              />
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
