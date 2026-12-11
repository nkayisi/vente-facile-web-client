"use client";

/**
 * Les trois gestes de la page « Péremptions », chacun dans sa boîte.
 *
 * - RETIRER un lot : un mouvement `expired` sur CE lot, pris exactement. Le
 *   stock baisse ; c'est le seul des trois gestes qui le fait.
 * - CORRIGER un lot : sa date ou son numéro, avec un motif. Rien ne bouge.
 * - RENSEIGNER LES DATES : range une marchandise sans date en lots datés. Rien
 *   ne bouge non plus, et une date passée est acceptée (on constate).
 *
 * Chaque boîte est montée à l'ouverture : un formulaire neuf à chaque fois.
 * Une saisie de quantité passe par `lireNombre` (« 12 500 » rend 12500, jamais
 * douze), et le refus du serveur s'écrit dans la boîte, pas dans un toast.
 */

import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { dateFrDuJour, verifierDatation } from "@vente-facile/core";

import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  corrigerLot, daterMarchandise, retirerLot,
  type PartSansDate, type StockBatch,
} from "@/actions/stock.actions";
import { lireNombre, phraseDeRefus } from "@/lib/stock/nombres";

interface Acces {
  jeton: string;
  organisation: string;
  onFait: () => void;
  onFermer: () => void;
}

function texteQuantite(valeur: string): string {
  const n = Number(valeur);
  return Number.isFinite(n) ? String(n).replace(".", ",") : valeur;
}

// =============================================================================
// Retirer
// =============================================================================

