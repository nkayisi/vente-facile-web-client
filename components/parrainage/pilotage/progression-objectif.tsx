/**
 * L'objectif du mois : deux barres (inscrites, qui ont payé), ce qui manque, et les
 * jours qui restent. Atteint, la barre passe au vert.
 *
 * ⚠ Le RÉALISÉ vient du serveur, compté avec les règles du tableau de bord :
 * l'écran ne recompte rien.
 */
import { CircleCheck, Target } from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { compte } from "@/lib/admin/format";
import { avancement, joursRestantsDuMois, moisCourant, nomDuMois } from "@/lib/parrainage/objectifs";
import type { CiblesObjectif, ProgressionObjectif } from "@/lib/parrainage/types";
import { cn } from "@/lib/utils";

export function BarreObjectif({
  libelle,
  fait,
  cible,
  compacte = false,
}: {
  libelle: string;
  fait: number;
  cible: number;
  compacte?: boolean;
}) {
  const a = avancement(fait, cible);
  if (!a) return null;
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className={cn("text-muted-foreground", compacte && "text-xs")}>{libelle}</span>
        <span className={cn("font-medium tabular-nums", compacte && "text-xs", a.atteint && "text-success")}>
          {fait} / {cible}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={libelle}
        aria-valuemin={0}
        aria-valuemax={cible}
        aria-valuenow={Math.min(fait, cible)}
        className={cn("w-full overflow-hidden rounded-full bg-muted", compacte ? "h-1.5" : "h-2")}
      >
        <div
          className={cn("h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none", a.atteint ? "bg-success" : "bg-primary")}
          style={{ width: `${a.pourcent}%` }}
        />
      </div>
    </div>
  );
}

export function BarresObjectif({ cibles, faits, compacte }: { cibles: CiblesObjectif; faits: CiblesObjectif; compacte?: boolean }) {
  return (
    <div className="space-y-2.5">
      <BarreObjectif libelle="Boutiques inscrites" fait={faits.shops_registered} cible={cibles.shops_registered} compacte={compacte} />
      <BarreObjectif libelle="Boutiques qui ont payé" fait={faits.shops_paying} cible={cibles.shops_paying} compacte={compacte} />
    </div>
  );
}

export function ProgressionObjectifCarte({
  objectif,
  chargement,
  action,
  vide,
  className,
}: {
  objectif: ProgressionObjectif | null | undefined;
  chargement?: boolean;
  /** Le bouton « Fixer l'objectif », pour qui peut le fixer. */
  action?: ReactNode;
  /** Ce qui s'affiche sans objectif ; absent : la carte n'existe pas. */
  vide?: ReactNode;
  className?: string;
}) {
  if (chargement) return <Skeleton className={cn("h-36 w-full rounded-xl", className)} />;
  if (!objectif && !vide) return null;
  const mois = objectif?.month ?? moisCourant();
  const atteint =
    objectif &&
    objectif.done.shops_registered >= objectif.target.shops_registered &&
    objectif.done.shops_paying >= objectif.target.shops_paying;
  const restants = joursRestantsDuMois();
  return (
    <Card className={cn("gap-3 p-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Target className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-medium">Objectif de {nomDuMois(mois)}</h3>
            <p className="text-xs text-muted-foreground">
              {atteint ? "Atteint, bravo." : `Encore ${compte(restants, "jour", "jours")} dans le mois.`}
            </p>
          </div>
        </div>
        {atteint ? <CircleCheck className="h-5 w-5 shrink-0 text-success" aria-label="Objectif atteint" /> : action}
      </div>
      {objectif ? <BarresObjectif cibles={objectif.target} faits={objectif.done} /> : vide}
      {atteint && action && <div className="flex justify-end">{action}</div>}
    </Card>
  );
}
