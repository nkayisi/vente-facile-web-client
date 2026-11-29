/**
 * Les gains À VENIR : ce que rapporteraient les renouvellements des prochains
 * jours, si les boutiques renouvellent.
 *
 * ⚠ UNE ESTIMATION SE VOIT COMME TELLE : bordure pointillée, mention
 * « Estimation », et la condition écrite en clair. Elle n'est jamais ajoutée à
 * ce qui est dû : rien n'est encore payé.
 */
import { Sparkles } from "lucide-react";

import { Pastille } from "@/components/parrainage/commun/pastille";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { compte, montant } from "@/lib/admin/format";
import type { Estimation, MontantDevise } from "@/lib/parrainage/types";
import { cn } from "@/lib/utils";

function Montants({ libelle, liste }: { libelle: string; liste?: MontantDevise[] }) {
  if (!liste) return null;
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{libelle}</p>
      {liste.length ? (
        liste.map((m) => (
          <p key={m.currency} className="font-semibold tabular-nums">
            {montant(m.amount, m.currency)}
          </p>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">Rien</p>
      )}
    </div>
  );
}

export function CarteEstimation({
  estimation,
  public: lecteur,
  chargement,
  className,
}: {
  estimation: Estimation | undefined;
  public: "admin" | "partenaire" | "agent";
  chargement?: boolean;
  className?: string;
}) {
  if (chargement) return <Skeleton className={cn("h-36 w-full rounded-xl", className)} />;
  if (!estimation) return null;
  const jours = estimation.horizon_days;
  return (
    <Card className={cn("gap-3 border-dashed bg-transparent p-4 shadow-none", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 basis-40 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-chart-2/15 text-chart-2">
            <Sparkles className="h-4 w-4" aria-hidden />
          </span>
          <h3 className="text-sm font-medium leading-tight text-muted-foreground">Prévision des {jours} prochains jours</h3>
        </div>
        <Pastille ton="info">Estimation</Pastille>
      </div>
      {estimation.renewals ? (
        <>
          <p className="text-sm">
            {estimation.renewals === 1
              ? "1 boutique renouvelle son abonnement"
              : `${compte(estimation.renewals, "boutique renouvelle", "boutiques renouvellent")} leur abonnement`}{" "}
            d&apos;ici {jours} jours.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {lecteur === "admin" ? (
              <>
                <Montants libelle="Vente Facile pourrait encaisser" liste={estimation.collected} />
                <Montants libelle="Commissions ouvertes" liste={estimation.commissions} />
              </>
            ) : (
              <>
                <Montants libelle="Je pourrais gagner" liste={estimation.earned} />
                {lecteur === "partenaire" && <Montants libelle="Dont la part de mes agents" liste={estimation.owed_to_agents} />}
              </>
            )}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Aucun abonnement actif ne se renouvelle d&apos;ici {jours} jours.</p>
      )}
      <p className="text-xs text-muted-foreground">
        Si ces boutiques renouvellent par Mobile Money, au prix actuel. Rien n&apos;est dû tant que le paiement n&apos;est pas confirmé.
      </p>
    </Card>
  );
}
