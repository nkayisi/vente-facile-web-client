/** Une personne dans une liste : son avatar à initiales, son nom, une ligne de détail. */
import type { ReactNode } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { initiales } from "@/lib/parrainage/personnes";
import { cn } from "@/lib/utils";

export function Personne({
  nom,
  detail,
  taille = "md",
  className,
}: {
  nom: string;
  detail?: ReactNode;
  taille?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dim = taille === "lg" ? "h-12 w-12 text-base" : taille === "sm" ? "h-7 w-7 text-[11px]" : "h-9 w-9 text-xs";
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <Avatar className={cn("shrink-0", dim)}>
        <AvatarFallback className="bg-primary/10 font-semibold text-primary">{initiales(nom)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className={cn("truncate font-medium", taille === "lg" && "text-lg")}>{nom}</p>
        {detail && <div className="truncate text-xs text-muted-foreground">{detail}</div>}
      </div>
    </div>
  );
}
