"use client";

/**
 * Le mot de passe provisoire d'un compte qui vient de naître, montré UNE fois.
 *
 * ⚠ Il n'est écrit nulle part ailleurs : ni au journal, ni dans une liste. On le
 * dicte au titulaire ; il le changera à sa première connexion. Un clic hors de
 * la boîte ne la ferme pas : il ferait perdre un mot de passe pas encore dicté.
 */
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Le mot de passe et son bouton Copier : le cœur de la boîte, réemployé par la modale d'inscription. */
export function BlocMotDePasse({ motDePasse }: { motDePasse: string }) {
  const [copie, setCopie] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-3">
      <code className="flex-1 font-mono text-lg font-semibold tracking-wider break-all" aria-label="Mot de passe provisoire">
        {motDePasse}
      </code>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={async () => {
          // Le presse-papiers peut être refusé (page non sécurisée, réglage du
          // navigateur) : on le dit, plutôt que de laisser croire qu'il est copié.
          try {
            await navigator.clipboard.writeText(motDePasse);
            setCopie(true);
          } catch {
            toast.error("La copie a été refusée par le navigateur : notez-le à la main.");
          }
        }}
      >
        {copie ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        <span className="ml-1" aria-live="polite">{copie ? "Copié" : "Copier"}</span>
      </Button>
    </div>
  );
}

export function MotDePasseProvisoire({
  motDePasse,
  pour,
  onFermer,
}: {
  motDePasse: string | null;
  pour: string;
  onFermer: () => void;
}) {
  return (
    <Dialog open={Boolean(motDePasse)} onOpenChange={(o) => !o && onFermer()}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Mot de passe provisoire</DialogTitle>
          <DialogDescription>
            Donnez-le à {pour}. Il ne s&apos;affichera plus : notez-le ou dictez-le maintenant. Il devra être changé à la
            première connexion.
          </DialogDescription>
        </DialogHeader>
        {motDePasse && <BlocMotDePasse key={motDePasse} motDePasse={motDePasse} />}
        <DialogFooter>
          <Button onClick={onFermer}>C&apos;est noté</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
