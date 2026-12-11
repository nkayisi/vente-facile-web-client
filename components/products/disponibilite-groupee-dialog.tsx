"use client";

/**
 * Rendre disponibles, ou retirer, plusieurs articles dans plusieurs entrepôts
 * d'un seul geste (liste Produits).
 *
 * Le serveur répond paire par paire : ce qui est fait est fait, et chaque
 * retrait refusé est NOMMÉ (article, entrepôt, cause). La boîte reste ouverte
 * sur ce bilan : un refus qu'on ne lit pas est un refus qu'on croit réussi.
 */
import { useState } from "react";
import { useSession } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { AUCUN_ENTREPOT_CHOISI, cochesInitiales } from "@vente-facile/core";

import { bulkProductAvailability, type RefusDeRetrait } from "@/actions/products.actions";
import { useOrganization } from "@/components/auth/organization-checker";
import { ChoixEntrepots } from "@/components/shared/choix-entrepots";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useEntrepots } from "@/hooks/use-entrepots";
import { pluriel } from "@/lib/accord";

export type ActionGroupee = "ajout" | "retrait";

interface Bilan {
  faits: number;
  deja: number;
  refus: RefusDeRetrait[];
}

export function DisponibiliteGroupeeDialog({
  action,
  produits,
  onClose,
  onTermine,
}: {
  action: ActionGroupee;
  produits: string[];
  onClose: () => void;
  /** Après un geste réussi, même partiel : la liste se relit. */
  onTermine: () => void;
}) {
  const { data: session } = useSession();
  const { organization } = useOrganization();
  const queryClient = useQueryClient();
  const { actionnables, chargementListe } = useEntrepots({ liste: true });
  const [coches, setCoches] = useState<string[] | null>(null);
  const choisis = coches ?? cochesInitiales(actionnables);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [bilan, setBilan] = useState<Bilan | null>(null);

  const ajout = action === "ajout";
  const titre = ajout ? "Rendre disponible" : "Retirer";

  const envoyer = async () => {
    if (choisis.length === 0) {
      setErreur(AUCUN_ENTREPOT_CHOISI);
      return;
    }
    if (!session?.accessToken || !organization?.id) return;
    setErreur(null);
    setEnvoi(true);
    try {
      const r = await bulkProductAvailability(session.accessToken, organization.id, {
        products: produits,
        warehouses: choisis,
        action,
      });
      if (!r.success || !r.data) {
        setErreur(r.message || "Le geste n'a pas pu être enregistré");
        return;
      }
      const d = r.data;
      const resultat: Bilan = {
        faits: (ajout ? d.ajoutes : d.retires) ?? 0,
        deja: d.deja ?? 0,
        refus: d.refus ?? [],
      };
      void queryClient.invalidateQueries({ queryKey: ["assortiment-resume"] });
      void queryClient.invalidateQueries({ queryKey: ["disponibilite-article"] });
      onTermine();
      if (resultat.refus.length === 0) {
        toast.success(
          ajout
            ? `${pluriel(resultat.faits, "disponibilité ajoutée", "disponibilités ajoutées")}`
            : `${pluriel(resultat.faits, "disponibilité retirée", "disponibilités retirées")}`,
        );
        onClose();
        return;
      }
      setBilan(resultat);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-1 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
          <DialogDescription>{pluriel(produits.length, "article sélectionné", "articles sélectionnés")}</DialogDescription>
        </DialogHeader>

        {bilan ? (
          <div className="space-y-3 text-sm">
            <p className="tabular-nums">
              {ajout
                ? pluriel(bilan.faits, "disponibilité ajoutée", "disponibilités ajoutées")
                : pluriel(bilan.faits, "disponibilité retirée", "disponibilités retirées")}
            </p>
            <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
              {bilan.refus.map((x) => (
                <li key={`${x.product.id}-${x.warehouse.id}`} className="px-3 py-2">
                  <p className="font-medium">
                    {x.product.name} · {x.warehouse.name}
                  </p>
                  <p className="text-xs text-muted-foreground">{x.message}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm font-medium">{ajout ? "Dans" : "De"}</p>
            <ChoixEntrepots
              idPrefix="groupe-entrepot"
              entrepots={actionnables}
              coches={choisis}
              onChange={(ids) => {
                setCoches(ids);
                setErreur(null);
              }}
              chargement={chargementListe}
              erreur={erreur}
            />
          </div>
        )}

        <DialogFooter>
          {bilan ? (
            <Button type="button" onClick={onClose}>
              Fermer
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={onClose} disabled={envoi}>
                Annuler
              </Button>
              <Button
                type="button"
                variant={ajout ? "default" : "destructive"}
                onClick={envoyer}
                disabled={envoi || choisis.length === 0}
              >
                {envoi ? <Loader2 className="animate-spin" /> : null}
                {titre}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