export function DialogueRetrait({ lot, jeton, organisation, onFait, onFermer }: Acces & { lot: StockBatch }) {
  const [saisie, setSaisie] = useState(texteQuantite(lot.quantity));
  const [notes, setNotes] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);

  const lu = lireNombre(saisie);
  const maximum = Number(lot.quantity);
  const valeur = lu.ok ? lu.valeur : null;
  const erreur = !lu.ok
    ? phraseDeRefus(lu.motif)
    : (valeur ?? 0) <= 0
      ? "Indiquez une quantité."
      : (valeur ?? 0) > maximum
        ? `Le lot ne porte que ${texteQuantite(lot.quantity)}.`
        : null;

  const envoyer = async () => {
    if (erreur || valeur === null) return;
    setEnvoi(true);
    setRefus(null);
    const r = await retirerLot(jeton, organisation, lot, String(valeur), notes.trim() || undefined);
    setEnvoi(false);
    if (r.success) {
      toast.success(`Lot ${lot.batch_number} retiré du rayon`);
      onFait();
      onFermer();
    } else {
      setRefus(r.message ?? "Le lot n'a pas pu être retiré.");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFermer()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Retirer le lot {lot.batch_number}</DialogTitle>
          <DialogDescription>
            {lot.product_name} · {lot.warehouse_name}
            {lot.expiry_date ? ` · ${dateFrDuJour(lot.expiry_date)}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="retrait-quantite">Quantité retirée</Label>
            <Input
              id="retrait-quantite"
              inputMode="decimal"
              value={saisie}
              onChange={(e) => setSaisie(e.target.value)}
              aria-invalid={Boolean(erreur)}
            />
            {erreur ? (
              <p className="text-sm text-destructive">{erreur}</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Sur {lot.quantity_display || texteQuantite(lot.quantity)}
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="retrait-notes">Note</Label>
            <Textarea
              id="retrait-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Détruit, rendu au fournisseur..."
              rows={2}
            />
          </div>
          {refus && <p className="text-sm text-destructive">{refus}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFermer} disabled={envoi}>
            Annuler
          </Button>
          <Button variant="destructive" onClick={envoyer} disabled={Boolean(erreur) || envoi}>
            {envoi && <Loader2 className="h-4 w-4 animate-spin" />}
            Retirer du rayon
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// =============================================================================
// Corriger
// =============================================================================

export function DialogueCorrection({ lot, jeton, organisation, onFait, onFermer }: Acces & { lot: StockBatch }) {
  const [date, setDate] = useState(lot.expiry_date ?? "");
  const [numero, setNumero] = useState(lot.batch_number);
  const [motif, setMotif] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);

  const dateChange = (date || null) !== (lot.expiry_date ?? null);
  const numeroChange = numero.trim() !== "" && numero.trim() !== lot.batch_number;
  const rien = !dateChange && !numeroChange;

  const envoyer = async () => {
    if (rien) return;
    setEnvoi(true);
    setRefus(null);
    const r = await corrigerLot(jeton, organisation, lot.id, {
      ...(dateChange ? { expiry_date: date || null } : {}),
      ...(numeroChange ? { batch_number: numero.trim() } : {}),
      ...(motif.trim() ? { motif: motif.trim() } : {}),
    });
    setEnvoi(false);
    if (r.success) {
      toast.success(`Lot ${numero.trim() || lot.batch_number} corrigé`);
      onFait();
      onFermer();
    } else {
      setRefus(r.message ?? "La correction n'a pas pu être enregistrée.");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFermer()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Corriger le lot {lot.batch_number}</DialogTitle>
          <DialogDescription>
            {lot.product_name} · {lot.warehouse_name}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
            <div className="grid gap-2">
              <Label htmlFor="correction-date">Date de péremption</Label>
              <Input
                id="correction-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="correction-numero">Numéro de lot</Label>
              <Input
                id="correction-numero"
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                maxLength={100}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="correction-motif">Motif</Label>
            <Textarea
              id="correction-motif"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder="Faute de frappe à la réception..."
              rows={2}
            />
          </div>
          {refus && <p className="text-sm text-destructive">{refus}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFermer} disabled={envoi}>
            Annuler
          </Button>
          <Button onClick={envoyer} disabled={rien || envoi}>
            {envoi && <Loader2 className="h-4 w-4 animate-spin" />}
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// =============================================================================
// Renseigner les dates
// =============================================================================

interface LigneSaisie {
  cle: number;
  date: string;
  quantite: string;
  numero: string;
}

export function DialogueDatation({ part, jeton, organisation, onFait, onFermer }: Acces & { part: PartSansDate }) {
  const sansDate = Number(part.quantity);
  const [lignes, setLignes] = useState<LigneSaisie[]>([
    { cle: 1, date: "", quantite: texteQuantite(part.quantity), numero: "" },
  ]);
  const [envoi, setEnvoi] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);

  const lues = lignes.map((l) => {
    const lu = lireNombre(l.quantite);
    return { ...l, motif: lu.ok ? null : lu.motif, valeur: lu.ok ? lu.valeur ?? 0 : 0 };
  });
  const saisieFautive = lues.find((l) => l.motif !== null);
  const erreur = saisieFautive?.motif
    ? phraseDeRefus(saisieFautive.motif)
    : verifierDatation(
        lues.map((l) => ({ peremption: l.date || null, quantite: l.valeur })),
        sansDate
      );

  const changer = (cle: number, champ: keyof Omit<LigneSaisie, "cle">, valeur: string) =>
    setLignes((avant) => avant.map((l) => (l.cle === cle ? { ...l, [champ]: valeur } : l)));

  const ajouter = () =>
    setLignes((avant) => [
      ...avant,
      { cle: Math.max(...avant.map((l) => l.cle)) + 1, date: "", quantite: "", numero: "" },
    ]);

  const envoyer = async () => {
    if (erreur) return;
    setEnvoi(true);
    setRefus(null);
    const r = await daterMarchandise(jeton, organisation, {
      product: part.product,
      variant: part.variant,
      warehouse: part.warehouse,
      lignes: lues.map((l) => ({
        expiry_date: l.date,
        quantity: String(l.valeur),
        ...(l.numero.trim() ? { batch_number: l.numero.trim() } : {}),
      })),
    });
    setEnvoi(false);
    if (r.success) {
      toast.success(`Dates renseignées pour ${part.product_name}`);
      onFait();
      onFermer();
    } else {
      setRefus(r.message ?? "Les dates n'ont pas pu être enregistrées.");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFermer()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Renseigner les dates</DialogTitle>
          <DialogDescription>
            {part.product_name} · {part.warehouse_name} · {part.quantity_display} sans date
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {lignes.map((ligne, rang) => (
            <div key={ligne.cle} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_8rem_1fr_auto] sm:items-end">
              <div className="grid gap-1.5">
                <Label htmlFor={`datation-date-${ligne.cle}`}>Péremption</Label>
                <Input
                  id={`datation-date-${ligne.cle}`}
                  type="date"
                  value={ligne.date}
                  onChange={(e) => changer(ligne.cle, "date", e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`datation-quantite-${ligne.cle}`}>Quantité</Label>
                <Input
                  id={`datation-quantite-${ligne.cle}`}
                  inputMode="decimal"
                  value={ligne.quantite}
                  onChange={(e) => changer(ligne.cle, "quantite", e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`datation-numero-${ligne.cle}`}>N° de lot</Label>
                <Input
                  id={`datation-numero-${ligne.cle}`}
                  value={ligne.numero}
                  onChange={(e) => changer(ligne.cle, "numero", e.target.value)}
                  placeholder="Facultatif"
                  maxLength={100}
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Retirer la ligne ${rang + 1}`}
                disabled={lignes.length < 2}
                onClick={() => setLignes((avant) => avant.filter((l) => l.cle !== ligne.cle))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button variant="outline" size="sm" className="justify-self-start" onClick={ajouter}>
            <Plus className="h-4 w-4" />
            Une autre date
          </Button>
          {erreur && <p className="text-sm text-destructive">{erreur}</p>}
          {refus && <p className="text-sm text-destructive">{refus}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFermer} disabled={envoi}>
            Annuler
          </Button>
          <Button onClick={envoyer} disabled={Boolean(erreur) || envoi}>
            {envoi && <Loader2 className="h-4 w-4 animate-spin" />}
            Enregistrer les dates
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
