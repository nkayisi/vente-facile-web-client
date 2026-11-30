"use client";

/** L'état d'une vente de matériel, et comment elle a été réglée : partagé par l'administration et l'espace. */
import { Pastille } from "@/components/parrainage/commun/pastille";
import { CANAUX_VENTE, STATUTS_VENTE, TON_VENTE } from "@/lib/parrainage/libelles";
import type { VenteMateriel } from "@/lib/parrainage/types";

export function EtatVente({ vente }: { vente: Pick<VenteMateriel, "status" | "channel"> }) {
  return (
    <span className="flex flex-col items-start gap-1">
      <Pastille ton={TON_VENTE[vente.status]} point>
        {STATUTS_VENTE[vente.status] ?? vente.status}
      </Pastille>
      {vente.channel && <span className="text-xs text-muted-foreground">{CANAUX_VENTE[vente.channel]}</span>}
    </span>
  );
}
