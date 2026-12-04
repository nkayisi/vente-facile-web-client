"use client";

import type { ReactNode } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  COLONNES_DE_CAISSE,
  enteteDeColonne,
  type MontantsParDevise,
  type Valeur,
} from "@/lib/cashbook/rapport-caisse";
import { cn } from "@/lib/utils";

/** Une colonne de tête, avant les montants (date, heure, référence...). */
export interface ColonneDeTete<T> {
  intitule: string;
  className?: string;
  rendu: (ligne: T) => ReactNode;
}

const TONS = { entree: "text-green-600", sortie: "text-red-600" } as const;

/**
 * Un tableau de caisse : quelques colonnes de tête, puis, POUR CHAQUE DEVISE,
 * « Entrées », « Sorties » et « Solde » - la forme des documents.
 *
 * ⚠ AUCUNE COLONNE « DEVISE » ET AUCUNE SOMME ENTRE DEVISES : chaque monnaie
 * a ses colonnes, et une cellule qui ne la concerne pas reste VIDE, pas à
 * zéro. `Table` porte son propre défilement horizontal : avec deux devises,
 * c'est lui qui garde la page sans débordement sur un téléphone.
 */
export function TableauParDevise<T>({
  devises,
  tete,
  lignes,
  cle,
  montants,
  formater,
  vide,
}: {
  devises: string[];
  tete: ColonneDeTete<T>[];
  lignes: T[];
  cle: (ligne: T) => string;
  montants: (ligne: T) => MontantsParDevise;
  /** Le montant sans symbole : l'en-tête porte déjà la devise. */
  formater: (montant: string | number, devise: string) => string;
  vide: string;
}) {
  const largeur = tete.length + devises.length * COLONNES_DE_CAISSE.length;
  const texte = (valeur: Valeur, devise: string) =>
    valeur === null || valeur === undefined || valeur === "" ? "" : formater(valeur, devise);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {tete.map((c) => (
            <TableHead key={c.intitule} className={c.className}>
              {c.intitule}
            </TableHead>
          ))}
          {devises.flatMap((devise) =>
            COLONNES_DE_CAISSE.map((c) => (
              <TableHead key={`${c.cle}:${devise}`} className="whitespace-nowrap text-right">
                {enteteDeColonne(c.intitule, devise)}
              </TableHead>
            ))
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {lignes.length === 0 ? (
          <TableRow>
            <TableCell colSpan={largeur} className="py-8 text-center text-gray-500">
              {vide}
            </TableCell>
          </TableRow>
        ) : (
          lignes.map((ligne) => {
            const cellules = montants(ligne);
            return (
              <TableRow key={cle(ligne)}>
                {tete.map((c) => (
                  <TableCell key={c.intitule} className={c.className}>
                    {c.rendu(ligne)}
                  </TableCell>
                ))}
                {devises.flatMap((devise) =>
                  COLONNES_DE_CAISSE.map((c) => {
                    const valeur = cellules[devise]?.[c.cle];
                    return (
                      <TableCell
                        key={`${c.cle}:${devise}`}
                        className={cn(
                          "whitespace-nowrap text-right tabular-nums",
                          c.ton ? valeur && TONS[c.ton] : "font-semibold text-blue-600"
                        )}
                      >
                        {texte(valeur, devise)}
                      </TableCell>
                    );
                  })
                )}
              </TableRow>
            );
          })
        )}
      </TableBody>
    </Table>
  );
}
