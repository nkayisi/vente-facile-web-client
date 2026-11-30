"use client";

/**
 * Régler une vente de matériel par Mobile Money, depuis l'espace : le vendeur,
 * ou le partenaire de l'agent qui a vendu.
 *
 * ⚠ LE MONTANT N'EST PAS SAISI : c'est le total de la vente, fixé par le
 * serveur. Le payeur choisit seulement son opérateur et son numéro.
 *
 * ⚠ PENDANT L'ATTENTE, rien ne permet de relancer : un second paiement
 * pendant qu'un premier attend ferait payer deux fois. Le serveur le refuse
 * aussi.
 */
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { appelParrainage } from "@/actions/parrainage.actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { montant } from "@/lib/admin/format";
import {
  DUREE_SUIVI_MS,
  INTERVALLE_SONDE_MS,
  PHRASES_SUIVI,
  etatDuSuivi,
  numeroValide,
  type EtatSuivi,
} from "@/lib/parrainage/paiement-materiel";
import type { PaiementMateriel, StatutVente } from "@/lib/parrainage/types";
import { useJeton } from "@/lib/parrainage/use-parrainage";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

const OPERATEURS = [
  { id: "airtel", libelle: "Airtel Money", image: "/payment/airtel%20money.png" },
  { id: "orange", libelle: "Orange Money", image: "/payment/orange%20money.jpg" },
  { id: "mpesa", libelle: "M-Pesa", image: "/payment/Mpesa-1.png" },
  { id: "africell", libelle: "Afrimoney", image: "/payment/afrimoney.png" },
] as const;

const ICONE_ETAT = { attente: Clock, regle: CheckCircle2, echoue: XCircle, delai: Clock } as const;

export function PanneauPaiement({
  venteId,
  total,
  devise,
  enAttente: dejaEnAttente,
  onRegle,
}: {
  venteId: string;
  total: string;
  devise: string;
  /** Un paiement attend déjà sa réponse : on reprend le suivi au lieu d'en lancer un. */
  enAttente?: boolean;
  onRegle?: () => void;
}) {
  const jeton = useJeton();
  const client = useQueryClient();
  const [operateur, setOperateur] = useState<string>("");
  const [numero, setNumero] = useState("");
  const [tente, setTente] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // Un initialiseur paresseux : l'instant n'est lu qu'au montage, pas à chaque rendu.
  const [suivi, setSuivi] = useState<{ debut: number; etat: EtatSuivi } | null>(() =>
    dejaEnAttente ? { debut: Date.now(), etat: "attente" } : null,
  );
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Le rappel du parent, gardé à part : une fonction neuve à chaque rendu ne doit pas relancer la sonde.
  const quandRegle = useRef(onRegle);
  useEffect(() => {
    quandRegle.current = onRegle;
  }, [onRegle]);

  // La sonde : redemande l'état toutes les 12 s, jusqu'à une réponse ou 3 minutes.
  useEffect(() => {
    if (!suivi || suivi.etat !== "attente" || !jeton) return;
    const debut = suivi.debut;
    let fini = false;
    const sonder = async () => {
      const r = await appelParrainage<{ payment: PaiementMateriel; sale_status: StatutVente }>(
        jeton, "GET", `/partners/espace/materiel/ventes/${venteId}/paiement/`,
      );
      if (fini) return;
      const ecoule = Date.now() - debut;
      const etat = r.ok
        ? etatDuSuivi({ paiement: r.data.payment.status, vente: r.data.sale_status, ecouleMs: ecoule })
        : ecoule >= DUREE_SUIVI_MS
          ? "delai"
          : "attente";
      if (etat !== "attente") {
        setSuivi({ debut, etat });
        void client.invalidateQueries({ queryKey: ["parrainage"] });
        if (etat === "regle") quandRegle.current?.();
        return;
      }
      minuteur.current = setTimeout(sonder, INTERVALLE_SONDE_MS);
    };
    minuteur.current = setTimeout(sonder, INTERVALLE_SONDE_MS);
    return () => {
      fini = true;
      if (minuteur.current) clearTimeout(minuteur.current);
    };
  }, [suivi, jeton, venteId, client]);

  const payer = async () => {
    setTente(true);
    setErreur(null);
    if (!operateur || !numeroValide(numero) || !jeton) return;
    setEnvoi(true);
    const r = await appelParrainage<{ payment: PaiementMateriel; message: string }>(
      jeton, "POST", `/partners/espace/materiel/ventes/${venteId}/payer/`,
      { operator: operateur, customer_number: numero.replace(/\s/g, "") },
    );
    setEnvoi(false);
    if (!r.ok) {
      setErreur(r.message);
      return;
    }
    await client.invalidateQueries({ queryKey: ["parrainage"] });
    setSuivi({ debut: Date.now(), etat: r.data.payment.status === "failed" ? "echoue" : "attente" });
  };

  if (suivi) {
    const Icone = ICONE_ETAT[suivi.etat];
    const phrase = PHRASES_SUIVI[suivi.etat];
    return (
      <div className="space-y-4" aria-live="polite">
        <div
          className={cn(
            "flex items-start gap-3 rounded-lg border p-4",
            suivi.etat === "regle" && "border-success/30 bg-success/10",
            suivi.etat === "echoue" && "border-destructive/30 bg-destructive/10",
            (suivi.etat === "attente" || suivi.etat === "delai") && "border-warning/30 bg-warning/10",
          )}
        >
          {suivi.etat === "attente" ? <Spinner className="mt-0.5" /> : <Icone className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />}
          <div className="space-y-1">
            <p className="font-medium">{phrase.titre}</p>
            <p className="text-sm text-muted-foreground">{phrase.texte}</p>
          </div>
        </div>
        {suivi.etat === "echoue" && (
          <Button variant="outline" onClick={() => setSuivi(null)}>
            Lancer un nouveau paiement
          </Button>
        )}
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void payer();
      }}
    >
      <p className="text-sm">
        Montant : <span className="font-semibold tabular-nums">{montant(total, devise)}</span>, le total de la vente.
      </p>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Opérateur *</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {OPERATEURS.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={operateur === o.id}
              onClick={() => setOperateur(o.id)}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-lg border p-2 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                operateur === o.id ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted",
              )}
            >
              <Image src={o.image} alt="" width={64} height={40} className="h-10 w-16 object-contain" />
              {o.libelle}
            </button>
          ))}
        </div>
        {tente && !operateur && <p className="text-xs text-destructive">Choisissez l&apos;opérateur.</p>}
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor="paiement-numero">Numéro Mobile Money *</Label>
        <Input
          id="paiement-numero"
          inputMode="tel"
          placeholder="Ex. : 0812 345 678"
          value={numero}
          aria-invalid={tente && !numeroValide(numero)}
          onChange={(e) => setNumero(e.target.value)}
        />
        {tente && !numeroValide(numero) && <p className="text-xs text-destructive">Indiquez le numéro qui paiera.</p>}
      </div>
      {erreur && <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm">{erreur}</p>}
      <Button type="submit" className="w-full sm:w-auto" disabled={envoi}>
        {envoi && <Spinner />}
        Payer {montant(total, devise)}
      </Button>
    </form>
  );
}
