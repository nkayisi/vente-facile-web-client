"use server";

/**
 * Le parrainage vu d'un formulaire d'inscription : sans compte, sans jeton.
 *
 * ⚠ MODULE ÉTEINT OU SERVEUR ANCIEN = CHAMP ABSENT. `etat` répond même module
 * éteint (`{ actif: false }`) ; un 404, un délai ou une panne rendent aussi
 * « fermé ». L'inscription d'un marchand ne dépend jamais du parrainage.
 *
 * ⚠ Les en-têtes de bordure portent l'adresse du NAVIGATEUR : sans eux, la
 * limite de vérification des codes serait celle du serveur Next, donc partagée
 * par tous les visiteurs.
 */
import { enTetesDeBordure } from "@/lib/api/bordure";

export interface EtatParrainage {
  actif: boolean;
  saisie_ouverte: boolean;
}

export type VerificationCode =
  | { valide: true; titulaire: string }
  | { valide: false; message: string; motif: string };

function base(): string {
  const url = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL;
  if (url) return url;
  if (process.env.NODE_ENV === "production") {
    throw new Error("NEXT_PUBLIC_API_URL is required in production (actions/parrainage-public.actions.ts)");
  }
  return "http://127.0.0.1:8005/api/v1";
}

const FERME: EtatParrainage = { actif: false, saisie_ouverte: false };

export async function getEtatParrainage(): Promise<EtatParrainage> {
  try {
    const reponse = await fetch(`${base()}/partners/etat/`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!reponse.ok) return FERME;
    const corps = await reponse.json();
    return { actif: corps?.actif === true, saisie_ouverte: corps?.saisie_ouverte === true };
  } catch {
    return FERME;
  }
}

export async function verifierCodeParrainage(code: string): Promise<VerificationCode | null> {
  const saisie = code.trim();
  if (!saisie) return null;
  try {
    const reponse = await fetch(`${base()}/partners/codes/${encodeURIComponent(saisie)}/verifier/`, {
      cache: "no-store",
      headers: await enTetesDeBordure(),
      signal: AbortSignal.timeout(4000),
    });
    if (reponse.status === 429) {
      return { valide: false, motif: "trop_de_verifications", message: "Trop de vérifications : réessayez dans une minute." };
    }
    if (!reponse.ok) return null;
    const corps = await reponse.json();
    if (corps?.valide === true) return { valide: true, titulaire: String(corps.titulaire ?? "") };
    return { valide: false, motif: String(corps?.motif ?? ""), message: String(corps?.message ?? "") };
  } catch {
    return null;
  }
}
