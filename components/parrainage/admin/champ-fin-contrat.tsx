"use client";

/**
 * La fin d'un contrat, ou « sans date de fin » : un contrat à durée indéterminée.
 *
 * ⚠ Coché, le champ disparaît et n'est plus exigé : l'appelant envoie `null`,
 * jamais une chaîne vide (le serveur la lit d'ailleurs comme « sans fin »).
 */
import { Infinity as Infini } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function ChampFinDeContrat({
  id,
  debut,
  fin,
  sansFin,
  onFin,
  onSansFin,
  erreur,
}: {
  id: string;
  debut: string;
  fin: string;
  sansFin: boolean;
  onFin: (v: string) => void;
  onSansFin: (v: boolean) => void;
  erreur?: string | null;
}) {
  // Les dates s'écrivent AAAA-MM-JJ : leur ordre de chaînes est leur ordre de jours.
  const incoherente = !sansFin && Boolean(debut && fin) && fin < debut;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={sansFin ? `${id}-sans-fin` : id}>Fin du contrat{sansFin ? "" : " *"}</Label>
      {sansFin ? (
        <p className="flex h-9 items-center gap-2 rounded-md border border-dashed px-3 text-sm text-muted-foreground">
          <Infini className="h-4 w-4 shrink-0" aria-hidden /> Durée indéterminée
        </p>
      ) : (
        <Input
          id={id}
          type="date"
          required
          min={debut || undefined}
          value={fin}
          onChange={(e) => onFin(e.target.value)}
          aria-invalid={incoherente}
        />
      )}
      <label htmlFor={`${id}-sans-fin`} className="flex cursor-pointer items-center gap-2 pt-0.5 text-sm">
        <Switch id={`${id}-sans-fin`} checked={sansFin} onCheckedChange={onSansFin} />
        Sans date de fin
      </label>
      {incoherente ? (
        <p className="text-xs text-destructive">La fin du contrat ne peut pas précéder son début.</p>
      ) : (
        erreur && <p className="text-xs text-destructive">{erreur}</p>
      )}
    </div>
  );
}

/** Les dates d'un contrat sont-elles incohérentes (fin avant début) ? */
export function finAvantDebut(debut: string, fin: string, sansFin: boolean): boolean {
  return !sansFin && Boolean(debut && fin) && fin < debut;
}
