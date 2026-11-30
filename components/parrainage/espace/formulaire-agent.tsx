"use client";

/**
 * Créer ou modifier un agent depuis l'espace d'un partenaire.
 *
 * ⚠ LA PART N'EST PAS UN TAUX SUR LE PAIEMENT : c'est la part de VOTRE
 * commission que touche l'agent (20 % de commission, part de 40 % : l'agent
 * touche 8 % du paiement, et vous gardez 12 %). La phrase le dit sous le champ.
 * Elle se change par un geste à part, jamais dans la modification de la fiche.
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
import { ChampCode } from "@/components/parrainage/champ-code";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChampsParts } from "@/components/parrainage/espace/champs-parts";
import { lireTaux } from "@/lib/parrainage/formulaires";
import { OPERATEURS } from "@/lib/parrainage/libelles";
import type { AgentDuPartenaire } from "@/lib/parrainage/types";

export interface DonneesAgent {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  zone: string;
  share: string;
  /** La part sur le matériel ; vide, rien sur cette source. */
  equipment_share: string;
  code: string;
  payout_method: "" | "mobile_money" | "bank";
  mm_number: string;
  mm_operator: string;
  bank_name: string;
  bank_account: string;
  account_holder: string;
}

function depuis(agent?: AgentDuPartenaire): DonneesAgent {
  return {
    first_name: agent?.first_name ?? "",
    last_name: agent?.last_name ?? "",
    email: agent?.email ?? "",
    phone: agent?.phone ?? "",
    zone: agent?.zone ?? "",
    share: "",
    equipment_share: "",
    code: "",
    payout_method: agent?.payout_method ?? "",
    mm_number: agent?.mm_number ?? "",
    mm_operator: agent?.mm_operator ?? "",
    bank_name: agent?.bank_name ?? "",
    bank_account: agent?.bank_account ?? "",
    account_holder: agent?.account_holder ?? "",
  };
}

/** Le corps envoyé : la création porte tout, la modification ni l'e-mail, ni les parts, ni le code. */
export function corpsAgent(d: DonneesAgent, creation: boolean): Record<string, string | null> {
  const corps: Record<string, string | null> = {
    first_name: d.first_name.trim(),
    last_name: d.last_name.trim(),
    phone: d.phone.trim(),
    zone: d.zone.trim(),
    payout_method: d.payout_method,
  };
  if (creation) {
    // ⚠ Une part vide part en `null` : le serveur refuse une chaîne vide pour un nombre.
    Object.assign(corps, { email: d.email.trim(), share: lireTaux(d.share), equipment_share: lireTaux(d.equipment_share), code: d.code.trim() });
  }
  if (d.payout_method === "mobile_money") Object.assign(corps, { mm_number: d.mm_number.trim(), mm_operator: d.mm_operator });
  if (d.payout_method === "bank") {
    Object.assign(corps, {
      bank_name: d.bank_name.trim(), bank_account: d.bank_account.trim(), account_holder: d.account_holder.trim(),
    });
  }
  return corps;
}

function libelleDuBouton(creation: boolean, enCours: boolean): string {
  if (creation) return enCours ? "Création…" : "Créer l'agent";
  return enCours ? "Enregistrement…" : "Enregistrer";
}

