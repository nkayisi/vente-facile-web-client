"use client";

/**
 * Une liste vide DIT pourquoi : « rien encore » n'est pas « rien pour ce filtre ».
 *
 * ⚠ Sous un filtre, l'état vide offre de le retirer : sans cette issue, une
 * liste vidée par un filtre oublié se lit comme une perte de données.
 */
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

export function EtatVide({
  icone: Icone = Inbox,
  titre,
  description,
  action,
  filtre,
  onEffacer,
}: {
  icone?: LucideIcon;
  titre: string;
  description?: ReactNode;
  action?: ReactNode;
  /** Un filtre est posé : on propose de le retirer plutôt que l'action. */
  filtre?: boolean;
  onEffacer?: () => void;
}) {
  return (
    <Empty className="border-0 py-10">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icone aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{filtre ? "Rien ne correspond" : titre}</EmptyTitle>
        <EmptyDescription>
          {filtre ? "Aucune ligne pour cette recherche ou ce filtre." : description}
        </EmptyDescription>
      </EmptyHeader>
      {filtre && onEffacer ? (
        <EmptyContent>
          <Button variant="outline" size="sm" onClick={onEffacer}>
            Retirer les filtres
          </Button>
        </EmptyContent>
      ) : action ? (
        <EmptyContent>{action}</EmptyContent>
      ) : null}
    </Empty>
  );
}
