"use client";

/**
 * La section « Disponibilité » d'un article : où il se vend, entrepôt par
 * entrepôt, et les gestes pour le rendre disponible ou le retirer.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UN GESTE PART TOUT DE SUITE, ET LE SERVEUR DÉCIDE.                      │
 * │                                                                          │
 * │ Rendre disponible ou retirer n'attend pas un « Enregistrer » : c'est un  │
 * │ geste journalisé, immédiat (décision 1). Le retrait est fermé tant qu'un │
 * │ blocage existe (stock, réservé, transfert en route, inventaire), et le   │
 * │ motif est écrit sous la ligne : le serveur le refuserait de toute façon. │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * La règle vit dans `apps/inventory/assortiment.py` ; cet écran ne fait que
 * la montrer et appeler ses routes.
 */
import { useState } from "react";
import { useSession } from "next-auth/react";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { toast } from "sonner";
import { History, Loader2, Store } from "lucide-react";

import {
  getProductAvailability,
  getProductAvailabilityHistory,
  makeProductAvailable,
  withdrawProduct,
  type DisponibiliteEntrepot,
} from "@/actions/products.actions";
import { useOrganization } from "@/components/auth/organization-checker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { dateCourte } from "@/lib/admin/format";
import { pluriel } from "@/lib/accord";
import { formatDecimal } from "@/lib/format";

/** La clé de la disponibilité d'un article : les gestes l'invalident. */
export const CLE_DISPONIBILITE = "disponibilite-article";

