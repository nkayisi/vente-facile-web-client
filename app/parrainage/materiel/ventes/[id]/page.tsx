"use client";

/**
 * Une vente de matériel, dans l'espace : ce qui a été vendu, à qui, et ce
 * qu'elle me rapporte une fois réglée.
 *
 * ⚠ L'AGENT NE LIT QUE SA COMMISSION : ni taux, ni assiette, ni la part de son
 * partenaire (le serveur ne les lui envoie pas). Le partenaire voit aussi ce
 * qu'il doit à son agent.
 *
 * ⚠ Une vente « à régler » se règle par Mobile Money (le vendeur, ou son
 * partenaire), ou s'annule : ses appareils reviennent au vendeur. Une vente
 * réglée ne s'annule plus ici, seulement par Vente Facile.
 */
import { ArrowLeft, Ban, Smartphone } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { EtatVente } from "@/components/parrainage/commun/etat-vente";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { useMoi } from "@/components/parrainage/espace/moi";
import { BoiteAdaptative } from "@/components/parrainage/espace/materiel/boite";
import { PanneauPaiement } from "@/components/parrainage/espace/materiel/paiement";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { dateHeure, montant } from "@/lib/admin/format";
import { GENRES_DE_LIGNE, STATUTS_PAIEMENT } from "@/lib/parrainage/libelles";
import { nomDeLAcheteur, phraseAppareils } from "@/lib/parrainage/materiel";
import type { VenteMaterielDetail } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";

const TON_PAIEMENT = { pending: "attention", completed: "succes", failed: "danger" } as const;

export default function VenteEspace() {
  const { id } = useParams<{ id: string }>();
  const moi = useMoi();
  const fiche = useLecture<VenteMaterielDetail>(`/partners/espace/materiel/ventes/${id}/`);
  const ecrire = useEcriture<VenteMaterielDetail>();
  const [geste, setGeste] = useState<null | "payer" | "annuler">(null);

  if (fiche.isLoading) return <Skeleton className="h-64 w-full rounded-xl" />;
  if (fiche.isError || !fiche.data) return <EtatVide titre="Cette vente n'a pas pu être lue" description={messageDe(fiche.error)} />;
  const v = fiche.data;
  const enAttente = v.payments.some((p) => p.status === "pending");
  const aRegler = v.status === "awaiting_payment";

  return (
    <div className="space-y-4">
      <Link href="/parrainage/materiel" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Mon matériel
      </Link>

      <Card className="gap-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold tabular-nums">{v.number}</h1>
              <EtatVente vente={v} />
            </div>
            <p className="text-sm text-muted-foreground">
              {phraseAppareils(v.units)} pour {nomDeLAcheteur(v.buyer)}, le {dateHeure(v.sold_at)}
              {!v.is_mine && ` · vendu par ${v.seller.name}`}
            </p>
          </div>
          <p className="text-2xl font-semibold tabular-nums">{montant(v.total, v.currency)}</p>
        </div>
        {aRegler && (
          <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row">
            <Button onClick={() => setGeste("payer")}>
              <Smartphone className="h-4 w-4" aria-hidden /> {enAttente ? "Suivre le paiement" : "Régler par Mobile Money"}
            </Button>
            <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setGeste("annuler")} disabled={enAttente}>
              <Ban className="h-4 w-4" aria-hidden /> Annuler la vente
            </Button>
          </div>
        )}
        {aRegler && (
          <p className="text-xs text-muted-foreground">
            À régler : par Mobile Money ici, ou en remettant les espèces à Vente Facile. Votre commission est comptée dès le règlement.
          </p>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Appareils</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            {v.lines.map((l) => (
              <div key={l.item.id} className="flex justify-between gap-4 py-2 text-sm">
                <span>
                  {l.item.name}
                  <span className="block text-xs text-muted-foreground">
                    {phraseAppareils(l.units)} × {montant(l.unit_price, v.currency)}
                  </span>
                </span>
                <span className="tabular-nums">{montant(l.line_total, v.currency)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{moi.role === "agent" ? "Ma commission" : "Commissions"}</CardTitle>
          </CardHeader>
          <CardContent>
            {v.commissions.length ? (
              <ul className="divide-y text-sm">
                {v.commissions.map((c, i) => (
                  <li key={i} className="flex justify-between gap-4 py-2">
                    <span>
                      {c.creditor ?? "Moi"}
                      {c.kind !== "normal" && <span className="block text-xs text-muted-foreground">{GENRES_DE_LIGNE[c.kind] ?? c.kind}</span>}
                      {c.debtor && <span className="block text-xs text-muted-foreground">que je lui dois</span>}
                    </span>
                    <span className={c.amount.startsWith("-") ? "tabular-nums text-destructive" : "font-semibold tabular-nums"}>
                      {montant(c.amount, v.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                {aRegler
                  ? moi.role === "agent"
                    ? "Elle sera comptée dès que la vente sera réglée."
                    : "Elles seront comptées dès que la vente sera réglée."
                  : v.status === "cancelled"
                    ? "Vente annulée : aucune commission."
                    : "Aucune commission sur cette vente."}
              </p>
            )}
          </CardContent>
        </Card>

        {v.payments.length > 0 && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Paiements Mobile Money</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {v.payments.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-4 py-2">
                    <span className="min-w-0 text-xs text-muted-foreground">
                      {dateHeure(p.created_at)} · {p.operator}
                      {p.failure_reason ? ` · ${p.failure_reason}` : ""}
                    </span>
                    <Pastille ton={TON_PAIEMENT[p.status]}>{STATUTS_PAIEMENT[p.status]}</Pastille>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>

      {geste === "payer" && (
        <BoiteAdaptative titre={`Régler ${v.number}`} description="Le client, ou vous-même, confirme sur son téléphone." onFermer={() => setGeste(null)}>
          <PanneauPaiement venteId={v.id} total={v.total} devise={v.currency} enAttente={enAttente} />
        </BoiteAdaptative>
      )}
      <ConfirmDialog
        open={geste === "annuler"}
        onOpenChange={(o) => !o && setGeste(null)}
        title="Annuler cette vente"
        entityName={v.number}
        description="Les appareils reviennent dans le stock du vendeur. Aucune commission n'avait été comptée."
        confirmLabel="Annuler la vente"
        destructive
        reason="required"
        reasonPlaceholder="Ex. : le client n'a finalement pas pris l'appareil"
        onConfirm={(motif) =>
          new Promise<boolean>((resolve) =>
            ecrire.mutate(
              { methode: "POST", chemin: `/partners/espace/materiel/ventes/${v.id}/annuler/`, corps: { reason: motif } },
              {
                onSuccess: () => {
                  toast.success("Vente annulée : les appareils sont revenus.");
                  setGeste(null);
                  resolve(true);
                },
                onError: (e) => {
                  toast.error(messageDe(e));
                  resolve(false);
                },
              },
            ),
          )
        }
      />
    </div>
  );
}
