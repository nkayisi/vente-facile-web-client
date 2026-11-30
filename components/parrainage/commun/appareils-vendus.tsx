"use client";

/**
 * Le champ « Appareils vendus », pour l'administration comme pour l'espace : on
 * cherche parmi TOUT ce que le vendeur détient (au serveur), chaque appareil
 * avec ses prix dans chaque devise, puis on dit combien de chacun.
 *
 * ⚠ UNE VENTE SE RÈGLE DANS UNE SEULE DEVISE. Les appareils restent tous
 * visibles avec leurs devises ; celui qui n'a pas de prix dans la devise de la
 * vente se lit grisé, avec la raison. Quand les appareils choisis se vendent
 * dans plusieurs devises, on DEMANDE laquelle : rien n'est choisi d'office
 * (`deviseDeLaVente`), parce que le montant annoncé à l'acheteur en dépend.
 *
 * ⚠ AUCUN PRIX N'EST SAISI : il vient du catalogue, porté par chaque ligne.
 */
import { X } from "lucide-react";
import { ChampRecherche } from "@/components/parrainage/commun/champ-recherche";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { compte, montant } from "@/lib/admin/format";
import {
  basculerAppareil,
  lireSaisieAppareils,
  phraseAppareils,
  raisonNonAjoutable,
  retirerAppareil,
  type AppareilDetenu,
  type Prix,
  type SaisieAppareils,
} from "@/lib/parrainage/materiel";
import { produitDecimal } from "@/lib/parrainage/montants";
import type { Params } from "@/lib/parrainage/use-parrainage";
import { cn } from "@/lib/utils";

/** Les prix d'un appareil, la devise retenue en avant. */
function LesPrix({ prix, retenue }: { prix: Prix[]; retenue: string }) {
  if (!prix.length) return <span>Sans prix</span>;
  return (
    <span className="tabular-nums">
      {prix.map((p, i) => (
        <span key={p.currency}>
          {i > 0 && " · "}
          <span className={cn(retenue && p.currency === retenue && "font-medium text-foreground")}>{montant(p.amount, p.currency)}</span>
        </span>
      ))}
    </span>
  );
}

