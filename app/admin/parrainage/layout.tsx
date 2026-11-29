"use client";

/**
 * L'administration du parrainage : partenaires, agents, établissements amenés,
 * finance et suivi.
 *
 * ⚠ MODULE ÉTEINT, L'ÉCRAN LE DIT au lieu d'afficher des listes vides : le
 * serveur répond 404 à toutes ces routes, et un tableau vide se lirait « aucun
 * partenaire ».
 */
import { useQuery } from "@tanstack/react-query";
import { Handshake, PowerOff } from "lucide-react";

import { getEtatParrainage } from "@/actions/parrainage-public.actions";
import { NavParrainage } from "@/components/parrainage/admin/nav";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";

export default function LayoutParrainage({ children }: { children: React.ReactNode }) {
  const etat = useQuery({ queryKey: ["parrainage", "etat"], queryFn: () => getEtatParrainage() });

  return (
    <div className="space-y-5">
      <header className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Handshake className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">Parrainage</h1>
          <p className="text-sm text-muted-foreground">
            Les partenaires de terrain, leurs agents, les établissements qu&apos;ils amènent et leurs commissions.
          </p>
        </div>
      </header>
      {etat.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner className="size-6 text-muted-foreground" />
        </div>
      ) : !etat.data?.actif ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PowerOff aria-hidden />
            </EmptyMedia>
            <EmptyTitle>Le parrainage n&apos;est pas activé sur cette plateforme</EmptyTitle>
            <EmptyDescription>
              Il s&apos;allume au déploiement (PARTNERS_ENABLED). Tant qu&apos;il est éteint, rien n&apos;est rattaché et
              aucune commission n&apos;est calculée.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <NavParrainage />
          {children}
        </>
      )}
    </div>
  );
}
