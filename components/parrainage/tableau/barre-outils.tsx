"use client";

/**
 * Au-dessus d'une liste : la recherche, les filtres, les actions, le compte.
 *
 * Les filtres sont des PUCES (un `ToggleGroup` à choix unique) plutôt que des
 * listes déroulantes : on voit d'un coup d'œil ce qui est filtré, et chaque puce
 * porte son compte quand le serveur le donne.
 */
import { Search, X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { compte } from "@/lib/admin/format";
import { cn } from "@/lib/utils";

export function BarreOutils({
  recherche,
  onRecherche,
  placeholder = "Rechercher…",
  filtres,
  actions,
  total,
  unite = ["résultat", "résultats"],
  className,
}: {
  recherche?: string;
  onRecherche?: (valeur: string) => void;
  placeholder?: string;
  filtres?: ReactNode;
  actions?: ReactNode;
  total?: number;
  unite?: [string, string];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {onRecherche && (
          <div className="relative sm:max-w-sm sm:flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              value={recherche ?? ""}
              onChange={(e) => onRecherche(e.target.value)}
              placeholder={placeholder}
              aria-label={placeholder}
              className="pl-8 pr-8"
            />
            {recherche && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0.5 top-1/2 h-8 w-8 -translate-y-1/2"
                aria-label="Effacer la recherche"
                onClick={() => onRecherche("")}
              >
                <X className="h-4 w-4" aria-hidden />
              </Button>
            )}
          </div>
        )}
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          {total !== undefined && (
            <span className="mr-auto text-sm text-muted-foreground tabular-nums sm:mr-0">
              {compte(total, unite[0], unite[1])}
            </span>
          )}
          {actions}
        </div>
      </div>
      {filtres}
    </div>
  );
}

export interface OptionFiltre {
  valeur: string;
  libelle: string;
  compte?: number;
}

/** Des puces à choix unique ; défilent à l'horizontale sur un téléphone. */
export function PucesFiltres({
  valeur,
  onChange,
  options,
  libelle,
}: {
  valeur: string;
  onChange: (valeur: string) => void;
  options: OptionFiltre[];
  libelle: string;
}) {
  return (
    <ScrollArea className="w-full whitespace-nowrap">
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={valeur}
        // Une puce déjà choisie qu'on retouche ne doit pas tout désélectionner.
        onValueChange={(v) => v && onChange(v)}
        aria-label={libelle}
        className="w-max"
      >
        {options.map((o) => (
          <ToggleGroupItem
            key={o.valeur}
            value={o.valeur}
            className="px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            {o.libelle}
            {o.compte !== undefined && <span className="ml-1.5 tabular-nums opacity-70">{o.compte}</span>}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <ScrollBar orientation="horizontal" className="h-1.5" />
    </ScrollArea>
  );
}
