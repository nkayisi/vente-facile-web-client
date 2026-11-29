"use client";

/**
 * Le seul champ où l'on tape un code de parrainage, dans tout le module.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UN CODE S'ÉCRIT EN MAJUSCULES DÈS LA PREMIÈRE FRAPPE.                    │
 * │                                                                          │
 * │ La VALEUR est normalisée à chaque frappe (`normaliserSaisie`), pas       │
 * │ seulement son apparence : une classe `uppercase` seule laisserait des    │
 * │ minuscules partir au serveur et se coller dans un message.               │
 * │                                                                          │
 * │ Deux pièges, tenus ici et nulle part ailleurs :                          │
 * │ - remplacer la valeur d'un champ contrôlé renvoie le curseur en bout de  │
 * │   champ : il est recalculé puis reposé, seulement sous le focus ;        │
 * │ - pendant une composition (clavier prédictif d'Android), réécrire la     │
 * │   valeur double des caractères : on garde la frappe brute (affichée en   │
 * │   majuscules par la classe) et on normalise à la fin de la composition.  │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * `pnpm check:parrainage` refuse tout `<Input>` de code dans le module : le
 * prochain formulaire passera par ici, ou le contrôle le nommera.
 */
import { useLayoutEffect, useRef, type ComponentProps, type FocusEvent, type RefObject } from "react";

import { Input } from "@/components/ui/input";
import { normaliserSaisie } from "@/lib/parrainage/code";
import { cn } from "@/lib/utils";

export interface ChampCodeProps extends Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type"> {
  value: string;
  onChange: (valeur: string) => void;
}

/** Repose le curseur calculé, seulement sous le focus (sinon on volerait le focus). */
function reposer(champ: RefObject<HTMLInputElement | null>, curseur: RefObject<number | null>) {
  const el = champ.current;
  const position = curseur.current;
  if (position == null || !el || document.activeElement !== el) return;
  el.setSelectionRange(position, position);
  curseur.current = null;
}

export function ChampCode({ value, onChange, className, onBlur, ...reste }: ChampCodeProps) {
  const champ = useRef<HTMLInputElement>(null);
  const curseur = useRef<number | null>(null);
  const enComposition = useRef(false);

  // La valeur a changé : le curseur calculé se repose avant que l'écran ne se
  // peigne, donc sans saut visible.
  useLayoutEffect(() => {
    reposer(champ, curseur);
  }, [value]);

  function appliquer(el: HTMLInputElement) {
    const resultat = normaliserSaisie(el.value, el.selectionStart ?? el.value.length);
    curseur.current = resultat.curseur;
    if (resultat.valeur === value) {
      // Rien n'a changé (un séparateur tapé puis retiré) : React remet la valeur
      // contrôlée sans rendu, donc sans l'effet ci-dessus. Le curseur se repose
      // à l'image suivante.
      requestAnimationFrame(() => reposer(champ, curseur));
    }
    onChange(resultat.valeur);
  }

  return (
    <Input
      ref={champ}
      value={value}
      onChange={(e) => {
        if (enComposition.current) {
          onChange(e.target.value);
          return;
        }
        appliquer(e.target);
      }}
      onCompositionStart={() => {
        enComposition.current = true;
      }}
      onCompositionEnd={(e) => {
        enComposition.current = false;
        appliquer(e.currentTarget);
      }}
      onBlur={(e: FocusEvent<HTMLInputElement>) => {
        // Filet : une composition qui n'aurait jamais fini laisse la frappe brute.
        const propre = normaliserSaisie(e.target.value, 0).valeur;
        if (propre !== value) onChange(propre);
        onBlur?.(e);
      }}
      autoCapitalize="characters"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="done"
      className={cn(
        "font-mono uppercase tracking-widest placeholder:font-sans placeholder:normal-case placeholder:tracking-normal",
        className,
      )}
      {...reste}
    />
  );
}
