/**
 * L'en-tête d'une section de l'espace : une pastille d'icône, un titre, une phrase.
 *
 * Le même motif que les tuiles de chiffres et les cartes du tableau de bord :
 * une page de l'espace se lit partout de la même façon.
 */
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function EnTeteSection({
  icone: Icone,
  titre,
  detail,
  action,
  className,
}: {
  icone: LucideIcon;
  titre: string;
  detail?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icone className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{titre}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </div>
      {action}
    </div>
  );
}
