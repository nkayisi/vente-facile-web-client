"use client";

/**
 * Un code de parrainage AFFICHÉ : en majuscules, en chasse fixe, copiable.
 *
 * Le serveur le rend déjà en majuscules ; `affichage()` est un filet, et c'est
 * surtout le seul endroit qui décide de la présentation d'un code. Trois tailles :
 * `sm` dans une table, `md` dans une fiche, `xl` sur la carte d'accueil.
 */
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { affichage } from "@/lib/parrainage/code";
import { cn } from "@/lib/utils";

const TAILLES = {
  sm: "text-xs px-1.5 py-0.5",
  md: "text-sm px-2 py-0.5",
  xl: "text-3xl sm:text-4xl px-3 py-1.5 font-bold",
} as const;

interface Props {
  code: string | null | undefined;
  taille?: keyof typeof TAILLES;
  copiable?: boolean;
  /** Ce qu'on écrit quand il n'y a pas de code. */
  vide?: string;
  className?: string;
}

export function CodeParrainage({ code, taille = "sm", copiable = false, vide = "-", className }: Props) {
  const [copie, setCopie] = useState(false);
  useEffect(() => {
    if (!copie) return;
    const minuteur = setTimeout(() => setCopie(false), 1500);
    return () => clearTimeout(minuteur);
  }, [copie]);

  if (!code) return <span className="text-muted-foreground">{vide}</span>;
  const forme = affichage(code);
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <span
        className={cn(
          "rounded-md border bg-muted/60 font-mono font-semibold uppercase tracking-widest text-foreground",
          TAILLES[taille],
        )}
      >
        {forme}
      </span>
      {copiable && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={taille === "xl" ? "h-9 w-9" : "h-7 w-7"}
          aria-label={copie ? "Code copié" : `Copier le code ${forme}`}
          onClick={async () => {
            await navigator.clipboard.writeText(forme);
            setCopie(true);
          }}
        >
          {copie ? <Check className="h-4 w-4 text-success" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        </Button>
      )}
    </span>
  );
}
