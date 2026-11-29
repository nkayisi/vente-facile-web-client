"use client";

/**
 * Les demandes de versement de l'espace : demander ce qu'on me doit, suivre mes
 * demandes, et pour un partenaire, répondre à celles de ses agents.
 *
 * ⚠ UNE DEMANDE NE CHANGE AUCUN SOLDE : seul le versement qui la règle en change
 * un. On demande au plus ce qui est dû, dans UNE devise, et une seule demande
 * attend par devise.
 * ⚠ Tout reste ouvert après la fin du contrat : ce qui est dû reste dû.
 */
import { CircleSlash, Inbox, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { Personne } from "@/components/parrainage/commun/personne";
import { DialogueVersement } from "@/components/parrainage/dialogue-versement";
import { useMoi } from "@/components/parrainage/espace/moi";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { montant } from "@/lib/admin/format";
import { jourCourt } from "@/lib/parrainage/dates";
import { duInsuffisant, STATUTS_DEMANDE } from "@/lib/parrainage/demandes";
import { estPositif } from "@/lib/parrainage/montants";
import type { DemandeDeVersement, Page, SoldeParDevise } from "@/lib/parrainage/types";
import { messageDe, RefusParrainage, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";
import { cn } from "@/lib/utils";

const CHEMIN = "/partners/espace/demandes-versement/";

/** Demander un versement : la devise, le montant (tout le dû par défaut), un mot. */
export function DialogueDemande({ dus, onFermer }: { dus: SoldeParDevise[]; onFermer: () => void }) {
  const moi = useMoi();
  const [devise, setDevise] = useState(dus[0]?.currency ?? "");
  const du = dus.find((d) => d.currency === devise)?.due ?? "0";
  const [somme, setSomme] = useState(du);
  const [note, setNote] = useState("");
  const [erreur, setErreur] = useState("");
  const ecrire = useEcriture<DemandeDeVersement>();
  const qui = moi.role === "agent" && moi.partner ? moi.partner.name : "Vente Facile";

  const choisirDevise = (v: string) => {
    setDevise(v);
    setSomme(dus.find((d) => d.currency === v)?.due ?? "");
    setErreur("");
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !ecrire.isPending && onFermer()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Demander un versement</DialogTitle>
          <DialogDescription>
            Votre demande part chez {qui}, qui vous verse et vous en avertit. Elle ne change rien à ce qui vous est dû.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            setErreur("");
            ecrire.mutate(
              { methode: "POST", chemin: CHEMIN, corps: { currency: devise, amount: somme.trim(), note: note.trim() } },
              {
                onSuccess: (d) => {
                  toast.success(`Demande de ${montant(d.amount, d.currency)} envoyée à ${qui}.`);
                  onFermer();
                },
                onError: (err) => setErreur(err instanceof RefusParrainage ? err.message : messageDe(err)),
              },
            );
          }}
        >
          {dus.length > 1 && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Devise</Label>
              <Select value={devise} onValueChange={choisirDevise}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {dus.map((d) => (
                    <SelectItem key={d.currency} value={d.currency}>
                      {d.currency} · {montant(d.due, d.currency)} dus
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor="dd-montant">Montant ({devise})</Label>
              {somme.trim() !== du && (
                <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setSomme(du)}>
                  Tout ce qui m&apos;est dû
                </button>
              )}
            </div>
            <Input id="dd-montant" inputMode="decimal" required value={somme} onChange={(e) => setSomme(e.target.value)} />
            <p className="text-xs text-muted-foreground">On vous doit {montant(du, devise)} : une demande ne peut pas dépasser ce montant.</p>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="dd-note">Un mot (facultatif)</Label>
            <Textarea id="dd-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Mon numéro Mobile Money, une date qui m'arrange…" />
          </div>
          {erreur && (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-2">
              {erreur}
            </p>
          )}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onFermer} disabled={ecrire.isPending}>
              Annuler
            </Button>
            <Button type="submit" disabled={ecrire.isPending || !somme.trim()}>
              {ecrire.isPending ? <Spinner /> : <Send className="h-4 w-4" aria-hidden />}
              Envoyer la demande
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LigneDemande({ d, avecDemandeur, actions }: { d: DemandeDeVersement; avecDemandeur: boolean; actions?: React.ReactNode }) {
  const statut = STATUTS_DEMANDE[d.status];
  return (
    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        {avecDemandeur ? (
          <Personne taille="sm" nom={d.creditor.name} detail={`le ${jourCourt(d.created_at)}`} />
        ) : (
          <p className="text-sm text-muted-foreground">Demandée le {jourCourt(d.created_at)}</p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <Pastille ton={statut.ton} point>
            {statut.libelle}
          </Pastille>
          {d.decided_at && d.status !== "pending" && <span className="text-xs text-muted-foreground">le {jourCourt(d.decided_at)}</span>}
        </div>
        {d.note && <p className="text-sm text-muted-foreground">« {d.note} »</p>}
        {d.status === "refused" && d.decision_reason && <p className="text-sm text-destructive">Motif : {d.decision_reason}</p>}
      </div>
      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
        <div className="text-right">
          <p className="font-semibold tabular-nums">{montant(d.amount, d.currency)}</p>
          {d.status === "pending" && d.due_now !== null && duInsuffisant(d) && (
            <p className="text-xs text-warning">Reste dû : {montant(d.due_now, d.currency)}</p>
          )}
        </div>
        {actions}
      </div>
    </div>
  );
}

function Squelettes() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-20 w-full rounded-xl" />
      <Skeleton className="h-20 w-full rounded-xl" />
    </div>
  );
}

/** Mes demandes : la demande en attente se lit en tête, avec son « Annuler ». */
function MesDemandes() {
  const [page, setPage] = useState(1);
  const lecture = useLecture<Page<DemandeDeVersement>>(CHEMIN, { page }, true, { garderPrecedent: true });
  const ecrire = useEcriture();
  const [aAnnuler, setAAnnuler] = useState<DemandeDeVersement | null>(null);
  const lignes = lecture.data?.results ?? [];

  return (
    <section className="space-y-2" aria-labelledby="mes-demandes">
      <h2 id="mes-demandes" className="text-sm font-semibold">Mes demandes</h2>
      {lecture.isLoading ? (
        <Squelettes />
      ) : lecture.isError ? (
        <Card><EtatVide titre="Vos demandes n'ont pas pu être lues" description={messageDe(lecture.error)} /></Card>
      ) : !lignes.length ? (
        <Card>
          <EtatVide icone={Inbox} titre="Aucune demande" description="Quand on vous doit quelque chose, demandez-le : vous serez prévenu du versement." />
        </Card>
      ) : (
        <Card className={cn("gap-0 divide-y py-0", lecture.isPlaceholderData && "opacity-60")}>
          {lignes.map((d) => (
            <LigneDemande
              key={d.id}
              d={d}
              avecDemandeur={false}
              actions={
                d.status === "pending" && (
                  <Button size="sm" variant="outline" onClick={() => setAAnnuler(d)}>
                    Annuler
                  </Button>
                )
              }
            />
          ))}
        </Card>
      )}
      {lecture.data && lecture.data.count > 0 && <AdminPagination page={page} total={lecture.data.count} onPage={setPage} />}
      <ConfirmDialog
        open={Boolean(aAnnuler)}
        onOpenChange={(o) => !o && setAAnnuler(null)}
        title="Annuler ma demande"
        entityName={aAnnuler ? montant(aAnnuler.amount, aAnnuler.currency) : undefined}
        description="Ce qui vous est dû reste dû : vous pourrez redemander quand vous voudrez."
        confirmLabel="Annuler la demande"
        reason="none"
        onConfirm={() =>
          new Promise<boolean>((resolve) =>
            ecrire.mutate(
              { methode: "POST", chemin: `${CHEMIN}${aAnnuler?.id}/annuler/`, corps: {} },
              {
                onSuccess: () => {
                  toast.success("Demande annulée.");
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
    </section>
  );
}

/** Ce que mes agents me demandent : je règle par un versement, ou je refuse en disant pourquoi. */
function DemandesDeMesAgents() {
  const [statut, setStatut] = useState<"pending" | "tous">("pending");
  const [page, setPage] = useState(1);
  const lecture = useLecture<Page<DemandeDeVersement>>(
    CHEMIN,
    { sens: "a_regler", statut: statut === "pending" ? "pending" : undefined, page },
    true,
    { garderPrecedent: true },
  );
  const ecrire = useEcriture();
  const [aRegler, setARegler] = useState<DemandeDeVersement | null>(null);
  const [aRefuser, setARefuser] = useState<DemandeDeVersement | null>(null);
  const lignes = lecture.data?.results ?? [];

  return (
    <section className="space-y-2" aria-labelledby="demandes-agents">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="demandes-agents" className="text-sm font-semibold">Demandes de mes agents</h2>
        <div className="flex gap-1" role="group" aria-label="Demandes à montrer">
          {(["pending", "tous"] as const).map((v) => (
            <Button
              key={v}
              size="sm"
              variant={statut === v ? "secondary" : "ghost"}
              aria-pressed={statut === v}
              onClick={() => {
                setStatut(v);
                setPage(1);
              }}
            >
              {v === "pending" ? "En attente" : "Toutes"}
            </Button>
          ))}
        </div>
      </div>
      {lecture.isLoading ? (
        <Squelettes />
      ) : lecture.isError ? (
        <Card><EtatVide titre="Les demandes n'ont pas pu être lues" description={messageDe(lecture.error)} /></Card>
      ) : !lignes.length ? (
        <Card>
          <EtatVide icone={Inbox} titre={statut === "pending" ? "Aucune demande en attente" : "Aucune demande"} description="Un agent demande un versement depuis son espace : sa demande arrive ici." />
        </Card>
      ) : (
        <Card className={cn("gap-0 divide-y py-0", lecture.isPlaceholderData && "opacity-60")}>
          {lignes.map((d) => (
            <LigneDemande
              key={d.id}
              d={d}
              avecDemandeur
              actions={
                d.status === "pending" && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setARefuser(d)}>
                      <CircleSlash className="h-4 w-4" aria-hidden /> Refuser
                    </Button>
                    <Button size="sm" onClick={() => setARegler(d)}>
                      Régler
                    </Button>
                  </div>
                )
              }
            />
          ))}
        </Card>
      )}
      {lecture.data && lecture.data.count > 0 && <AdminPagination page={page} total={lecture.data.count} onPage={setPage} />}

      {aRegler && (
        <DialogueVersement
          demande={{
            beneficiaire: aRegler.creditor.name,
            devise: aRegler.currency,
            reste: aRegler.due_now ?? aRegler.amount,
            demande: { montant: aRegler.amount, note: aRegler.note },
          }}
          enCours={ecrire.isPending}
          onFermer={() => setARegler(null)}
          onValider={({ amount, paid_on, method, reference, note }) =>
            ecrire.mutate(
              { methode: "POST", chemin: `${CHEMIN}${aRegler.id}/regler/`, corps: { amount, paid_on, method, reference, note } },
              {
                onSuccess: () => {
                  toast.success(`Versement enregistré : ${aRegler.creditor.name} en est prévenu.`);
                  setARegler(null);
                },
                onError: (e) => toast.error(messageDe(e)),
              },
            )
          }
        />
      )}
      <ConfirmDialog
        open={Boolean(aRefuser)}
        onOpenChange={(o) => !o && setARefuser(null)}
        title="Refuser cette demande"
        entityName={aRefuser ? `${aRefuser.creditor.name}, ${montant(aRefuser.amount, aRefuser.currency)}` : undefined}
        description="Votre agent est prévenu et lit votre motif. Ce que vous lui devez reste dû."
        confirmLabel="Refuser la demande"
        destructive
        reason="required"
        reasonPlaceholder="Ce que votre agent lira"
        onConfirm={(motif) =>
          new Promise<boolean>((resolve) =>
            ecrire.mutate(
              { methode: "POST", chemin: `${CHEMIN}${aRefuser?.id}/refuser/`, corps: { reason: motif } },
              {
                onSuccess: () => {
                  toast.success("Demande refusée.");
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
    </section>
  );
}

/** L'onglet « Demandes » : demander, suivre, et pour un partenaire, répondre. */
export function OngletDemandesEspace({ mien, chargement }: { mien: SoldeParDevise[]; chargement: boolean }) {
  const moi = useMoi();
  const [ouvert, setOuvert] = useState(false);
  // Une seule demande attend par devise : une devise déjà demandée ne se propose plus.
  const enAttente = useLecture<Page<DemandeDeVersement>>(CHEMIN, { statut: "pending", page_size: 20 });
  const attendues = enAttente.data?.results ?? [];
  const devisesEnAttente = new Set(attendues.map((d) => d.currency));
  const dus = mien.filter((s) => estPositif(s.due) && !devisesEnAttente.has(s.currency));
  const qui = moi.role === "agent" && moi.partner ? moi.partner.name : "Vente Facile";
  const resume = (() => {
    if (chargement || enAttente.isLoading) return "Lecture de ce qui vous est dû…";
    if (dus.length) return `On vous doit ${dus.map((d) => montant(d.due, d.currency)).join(" et ")}.`;
    if (attendues.length)
      return `Votre demande de ${attendues.map((d) => montant(d.amount, d.currency)).join(" et ")} attend la réponse de ${qui}.`;
    return "Rien ne vous est dû pour l'instant.";
  })();

  return (
    <div className="space-y-5">
      {moi.role === "partenaire" && <DemandesDeMesAgents />}
      <Card className="flex-row flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="font-medium">Demander un versement</p>
          <p className="text-sm text-muted-foreground">{resume}</p>
        </div>
        <Button onClick={() => setOuvert(true)} disabled={chargement || enAttente.isLoading || !dus.length}>
          <Send className="h-4 w-4" aria-hidden /> Demander
        </Button>
      </Card>
      <MesDemandes />
      {ouvert && <DialogueDemande dus={dus} onFermer={() => setOuvert(false)} />}
    </div>
  );
}
