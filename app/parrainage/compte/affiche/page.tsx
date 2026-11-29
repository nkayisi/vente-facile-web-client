"use client";

/**
 * Mon affiche : mon code en très grand et son QR, sur une feuille A5 à poser
 * sur un comptoir ou à coller au marché. Une sous-page de « Mon compte » : la
 * page Mon compte y mène, et le menu du compte aussi.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UNE SEULE MISE EN PAGE, À L'ÉCRAN COMME SUR LE PAPIER.                   │
 * │                                                                          │
 * │ Toutes les tailles de la feuille sont en `cqw` (centièmes de sa largeur) │
 * │ : l'aperçu d'un téléphone et la feuille imprimée sont la même figure à   │
 * │ deux échelles. À l'impression, la feuille fait 148 × 210 mm et tout le   │
 * │ reste de l'espace est `print:hidden`.                                    │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ Le QR mène au site PUBLIC (`lienInscription`) : une affiche vit des mois.
 * ⚠ Correction d'erreur « Q » : une affiche se froisse et se salit.
 */
import { ArrowLeft, Lock, Printer } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useMoi } from "@/components/parrainage/espace/moi";
import { QrCode } from "@/components/parrainage/qr";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { lienInscription } from "@/lib/parrainage/lien";
import { HOTE_CANONIQUE } from "@/lib/seo/site";

/** Le code tient sur la largeur quelle que soit sa longueur (4 à 12 caractères). */
function tailleDuCode(code: string): number {
  return Math.min(14, 78 / (code.length * 0.62));
}

export default function Affiche() {
  const moi = useMoi();
  const [avecTelephone, setAvecTelephone] = useState(Boolean(moi.phone));
  const code = moi.code?.code;

  if (!code) {
    return (
      <div className="space-y-4">
        <RetourAuCompte />
        <Card>
          <EtatVide
            icone={Lock}
            titre="Vous n'avez pas encore de code"
            description="Prenez-en un dans « Mon compte » : l'affiche le portera en grand."
            action={
              !moi.read_only && (
                <Button asChild size="sm">
                  <Link href="/parrainage/compte">Prendre un code</Link>
                </Button>
              )
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <RetourAuCompte />
      <style>{`@page { size: A5 portrait; margin: 0; } @media print { html, body { background: #fff !important; } }`}</style>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Mon affiche</h1>
          <p className="text-sm text-muted-foreground">
            Une feuille A5 à poser sur un comptoir : le vendeur scanne le QR ou recopie votre code.
          </p>
        </div>
        <Button onClick={() => window.print()} className="self-start sm:self-auto">
          <Printer className="h-4 w-4" aria-hidden /> Imprimer
        </Button>
      </div>

      {moi.read_only && (
        <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm print:hidden">
          Votre contrat est arrivé à son terme : une boutique inscrite avec ce code ne vous rapportera plus de commission.
        </p>
      )}

      {moi.phone && (
        <div className="flex items-center gap-3 print:hidden">
          <Switch id="aff-tel" checked={avecTelephone} onCheckedChange={setAvecTelephone} />
          <Label htmlFor="aff-tel">Afficher mon téléphone ({moi.phone})</Label>
        </div>
      )}

      <div className="mx-auto w-full max-w-[148mm] [container-type:inline-size] print:fixed print:inset-0 print:m-0 print:h-[210mm] print:w-[148mm] print:max-w-none">
        <article
          aria-label="Aperçu de l'affiche"
          className="flex aspect-[148/210] w-full flex-col items-center overflow-hidden rounded-lg border bg-white text-black shadow-sm [print-color-adjust:exact] print:rounded-none print:border-0 print:shadow-none"
          style={{ padding: "7cqw 8cqw 6cqw", gap: "3cqw" }}
        >
          <div className="flex items-center" style={{ gap: "2.5cqw" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- une image de marque fixe, imprimée telle quelle */}
            <img src="/logo-compact.png" alt="" style={{ width: "9cqw", height: "9cqw" }} />
            <span className="font-bold tracking-tight" style={{ fontSize: "6cqw" }}>
              Vente Facile
            </span>
          </div>

          <div className="text-center" style={{ marginTop: "1cqw" }}>
            <p className="font-semibold leading-tight" style={{ fontSize: "6.2cqw" }}>
              Inscrivez votre boutique
            </p>
            <p className="leading-snug text-neutral-600" style={{ fontSize: "3.6cqw", marginTop: "1.2cqw" }}>
              Scannez avec l&apos;appareil photo de votre téléphone
            </p>
          </div>

          {/* Environ 90 mm sur la feuille imprimée. */}
          <div style={{ width: "60cqw" }}>
            <QrCode valeur={lienInscription(code)} ecc="Q" marge={3} libelle={`QR code du code ${code}`} className="h-auto w-full" />
          </div>

          <div className="flex w-full flex-col items-center" style={{ gap: "1cqw" }}>
            <p className="text-neutral-600" style={{ fontSize: "3.4cqw" }}>
              ou saisissez mon code
            </p>
            <p className="font-mono font-bold tracking-wider" style={{ fontSize: `${tailleDuCode(code)}cqw`, lineHeight: 1 }}>
              {code}
            </p>
          </div>

          <div className="mt-auto text-center" style={{ fontSize: "3.4cqw" }}>
            <p className="font-semibold">{moi.name}</p>
            {avecTelephone && moi.phone && <p className="tabular-nums">{moi.phone}</p>}
            <p className="text-neutral-500" style={{ marginTop: "1cqw" }}>
              {HOTE_CANONIQUE}
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}

function RetourAuCompte() {
  return (
    <Link
      href="/parrainage/compte"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground print:hidden"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden /> Mon compte
    </Link>
  );
}
