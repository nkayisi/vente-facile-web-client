"use client";

/**
 * La vue d'ensemble du parrainage : un vrai tableau de bord du module.
 *
 * En tête, l'état des nouveaux parrainages (réglage à chaud) ; puis les relevés
 * de la période, leurs graphiques, le parcours des boutiques, les finances, ce qui
 * attend un geste et les meilleurs du réseau.
 *
 * ⚠ FERMER LES PARRAINAGES N'ARRÊTE AUCUNE COMMISSION. Le réglage retire le
 * champ du code et l'inscription depuis l'espace ; les établissements déjà
 * rattachés continuent de rapporter. Pour tout arrêter, on éteint le module.
 */
import { Suspense } from "react";
import { toast } from "sonner";

import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { TableauDeBordAdmin } from "@/components/parrainage/pilotage/tableau-admin";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import type { Page } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";

function EtatDesParrainages() {
  const { hasPlatformPermission } = useAdminPermissions();
  const peutGerer = hasPlatformPermission("partners.manage");
  const reglages = useLecture<{ new_referrals_open: boolean }>("/partners/admin/reglages/");
  const ecrire = useEcriture();
  const ouvert = reglages.data?.new_referrals_open ?? false;

  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Nouveaux parrainages</h2>
          {reglages.data && <Pastille ton={ouvert ? "succes" : "neutre"} point>{ouvert ? "Ouverts" : "Fermés"}</Pastille>}
        </div>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Ouverts, le code se saisit à l&apos;inscription et le réseau inscrit des boutiques depuis son espace. Fermés, rien de
          neuf ne se rattache ; les commissions déjà acquises continuent.
        </p>
      </div>
      <Switch
        checked={ouvert}
        disabled={!peutGerer || reglages.isLoading || ecrire.isPending}
        aria-label="Ouvrir les nouveaux parrainages"
        onCheckedChange={(v) =>
          ecrire.mutate(
            { methode: "PATCH", chemin: "/partners/admin/reglages/", corps: { new_referrals_open: v } },
            {
              onSuccess: () => toast.success(v ? "Parrainages ouverts." : "Parrainages fermés."),
              onError: (e) => toast.error(messageDe(e)),
            },
          )
        }
      />
    </Card>
  );
}

function VueDEnsemble() {
  // Les demandes de versement en attente ; tant que l'endpoint n'existe pas, le
  // compteur reste muet plutôt que de crier.
  const demandes = useLecture<Page<unknown>>("/partners/admin/demandes-versement/", { page_size: 1, statut: "pending" });
  return (
    <div className="space-y-4">
      <EtatDesParrainages />
      <TableauDeBordAdmin demandes={demandes.data?.count} />
    </div>
  );
}

export default function PageVueDEnsemble() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <VueDEnsemble />
    </Suspense>
  );
}
