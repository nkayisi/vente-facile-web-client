/**
 * Un reste dû par devise : gagné, versé, reste. Jamais deux devises sommées.
 */
import { montant } from "@/lib/admin/format";
import type { SoldeParDevise } from "@/lib/parrainage/types";

export function Soldes({ valeurs, vide = "Rien n'est dû." }: { valeurs: SoldeParDevise[]; vide?: string }) {
  if (!valeurs.length) return <p className="text-sm text-muted-foreground">{vide}</p>;
  return (
    <ul className="space-y-1.5">
      {valeurs.map((s) => (
        <li key={s.currency} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-sm">
          <span className="font-semibold tabular-nums">{montant(s.due, s.currency)} à verser</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            gagné {montant(s.earned, s.currency)} · versé {montant(s.paid, s.currency)}
          </span>
        </li>
      ))}
    </ul>
  );
}
