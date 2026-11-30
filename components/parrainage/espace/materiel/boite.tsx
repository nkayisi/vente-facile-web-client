"use client";

/**
 * La boîte des gestes du matériel, dans l'espace : centrée sur un grand écran,
 * feuille du bas sur un téléphone, un corps qui défile et un pied fixe.
 *
 * `verrouillee` : ni Échap, ni un clic dehors, ni la croix ne la ferment (un
 * envoi en cours, un paiement qu'on suit).
 */
import type { ReactNode } from "react";

import { ContenuAdaptatif, CorpsAdaptatif, PiedAdaptatif } from "@/components/parrainage/commun/boite-adaptative";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function BoiteAdaptative({
  titre,
  description,
  onFermer,
  verrouillee = false,
  pied,
  children,
}: {
  titre: string;
  description?: ReactNode;
  onFermer: () => void;
  verrouillee?: boolean;
  pied?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && !verrouillee && onFermer()}>
      <ContenuAdaptatif
        showCloseButton={!verrouillee}
        onInteractOutside={(e) => verrouillee && e.preventDefault()}
        onEscapeKeyDown={(e) => verrouillee && e.preventDefault()}
      >
        <DialogHeader className="px-5 pt-5 text-left sm:px-6 sm:pt-6">
          <DialogTitle>{titre}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <CorpsAdaptatif className="pt-4">{children}</CorpsAdaptatif>
        {pied && <PiedAdaptatif>{pied}</PiedAdaptatif>}
      </ContenuAdaptatif>
    </Dialog>
  );
}
