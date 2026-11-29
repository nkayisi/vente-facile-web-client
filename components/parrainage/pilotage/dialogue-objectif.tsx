"use client";

/**
 * Fixer (ou remplacer) l'objectif d'un mois : combien de boutiques inscrire,
 * combien de payantes.
 *
 * ⚠ Le mois en cours et les deux suivants seulement : un mois passé est figé au
 * serveur, on le juge sur l'objectif qu'il avait. Deux cibles à zéro retirent
 * l'objectif du mois.
 * ⚠ Montée À L'OUVERTURE : chaque ouverture repart des valeurs actuelles.
 */
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { moisAViser, nomDuMois } from "@/lib/parrainage/objectifs";
import type { CiblesObjectif } from "@/lib/parrainage/types";
import { useEcriture } from "@/lib/parrainage/use-parrainage";

export interface SujetObjectif {
  /** `partner` ou `agent` : la clé envoyée au serveur. */
  type: "partner" | "agent";
  id: string;
  nom: string;
}

export function DialogueObjectif({
  chemin,
  sujet,
  actuel,
  onFermer,
}: {
  chemin: "/partners/espace/objectifs/" | "/partners/admin/objectifs/";
  sujet: SujetObjectif;
  /** Les cibles du mois en cours, s'il y en a : on repart d'elles. */
  actuel?: CiblesObjectif | null;
  onFermer: () => void;
}) {
  const mois = moisAViser(3);
  const [choix, setChoix] = useState(mois[0]);
  const [inscrites, setInscrites] = useState(String(actuel?.shops_registered ?? ""));
  const [payantes, setPayantes] = useState(String(actuel?.shops_paying ?? ""));
  const [message, setMessage] = useState("");
  const ecrire = useEcriture();

  const lire = (v: string) => (v.trim() === "" ? 0 : Number(v));
  const valides = [inscrites, payantes].every((v) => v.trim() === "" || (/^\d+$/.test(v.trim()) && Number(v) <= 10000));

  const envoyer = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    ecrire.mutate(
      {
        methode: "POST",
        chemin,
        corps: { [sujet.type]: sujet.id, month: choix, shops_registered: lire(inscrites), shops_paying: lire(payantes) },
      },
      {
        onSuccess: () => {
          toast.success(`Objectif de ${nomDuMois(choix)} enregistré.`);
          onFermer();
        },
        onError: (err) => setMessage(err.message),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFermer()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={envoyer} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Objectif de {sujet.nom}</DialogTitle>
            <DialogDescription>
              Ce qui compte : une boutique inscrite avec son code, et une boutique qui a payé au moins une fois dans le mois.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Mois</Label>
            <Select value={choix} onValueChange={setChoix}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {mois.map((m) => (
                  <SelectItem key={m} value={m}>
                    {nomDuMois(m, { majuscule: true })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="obj-inscrites">Boutiques inscrites</Label>
              <Input id="obj-inscrites" inputMode="numeric" placeholder="0" value={inscrites} onChange={(e) => setInscrites(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="obj-payantes">Boutiques qui ont payé</Label>
              <Input id="obj-payantes" inputMode="numeric" placeholder="0" value={payantes} onChange={(e) => setPayantes(e.target.value)} />
            </div>
          </div>
          {!valides && <p className="text-xs text-destructive">Un objectif est un nombre entier de 0 à 10 000.</p>}
          <p className="text-xs text-muted-foreground">Deux cibles à zéro retirent l&apos;objectif du mois.</p>
          {message && (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {message}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFermer}>
              Annuler
            </Button>
            <Button type="submit" disabled={!valides || ecrire.isPending}>
              {ecrire.isPending && <Spinner />}
              Enregistrer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
