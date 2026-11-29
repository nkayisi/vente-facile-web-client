"use client";

/**
 * Mon code, et tout ce qui sert à le transmettre : copier, partager, WhatsApp,
 * le QR à faire scanner sur place, l'affiche à imprimer.
 *
 * ⚠ Le lien vient de `lienInscription` (le site PUBLIC), jamais de l'adresse
 * de la page : le QR d'un poste de développement mènerait nulle part.
 */
import { Check, Copy, MessageCircle, Printer, QrCode as IconeQr, Share2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { useMoi } from "@/components/parrainage/espace/moi";
import { QrCode } from "@/components/parrainage/qr";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { lienInscription, lienPartageWhatsApp, messagePartage } from "@/lib/parrainage/lien";

export function CarteCode() {
  const moi = useMoi();
  const [copie, setCopie] = useState(false);
  const [qrOuvert, setQrOuvert] = useState(false);
  const code = moi.code?.code;

  const copier = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setCopie(true);
    setTimeout(() => setCopie(false), 2000);
  };

  const partager = async () => {
    if (!code) return;
    const texte = messagePartage(code);
    if (navigator.share) {
      try {
        await navigator.share({ text: texte });
      } catch {
        // Partage annulé : rien à dire.
      }
      return;
    }
    await navigator.clipboard.writeText(texte);
    toast.success("Message copié : collez-le dans WhatsApp ou un SMS.");
  };

  return (
    <Card className="relative overflow-hidden border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">Mon code de parrainage</h2>
          {!moi.referrals_open && <Pastille ton="attention">Parrainages fermés</Pastille>}
        </div>
        {code ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-2">
                <CodeParrainage code={code} taille="xl" />
                <p className="text-sm text-muted-foreground">Le vendeur le saisit en créant sa boutique : elle compte alors parmi vos boutiques.</p>
              </div>
              <button
                type="button"
                onClick={() => setQrOuvert(true)}
                className="shrink-0 rounded-lg border bg-white p-1.5 shadow-sm transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]"
                aria-label="Agrandir le QR code pour le faire scanner"
              >
                <QrCode valeur={lienInscription(code)} libelle={`QR code du code ${code}`} className="h-16 w-16 sm:h-20 sm:w-20" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <Button variant="outline" onClick={copier}>
                {copie ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copie ? "Copié" : "Copier"}
              </Button>
              <Button onClick={partager}>
                <Share2 className="h-4 w-4" aria-hidden /> Partager
              </Button>
              <Button variant="outline" asChild>
                <a href={lienPartageWhatsApp(code)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
                </a>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/parrainage/compte/affiche">
                  <Printer className="h-4 w-4" aria-hidden /> Affiche
                </Link>
              </Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Vous n&apos;avez pas encore de code : demandez-en un.</p>
        )}
      </div>

      {code && (
        <Dialog open={qrOuvert} onOpenChange={setQrOuvert}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <IconeQr className="h-5 w-5 text-primary" aria-hidden /> Faites scanner ce code
              </DialogTitle>
              <DialogDescription>
                L&apos;appareil photo du vendeur ouvre l&apos;inscription, votre code déjà saisi.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col items-center gap-3">
              <div className="w-full max-w-72 rounded-xl border bg-white p-3">
                <QrCode valeur={lienInscription(code)} ecc="Q" libelle={`QR code du code ${code}`} className="h-auto w-full" />
              </div>
              <CodeParrainage code={code} taille="xl" />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </Card>
  );
}
