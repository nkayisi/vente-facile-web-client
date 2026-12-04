"use client";

/**
 * La barre de filtres d'une liste : une GRILLE dont les colonnes se règlent
 * sur la largeur réelle de la page, jamais sur celle de la fenêtre.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UNE RANGÉE QUI NE REPLIE PAS, ÉCRASE LA RECHERCHE.                       │
 * │                                                                          │
 * │ Les filtres vivaient dans un `flex sm:flex-row` sans repli, à largeurs   │
 * │ fixes (160, 200, 140, 150 et 150 px, plus l'entrepôt et l'utilisateur) : │
 * │ au-delà de 640 px de fenêtre, tout tenait sur UNE ligne, et la recherche │
 * │ (`flex-1`) rétrécissait jusqu'à ne plus montrer son texte. Et `sm:`      │
 * │ ment ici : la barre latérale retire 256 px à la fenêtre.                 │
 * │                                                                          │
 * │ Chaque filtre a désormais la MÊME largeur, les colonnes se forment      │
 * │ d'elles-mêmes, et deux rangées s'alignent l'une sous l'autre.            │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ 9,75 rem au moins, et pas un pixel de plus : c'est ce qui donne DEUX
 * colonnes sur un téléphone de 360 px (le plus courant des Android d'entrée
 * de gamme). À une colonne, huit filtres empilés prenaient la moitié de
 * l'écran avant la première ligne de la liste.
 *
 * ⚠ L'ORDRE COMPTE : la recherche, puis la période (« Du », « Au »), puis le
 * reste. La recherche occupant toute sa rangée sur une page étroite, les deux
 * bornes tombent toujours côte à côte, sur deux colonnes comme sur quatre.
 */
import type { ReactNode } from "react";
import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function BarreDeFiltres({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="@container">
      <div
        role="group"
        aria-label="Filtres"
        className={cn(
          "grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.75rem),1fr))] items-center gap-3",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * La recherche : toute la rangée sur une page étroite (sur un téléphone, on
 * tape d'abord), deux colonnes dès que la page en offre quatre, et une seule
 * sur une très large page, où tous les filtres tiennent alors sur UNE rangée
 * au lieu d'en laisser un seul sur la seconde.
 */
export function FiltreRecherche({
  value,
  onChange,
  placeholder = "Rechercher...",
}: {
  value: string;
  onChange: (valeur: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative col-span-full @3xl:col-span-2 @[96rem]:col-span-1">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        placeholder={placeholder}
        aria-label={placeholder.replace(/\.+$/, "")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pl-9"
      />
    </div>
  );
}

/**
 * Une borne de date. Un champ `date` n'affiche jamais son `placeholder` :
 * deux champs identiques côte à côte ne disaient pas lequel ouvrait la
 * période. Le libellé est DANS le champ, à gauche, comme l'icône d'une
 * recherche : la rangée garde la hauteur d'un seul champ.
 */
export function FiltreDate({
  libelle,
  value,
  onChange,
  min,
  max,
}: {
  libelle: string;
  value: string;
  onChange: (valeur: string) => void;
  min?: string;
  max?: string;
}) {
  return (
    // ⚠ 28 px de retrait, pas 40 : sur un téléphone de 360 px, la cellule fait
    // 158 px, le champ écrit en 16 px (sans quoi iOS zoome au focus), et la
    // date passait sous l'icône du calendrier.
    <label className="relative block">
      <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
        {libelle}
      </span>
      <Input
        type="date"
        value={value}
        min={min || undefined}
        max={max || undefined}
        onChange={(e) => onChange(e.target.value)}
        className="pr-2 pl-7 tabular-nums"
      />
    </label>
  );
}
