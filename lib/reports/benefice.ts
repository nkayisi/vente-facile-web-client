/**
 * La lecture du bénéfice, pour l'écran : ce qui s'affiche, et ce qui se tait.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UNE DÉPENSE NE TOUCHE JAMAIS LE BRUT, ET SEULE UNE CHARGE TOUCHE LE NET. │
 * │                                                                          │
 * │ Le calcul vit au serveur (`apps/reports/benefice.py`) : ce module ne     │
 * │ refait AUCUNE addition. Il décide seulement ce qu'on montre : le net,    │
 * │ ou la raison pour laquelle il n'est pas calculé.                         │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
import type { ProfitMargins } from "@/actions/reports.actions";

/** Le net, ou pourquoi il n'est pas calculé. */
export type EtatDuNet =
  | { calcule: true; net: number; marge: number | null; charges: number }
  | { calcule: false; motif: string };

function nombre(valeur: string | number | null | undefined): number | null {
  if (valeur === null || valeur === undefined || valeur === "") return null;
  const n = Number(valeur);
  return Number.isFinite(n) ? n : null;
}

export function etatDuNet(pm: ProfitMargins): EtatDuNet {
  const net = nombre(pm.net_profit);
  if (pm.net_profit_unavailable_reason || net === null) {
    return {
      calcule: false,
      motif:
        pm.net_profit_unavailable_reason ??
        "Le bénéfice net n'est pas calculé sur ce périmètre.",
    };
  }
  return {
    calcule: true,
    net,
    marge: nombre(pm.net_margin_percentage),
    charges: nombre(pm.total_expenses) ?? 0,
  };
}

/** La marge brute, ou null quand il n'y a pas de CA à rapporter. */
export function margeBrute(pm: ProfitMargins): number | null {
  return nombre(pm.gross_margin_percentage);
}
