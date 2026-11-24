/**
 * « Ma journée » au back-office : ce qui se décide sans écran.
 *
 * ⚠ LA RÈGLE DE PORTÉE VIT DANS `@vente-facile/core` (`journee.ts`), que le
 * terminal applique aussi. Ce module ne fait que la BRANCHER sur ce que la page
 * manipule, et projeter la réponse du serveur sur le ticket du noyau.
 */
import {
  CHOIX_TOUS,
  monthLong,
  parametresDeLaJournee,
  porteeDeLaJournee,
  weekdayLong,
  type ChoixJournee,
  type MembrePerimetre,
} from "@vente-facile/core";
import type { DayReportData, ReceiptChrome } from "@vente-facile/core/receipt";

import type { MyDayReport, MyDayScopeParams } from "@/actions/reports.actions";

/**
 * Le choix de l'écran traduit en paramètres de requête.
 *
 * ⚠ Rien choisi rend un objet VIDE, et non `user=<moi>` : le serveur applique
 * de lui-même « mes opérations », et l'identifiant n'a pas à voyager. Un choix
 * hors périmètre est écarté par le noyau avant de partir.
 */
export function parametresDeMaJournee(
  membre: MembrePerimetre,
  choix: ChoixJournee,
  moi: string,
): MyDayScopeParams {
  const portee = porteeDeLaJournee(membre, choix);
  if (portee.kind === "moi") return {};
  return parametresDeLaJournee(portee, moi);
}

/** Le choix vaut-il « rien » ? Sert à n'afficher la remise à zéro que si utile. */
export function choixVide(choix: ChoixJournee): boolean {
  return !choix.entrepot && !choix.utilisateur;
}

/** « Lundi 23 novembre 2026 », lu sans fuseau : `2026-11-23` n'est pas un instant. */
export function jourEnLettres(iso: string): string {
  const [annee, mois, jour] = iso.split("-").map(Number);
  if (!annee || !mois || !jour) return iso;
  const d = new Date(annee, mois - 1, jour);
  const texte = `${weekdayLong(d.getDay())} ${jour} ${monthLong(mois - 1)} ${annee}`;
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/**
 * Le vendeur n'a pas de colonne quand la portée est « moi » : ce serait le même
 * nom sur chaque ligne.
 */
export function montreLeVendeur(report: Pick<MyDayReport, "scope">): boolean {
  return report.scope.kind !== "moi" && report.scope.user === null;
}

const nombre = (v: string | number | null | undefined): number => {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Le ticket thermique de la journée, depuis la réponse du serveur.
 *
 * ⚠ CE N'EST PAS UN Z : aucun numéro, et rien n'est conservé. Il dit ce que la
 * journée a produit à l'instant où on l'imprime.
 */
export function ticketDeLaJournee(
  report: MyDayReport,
  chrome: ReceiptChrome,
  printedBy?: string,
): DayReportData {
  return {
    kind: "day_report",
    chrome,
    day: jourEnLettres(report.date),
    closedAt: report.as_of,
    scope: report.scope.label,
    printedBy,
    currency: report.currency,
    sales: {
      count: report.sales.count,
      total: nombre(report.sales.total),
      onCredit: nombre(report.sales.on_credit),
    },
    // La monnaie rendue s'écrit en ligne négative, sous les moyens : le remis
    // et la monnaie se rapprochent alors du net à la lecture du papier.
    payments: [
      ...report.payments.by_method.map((p) => ({ method: p.method, total: nombre(p.total) })),
      ...(nombre(report.payments.change) > 0.005
        ? [{ method: "Monnaie rendue", total: -nombre(report.payments.change) }]
        : []),
    ],
    expenses: { count: report.expenses.count, total: nombre(report.expenses.total) },
    cash: {
      cashIn: nombre(report.cash.cash_in),
      cashOut: nombre(report.cash.cash_out),
      net: nombre(report.cash.net),
    },
    stock: report.stock
      ? report.stock.by_type.map((t) => ({ label: t.label, count: t.count }))
      : null,
    lines: report.sales.lines
      ? report.sales.lines.map((v) => ({
          time: v.time,
          reference: v.reference,
          amount: nombre(v.total),
          currency: v.currency,
          note: nombre(v.amount_due) > 0.005 ? "crédit" : undefined,
        }))
      : null,
  };
}

/** Le choix « Tous » vaut-il pour ce champ ? Re-export pour l'écran. */
export const TOUS = CHOIX_TOUS;
