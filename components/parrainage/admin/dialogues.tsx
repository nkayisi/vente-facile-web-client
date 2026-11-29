"use client";

/**
 * Les petits gestes d'une fiche : modifier les conditions, changer le code.
 *
 * ⚠ DE NOUVELLES CONDITIONS NE VALENT QUE POUR LES PAIEMENTS SUIVANTS : le taux
 * de chaque commission déjà calculée est figé sur sa ligne. La boîte le dit.
 */
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ChampCode } from "@/components/parrainage/champ-code";
import { ChampFinDeContrat, finAvantDebut } from "@/components/parrainage/admin/champ-fin-contrat";
import { estSansFin } from "@/lib/parrainage/dates";

export function DialogueConditions({
  ouvert,
  initial,
  avecDates,
  libelleTaux,
  enCours,
  onFermer,
  onValider,
}: {
  ouvert: boolean;
  initial: { rate: string; start: string; end: string };
  avecDates: boolean;
  libelleTaux: string;
  enCours: boolean;
  onFermer: () => void;
  onValider: (c: { rate: string; contract_start: string | null; contract_end: string | null; reason: string }) => void;
}) {
  const [taux, setTaux] = useState(initial.rate);
  const [debut, setDebut] = useState(initial.start);
  const [fin, setFin] = useState(initial.end);
  // Des conditions en cours sans fin rouvrent la boîte « sans date de fin ».
  const [sansFin, setSansFin] = useState(estSansFin(initial.start, initial.end));
  const [motif, setMotif] = useState("");
  const datesIncoherentes = avecDates && finAvantDebut(debut, fin, sansFin);
  return (
    <Dialog open={ouvert} onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Modifier les conditions</DialogTitle>
          <DialogDescription>
            Elles valent pour les paiements suivants seulement : les commissions déjà calculées gardent leur taux.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            onValider({
              rate: taux.replace(",", ".").trim(),
              contract_start: avecDates ? debut || null : null,
              contract_end: avecDates && !sansFin ? fin || null : null,
              reason: motif.trim(),
            });
          }}
        >
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="dc-taux">{libelleTaux}</Label>
            <Input id="dc-taux" inputMode="decimal" required value={taux} onChange={(e) => setTaux(e.target.value)} />
          </div>
          {avecDates && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="dc-debut">Début du contrat *</Label>
                <Input id="dc-debut" type="date" required value={debut} onChange={(e) => setDebut(e.target.value)} />
              </div>
              <ChampFinDeContrat id="dc-fin" debut={debut} fin={fin} sansFin={sansFin} onFin={setFin} onSansFin={setSansFin} />
            </>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="dc-motif">Motif</Label>
            <Textarea id="dc-motif" rows={2} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : prolongation signée le 20 novembre" />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onFermer} disabled={enCours}>
              Annuler
            </Button>
            <Button type="submit" disabled={enCours || datesIncoherentes}>
              {enCours && <Spinner />}
              Enregistrer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DialogueCode({
  ouvert,
  enCours,
  erreur,
  onFermer,
  onValider,
}: {
  ouvert: boolean;
  enCours: boolean;
  erreur?: string;
  onFermer: () => void;
  onValider: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  return (
    <Dialog open={ouvert} onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Changer le code</DialogTitle>
          <DialogDescription>
            Possible tant qu&apos;aucun établissement n&apos;a employé le code actuel. Laissez vide pour en tirer un au
            hasard.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            onValider(code.trim());
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="dco-code">Nouveau code</Label>
            <ChampCode id="dco-code" value={code} onChange={setCode} placeholder="4 à 12 lettres et chiffres" />
            {erreur && <p className="text-xs text-destructive">{erreur}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFermer} disabled={enCours}>
              Annuler
            </Button>
            <Button type="submit" disabled={enCours}>
              {enCours && <Spinner />}
              {code.trim() ? "Poser ce code" : "Tirer un code"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
