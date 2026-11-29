/**
 * L'espace d'un partenaire ou d'un agent, côté SERVEUR.
 *
 * ⚠ Sa seule raison d'être serveur : lire le signal d'une session coupée, comme
 * les layouts du tableau de bord et de l'administration. Le contenu client vit
 * dans `EspaceShell`.
 */
import type { Metadata } from "next";

import { EspaceShell } from "@/components/parrainage/espace/shell";
import { lireSignalSessionFermee } from "@/lib/auth/session-fermee";

export const metadata: Metadata = { title: "Mon espace partenaire", robots: { index: false, follow: false } };

export default async function LayoutEspace({ children }: { children: React.ReactNode }) {
  return <EspaceShell signalSessionFermee={await lireSignalSessionFermee()}>{children}</EspaceShell>;
}
