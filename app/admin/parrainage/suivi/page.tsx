"use client";

/**
 * Le suivi du module : ce qu'il n'a pas pu faire seul (anomalies), les ventes
 * de matériel qui attendent leur règlement depuis trop longtemps, et qui a fait
 * quoi (son journal, distinct du journal d'audit de la plateforme : les acteurs
 * y sont aussi des partenaires et des agents).
 */
import { AlertTriangle, CheckCircle2, Clock, History, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { ListeJournal } from "@/components/parrainage/admin/journal";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { dateHeure, montant } from "@/lib/admin/format";
import { ANOMALIES } from "@/lib/parrainage/libelles";
import { nomDeLAcheteur } from "@/lib/parrainage/materiel";
import type { Anomalie, Page, VenteMateriel } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";

export default function Suivi() {
  return (
    <div className="space-y-6">
      <Anomalies />
      <VentesNonReglees />
      <Journal />
    </div>
  );
}

const PORTEE_ANOMALIES = [
  { valeur: "ouvertes", libelle: "À traiter" },
  { valeur: "toutes", libelle: "Toutes, résolues comprises" },
];

/** Ce qu'une anomalie désigne, en mots : l'établissement, le code, le paiement. */
function DetailAnomalie({ a }: { a: Anomalie }) {
  const morceaux = [
    a.payload.organization && `Établissement ${a.payload.organization}`,
    a.payload.code && `code ${a.payload.code}`,
    a.payload.payment_id && `paiement ${a.payload.payment_id}`,
    a.payload.payment && `paiement ${a.payload.payment}`,
  ].filter(Boolean);
  if (!morceaux.length && !a.payload.sale_id) return null;
  return (
    <p className="break-all text-xs text-muted-foreground">
      {morceaux.join(" · ")}
      {a.payload.sale_id && (
        <>
          {morceaux.length ? " · " : ""}
          <Link href={`/admin/parrainage/materiel/ventes/${a.payload.sale_id}`} className="text-primary hover:underline">
            Voir la vente
          </Link>
        </>
      )}
    </p>
  );
}

/** Une vente déclarée et non réglée depuis une semaine : relancer le vendeur, ou l'annuler. */
const JOURS_SANS_REGLEMENT = 7;

function VentesNonReglees() {
  const [page, setPage] = useState(1);
  const ventes = useLecture<Page<VenteMateriel>>("/partners/admin/materiel/ventes/", { non_reglees_depuis: JOURS_SANS_REGLEMENT, tri: "vendue", page });
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Clock className="h-4 w-4 text-primary" aria-hidden /> Ventes de matériel non réglées
          {(ventes.data?.count ?? 0) > 0 && <Pastille ton="attention">{ventes.data?.count}</Pastille>}
        </CardTitle>
        <CardDescription>
          Déclarées depuis plus de {JOURS_SANS_REGLEMENT} jours sans paiement : les appareils ont quitté le stock du vendeur. Relancez-le, ou
          annulez la vente pour les lui rendre.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4">
        {ventes.isLoading && <Skeleton className="h-16 w-full" />}
        {ventes.isError && <p className="text-sm text-destructive">{messageDe(ventes.error)}</p>}
        {ventes.data && !ventes.data.results.length && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden /> Aucune vente en retard de règlement.
          </p>
        )}
        <ul className="divide-y">
          {(ventes.data?.results ?? []).map((v) => (
            <li key={v.id}>
              <Link href={`/admin/parrainage/materiel/ventes/${v.id}`} className="flex flex-col gap-1 py-2.5 text-sm hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between">
                <span className="min-w-0">
                  <span className="font-medium tabular-nums">{v.number}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {v.seller.name} · {nomDeLAcheteur(v.buyer)} · déclarée le {dateHeure(v.sold_at)}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{montant(v.total, v.currency)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {(ventes.data?.count ?? 0) > 20 && <AdminPagination page={page} total={ventes.data?.count ?? 0} onPage={setPage} />}
      </CardContent>
    </Card>
  );
}

function Anomalies() {
  const { hasPlatformPermission } = useAdminPermissions();
  const [portee, setPortee] = useState("ouvertes");
  const [page, setPage] = useState(1);
  const anomalies = useLecture<Page<Anomalie>>(
    "/partners/admin/anomalies/",
    { all: portee === "toutes" ? "true" : undefined, page },
    true,
    { garderPrecedent: true },
  );
  const [aResoudre, setAResoudre] = useState<Anomalie | null>(null);
  const ouvertes = portee === "ouvertes" ? anomalies.data?.count : undefined;

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="flex flex-col gap-3 border-b py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-4 w-4 text-warning" aria-hidden /> Anomalies
            {ouvertes ? <Pastille ton="danger">{ouvertes}</Pastille> : null}
          </CardTitle>
          <CardDescription>Ce que le module n&apos;a pas pu faire seul : un rattachement ou une évaluation à reprendre à la main.</CardDescription>
        </div>
        <PucesFiltres
          libelle="Anomalies"
          valeur={portee}
          onChange={(v) => {
            setPortee(v);
            setPage(1);
          }}
          options={PORTEE_ANOMALIES}
        />
      </CardHeader>
      <CardContent className="p-0">
        {anomalies.isLoading ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : anomalies.isError ? (
          <EtatVide titre="Les anomalies n'ont pas pu être lues" description={messageDe(anomalies.error)} />
        ) : !anomalies.data?.results.length ? (
          <EtatVide icone={ShieldCheck} titre="Aucune anomalie" description="Tout s'est fait seul : rien n'attend un geste." />
        ) : (
          <ul className="divide-y">
            {anomalies.data.results.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
                <span
                  className={
                    a.resolved_at
                      ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success/10 text-success"
                      : "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive"
                  }
                >
                  {a.resolved_at ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <AlertTriangle className="h-4 w-4" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-medium">{ANOMALIES[a.kind] ?? a.kind}</p>
                  <DetailAnomalie a={a} />
                  <p className="text-xs text-muted-foreground">
                    Relevée le {dateHeure(a.created_at)}
                    {a.resolved_at && ` · résolue le ${dateHeure(a.resolved_at)}`}
                  </p>
                  {a.resolved_at && a.note && <p className="text-sm">{a.note}</p>}
                </div>
                {!a.resolved_at && hasPlatformPermission("partners.manage") && (
                  <Button variant="outline" size="sm" className="self-start sm:self-center" onClick={() => setAResoudre(a)}>
                    Résoudre
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {(anomalies.data?.count ?? 0) > 20 && <AdminPagination page={page} total={anomalies.data?.count ?? 0} onPage={setPage} />}
      </CardContent>
      {aResoudre && <DialogueResolution anomalie={aResoudre} onFermer={() => setAResoudre(null)} />}
    </Card>
  );
}

function Journal() {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="h-4 w-4 text-primary" aria-hidden /> Journal du parrainage
        </CardTitle>
        <CardDescription>Chaque geste du module, par l&apos;administration, un partenaire ou un agent, avec son motif.</CardDescription>
      </CardHeader>
      <CardContent className="p-4">
        <ListeJournal />
      </CardContent>
    </Card>
  );
}

function DialogueResolution({ anomalie, onFermer }: { anomalie: Anomalie; onFermer: () => void }) {
  const [note, setNote] = useState("");
  const ecrire = useEcriture();
  return (
    <Dialog open onOpenChange={(o) => !o && !ecrire.isPending && onFermer()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Résoudre l&apos;anomalie</DialogTitle>
          <DialogDescription>{ANOMALIES[anomalie.kind] ?? anomalie.kind}. Dites ce qui a été fait : la note est gardée.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="an-note">Ce qui a été fait</Label>
          <Textarea
            id="an-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex. : établissement rattaché à la main depuis le 12 novembre"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFermer} disabled={ecrire.isPending}>
            Annuler
          </Button>
          <Button
            disabled={note.trim().length < 5 || ecrire.isPending}
            onClick={() =>
              ecrire.mutate(
                { methode: "POST", chemin: `/partners/admin/anomalies/${anomalie.id}/resoudre/`, corps: { note: note.trim() } },
                {
                  onSuccess: () => {
                    toast.success("Anomalie résolue.");
                    onFermer();
                  },
                  onError: (e) => toast.error(messageDe(e)),
                },
              )
            }
          >
            {ecrire.isPending && <Spinner />} Résoudre
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
