"use client";

/**
 * Les demandes de versement que l'administration règle : celles faites à Vente
 * Facile (partenaires, agents directs) et celles des agents d'un partenaire FERMÉ.
 *
 * ⚠ L'ADMINISTRATION NE RÈGLE PAS À LA PLACE D'UN PARTENAIRE ACTIF : « Toutes »
 * montre aussi ses demandes, en lecture, et la ligne dit qui doit répondre.
 * ⚠ Régler, c'est enregistrer un versement : la boîte propose le demandé, ou le
 * reste dû du jour s'il a fondu.
 */
import { Inbox } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { Personne } from "@/components/parrainage/commun/personne";
import { DialogueVersement } from "@/components/parrainage/dialogue-versement";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import { Button } from "@/components/ui/button";
import { montant } from "@/lib/admin/format";
import { jourCourt } from "@/lib/parrainage/dates";
import { duInsuffisant, reglableParLAdmin, STATUTS_DEMANDE } from "@/lib/parrainage/demandes";
import type { DemandeDeVersement, Page } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";

const STATUTS = [
  { valeur: "pending", libelle: "En attente" },
  { valeur: "settled", libelle: "Réglées" },
  { valeur: "refused", libelle: "Refusées" },
  { valeur: "tous", libelle: "Toutes" },
];

const PORTEES = [
  { valeur: "file", libelle: "À régler par Vente Facile" },
  { valeur: "toutes", libelle: "Toutes, partenaires compris" },
];

function QuiDoit({ d }: { d: DemandeDeVersement }) {
  if (!d.debtor) return <span className="text-sm">Vente Facile</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-sm">
      {d.debtor.name}
      {d.debtor.is_open ? <Pastille>À lui de répondre</Pastille> : <Pastille ton="attention">Fermé : réglé par Vente Facile</Pastille>}
    </span>
  );
}

function Montants({ d }: { d: DemandeDeVersement }) {
  return (
    <div className="text-right">
      <span className="font-semibold tabular-nums">{montant(d.amount, d.currency)}</span>
      {d.status === "pending" && d.due_now !== null && duInsuffisant(d) && (
        <span className="block text-xs text-warning">Reste dû : {montant(d.due_now, d.currency)}</span>
      )}
    </div>
  );
}

