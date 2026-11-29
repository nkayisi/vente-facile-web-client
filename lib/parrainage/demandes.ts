/**
 * Les demandes de versement : ce qu'on règle, et ce qu'on en dit.
 *
 * Module pur. ⚠ Une demande se règle AU PLUS du montant demandé, et jamais au-delà
 * du reste dû du jour (le serveur refuse les deux) : le montant proposé est le
 * plus petit des deux, sans quoi on taperait un chiffre pour le voir refusé.
 */
import type { Ton } from "./libelles";
import { estPositif, sommeDecimale } from "./montants";
import type { DemandeDeVersement, StatutDemande } from "./types";

export const STATUTS_DEMANDE: Record<StatutDemande, { libelle: string; ton: Ton }> = {
  pending: { libelle: "En attente", ton: "attention" },
  settled: { libelle: "Réglée", ton: "succes" },
  refused: { libelle: "Refusée", ton: "danger" },
  cancelled: { libelle: "Annulée", ton: "neutre" },
};

function oppose(v: string): string {
  return v.startsWith("-") ? v.slice(1) : `-${v}`;
}

/** `a < b`, en entiers (deux montants à sept chiffres ne passent pas par `Number`). */
export function plusPetit(a: string, b: string): boolean {
  const ecart = sommeDecimale(a, oppose(b.trim() || "0"));
  return ecart.startsWith("-") && /[1-9]/.test(ecart);
}

/** Le reste dû du jour a-t-il fondu sous le montant demandé ? */
export function duInsuffisant(d: Pick<DemandeDeVersement, "amount" | "due_now">): boolean {
  return d.due_now !== null && plusPetit(d.due_now, d.amount);
}

/** Le montant à proposer au règlement : le demandé, ou le reste dû s'il est plus petit. */
export function montantAProposer(d: Pick<DemandeDeVersement, "amount" | "due_now">): string {
  if (d.due_now === null) return d.amount;
  if (!estPositif(d.due_now)) return "0";
  return duInsuffisant(d) ? d.due_now : d.amount;
}

/** L'administration règle les demandes faites à Vente Facile, et celles des agents d'un partenaire fermé. */
export function reglableParLAdmin(d: Pick<DemandeDeVersement, "status" | "debtor">): boolean {
  return d.status === "pending" && (!d.debtor || !d.debtor.is_open);
}
