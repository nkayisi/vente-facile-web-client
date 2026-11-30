/**
 * Lire l'origine d'une ligne de commission : un abonnement payé, ou un appareil vendu.
 *
 * ⚠ Une ligne de matériel n'a pas de boutique rattachée : son « établissement »
 * est l'ACHETEUR (une boutique, ou un client libre), et son paiement est le
 * numéro de la vente. Les écrans lisent ces mots ici, jamais `organization.name`
 * en direct : il vaut `null` pour un client libre.
 */
import { pourcentage } from "@/lib/admin/format";

import type { Commission } from "./types";

export function titreDeLaLigne(c: Pick<Commission, "buyer" | "organization">): string {
  return c.buyer || c.organization?.name || "-";
}

/** « Matériel · VM-2026-00042 » ou « Abonnement ». */
export function sourceDeLaLigne(c: Pick<Commission, "origin" | "sale">): string {
  if (c.origin === "equipment") return c.sale ? `Matériel · ${c.sale.number}` : "Matériel";
  return "Abonnement";
}

/** Le moment qui a fait naître la ligne : le paiement, ou le règlement de la vente. */
export function verbeDuPaiement(c: Pick<Commission, "origin">): string {
  return c.origin === "equipment" ? "Vente réglée le" : "Paiement du";
}

type Taux = string | null | undefined;

/**
 * Les deux taux en une ligne de tableau : « Abonnements 20 % · Matériel 10 % ».
 * Un taux absent n'est pas écrit : il ne rapporte rien sur cette source.
 */
export function resumeDesTaux(abonnement: Taux, materiel: Taux): string {
  const parts = [
    abonnement ? `Abonnements ${pourcentage(abonnement)}` : null,
    materiel ? `Matériel ${pourcentage(materiel)}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "-";
}

/**
 * Les deux taux d'une fiche, en phrases. Un agent de partenaire touche une
 * PART de la commission de son partenaire, jamais un pourcentage du paiement.
 */
export function phrasesDesTaux(abonnement: Taux, materiel: Taux, base: "paiement" | "commission"): string[] {
  const de = base === "paiement"
    ? { abonnement: "de chaque abonnement payé", materiel: "de chaque vente de matériel" }
    : { abonnement: "de la commission de son partenaire sur les abonnements", materiel: "de la commission de son partenaire sur le matériel" };
  return [
    abonnement ? `${pourcentage(abonnement)} ${de.abonnement}` : "Rien sur les abonnements",
    materiel ? `${pourcentage(materiel)} ${de.materiel}` : "Rien sur le matériel",
  ];
}
