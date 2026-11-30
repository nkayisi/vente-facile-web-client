"use client";

/**
 * La création d'un partenaire ou d'un agent direct : un compte dédié, son taux,
 * ses dates de contrat, son code (choisi, ou tiré si vide) et ses coordonnées
 * de versement.
 *
 * ⚠ LES TAUX D'UN PARTENAIRE ET D'UN AGENT DIRECT SONT DES POURCENTAGES DU
 * PAIEMENT (abonnement) ou du PRIX DE VENTE (matériel), chacun facultatif ; la
 * part d'un agent de partenaire se règle dans l'espace du partenaire, pas ici.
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
import { ChampFinDeContrat, finAvantDebut } from "@/components/parrainage/admin/champ-fin-contrat";
import { ChampsTaux } from "@/components/parrainage/admin/champs-taux";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { aucunTaux } from "@/lib/parrainage/formulaires";
import { OPERATEURS } from "@/lib/parrainage/libelles";

/** Un titre de section : le formulaire se lit en trois temps, qui, à quelles conditions, comment le payer. */
function Section({ titre, aide }: { titre: string; aide: string }) {
  return (
    <div className="space-y-1 sm:col-span-2">
      <Separator className="mb-3" />
      <p className="text-sm font-semibold">{titre}</p>
      <p className="text-xs text-muted-foreground">{aide}</p>
    </div>
  );
}

export interface DonneesCompte {
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  zone: string;
  id_number?: string;
  /** Le taux sur les abonnements ; vide, rien sur cette source. */
  rate: string;
  /** Le taux sur le matériel vendu ; vide, rien sur cette source. */
  equipment_rate: string;
  contract_start: string;
  contract_end: string;
  /** Vrai : contrat à durée indéterminée, `contract_end` n'est pas envoyé. */
  sans_fin: boolean;
  code: string;
  payout_method: "" | "mobile_money" | "bank";
  mm_number: string;
  mm_operator: string;
  bank_name: string;
  bank_account: string;
  account_holder: string;
}

const VIDE: DonneesCompte = {
  email: "", first_name: "", last_name: "", phone: "", zone: "", id_number: "", rate: "", equipment_rate: "",
  contract_start: "", contract_end: "", sans_fin: false, code: "", payout_method: "", mm_number: "", mm_operator: "",
  bank_name: "", bank_account: "", account_holder: "",
};

export function FormulaireCompte({
  ouvert,
  titre,
  genre,
  enCours,
  erreurs,
  onFermer,
  onValider,
}: {
  ouvert: boolean;
  titre: string;
  genre: "partenaire" | "agent";
  enCours: boolean;
  erreurs?: Record<string, string>;
  onFermer: () => void;
  onValider: (d: DonneesCompte) => void;
}) {
  const [d, setD] = useState<DonneesCompte>(VIDE);
  const [tente, setTente] = useState(false);
  const poser = (champ: Exclude<keyof DonneesCompte, "sans_fin">, v: string) => setD((p) => ({ ...p, [champ]: v }));
  const erreur = (champ: string) =>
    erreurs?.[champ] ? <p className="text-xs text-destructive">{erreurs[champ]}</p> : null;
  const datesIncoherentes = finAvantDebut(d.contract_start, d.contract_end, d.sans_fin);

  return (
    <Dialog open={ouvert} onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
          <DialogDescription>
            Un compte dédié, qui ne tient aucune boutique. Un mot de passe provisoire s&apos;affichera une fois, à
            changer à la première connexion.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            setTente(true);
            if (!aucunTaux(d.rate, d.equipment_rate)) onValider(d);
          }}
        >
          <div className="space-y-1 sm:col-span-2">
            <p className="text-sm font-semibold">Identité</p>
            <p className="text-xs text-muted-foreground">Le compte se connecte avec cet e-mail.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pc-prenom">Prénom *</Label>
            <Input id="pc-prenom" required value={d.first_name} onChange={(e) => poser("first_name", e.target.value)} />
            {erreur("first_name")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pc-nom">Nom *</Label>
            <Input id="pc-nom" required value={d.last_name} onChange={(e) => poser("last_name", e.target.value)} />
            {erreur("last_name")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pc-email">E-mail *</Label>
            <Input id="pc-email" type="email" required value={d.email} onChange={(e) => poser("email", e.target.value)} />
            {erreur("email")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pc-tel">Téléphone</Label>
            <Input id="pc-tel" value={d.phone} onChange={(e) => poser("phone", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pc-zone">Zone</Label>
            <Input id="pc-zone" placeholder="Ex. : Limete, marché de Matete" value={d.zone} onChange={(e) => poser("zone", e.target.value)} />
          </div>
          {genre === "partenaire" ? (
            <div className="space-y-1.5">
              <Label htmlFor="pc-piece">Pièce d&apos;identité ou RCCM</Label>
              <Input id="pc-piece" value={d.id_number} onChange={(e) => poser("id_number", e.target.value)} />
            </div>
          ) : (
            <div />
          )}
          <Section
            titre="Conditions"
            aide="Un taux sur les abonnements payés par Mobile Money, un taux sur le matériel vendu, ou les deux. Ils valent du début du contrat à sa fin, ou sans limite pour un contrat sans date de fin."
          />
          <ChampsTaux
            id="pc-taux"
            abonnement={d.rate}
            materiel={d.equipment_rate}
            onAbonnement={(v) => poser("rate", v)}
            onMateriel={(v) => poser("equipment_rate", v)}
            erreurs={erreurs}
            verifier={tente}
          />
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pc-code">Code (facultatif)</Label>
            <ChampCode id="pc-code" placeholder="Vide : un code est tiré" value={d.code} onChange={(v) => poser("code", v)} />
            {erreur("code")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pc-debut">Début du contrat *</Label>
            <Input id="pc-debut" type="date" required value={d.contract_start} onChange={(e) => poser("contract_start", e.target.value)} />
            {erreur("contract_start")}
          </div>
          <ChampFinDeContrat
            id="pc-fin"
            debut={d.contract_start}
            fin={d.contract_end}
            sansFin={d.sans_fin}
            onFin={(v) => poser("contract_end", v)}
            onSansFin={(v) => setD((p) => ({ ...p, sans_fin: v }))}
            erreur={erreurs?.contract_end}
          />
          <Section titre="Versements" aide="Où lui verser ses commissions. Se renseigne plus tard si besoin." />
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Moyen de versement</Label>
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
                <Label htmlFor="pc-mm">Numéro Mobile Money *</Label>
                <Input id="pc-mm" value={d.mm_number} onChange={(e) => poser("mm_number", e.target.value)} />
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
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          {d.payout_method === "bank" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="pc-banque">Banque *</Label>
                <Input id="pc-banque" value={d.bank_name} onChange={(e) => poser("bank_name", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pc-compte">Compte *</Label>
                <Input id="pc-compte" value={d.bank_account} onChange={(e) => poser("bank_account", e.target.value)} />
                {erreur("bank_account")}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pc-titulaire">Titulaire du compte</Label>
                <Input id="pc-titulaire" value={d.account_holder} onChange={(e) => poser("account_holder", e.target.value)} />
              </div>
            </>
          )}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onFermer} disabled={enCours}>
              Annuler
            </Button>
            <Button type="submit" disabled={enCours || datesIncoherentes}>
              {enCours && <Spinner />}
              {enCours ? "Création…" : "Créer le compte"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
