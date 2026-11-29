"use client";

/**
 * « Que veulent dire ces chiffres ? » : le lexique, ouvert depuis l'accueil et
 * la page Finance. Une feuille du bas sur un téléphone, une boîte ailleurs.
 *
 * Les mots viennent de `lib/parrainage/lexique.ts`, que les tuiles lisent aussi.
 */
import { CircleHelp } from "lucide-react";
import { useState } from "react";

import { ContenuAdaptatif, CorpsAdaptatif, PiedAdaptatif } from "@/components/parrainage/commun/boite-adaptative";
import { useMoi } from "@/components/parrainage/espace/moi";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LEXIQUE, RUBRIQUES, definition, termesPour } from "@/lib/parrainage/lexique";

export function LexiqueDesChiffres({ className }: { className?: string }) {
  const moi = useMoi();
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className={className ?? "inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"}
      >
        <CircleHelp className="h-4 w-4" aria-hidden /> Que veulent dire ces chiffres ?
      </button>
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <ContenuAdaptatif className="sm:max-w-lg">
          <DialogHeader className="px-5 pt-5 text-left sm:px-6 sm:pt-6">
            <DialogTitle>Que veulent dire ces chiffres ?</DialogTitle>
            <DialogDescription>Les mots de votre tableau de bord, expliqués simplement.</DialogDescription>
          </DialogHeader>
          <CorpsAdaptatif className="space-y-5 pt-4">
            {RUBRIQUES.map((r) => (
              <section key={r.titre} className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{r.titre}</h3>
                <dl className="divide-y rounded-lg border">
                  {termesPour(moi.role, r.termes).map((cle) => (
                    <div key={cle} className="space-y-0.5 px-3 py-2.5">
                      <dt className="text-sm font-medium">{LEXIQUE[cle].titre}</dt>
                      <dd className="text-sm text-muted-foreground">{definition(cle, moi.role)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </CorpsAdaptatif>
          <PiedAdaptatif>
            <Button onClick={() => setOuvert(false)}>J&apos;ai compris</Button>
          </PiedAdaptatif>
        </ContenuAdaptatif>
      </Dialog>
    </>
  );
}
