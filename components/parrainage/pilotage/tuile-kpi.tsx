/**
 * Un relevé du tableau de bord : un libellé, une valeur, son évolution.
 *
 * ⚠ Un montant s'écrit EN ENTIER (jamais « 2,3 M ») et une devise par ligne :
 * quand la place manque, c'est la taille du texte qui cède (`statValueSize`
 * pour le corps de départ, puis `ValeurAjustee`, qui MESURE la tuile),
 * jamais le nombre de chiffres.
 */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { statValueSize } from "@/components/shared/StatValue";
import { ValeurAjustee } from "@/components/shared/ValeurAjustee";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function TuileKpi({
  titre,
  icone: Icone,
  valeur,
  lignes,
  evolution,
  aide,
  chargement,
  vide = "Rien",
  className,
}: {
  titre: string;
  icone: LucideIcon;
  valeur?: string;
  /** Plusieurs valeurs (une par devise) ; chacune porte son évolution. */
  lignes?: Array<{ cle: string; valeur: string; evolution?: ReactNode }>;
  evolution?: ReactNode;
  aide?: ReactNode;
  chargement?: boolean;
  /** Ce qui s'écrit quand aucune devise n'a de montant. */
  vide?: string;
  className?: string;
}) {
  return (
    <Card className={cn("gap-3 p-4", className)}>
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icone className="h-4 w-4" aria-hidden />
        </span>
        {/* Deux lignes plutôt qu'un titre tronqué : un mot coupé ne dit plus ce que le chiffre mesure. */}
        <h3 className="line-clamp-2 min-w-0 text-sm font-medium leading-tight text-muted-foreground">{titre}</h3>
      </div>
      {chargement ? (
        <Skeleton className="h-8 w-28" />
      ) : lignes ? (
        lignes.length ? (
          <div className="space-y-1">
            {lignes.map((l) => (
              <div key={l.cle} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <ValeurAjustee className={cn("font-semibold tracking-tight", statValueSize(l.valeur))} title={l.valeur}>
                  {l.valeur}
                </ValeurAjustee>
                {l.evolution}
              </div>
            ))}
          </div>
        ) : (
          // Aucune devise : écrire « 0 » sans symbole ne dirait pas zéro de quoi.
          <p className="py-1 text-base font-medium text-muted-foreground">{vide}</p>
        )
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <ValeurAjustee className={cn("font-semibold tracking-tight", statValueSize(valeur ?? "-"))} title={valeur}>
            {valeur ?? "-"}
          </ValeurAjustee>
          {evolution}
        </div>
      )}
      {aide && <p className="text-xs text-pretty text-muted-foreground">{aide}</p>}
    </Card>
  );
}