export function OngletDemandes({ filtres }: { filtres: { partner?: string; agent?: string } }) {
  const { hasPlatformPermission } = useAdminPermissions();
  const peutRegler = hasPlatformPermission("partner_payouts.create");
  const liste = useListe({ filtres: { statut: "pending", portee: "file" } });
  const { statut, portee } = liste.filtres;
  const params = {
    ...filtres,
    page: liste.params.page,
    tri: liste.params.tri,
    statut: statut === "tous" ? undefined : statut,
    tout: portee === "toutes" ? "1" : undefined,
  };
  const lecture = useLecture<Page<DemandeDeVersement>>("/partners/admin/demandes-versement/", params, true, { garderPrecedent: true });
  const ecrire = useEcriture();
  const [aRegler, setARegler] = useState<DemandeDeVersement | null>(null);
  const [aRefuser, setARefuser] = useState<DemandeDeVersement | null>(null);
  const actionnable = (d: DemandeDeVersement) => peutRegler && reglableParLAdmin(d);

  const actions = (d: DemandeDeVersement, pleineLargeur = false) =>
    actionnable(d) && (
      <div className={pleineLargeur ? "grid grid-cols-2 gap-2" : "flex justify-end gap-2"}>
        <Button size="sm" variant="outline" onClick={() => setARefuser(d)}>
          Refuser
        </Button>
        <Button size="sm" onClick={() => setARegler(d)}>
          Régler
        </Button>
      </div>
    );

  const colonnes: Colonne<DemandeDeVersement>[] = [
    {
      cle: "cree",
      entete: "Demandée le",
      tri: "cree",
      rendu: (d) => <span className="text-sm">{jourCourt(d.created_at)}</span>,
    },
    {
      cle: "creancier",
      entete: "Demandeur",
      rendu: (d) => <Personne taille="sm" nom={d.creditor.name} detail={d.creditor.type === "partner" ? "Partenaire" : "Agent"} />,
    },
    { cle: "debiteur", entete: "Qui doit", rendu: (d) => <QuiDoit d={d} /> },
    {
      cle: "statut",
      entete: "État",
      rendu: (d) => (
        <div className="space-y-1">
          <Pastille ton={STATUTS_DEMANDE[d.status].ton} point>
            {STATUTS_DEMANDE[d.status].libelle}
          </Pastille>
          {d.decision_reason && <p className="max-w-56 truncate text-xs text-muted-foreground" title={d.decision_reason}>{d.decision_reason}</p>}
        </div>
      ),
    },
    { cle: "montant", entete: "Demandé", tri: "montant", className: "text-right", rendu: (d) => <Montants d={d} /> },
    { cle: "actions", entete: <span className="sr-only">Actions</span>, className: "w-44 text-right", rendu: (d) => actions(d) },
  ];

  return (
    <div className="space-y-3">
      <BarreOutils
        total={lecture.data?.count}
        unite={["demande", "demandes"]}
        actions={<PucesFiltres libelle="Portée" valeur={portee} onChange={(v) => liste.filtrer("portee", v)} options={PORTEES} />}
        filtres={<PucesFiltres libelle="État de la demande" valeur={statut} onChange={(v) => liste.filtrer("statut", v)} options={STATUTS} />}
      />
      {lecture.isError ? (
        <EtatVide titre="Les demandes n'ont pas pu être lues" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Demandes de versement"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(d) => d.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={Inbox}
              titre={statut === "pending" ? "Aucune demande en attente" : "Aucune demande"}
              description="Un partenaire ou un agent demande un versement depuis son espace : sa demande arrive ici."
              filtre={statut !== "pending" || portee !== "file"}
              onEffacer={liste.effacer}
            />
          }
          carte={(d) => (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <Personne taille="sm" nom={d.creditor.name} detail={`le ${jourCourt(d.created_at)} · ${d.debtor ? d.debtor.name : "Vente Facile"}`} />
                <Montants d={d} />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Pastille ton={STATUTS_DEMANDE[d.status].ton} point>
                  {STATUTS_DEMANDE[d.status].libelle}
                </Pastille>
                {d.debtor?.is_open && <Pastille>À {d.debtor.name} de répondre</Pastille>}
              </div>
              {d.note && <p className="text-sm text-muted-foreground">« {d.note} »</p>}
              {actions(d, true)}
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}

      {aRegler && (
        <DialogueVersement
          demande={{
            beneficiaire: aRegler.creditor.name,
            devise: aRegler.currency,
            reste: aRegler.due_now ?? aRegler.amount,
            pourLeCompte: aRegler.debtor && !aRegler.debtor.is_open ? aRegler.debtor.name : undefined,
            demande: { montant: aRegler.amount, note: aRegler.note },
          }}
          enCours={ecrire.isPending}
          onFermer={() => setARegler(null)}
          onValider={({ amount, paid_on, method, reference, note }) =>
            ecrire.mutate(
              {
                methode: "POST",
                chemin: `/partners/admin/demandes-versement/${aRegler.id}/regler/`,
                corps: { amount, paid_on, method, reference, note },
              },
              {
                onSuccess: () => {
                  toast.success(`Demande de ${aRegler.creditor.name} réglée.`);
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
        description="Le demandeur est prévenu et lit votre motif. Ce qui lui est dû reste dû : il pourra redemander."
        confirmLabel="Refuser la demande"
        destructive
        reason="required"
        reasonPlaceholder="Ce que le demandeur lira"
        onConfirm={(motif) =>
          new Promise<boolean>((resolve) =>
            ecrire.mutate(
              { methode: "POST", chemin: `/partners/admin/demandes-versement/${aRefuser?.id}/refuser/`, corps: { reason: motif } },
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
    </div>
  );
}

