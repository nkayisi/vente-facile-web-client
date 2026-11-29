"use client";

/**
 * Noter ou modifier un prospect, dans une feuille qui monte du bas : on la
 * remplit debout, devant la boutique.
 *
 * ⚠ « Inscrit » ne se choisit pas : il vient de l'inscription de la boutique.
 * ⚠ Montée à l'ouverture : un nouveau prospect repart d'une fiche vide.
 */
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { STATUTS_PROSPECT, STATUTS_SAISIS } from "@/lib/parrainage/prospects";
import type { Prospect, StatutProspect } from "@/lib/parrainage/types";
import { RefusParrainage, useEcriture } from "@/lib/parrainage/use-parrainage";

const TYPES = [
  ["boutique", "Boutique"],
  ["supermarket", "Supermarché"],
  ["pharmacy", "Pharmacie"],
  ["depot", "Dépôt"],
  ["restaurant", "Restaurant"],
  ["other", "Autre"],
] as const;

interface Saisie {
  shop_name: string;
  contact_name: string;
  phone: string;
  area: string;
  city: string;
  business_type: string;
  note: string;
  follow_up_on: string;
  status: StatutProspect;
}

function depuis(p?: Prospect | null): Saisie {
  return {
    shop_name: p?.shop_name ?? "",
    contact_name: p?.contact_name ?? "",
    phone: p?.phone ?? "",
    area: p?.area ?? "",
    city: p?.city ?? "",
    business_type: p?.business_type || "boutique",
    note: p?.note ?? "",
    follow_up_on: p?.follow_up_on ?? "",
    status: p && p.status !== "converted" ? p.status : "new",
  };
}

export function FeuilleProspect({ prospect, onFermer }: { prospect?: Prospect | null; onFermer: () => void }) {
  const [d, setD] = useState<Saisie>(() => depuis(prospect));
  const [message, setMessage] = useState("");
  const [erreurNom, setErreurNom] = useState("");
  const ecrire = useEcriture<Prospect>();
  const poser = (champ: keyof Saisie, v: string) => setD((p) => ({ ...p, [champ]: v }));

  const envoyer = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    setErreurNom("");
    const corps = { ...d, follow_up_on: d.follow_up_on || null };
    ecrire.mutate(
      prospect
        ? { methode: "PATCH", chemin: `/partners/espace/prospects/${prospect.id}/`, corps }
        : { methode: "POST", chemin: "/partners/espace/prospects/", corps },
      {
        onSuccess: (p) => {
          toast.success(prospect ? "Prospect mis à jour." : `${p.shop_name} est dans votre carnet.`);
          onFermer();
        },
        onError: (err) => {
          if (err instanceof RefusParrainage && err.code === "nom_requis") setErreurNom(err.message);
          else setMessage(err.message);
        },
      },
    );
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onFermer()}>
      <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:mx-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{prospect ? prospect.shop_name : "Noter une boutique"}</SheetTitle>
          <SheetDescription>
            {prospect ? "Ce que vous savez d'elle, et quand la revoir." : "Une boutique à convaincre : on note, on revient, on l'inscrit."}
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={envoyer} className="grid grid-cols-1 gap-3 px-4 pb-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pr-nom">Nom de la boutique *</Label>
            <Input id="pr-nom" value={d.shop_name} onChange={(e) => poser("shop_name", e.target.value)} />
            {erreurNom && <p className="text-xs text-destructive">{erreurNom}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-contact">Contact</Label>
            <Input id="pr-contact" autoComplete="off" value={d.contact_name} onChange={(e) => poser("contact_name", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-tel">Téléphone</Label>
            <Input id="pr-tel" type="tel" inputMode="tel" value={d.phone} onChange={(e) => poser("phone", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-quartier">Quartier, marché</Label>
            <Input id="pr-quartier" value={d.area} onChange={(e) => poser("area", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-ville">Ville</Label>
            <Input id="pr-ville" value={d.city} onChange={(e) => poser("city", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={d.business_type} onValueChange={(v) => poser("business_type", v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPES.map(([v, l]) => (
                  <SelectItem key={v} value={v}>{l}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Où en est-on ?</Label>
            <Select value={d.status} onValueChange={(v) => poser("status", v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUTS_SAISIS.map((s) => (
                  <SelectItem key={s} value={s}>{STATUTS_PROSPECT[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pr-relance">La revoir le</Label>
            <Input id="pr-relance" type="date" value={d.follow_up_on} onChange={(e) => poser("follow_up_on", e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pr-note">Note</Label>
            <Textarea id="pr-note" rows={3} value={d.note} onChange={(e) => poser("note", e.target.value)} placeholder="Ce qu'elle vend, ce qui la retient…" />
          </div>
          {message && (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-2">
              {message}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2 sm:justify-end">
            <Button type="button" variant="outline" className="flex-1 sm:flex-none" onClick={onFermer}>
              Annuler
            </Button>
            <Button type="submit" className="flex-1 sm:flex-none" disabled={ecrire.isPending}>
              {ecrire.isPending && <Spinner />}
              Enregistrer
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
