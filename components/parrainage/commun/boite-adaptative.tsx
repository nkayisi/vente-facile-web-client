"use client";

/**
 * Une boîte qui s'adapte : centrée sur un grand écran, FEUILLE DU BAS sur un
 * téléphone (pleine largeur, coins hauts arrondis, montée depuis le bas, zone
 * sûre respectée).
 *
 * La forme de feuille du bas et sa poignée viennent désormais de
 * `DialogContent` lui-même (`components/ui/feuille-du-bas.tsx`), pour TOUTES
 * les boîtes du back-office. Ce qui reste propre à celle-ci : une colonne avec
 * un en-tête, un corps qui DÉFILE et un pied FIXE qui porte les boutons (le
 * bouton qui valide reste sous le pouce pendant la saisie).
 */
import { DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// `max-sm:pt-3` : la marge haute que la poignée occupe sur un téléphone.
const FORME = "flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 max-sm:pt-3 sm:max-w-2xl";

export function ContenuAdaptatif({ className, children, ...props }: React.ComponentProps<typeof DialogContent>) {
  return (
    <DialogContent defilement="propre" className={cn(FORME, className)} {...props}>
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