export function AppareilsVendus<T>({
  chemin,
  params,
  actif = true,
  versAppareil,
  description,
  aucunStock,
  valeur,
  onChange,
  tente,
  id = "appareils-vendus",
}: {
  /** Où chercher ce que le vendeur détient (`?q=` cherche par nom d'article). */
  chemin: string;
  params?: Params;
  actif?: boolean;
  versAppareil: (ligne: T) => AppareilDetenu;
  /** « Ce que Jean Mukendi détient » : ce que le champ propose, dit en une phrase. */
  description: string;
  /** Ce que dit une liste vide quand rien n'est cherché : le vendeur ne détient rien. */
  aucunStock: string;
  valeur: SaisieAppareils;
  onChange: (s: SaisieAppareils) => void;
  /** On a tenté d'envoyer : les erreurs se montrent. */
  tente: boolean;
  id?: string;
}) {
  const lu = lireSaisieAppareils(valeur);
  const { devise, retenue } = lu;
  const nombreChoisis = valeur.choisis.length;

  return (
    <section className="space-y-3">
      <div>
        <label htmlFor={id} className="text-sm font-medium">
          Appareils vendus *
        </label>
        <p className="text-xs text-muted-foreground">
          {description}, au prix du catalogue. Une vente se règle dans une seule devise.
        </p>
      </div>

      <ChampRecherche<T>
        id={id}
        chemin={chemin}
        params={params}
        actif={actif}
        garderOuvert
        valeur={nombreChoisis ? `${compte(nombreChoisis, "appareil choisi", "appareils choisis")} : en ajouter ou en retirer` : null}
        placeholder="Choisir les appareils vendus"
        placeholderRecherche="Nom de l'appareil"
        vide="Aucun appareil détenu ne correspond."
        videSansRecherche={aucunStock}
        invalide={tente && !nombreChoisis}
        cle={(t) => versAppareil(t).id}
        estChoisi={(t) => valeur.choisis.some((a) => a.id === versAppareil(t).id)}
        raisonIndisponible={(t) => raisonNonAjoutable(versAppareil(t), valeur.choisis, valeur.devise)}
        onChoisir={(t) => onChange(basculerAppareil(valeur, versAppareil(t)))}
        rendu={(t) => {
          const a = versAppareil(t);
          return (
            <>
              <p className="truncate font-medium">{a.name}</p>
              <p className="text-xs text-muted-foreground">
                <LesPrix prix={a.prices} retenue={retenue} /> · {phraseAppareils(a.units)} en stock
              </p>
            </>
          );
        }}
      />

      {nombreChoisis > 0 && (
        <ul className="divide-y rounded-lg border">
          {lu.lignes.map((l) => (
            <li key={l.appareil.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{l.appareil.name}</p>
                <p className="text-xs text-muted-foreground">
                  <LesPrix prix={l.appareil.prices} retenue={retenue} /> · {phraseAppareils(l.appareil.units)} en stock
                </p>
                {l.saisie.trim() !== "" && l.lu.erreur && <p className="text-xs text-destructive">{l.lu.erreur}</p>}
                {l.trop && <p className="text-xs text-destructive">Au plus {phraseAppareils(l.appareil.units)}.</p>}
                {tente && l.saisie.trim() === "" && <p className="text-xs text-destructive">Indiquez le nombre d&apos;appareils.</p>}
              </div>
              <div className="flex items-center gap-2">
                {l.prix !== null && l.lu.nombre !== undefined && !l.trop && (
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {montant(produitDecimal(l.prix, l.lu.nombre), retenue)}
                  </span>
                )}
                <Input
                  inputMode="numeric"
                  className="w-20"
                  aria-label={`Nombre de ${l.appareil.name}`}
                  value={l.saisie}
                  aria-invalid={Boolean(l.lu.erreur && (tente || l.saisie.trim() !== "")) || l.trop}
                  onChange={(e) => onChange({ ...valeur, nombres: { ...valeur.nombres, [l.appareil.id]: e.target.value } })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  aria-label={`Retirer ${l.appareil.name}`}
                  onClick={() => onChange(retirerAppareil(valeur, l.appareil.id))}
                >
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {devise.etat === "a_choisir" && (
        <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
          <p className="text-sm font-medium" id={`${id}-devise`}>
            Régler en *
          </p>
          <p className="text-xs text-muted-foreground">
            Ces appareils ont un prix en {devise.choix.join(" et en ")} : choisissez la devise dans laquelle l&apos;acheteur règle.
          </p>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-labelledby={`${id}-devise`}
            value={devise.devise ?? ""}
            onValueChange={(v) => onChange({ ...valeur, devise: v })}
            className="w-full justify-start sm:w-auto"
          >
            {devise.choix.map((d) => (
              <ToggleGroupItem key={d} value={d} className="flex-1 sm:flex-none" aria-invalid={tente && !devise.devise}>
                {d}
                {lu.valides.length > 0 && <span className="tabular-nums text-muted-foreground"> · {montant(lu.totalDans(d), d)}</span>}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {tente && !devise.devise && <p className="text-xs text-destructive">Choisissez la devise du règlement.</p>}
        </div>
      )}
      {devise.etat === "imposee" && valeur.choisis.some((a) => a.prices.length > 1) && (
        <p className="text-xs text-muted-foreground">Réglée en {devise.devise} : la seule devise où chacun de ces appareils a un prix.</p>
      )}
      {devise.etat === "conflit" && (
        <p className="text-xs text-destructive">
          Ces appareils n&apos;ont aucun prix dans une même devise : une vente se règle dans une seule devise. Enregistrez-les en deux ventes.
        </p>
      )}

      {tente && !nombreChoisis && <p className="text-xs text-destructive">Choisissez au moins un appareil vendu.</p>}
      {retenue && lu.valides.length > 0 && (
        <p className="text-right text-sm">
          Total annoncé : <span className="font-semibold tabular-nums">{montant(lu.totalDans(retenue), retenue)}</span>
        </p>
      )}
    </section>
  );
}
