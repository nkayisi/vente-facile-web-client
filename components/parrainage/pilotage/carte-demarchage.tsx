/**
 * Le démarchage, vu de l'administration : des COMPTES, jamais un nom.
 * Le carnet d'un partenaire ou d'un agent reste le sien.
 */
import { ClipboardList } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { compte } from "@/lib/admin/format";
import { pourCent } from "@/lib/parrainage/periodes";
import type { ComptesProspects } from "@/lib/parrainage/types";

export function CarteDemarchage({ comptes, chargement }: { comptes: ComptesProspects | undefined; chargement?: boolean }) {
  if (chargement) return <Skeleton className="h-32 w-full rounded-xl" />;
  if (!comptes) return null;
  return (
    <Card className="gap-3 p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <ClipboardList className="h-4 w-4" aria-hidden />
        </span>
        <h3 className="text-sm font-medium">Démarchage</h3>
      </div>
      {comptes.created ? (
        <>
          <p className="text-2xl font-semibold tabular-nums">{pourCent(comptes.conversion)}</p>
          <p className="text-sm text-muted-foreground">
            des {compte(comptes.created, "prospect noté", "prospects notés")} sur la période sont inscrits ;{" "}
            {compte(comptes.lost, "perdu", "perdus")}.
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Aucun prospect noté sur la période.</p>
      )}
    </Card>
  );
}
