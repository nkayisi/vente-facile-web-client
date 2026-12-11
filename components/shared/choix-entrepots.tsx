"use client";

/**
 * Le champ « Entrepôts » d'une création d'article ou d'un import : où
 * l'article sera DISPONIBLE, au moins un.
 *
 * Les règles (ce qui est proposé, ce qui est coché au départ, « Tout
 * sélectionner ») vivent dans `@vente-facile/core` (`assortiment`) : le
 * terminal coche et libelle à l'identique. Ce composant ne fait que les rendre.
 */
import { Loader2 } from "lucide-react";
import {
  basculerEntrepot,
  basculerTout,
  libelleToutSelectionner,
  toutCoche,
} from "@vente-facile/core";

import { cn } from "@/lib/utils";

export interface EntrepotCochable {
  id: string;
  name: string;
  code?: string;
}

interface ChoixEntrepotsProps {
  /** Les entrepôts gérables (`entrepotsGerables`), dans leur ordre d'affichage. */
  entrepots: readonly EntrepotCochable[];
  coches: readonly string[];
  onChange: (coches: string[]) => void;
  chargement?: boolean;
  /** Le refus du serveur ou du formulaire, sous le champ. */
  erreur?: string | null;
  className?: string;
  idPrefix?: string;
}

export function ChoixEntrepots({
  entrepots,
  coches,
  onChange,
  chargement = false,
  erreur,
  className,
  idPrefix = "entrepot",
}: ChoixEntrepotsProps) {
  if (chargement) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Chargement des entrepôts…
      </p>
    );
  }
  if (entrepots.length === 0) {
    return (
      <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground">
        Aucun entrepôt actif dans votre périmètre.
      </p>
    );
  }

  const pris = new Set(coches);
  const tout = toutCoche(entrepots, coches);

  return (
    <div className={cn("space-y-2", className)}>
      <div
        className={cn(
          "max-h-56 space-y-1 overflow-y-auto rounded-md border p-2",
          erreur ? "border-destructive" : "border-input",
        )}
        role="group"
        aria-describedby={erreur ? `${idPrefix}-erreur` : undefined}
      >
        {entrepots.length > 1 ? (
          <label
            htmlFor={`${idPrefix}-tout`}
            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm font-medium hover:bg-muted"
          >
            <input
              id={`${idPrefix}-tout`}
              type="checkbox"
              className="size-4 rounded border-input accent-primary"
              checked={tout}
              onChange={() => onChange(basculerTout(entrepots, coches))}
            />
            {libelleToutSelectionner(entrepots, coches)}
          </label>
        ) : null}
        {entrepots.map((e) => (
          <label
            key={e.id}
            htmlFor={`${idPrefix}-${e.id}`}
            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted"
          >
            <input
              id={`${idPrefix}-${e.id}`}
              type="checkbox"
              className="size-4 rounded border-input accent-primary"
              checked={pris.has(e.id)}
              onChange={() => onChange(basculerEntrepot(entrepots, coches, e.id))}
            />
            <span className="min-w-0 truncate">
              {e.name}
              {e.code ? <span className="ml-1 text-muted-foreground">({e.code})</span> : null}
            </span>
          </label>
        ))}
      </div>
      {erreur ? (
        <p id={`${idPrefix}-erreur`} className="text-sm text-destructive">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
