"use client";

/**
 * Le champ du code de parrainage, sur le formulaire d'inscription d'un marchand.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ FACULTATIF, ET ABSENT TANT QUE LE PARRAINAGE N'EST PAS OUVERT.           │
 * │                                                                          │
 * │ Module éteint, parrainages fermés ou serveur ancien : le composant ne    │
 * │ rend RIEN, et l'inscription est exactement celle d'avant. Il ne bloque   │
 * │ jamais l'envoi : un code refusé l'est par le SERVEUR, qui le dit sous ce │
 * │ champ (`referral_code`) sans rien créer.                                 │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * La vérification en direct montre « Code de : Jean M. » : le vendeur reconnaît
 * la personne qui lui a donné le code, sans qu'on lui en dise plus.
 */
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

import { ChampCode } from "@/components/parrainage/champ-code";
import { Label } from "@/components/ui/label";
import {
  getEtatParrainage,
  verifierCodeParrainage,
  type VerificationCode,
} from "@/actions/parrainage-public.actions";
import { affichage } from "@/lib/parrainage/code";

interface Props {
  value: string;
  onChange: (valeur: string) => void;
  /** Le refus du serveur, à l'envoi. */
  error?: string;
  disabled?: boolean;
}

const ATTENTE_MS = 450;

export function ChampCodeParrainage({ value, onChange, error, disabled }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const [verification, setVerification] = useState<VerificationCode | null>(null);
  const [enCours, setEnCours] = useState(false);
  // Le lien partagé depuis l'espace (`/auth/register?code=…`) préremplit le
  // champ, une fois, et seulement si le vendeur n'a encore rien tapé.
  const aPrerempli = useRef(false);
  const saisieCourante = useRef(value);
  const prevenir = useRef(onChange);
  useEffect(() => {
    saisieCourante.current = value;
    prevenir.current = onChange;
  });

  useEffect(() => {
    let annule = false;
    void getEtatParrainage().then((etat) => {
      if (annule) return;
      setOuvert(etat.saisie_ouverte);
      const propose = new URLSearchParams(window.location.search).get("code")?.trim();
      if (etat.saisie_ouverte && propose && !aPrerempli.current && !saisieCourante.current.trim()) {
        aPrerempli.current = true;
        prevenir.current(affichage(propose));
      }
    });
    return () => {
      annule = true;
    };
  }, []);

  useEffect(() => {
    if (!ouvert) return;
    const saisie = value.trim();
    let annule = false;
    const minuteur = setTimeout(() => {
      if (!saisie) {
        setVerification(null);
        setEnCours(false);
        return;
      }
      setEnCours(true);
      void verifierCodeParrainage(saisie).then((resultat) => {
        if (annule) return;
        setVerification(resultat);
        setEnCours(false);
      });
    }, saisie ? ATTENTE_MS : 0);
    return () => {
      annule = true;
      clearTimeout(minuteur);
    };
  }, [value, ouvert]);

  if (!ouvert) return null;

  const refus = error || (verification && !verification.valide ? verification.message : "");
  return (
    <div className="space-y-2">
      <Label htmlFor="referral-code">Code de parrainage (facultatif)</Label>
      <ChampCode
        id="referral-code"
        value={value}
        onChange={onChange}
        placeholder="Ex. : AWA2026"
        disabled={disabled}
        aria-invalid={Boolean(refus) || undefined}
        aria-describedby="referral-code-aide"
      />
      <p id="referral-code-aide" className="text-xs min-h-4" aria-live="polite">
        {enCours ? (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> Vérification du code…
          </span>
        ) : refus ? (
          <span className="inline-flex items-center gap-1 text-destructive">
            <XCircle className="h-3.5 w-3.5" aria-hidden /> {refus}
          </span>
        ) : verification?.valide ? (
          <span className="inline-flex items-center gap-1 text-success">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Code de : {verification.titulaire}
          </span>
        ) : (
          <span className="text-muted-foreground">
            Si quelqu&apos;un vous a présenté Vente Facile, saisissez son code. Sinon, laissez vide.
          </span>
        )}
      </p>
    </div>
  );
}