export function FormulaireAgent({
  agent,
  tauxPartenaire,
  tauxMateriel,
  enCours,
  erreurs,
  onFermer,
  onValider,
}: {
  /** Absent : création. */
  agent?: AgentDuPartenaire;
  tauxPartenaire: string | null;
  /** Mon taux sur le matériel : sans lui, aucune part matériel à donner. */
  tauxMateriel?: string | null;
  enCours: boolean;
  erreurs?: Record<string, string>;
  onFermer: () => void;
  onValider: (d: DonneesAgent) => void;
}) {
  const creation = !agent;
  const [d, setD] = useState<DonneesAgent>(() => depuis(agent));
  const poser = (champ: keyof DonneesAgent, v: string) => setD((p) => ({ ...p, [champ]: v }));
  const erreur = (champ: string) => (erreurs?.[champ] ? <p className="text-xs text-destructive">{erreurs[champ]}</p> : null);

  return (
    <Dialog open onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{creation ? "Nouvel agent" : `Modifier ${agent.name}`}</DialogTitle>
          <DialogDescription>
            {creation
              ? "Un compte dédié, qui ne tient aucune boutique. Un mot de passe provisoire s'affichera une fois."
              : "La part et le code se changent à part, depuis la fiche de l'agent."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            onValider(d);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="fa-prenom">Prénom *</Label>
            <Input id="fa-prenom" required value={d.first_name} onChange={(e) => poser("first_name", e.target.value)} />
            {erreur("first_name")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fa-nom">Nom *</Label>
            <Input id="fa-nom" required value={d.last_name} onChange={(e) => poser("last_name", e.target.value)} />
            {erreur("last_name")}
          </div>
          {creation && (
            <div className="space-y-1.5">
              <Label htmlFor="fa-email">E-mail *</Label>
              <Input id="fa-email" type="email" required value={d.email} onChange={(e) => poser("email", e.target.value)} />
              {erreur("email")}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="fa-tel">Téléphone</Label>
            <Input id="fa-tel" type="tel" inputMode="tel" value={d.phone} onChange={(e) => poser("phone", e.target.value)} />
            {erreur("phone")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fa-zone">Zone</Label>
            <Input id="fa-zone" placeholder="Ex. : marché de Matete" value={d.zone} onChange={(e) => poser("zone", e.target.value)} />
          </div>
          {creation && (
            <>
              <ChampsParts
                id="fa-part"
                abonnement={d.share}
                materiel={d.equipment_share}
                onAbonnement={(v) => poser("share", v)}
                onMateriel={(v) => poser("equipment_share", v)}
                tauxAbonnement={tauxPartenaire}
                tauxMateriel={tauxMateriel}
                erreurs={erreurs}
              />
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="fa-code">Code (facultatif)</Label>
                <ChampCode id="fa-code" placeholder="Vide : un code est tiré" value={d.code} onChange={(v) => poser("code", v)} />
                {erreur("code")}
              </div>
            </>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Comment le payer</Label>
            <Select value={d.payout_method || "aucun"} onValueChange={(v) => poser("payout_method", v === "aucun" ? "" : v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="aucun">Pas encore renseigné</SelectItem>
                <SelectItem value="mobile_money">Mobile Money</SelectItem>
                <SelectItem value="bank">Virement bancaire</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {d.payout_method === "mobile_money" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="fa-mm">Numéro Mobile Money *</Label>
                <Input id="fa-mm" type="tel" inputMode="tel" value={d.mm_number} onChange={(e) => poser("mm_number", e.target.value)} />
                {erreur("mm_number")}
              </div>
              <div className="space-y-1.5">
                <Label>Opérateur *</Label>
                <Select value={d.mm_operator} onValueChange={(v) => poser("mm_operator", v)}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choisir" />
                  </SelectTrigger>
                  <SelectContent>
                    {OPERATEURS.map(([v, l]) => (
                      <SelectItem key={v} value={v}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {erreur("mm_operator")}
              </div>
            </>
          )}
          {d.payout_method === "bank" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="fa-banque">Banque *</Label>
                <Input id="fa-banque" value={d.bank_name} onChange={(e) => poser("bank_name", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fa-compte">Compte *</Label>
                <Input id="fa-compte" value={d.bank_account} onChange={(e) => poser("bank_account", e.target.value)} />
                {erreur("bank_account")}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="fa-titulaire">Titulaire du compte</Label>
                <Input id="fa-titulaire" value={d.account_holder} onChange={(e) => poser("account_holder", e.target.value)} />
              </div>
            </>
          )}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onFermer} disabled={enCours}>
              Annuler
            </Button>
            <Button type="submit" disabled={enCours}>
              {libelleDuBouton(creation, enCours)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
