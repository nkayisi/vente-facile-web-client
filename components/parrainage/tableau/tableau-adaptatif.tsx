"use client";

/**
 * Une liste du module : une table à partir d'une tablette, des cartes sur un
 * téléphone, les deux décrites UNE fois.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LE TRI EST CELUI DU SERVEUR.                                             │
 * │                                                                          │
 * │ Une colonne triable porte la CLÉ que la vue serveur déclare (`tris`) ; un│
 * │ clic la bascule (croissant, décroissant, défaut) et la liste repart du   │
 * │ serveur. Trier les vingt lignes reçues ne rangerait que la page.         │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Chargement : des lignes squelettes, jamais un tableau vide qui se lirait
 * « rien à signaler ». Actualisation (même écran, nouvelle page) : la liste
 * précédente reste, atténuée.
 */
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { sensDe } from "@/lib/parrainage/liste";
import { cn } from "@/lib/utils";

export interface Colonne<T> {
  cle: string;
  entete: ReactNode;
  /** La clé de tri du serveur ; absente, la colonne ne se trie pas. */
  tri?: string;
  className?: string;
  rendu: (ligne: T) => ReactNode;
}

interface Props<T> {
  colonnes: Colonne<T>[];
  lignes: T[] | undefined;
  cleDe: (ligne: T) => string;
  /** La carte d'une ligne, sur un téléphone. */
  carte: (ligne: T) => ReactNode;
  chargement: boolean;
  actualisation?: boolean;
  tri?: string;
  onTri?: (cle: string) => void;
  hrefDe?: (ligne: T) => string;
  vide: ReactNode;
  pied?: ReactNode;
  libelle: string;
}

function Entete({ cle, tri, onTri, children }: { cle: string; tri: string; onTri: (cle: string) => void; children: ReactNode }) {
  const sens = sensDe(tri, cle);
  const Icone = sens === "ascending" ? ArrowUp : sens === "descending" ? ArrowDown : ChevronsUpDown;
  return (
    <button
      type="button"
      onClick={() => onTri(cle)}
      className="-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      {children}
      <Icone className={cn("h-3.5 w-3.5", sens === "none" && "opacity-40")} aria-hidden />
    </button>
  );
}

/** Un clic sur une ligne ouvre sa fiche, sauf s'il tombe sur un lien ou un bouton. */
function surLigne(href: string | undefined, router: ReturnType<typeof useRouter>) {
  if (!href) return undefined;
  return (e: MouseEvent<HTMLTableRowElement>) => {
    if ((e.target as HTMLElement).closest("a,button,[role=menuitem],input,label")) return;
    router.push(href);
  };
}

export function TableauAdaptatif<T>({
  colonnes,
  lignes,
  cleDe,
  carte,
  chargement,
  actualisation,
  tri = "",
  onTri,
  hrefDe,
  vide,
  pied,
  libelle,
}: Props<T>) {
  const router = useRouter();
  const vides = !chargement && lignes !== undefined && lignes.length === 0;

  return (
    <>
      <Card className={cn("hidden gap-0 overflow-hidden py-0 md:block", actualisation && "opacity-70 transition-opacity")}>
        <Table aria-label={libelle} aria-busy={chargement || actualisation || undefined}>
          <TableHeader className="bg-muted/40">
            <TableRow className="hover:bg-transparent">
              {colonnes.map((c) => (
                <TableHead
                  key={c.cle}
                  className={cn("h-10 text-xs font-medium uppercase tracking-wide text-muted-foreground", c.className)}
                  aria-sort={c.tri ? sensDe(tri, c.tri) : undefined}
                >
                  {c.tri && onTri ? (
                    <Entete cle={c.tri} tri={tri} onTri={onTri}>
                      {c.entete}
                    </Entete>
                  ) : (
                    c.entete
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {chargement && !lignes
              ? Array.from({ length: 5 }, (_, i) => (
                  <TableRow key={i} className="hover:bg-transparent">
                    {colonnes.map((c) => (
                      <TableCell key={c.cle} className="py-3">
                        <Skeleton className="h-4 w-full max-w-36" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : (lignes ?? []).map((l) => {
                  const href = hrefDe?.(l);
                  return (
                    <TableRow key={cleDe(l)} onClick={surLigne(href, router)} className={cn(href && "cursor-pointer")}>
                      {colonnes.map((c) => (
                        <TableCell key={c.cle} className={cn("py-3", c.className)}>
                          {c.rendu(l)}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
          </TableBody>
        </Table>
        {vides && vide}
        {pied}
      </Card>

      <div className={cn("space-y-2 md:hidden", actualisation && "opacity-70")} aria-label={libelle} aria-busy={chargement || undefined}>
        {chargement && !lignes
          ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)
          : (lignes ?? []).map((l) => {
              const href = hrefDe?.(l);
              const contenu = <Card className="gap-0 p-4 transition-colors hover:bg-muted/40">{carte(l)}</Card>;
              return href ? (
                <Link key={cleDe(l)} href={href} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
                  {contenu}
                </Link>
              ) : (
                <div key={cleDe(l)}>{contenu}</div>
              );
            })}
        {vides && <Card className="py-0">{vide}</Card>}
        {pied && <Card className="py-0">{pied}</Card>}
      </div>
    </>
  );
}
