"use client";

/**
 * Les deux taux d'un partenaire ou d'un agent direct : sur les abonnements, et
 * sur le matériel vendu. Chacun est facultatif : vide, rien sur cette source.
 *
 * Rendus en deux cellules : ils prennent les deux colonnes d'une grille
 * `sm:grid-cols-2`, et s'empilent sur un téléphone.
 */
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { aucunTaux, PHRASE_AUCUN_TAUX } from "@/lib/parrainage/formulaires";

export function ChampsTaux({
  id,
  abonnement,
  materiel,
  onAbonnement,
  onMateriel,
  erreurs,
  verifier = false,
}: {
  id: string;
  abonnement: string;
  materiel: string;
  onAbonnement: (v: string) => void;
  onMateriel: (v: string) => void;
  erreurs?: Record<string, string>;
  /** Vrai une fois l'envoi tenté : « aucun taux » ne crie pas avant la première frappe. */
  verifier?: boolean;
}) {
  const vide = verifier && aucunTaux(abonnement, materiel);
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-abonnement`}>Sur chaque abonnement payé (%)</Label>
        <Input
          id={`${id}-abonnement`}
          inputMode="decimal"
          placeholder="Vide : rien sur les abonnements"
          value={abonnement}
          aria-invalid={vide || Boolean(erreurs?.rate)}
          onChange={(e) => onAbonnement(e.target.value)}
        />
        {erreurs?.rate && <p className="text-xs text-destructive">{erreurs.rate}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-materiel`}>Sur chaque vente de matériel (%)</Label>
        <Input
          id={`${id}-materiel`}
          inputMode="decimal"
          placeholder="Vide : rien sur le matériel"
          value={materiel}
          aria-invalid={vide || Boolean(erreurs?.equipment_rate)}
          onChange={(e) => onMateriel(e.target.value)}
        />
        {erreurs?.equipment_rate && <p className="text-xs text-destructive">{erreurs.equipment_rate}</p>}
      </div>
      {vide && <p className="text-xs text-destructive sm:col-span-2">{PHRASE_AUCUN_TAUX}</p>}
    </>
  );
}