export function DisponibiliteArticle({
  productId,
  suiviDuStock = true,
}: {
  productId: string;
  /** Un service n'a pas de stock : la colonne n'est pas montrée. */
  suiviDuStock?: boolean;
}) {
  const { data: session } = useSession();
  const { organization } = useOrganization();
  const queryClient = useQueryClient();
  const jeton = session?.accessToken ?? "";
  const orgId = organization?.id ?? "";
  const pret = Boolean(jeton && orgId && productId);

  const etat = useQuery({
    queryKey: [CLE_DISPONIBILITE, orgId, productId],
    queryFn: async () => {
      const r = await getProductAvailability(jeton, orgId, productId);
      if (!r.success || !r.data) throw new Error(r.message);
      return r.data;
    },
    enabled: pret,
  });

  const [enCours, setEnCours] = useState<string | null>(null);
  const [historiqueOuvert, setHistoriqueOuvert] = useState(false);

  const relire = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: [CLE_DISPONIBILITE, orgId, productId] }),
      queryClient.invalidateQueries({ queryKey: [CLE_HISTORIQUE, orgId, productId] }),
      queryClient.invalidateQueries({ queryKey: ["assortiment-resume"] }),
    ]);

  const rendre = async (ids: string[]) => {
    setEnCours(ids.length === 1 ? ids[0] : "tous");
    try {
      const r = await makeProductAvailable(jeton, orgId, productId, ids);
      if (!r.success) {
        toast.error(r.message || "Le geste n'a pas pu être enregistré");
        return;
      }
      toast.success(
        ids.length === 1 ? "Article rendu disponible" : `Disponible dans ${pluriel(ids.length, "entrepôt", "entrepôts")} de plus`,
      );
      await relire();
    } finally {
      setEnCours(null);
    }
  };

  const retirer = async (e: DisponibiliteEntrepot) => {
    setEnCours(e.id);
    try {
      const r = await withdrawProduct(jeton, orgId, productId, [e.id]);
      const refus = r.data?.refus ?? r.refus ?? [];
      if (refus.length > 0) {
        toast.error(refus.map((x) => x.message).join(" "));
      } else if (!r.success) {
        toast.error(r.message || "Le retrait n'a pas pu être enregistré");
      } else {
        toast.success(`Retiré de ${e.name}`);
      }
      await relire();
    } finally {
      setEnCours(null);
    }
  };

  const donnees = etat.data;
  const aRendre = (donnees?.entrepots ?? []).filter((e) => e.gerable && !e.disponible);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-lg">Disponibilité</CardTitle>
        {aRendre.length > 1 ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={enCours !== null}
            onClick={() => rendre(aRendre.map((e) => e.id))}
          >
            {enCours === "tous" ? <Loader2 className="animate-spin" /> : <Store />}
            Rendre disponible partout
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {etat.isLoading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Chargement de la disponibilité…
          </p>
        ) : etat.isError || !donnees ? (
          <p className="text-sm text-destructive">La disponibilité n&apos;a pas pu être lue.</p>
        ) : (
          <>
            {donnees.nulle_part ? (
              <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                Disponible nulle part
              </p>
            ) : null}
            <ul className="divide-y rounded-md border">
              {donnees.entrepots.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="truncate">{e.name}</span>
                      {!e.is_active ? <Badge variant="secondary">Inactif</Badge> : null}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {e.disponible ? `Disponible depuis le ${dateCourte(e.depuis)}` : "Non disponible"}
                      {suiviDuStock && e.disponible ? ` · Stock : ${formatDecimal(e.stock)}` : ""}
                    </p>
                    {e.disponible && e.gerable && e.bloquants.length > 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {e.bloquants.map((b) => b.message).join(" ")}
                      </p>
                    ) : null}
                  </div>
                  {e.gerable ? (
                    e.disponible ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={enCours !== null || e.bloquants.length > 0}
                        onClick={() => retirer(e)}
                      >
                        {enCours === e.id ? <Loader2 className="animate-spin" /> : null}
                        Retirer
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={enCours !== null}
                        onClick={() => rendre([e.id])}
                      >
                        {enCours === e.id ? <Loader2 className="animate-spin" /> : null}
                        Rendre disponible
                      </Button>
                    )
                  ) : null}
                </li>
              ))}
            </ul>
            {donnees.autres > 0 ? (
              <p className="text-xs text-muted-foreground tabular-nums">
                Disponible aussi dans {pluriel(donnees.autres, "autre entrepôt", "autres entrepôts")}
              </p>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="px-0"
              onClick={() => setHistoriqueOuvert((o) => !o)}
              aria-expanded={historiqueOuvert}
            >
              <History />
              {historiqueOuvert ? "Masquer l'historique" : "Historique"}
            </Button>
            {historiqueOuvert ? <HistoriqueDisponibilite productId={productId} /> : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

const CLE_HISTORIQUE = "disponibilite-historique";

function HistoriqueDisponibilite({ productId }: { productId: string }) {
  const { data: session } = useSession();
  const { organization } = useOrganization();
  const jeton = session?.accessToken ?? "";
  const orgId = organization?.id ?? "";
  const [pages, setPages] = useState(1);

  // Les pages lues s'ACCUMULENT : « Voir plus » ajoute la suivante.
  const historique = useQuery({
    queryKey: [CLE_HISTORIQUE, orgId, productId, pages],
    queryFn: async () => {
      const lues = await Promise.all(
        Array.from({ length: pages }, (_, i) =>
          getProductAvailabilityHistory(jeton, orgId, productId, i + 1),
        ),
      );
      const premiere = lues[0];
      if (!premiere?.success || !premiere.data) throw new Error(premiere?.message);
      return {
        lignes: lues.flatMap((l) => l.data?.results ?? []),
        total: premiere.data.count,
        suite: Boolean(lues[lues.length - 1]?.data?.next),
      };
    },
    enabled: Boolean(jeton && orgId),
    placeholderData: keepPreviousData,
  });

  if (historique.isLoading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Chargement…
      </p>
    );
  }
  const d = historique.data;
  if (!d || d.lignes.length === 0) {
    return <p className="text-sm text-muted-foreground">Aucun geste enregistré.</p>;
  }
  return (
    <div className="space-y-2">
      <ul className="divide-y rounded-md border text-sm">
        {d.lignes.map((ev) => (
          <li key={ev.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-2">
            <span>
              <span className="font-medium">{ev.action_label}</span> · {ev.warehouse.name}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {ev.origine_label}
              {ev.user ? ` · ${ev.user}` : ""} · {dateCourte(ev.created_at)}
            </span>
          </li>
        ))}
      </ul>
      {d.suite ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="tabular-nums"
          disabled={historique.isFetching}
          onClick={() => setPages((p) => p + 1)}
        >
          {historique.isFetching ? <Loader2 className="animate-spin" /> : null}
          Voir plus ({d.lignes.length} sur {d.total})
        </Button>
      ) : null}
    </div>
  );
}
