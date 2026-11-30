"use client";

/**
 * Les deux parts d'un agent : de ma commission sur les abonnements, et de ma
 * commission sur le matériel. Chacune est facultative : vide, rien sur cette
 * source.
 *
 * ⚠ SANS TAUX SUR UNE SOURCE, PAS DE PART SUR CETTE SOURCE : une part de rien
 * ne rapporte rien, et l'afficher le laisserait croire à l'agent. Le champ est
 * alors fermé, et la raison écrite dessous (le serveur refuse aussi). Les deux
 * sources suivent la même règle : chacun de mes taux est facultatif.
 */
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pourcentage } from "@/lib/admin/format";

export function ChampsParts({
  id,
  abonnement,
  materiel,
  onAbonnement,
  onMateriel,
  tauxAbonnement,
  tauxMateriel,
  erreurs,
}: {
  id: string;
  abonnement: string;
  materiel: string;
  onAbonnement: (v: string) => void;
  onMateriel: (v: string) => void;
  /** Mes propres taux : ce dont l'agent reçoit une part. */
  tauxAbonnement: string | null | undefined;
  tauxMateriel: string | null | undefined;
  erreurs?: Record<string, string>;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-abonnement`}>Part sur les abonnements (%)</Label>
        <Input
          id={`${id}-abonnement`}
          inputMode="decimal"
          placeholder={tauxAbonnement ? "Vide : rien sur les abonnements" : "Indisponible"}
          value={tauxAbonnement ? abonnement : ""}
          disabled={!tauxAbonnement}
          onChange={(e) => onAbonnement(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          {tauxAbonnement
            ? `De votre commission de ${pourcentage(tauxAbonnement)} sur chaque abonnement payé.`
            : "Vous ne touchez pas de commission sur les abonnements : vous ne pouvez pas en donner une part."}
        </p>
        {erreurs?.share && <p className="text-xs text-destructive">{erreurs.share}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-materiel`}>Part sur le matériel (%)</Label>
        <Input
          id={`${id}-materiel`}
          inputMode="decimal"
          placeholder={tauxMateriel ? "Vide : rien sur le matériel" : "Indisponible"}
          value={tauxMateriel ? materiel : ""}
          disabled={!tauxMateriel}
          onChange={(e) => onMateriel(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          {tauxMateriel
            ? `De votre commission de ${pourcentage(tauxMateriel)} sur chaque vente de matériel.`
            : "Vous ne touchez pas de commission sur le matériel : vous ne pouvez pas en donner une part."}
        </p>
        {erreurs?.equipment_share && <p className="text-xs text-destructive">{erreurs.equipment_share}</p>}
      </div>
    </>
  );
}
