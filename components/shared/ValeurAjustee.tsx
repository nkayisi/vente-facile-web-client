"use client";

/**
 * Une valeur de relevé (un montant, un nombre) qui TIENT DANS SA CARTE, à
 * toute largeur.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LA TAILLE SE MESURE, ELLE NE SE DEVINE PAS.                              │
 * │                                                                          │
 * │ `statValueSize` choisit un corps d'après le NOMBRE DE CARACTÈRES : il ne │
 * │ sait rien de la carte. Sur un téléphone à deux colonnes, une cellule ne  │
 * │ fait que 130 px, et « +150 163 646 » débordait du cadre, ou se faisait   │
 * │ couper en « +150 163… » par `truncate`, c'est-à-dire un montant faux.    │
 * │                                                                          │
 * │ Ici on part du corps voulu, on mesure, et s'il ne tient pas on le réduit │
 * │ d'autant (la largeur d'un texte est proportionnelle à son corps : une    │
 * │ seule mesure suffit). Jamais en deçà de 11 px ; et si même 11 px ne      │
 * │ suffisent pas, la valeur passe à la ligne plutôt que de perdre un        │
 * │ chiffre. Un montant s'écrit toujours EN ENTIER.                          │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Le réglage écrit dans le style de l'élément, sans état React : aucun rendu
 * de plus, et il se refait avant l'affichage (`useLayoutEffect`). Il se refait
 * aussi quand la carte change de largeur et quand la police finit de charger.
 *
 * ⚠ L'élément est un BLOC qui ne déborde pas de son parent (`min-w-0`) : dans
 * une rangée « libellé · montant », c'est ce qui lui donne la place restante
 * au lieu de la largeur de son texte, sans quoi il n'y aurait rien à mesurer.
 */
import { useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { corpsAjuste } from "@/lib/valeur-ajustee";

function ajuster(el: HTMLElement) {
  el.style.fontSize = "";
  el.style.whiteSpace = "";
  el.style.overflowWrap = "";
  const base = parseFloat(getComputedStyle(el).fontSize);
  const corps = corpsAjuste(base, el.clientWidth, el.scrollWidth);
  if (corps === base) return;
  el.style.fontSize = `${corps}px`;
  // Dernier recours : passer à la ligne plutôt que rogner. Les séparateurs de
  // milliers sont des espaces INSÉCABLES, d'où `anywhere`.
  if (el.scrollWidth > el.clientWidth + 0.5) {
    el.style.whiteSpace = "normal";
    el.style.overflowWrap = "anywhere";
  }
}

export function ValeurAjustee({
  children,
  className,
  title,
}: {
  children: ReactNode;
  /** Le corps de DÉPART (`text-2xl`…), la graisse et la couleur. */
  className?: string;
  title?: string;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  /** Le texte et les classes du dernier réglage. */
  const dernierReglage = useRef<string | null>(null);

  // À chaque rendu où la valeur ou son corps de départ ont changé. Pas à
  // chaque rendu : `ajuster` écrit un style puis lit une largeur, ce qui
  // force une mise en page ; sur un écran qui porte dix relevés et se
  // re-rend à chaque frappe, c'étaient dix mises en page forcées par touche.
  // La largeur de la carte, elle, est suivie par l'observateur ci-dessous.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reglage = `${className ?? ""}|${el.textContent ?? ""}`;
    if (reglage === dernierReglage.current) return;
    dernierReglage.current = reglage;
    ajuster(el);
  });

  // Une fois : la largeur de la carte, et l'arrivée de la police.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let largeur = el.clientWidth;
    const observateur = new ResizeObserver(() => {
      if (el.clientWidth === largeur) return;
      largeur = el.clientWidth;
      ajuster(el);
    });
    observateur.observe(el);
    let actif = true;
    document.fonts?.ready.then(() => {
      if (actif) ajuster(el);
    });
    return () => {
      actif = false;
      observateur.disconnect();
    };
  }, []);

  return (
    <p ref={ref} title={title} className={cn("block min-w-0 max-w-full whitespace-nowrap tabular-nums", className)}>
      {children}
    </p>
  );
}
