"use client";

/**
 * Le suivi du module : ce qu'il n'a pas pu faire seul (anomalies), et qui a
 * fait quoi (son journal, distinct du journal d'audit de la plateforme : les
 * acteurs y sont aussi des partenaires et des agents).
 */
import { AlertTriangle, CheckCircle2, History, ShieldCheck } from "lucide-react";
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
import { dateHeure } from "@/lib/admin/format";
import { ANOMALIES } from "@/lib/parrainage/libelles";
import type { Anomalie, Page } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";

export default function Suivi() {
  return (
    <div className="space-y-6">
      <Anomalies />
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
  ].filter(Boolean);
  return morceaux.length ? <p className="break-all text-xs text-muted-foreground">{morceaux.join(" · ")}</p> : null;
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
