"use client";

/**
 * Les notifications : une boutique inscrite, un premier paiement, un essai qui
 * se termine, un versement reçu, une demande de versement (faite ou refusée).
 * Rangées par jour, les non lues en gras.
 *
 * Toucher une notification non lue la marque lue ; « Tout marquer lu » vide la
 * pastille de la barre. Marquer lu n'engage rien : permis même après le contrat.
 */
import {
  Bell,
  CalendarClock,
  CheckCheck,
  CircleSlash,
  HandCoins,
  Inbox,
  PackageCheck,
  PackageOpen,
  Smartphone,
  Store,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { useMoi } from "@/components/parrainage/espace/moi";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { compte } from "@/lib/admin/format";
import { parJour, phraseDeNotification } from "@/lib/parrainage/notifications";
import type { Evenement, Page } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";
import { cn } from "@/lib/utils";

const ICONES: Record<Evenement["kind"], LucideIcon> = {
  shop_registered: Store,
  first_payment: HandCoins,
  trial_expiring: CalendarClock,
  payout_received: Wallet,
  payout_requested: Inbox,
  payout_refused: CircleSlash,
  stock_received: PackageOpen,
  equipment_sale_settled: PackageCheck,
  equipment_payment_failed: Smartphone,
};

const TONS: Record<Evenement["kind"], string> = {
  shop_registered: "bg-primary/10 text-primary",
  first_payment: "bg-success/15 text-success",
  trial_expiring: "bg-warning/15 text-warning",
  payout_received: "bg-chart-2/15 text-chart-2",
  payout_requested: "bg-warning/15 text-warning",
  payout_refused: "bg-destructive/10 text-destructive",
  stock_received: "bg-primary/10 text-primary",
  equipment_sale_settled: "bg-success/15 text-success",
  equipment_payment_failed: "bg-destructive/10 text-destructive",
};

function heure(iso: string): string {
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export default function Notifications() {
  const moi = useMoi();
  const [page, setPage] = useState(1);
  const liste = useLecture<Page<Evenement>>("/partners/espace/evenements/", { page }, true, { garderPrecedent: true });
  const ecrire = useEcriture();
  const nonLues = moi.unread_events;

  const lire = (ids?: string[]) =>
    ecrire.mutate({ methode: "POST", chemin: "/partners/espace/evenements/lire/", corps: ids ? { ids } : {} });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Notifications</h1>
          <p className="text-sm text-muted-foreground">{nonLues ? `${compte(nonLues, "non lue", "non lues")}` : "Tout est lu."}</p>
        </div>
        {nonLues > 0 && (
          <Button variant="outline" size="sm" disabled={ecrire.isPending} onClick={() => lire()}>
            <CheckCheck className="h-4 w-4" aria-hidden /> Tout marquer lu
          </Button>
        )}
      </div>

      {liste.isLoading && (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      )}
      {liste.isError && <EtatVide titre="Les notifications n'ont pas pu être lues" description={messageDe(liste.error)} />}
      {liste.data && !liste.data.results.length && (
        <Card>
          <EtatVide
            icone={Bell}
            titre="Aucune notification pour l'instant"
            description="Vous serez prévenu quand une boutique s'inscrit avec votre code, paie, ou quand un versement arrive."
          />
        </Card>
      )}

      {liste.data &&
        parJour(liste.data.results).map((groupe) => (
          <section key={groupe.jour} aria-labelledby={`jour-${groupe.jour}`} className="space-y-2">
            <h2 id={`jour-${groupe.jour}`} className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {groupe.libelle}
            </h2>
            <Card className="gap-0 divide-y overflow-hidden py-0">
              {groupe.elements.map((e) => {
                const Icone = ICONES[e.kind] ?? Bell;
                const nonLue = !e.read_at;
                return (
                  <button
                    key={e.id}
                    type="button"
                    disabled={!nonLue || ecrire.isPending}
                    onClick={() => lire([e.id])}
                    className={cn(
                      "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors disabled:cursor-default",
                      nonLue && "bg-primary/[0.04] hover:bg-primary/[0.07]",
                    )}
                    aria-label={nonLue ? `${phraseDeNotification(e)} Non lue : toucher pour la marquer lue.` : undefined}
                  >
                    <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full", TONS[e.kind])}>
                      <Icone className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm", nonLue ? "font-semibold" : "text-foreground/90")}>{phraseDeNotification(e)}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">{heure(e.created_at)}</span>
                    </span>
                    {nonLue && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-hidden />}
                  </button>
                );
              })}
            </Card>
          </section>
        ))}

      {liste.data && liste.data.count > 0 && <AdminPagination page={page} total={liste.data.count} onPage={setPage} />}
    </div>
  );
}
