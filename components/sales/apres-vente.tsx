"use client";

/**
 * Les deux vues d'après-vente de la boîte d'encaissement : l'enregistrement en
 * cours, puis la vente enregistrée.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LA BOÎTE RESTE OUVERTE, ET LA MONNAIE RESTE À L'ÉCRAN.                  │
 * │                                                                          │
 * │ La boîte se fermait sur un message éphémère : le montant à rendre        │
 * │ disparaissait au moment précis où le caissier compte les billets, et     │
 * │ aucun duplicata n'était possible depuis le comptoir. Comme sur le        │
 * │ terminal, la même boîte passe à « Vente enregistrée » : jamais une       │
 * │ seconde boîte par-dessus la première.                                    │
 * └──────────────────────────────────────────────────────────────────────────┘
 */

import { Check, Loader2, Plus, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatValue } from "@/components/shared/StatValue";
import {
  libelleBoutonImpression,
  phraseDuRecu,
  titreDeLaVente,
  type EtatDuRecu,
} from "@/lib/pos/apres-vente";
import { cn } from "@/lib/utils";

/** Ce que la vente enregistrée garde à l'écran, figé au retour du serveur. */
export interface VenteTerminee {
  reference: string;
  credit: boolean;
  /** Total facturé, déjà formaté, et son équivalent éventuel. */
  total: string;
  equivalent: string | null;
  /** Monnaie à rendre, déjà formatée ; `null` quand il n'y a rien à rendre. */
  monnaie: string | null;
  /** Reste dû d'une vente à crédit, déjà formaté. */
  resteDu: string | null;
  recu: EtatDuRecu;
}

export function EnregistrementEnCours({ monnaie }: { monnaie: string | null }) {
  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center" role="status">
      <span className="relative flex h-16 w-16 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-orange-200 opacity-60 motion-reduce:hidden" />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-orange-100">
          <Loader2 className="h-7 w-7 animate-spin text-orange-600" />
        </span>
      </span>
      <div className="space-y-1">
        <p className="text-base font-semibold text-gray-900">Enregistrement de la vente</p>
        <p className="text-sm text-gray-500">Le reçu s&apos;ouvrira dès que le serveur aura répondu.</p>
      </div>
      {/* La monnaie se compte PENDANT l'attente : c'est le moment où le
          caissier a les billets du client en main. */}
      {monnaie && (
        <div className="w-full rounded-xl bg-green-50 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-green-700">
            Monnaie à rendre
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-green-700">{monnaie}</p>
        </div>
      )}
    </div>
  );
}

export function VenteEnregistree({
  vente,
  imprimant,
  onImprimer,
  onNouvelleVente,
}: {
  vente: VenteTerminee;
  imprimant: boolean;
  onImprimer: () => void;
  onNouvelleVente: () => void;
}) {
  return (
    <>
      <DialogHeader className="flex-shrink-0 items-center text-center">
        <span
          className={cn(
            "mb-1 flex h-14 w-14 items-center justify-center rounded-full",
            vente.credit ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"
          )}
        >
          <Check className="h-7 w-7" strokeWidth={2.5} />
        </span>
        <DialogTitle className="text-center">{titreDeLaVente(vente.credit)}</DialogTitle>
        <DialogDescription className="text-center font-mono text-sm">
          {vente.reference}
        </DialogDescription>
      </DialogHeader>

      <div className="flex-1 space-y-3 overflow-y-auto">
        <div className="rounded-xl bg-gray-50 p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Total</p>
          <StatValue value={vente.total} className="justify-center" />
          {vente.equivalent && (
            <p className="text-sm tabular-nums text-gray-500">({vente.equivalent})</p>
          )}
        </div>

        {vente.monnaie && (
          <div className="rounded-xl bg-green-50 p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-green-700">
              Monnaie à rendre
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-green-700">{vente.monnaie}</p>
          </div>
        )}

        {vente.resteDu && (
          <div className="rounded-xl bg-amber-50 p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              Reste dû par le client
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">{vente.resteDu}</p>
          </div>
        )}

        <p
          className={cn(
            "text-center text-sm",
            vente.recu === "failed" ? "text-red-600" : "text-gray-600"
          )}
        >
          {phraseDuRecu(vente.recu)}
        </p>
      </div>

      <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row">
        <Button
          variant="outline"
          className="gap-2 sm:flex-1"
          onClick={onImprimer}
          disabled={imprimant}
        >
          {imprimant ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
          {libelleBoutonImpression(vente.recu)}
        </Button>
        <Button className="gap-2 bg-orange-600 hover:bg-orange-700 sm:flex-[1.4]" onClick={onNouvelleVente} autoFocus>
          <Plus className="h-4 w-4" />
          Nouvelle vente
        </Button>
      </div>
    </>
  );
}
