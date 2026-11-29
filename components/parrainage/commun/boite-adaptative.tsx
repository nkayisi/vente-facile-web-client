"use client";

/**
 * Une boîte qui s'adapte : centrée sur un grand écran, FEUILLE DU BAS sur un
 * téléphone (pleine largeur, coins hauts arrondis, montée depuis le bas, zone
 * sûre respectée).
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UN SEUL DIALOGUE, DEUX FORMES, PAR LES CLASSES `max-sm:`.                │
 * │                                                                          │
 * │ Aucun hook de largeur : la forme ne saute pas au premier rendu, et le    │
 * │ rendu serveur est le bon. La boîte est une colonne : un en-tête, un     │
 * │ corps qui DÉFILE, un pied FIXE qui porte les boutons (le bouton qui      │
 * │ valide reste sous le pouce pendant la saisie).                           │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
import { DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const FORME =
  "flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl " +
  // Téléphone : une feuille du bas.
  "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:w-full max-sm:max-w-full max-sm:max-h-[92dvh] " +
  "max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-b-0 " +
  "max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=closed]:slide-out-to-bottom " +
  "max-sm:data-[state=open]:zoom-in-100 max-sm:data-[state=closed]:zoom-out-100";

export function ContenuAdaptatif({ className, children, ...props }: React.ComponentProps<typeof DialogContent>) {
  return (
    <DialogContent className={cn(FORME, className)} {...props}>
      {/* La poignée d'une feuille du bas : elle dit qu'on est dans une feuille. */}
      <div aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/25 sm:hidden" />
      {children}
    </DialogContent>
  );
}

/** Le corps qui défile, entre l'en-tête et le pied. */
export function CorpsAdaptatif({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-6", className)} {...props} />;
}

/** Le pied fixe : les boutons, au-dessus de la zone sûre d'un téléphone. */
export function PiedAdaptatif({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-col-reverse gap-2 border-t bg-card px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6",
        className,
      )}
      {...props}
    />
  );
}
