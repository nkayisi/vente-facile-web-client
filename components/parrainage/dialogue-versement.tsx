"use client";

/**
 * Enregistrer un versement à un bénéficiaire, dans UNE devise.
 *
 * ⚠ LE SERVEUR REFUSE UN VERSEMENT AU-DELÀ DU RESTE DÛ, et dit le reste : la
 * boîte le montre d'avance et préremplit le montant, sans quoi on taperait un
 * chiffre au jugé pour le voir refusé.
 * ⚠ RÉGLER UNE DEMANDE, C'EST VERSER AU PLUS LE MONTANT DEMANDÉ : la boîte
 * propose le demandé, ou le reste dû du jour s'il a fondu entre-temps.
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { montant } from "@/lib/admin/format";
import { duInsuffisant, montantAProposer } from "@/lib/parrainage/demandes";

export interface DemandeVersement {
  beneficiaire: string;
  devise: string;
  reste: string;
  pourLeCompte?: string;
  /** Une demande à régler : son montant borne le versement. */
  demande?: { montant: string; note?: string };
}

export function DialogueVersement({
  demande,
  enCours,
  onFermer,
  onValider,
}: {
  demande: DemandeVersement;
  enCours: boolean;
  onFermer: () => void;
  onValider: (v: { amount: string; currency: string; paid_on: string; method: string; reference: string; note: string }) => void;
}) {
  const aujourdhui = new Date().toLocaleDateString("en-CA");
  const enDemande = demande.demande;
  const plafond = enDemande ? montantAProposer({ amount: enDemande.montant, due_now: demande.reste }) : demande.reste;
  const fondu = Boolean(enDemande) && duInsuffisant({ amount: enDemande?.montant ?? "0", due_now: demande.reste });
  const [somme, setSomme] = useState(plafond);
  const [date, setDate] = useState(aujourdhui);
  const [moyen, setMoyen] = useState("mobile_money");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState(enDemande?.note ?? "");
  return (
    <Dialog open onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{enDemande ? `Régler la demande de ${demande.beneficiaire}` : `Versement à ${demande.beneficiaire}`}</DialogTitle>
          <DialogDescription>
            {enDemande
              ? `Demandé : ${montant(enDemande.montant, demande.devise)} · reste dû aujourd'hui : ${montant(demande.reste, demande.devise)}.`
              : `Reste dû : ${montant(demande.reste, demande.devise)}.`}
            {demande.pourLeCompte ? ` Enregistré pour le compte de ${demande.pourLeCompte}, fermé.` : ""}
          </DialogDescription>
        </DialogHeader>
        {fondu && (
          <p role="status" className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
            Le reste dû est tombé sous la demande (une commission a été contrepassée) : on ne règle que le reste.
          </p>
        )}
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            onValider({ amount: somme.trim(), currency: demande.devise, paid_on: date, method: moyen, reference: reference.trim(), note: note.trim() });
          }}
        >
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor="dv-montant">Montant ({demande.devise})</Label>
              {somme.trim() !== plafond && (
                <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setSomme(plafond)}>
                  {enDemande ? "Tout le demandé" : "Tout le reste"}
                </button>
              )}
            </div>
            <Input id="dv-montant" inputMode="decimal" required value={somme} onChange={(e) => setSomme(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dv-date">Versé le</Label>
            <Input id="dv-date" type="date" required max={aujourdhui} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Moyen</Label>
            <Select value={moyen} onValueChange={setMoyen}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="mobile_money">Mobile Money</SelectItem>
                <SelectItem value="bank">Virement bancaire</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dv-ref">Référence</Label>
            <Input id="dv-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N° de transaction" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="dv-note">Note</Label>
            <Textarea id="dv-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onFermer} disabled={enCours}>Annuler</Button>
            <Button type="submit" disabled={enCours || !somme.trim() || plafond === "0"}>
              {enCours && <Spinner />}
              {enDemande ? "Régler la demande" : "Enregistrer le versement"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
