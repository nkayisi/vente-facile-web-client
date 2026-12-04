"use client";

import type { BilanRow } from "@/actions/cashbook.actions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { MoneyHelpers } from "@/lib/currency";
import {
  classeDeLigne,
  retraitDeLigne,
  tonDuMontant,
  type VueBilan,
} from "@/lib/cashbook/rapport-caisse";
import { cn } from "@/lib/utils";

/**
 * Une vue du bilan : Motif | Nombre | une colonne par devise | Total converti.
 *
 * ⚠ AUCUNE SOMME ENTRE DEVISES : chaque monnaie a sa colonne, et la colonne
 * convertie se pose À CÔTÉ, jamais à leur place. Elle n'existe que dès deux
 * devises (`converti`), sans quoi elle répéterait celle de la devise.
 *
 * Les lignes arrivent du serveur dans le tri choisi, sous-lignes comprises :
 * rien n'est rangé ni calculé ici. Les motifs sont à plat, sans intertitre ni
 * sous-total : seul le total final de la vue est en relief.
 */
export function TableauDuBilan({
  vue,
  lignes,
  devises,
  converti,
  money,
}: {
  vue: VueBilan;
  lignes: BilanRow[];
  devises: string[];
  /** La devise de la colonne convertie, ou `null` quand elle n'existe pas. */
  converti: string | null;
  money: MoneyHelpers;
}) {
  const formater = (valeur: string | null | undefined, devise: string) =>
    valeur === null || valeur === undefined || valeur === ""
      ? ""
      : money.amountOnly(valeur, devise);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="min-w-[14rem]">Motif</TableHead>
          <TableHead className="text-right">Nombre</TableHead>
          {devises.map((devise) => (
            <TableHead key={devise} className="whitespace-nowrap text-right">
              {devise}
            </TableHead>
          ))}
          {converti && (
            <TableHead className="whitespace-nowrap text-right">
              Total converti ({converti})
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {lignes.map((ligne) => (
            <TableRow key={ligne.key} className={classeDeLigne(ligne.style)}>
              <TableCell className={retraitDeLigne(ligne.style)}>{ligne.label}</TableCell>
              <TableCell className="text-right tabular-nums">
                {ligne.count ?? ""}
              </TableCell>
              {devises.map((devise) => {
                const valeur = ligne.amounts?.[devise];
                return (
                  <TableCell
                    key={devise}
                    className={cn(
                      "whitespace-nowrap text-right tabular-nums",
                      tonDuMontant(vue, ligne.style, valeur)
                    )}
                  >
                    {formater(valeur, devise)}
                  </TableCell>
                );
              })}
              {converti && (
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formater(ligne.converted, converti)}
                </TableCell>
              )}
            </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
