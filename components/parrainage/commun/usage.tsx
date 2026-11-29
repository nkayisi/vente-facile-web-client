/**
 * Le niveau d'usage d'une boutique : jours actifs sur les 30 derniers, et la
 * dernière vente. JAMAIS un montant ni un nombre de ventes (décision du
 * 2026-11-26) : on dit si la boutique travaille, pas son volume d'affaires.
 */
import { jourCourt } from "@/lib/parrainage/dates";
import { cn } from "@/lib/utils";

export function Usage({ jours, derniereVente, compact = false }: { jours: number | null; derniereVente: string | null; compact?: boolean }) {
  if (jours === null || jours === undefined) return <span className="text-muted-foreground">-</span>;
  const part = Math.min(100, Math.round((jours / 30) * 100));
  const ton = jours === 0 ? "bg-muted-foreground/30" : jours < 8 ? "bg-warning" : "bg-success";
  return (
    <div className={cn("min-w-28", compact && "min-w-0")}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium tabular-nums">{jours}/30 j</span>
        {!compact && (
          <span className="truncate text-muted-foreground">
            {derniereVente ? `vente le ${jourCourt(derniereVente)}` : "aucune vente"}
          </span>
        )}
      </div>
      <div
        className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={30}
        aria-valuenow={jours}
        aria-label={`${jours} jours actifs sur 30`}
      >
        <div className={cn("h-full rounded-full", ton)} style={{ width: `${Math.max(part, jours ? 4 : 0)}%` }} />
      </div>
    </div>
  );
}
