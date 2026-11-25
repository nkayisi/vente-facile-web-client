/**
 * Les filtres du document d'un onglet de « Rapports & Statistiques ».
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LE `user` DU SERVEUR A DEUX SENS, ET LE DOCUMENT LES CONFONDAIT.         │
 * │                                                                          │
 * │ Sur « Par utilisateur », c'est le SUJET de l'onglet ; partout ailleurs,  │
 * │ c'est le filtre du périmètre. Le document envoyait le sujet sur les huit │
 * │ onglets : un utilisateur choisi une fois pour voir son activité bornait  │
 * │ ensuite l'export des ventes à LUI, pendant que l'écran montrait tout le  │
 * │ monde. Et le périmètre choisi n'était envoyé nulle part : le fichier     │
 * │ couvrait plus que l'écran qui l'avait déclenché.                         │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Module PUR : la page le câble, ses tests l'éprouvent sans navigateur.
 */
import type { ReportExportFilters, ReportFilters } from "@/actions/reports.actions";

export interface EntreesExport {
  onglet: string;
  /** La fenêtre de la page : une période nommée, ou deux dates. */
  fenetre: Pick<ReportFilters, "period" | "date_from" | "date_to">;
  groupBy: string;
  /** Le périmètre appliqué à l'écran (`usePerimeter().effective`). */
  portee: Pick<ReportFilters, "warehouse" | "user">;
  /** « Par utilisateur » : la personne dont on lit l'activité, et son regroupement. */
  sujet?: string;
  groupByActivite: string;
  /** Le rapport journalier : sa propre date. */
  date?: string;
}

export function filtresDExport(e: EntreesExport): ReportExportFilters {
  if (e.onglet === "user-activity") {
    // Comme `getUserActivityReport` : l'entrepôt du périmètre s'applique, et le
    // SUJET remplace son filtre d'utilisateur (le terminal fait de même).
    return {
      ...e.fenetre,
      group_by: e.groupByActivite,
      warehouse: e.portee.warehouse,
      user: e.sujet || undefined,
    };
  }
  return {
    ...e.fenetre,
    group_by: e.groupBy,
    warehouse: e.portee.warehouse,
    user: e.portee.user,
    date: e.date || undefined,
  };
}
