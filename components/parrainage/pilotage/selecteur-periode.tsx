"use client";

/** Trois périodes glissantes, comparées chacune à la précédente de même longueur. */
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PERIODES, type ClePeriode } from "@/lib/parrainage/periodes";

export function SelecteurPeriode({ valeur, onChange }: { valeur: ClePeriode; onChange: (cle: ClePeriode) => void }) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={valeur}
      onValueChange={(v) => v && onChange(v as ClePeriode)}
      aria-label="Période"
      className="w-full sm:w-auto"
    >
      {PERIODES.map((p) => (
        <ToggleGroupItem
          key={p.valeur}
          value={p.valeur}
          className="flex-1 px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground sm:flex-none"
        >
          {p.libelle}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
