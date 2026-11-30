"use client";

/**
 * Les objectifs d'un partenaire ou d'un agent, dans sa fiche : celui du mois en
 * cours (avec ce qui en est fait), puis l'historique.
 *
 * ⚠ L'administration ne fixe pas l'objectif de l'agent d'un PARTENAIRE : c'est
 * le partenaire qui pilote son équipe. Le serveur le refuse ; l'écran le dit au
 * lieu de proposer un bouton qui échouerait.
 */
import { Target } from "lucide-react";
import { useState } from "react";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { DialogueObjectif } from "@/components/parrainage/pilotage/dialogue-objectif";
import { ProgressionObjectifCarte } from "@/components/parrainage/pilotage/progression-objectif";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import { Button } from "@/components/ui/button";
import { moisCourant, nomDuMois } from "@/lib/parrainage/objectifs";
import type { LigneObjectif, Page } from "@/lib/parrainage/types";
import { messageDe, useLecture } from "@/lib/parrainage/use-parrainage";

function Fraction({ fait, cible }: { fait: number; cible: number }) {
  if (!cible) return <span className="text-sm text-muted-foreground">-</span>;
  return (
    <span className={fait >= cible ? "text-sm font-medium tabular-nums text-success" : "text-sm tabular-nums"}>
      {fait} / {cible}
    </span>
  );
}

const COLONNES: Colonne<LigneObjectif>[] = [
  { cle: "mois", entete: "Mois", rendu: (o) => <span className="font-medium">{nomDuMois(o.month, { majuscule: true })}</span> },
  { cle: "inscrites", entete: "Inscrites", rendu: (o) => <Fraction fait={o.done.shops_registered} cible={o.target.shops_registered} /> },
  { cle: "payantes", entete: "Ont payé", rendu: (o) => <Fraction fait={o.done.shops_paying} cible={o.target.shops_paying} /> },
  {
    cle: "par",
    entete: "Fixé par",
    rendu: (o) => <Pastille>{o.set_by_role === "admin" ? "Vente Facile" : "Le partenaire"}</Pastille>,
  },
];

export function ObjectifsDe({
  type,
  id,
  nom,
  peutFixer,
  pourquoiPas,
}: {
  type: "partner" | "agent";
  id: string;
  nom: string;
  /** La permission ET l'état du sujet (ouvert, actif, direct). */
  peutFixer: boolean;
  /** Pourquoi l'administration ne fixe pas cet objectif, quand c'est le cas. */
  pourquoiPas?: string;
}) {
  const [page, setPage] = useState(1);
  const [ouvert, setOuvert] = useState(false);
  const lecture = useLecture<Page<LigneObjectif>>("/partners/admin/objectifs/", { [type]: id, page }, true, { garderPrecedent: true });
  // ⚠ Le mois en cours se demande AU SERVEUR (`?month=`), jamais dans la page
  // affichée : en page 2 de l'historique, ou derrière des mois à venir, il n'y
  // était pas, et la carte annonçait « Aucun objectif ce mois-ci ».
  const duMois = useLecture<Page<LigneObjectif>>("/partners/admin/objectifs/", { [type]: id, month: moisCourant() });
  const courant = duMois.data?.results[0];
  const objectifCourant = courant && (courant.target.shops_registered || courant.target.shops_paying) ? courant : null;

  const action = peutFixer ? (
    <Button size="sm" variant="outline" onClick={() => setOuvert(true)}>
      <Target className="h-4 w-4" aria-hidden /> Fixer l&apos;objectif
    </Button>
  ) : null;

  return (
    <div className="space-y-4">
      <ProgressionObjectifCarte
        objectif={objectifCourant}
        chargement={duMois.isLoading}
        action={action}
        vide={
          <p className="text-sm text-muted-foreground">
            {pourquoiPas ?? "Aucun objectif ce mois-ci."}
          </p>
        }
      />
      {lecture.isError ? (
        <EtatVide titre="Les objectifs n'ont pas pu être lus" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle={`Objectifs de ${nom}`}
          colonnes={COLONNES}
          lignes={lecture.data?.results}
          cleDe={(o) => o.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          vide={<EtatVide icone={Target} titre="Aucun objectif" description="Un objectif dit combien de boutiques inscrire et faire payer dans un mois." />}
          carte={(o) => (
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">{nomDuMois(o.month, { majuscule: true })}</span>
              <span className="flex gap-3 text-xs text-muted-foreground">
                <span>Inscrites <Fraction fait={o.done.shops_registered} cible={o.target.shops_registered} /></span>
                <span>Ont payé <Fraction fait={o.done.shops_paying} cible={o.target.shops_paying} /></span>
              </span>
            </div>
          )}
        />
      )}
      <AdminPagination page={page} total={lecture.data?.count ?? 0} onPage={setPage} />
      {ouvert && (
        <DialogueObjectif
          chemin="/partners/admin/objectifs/"
          sujet={{ type, id, nom }}
          actuel={objectifCourant?.target ?? null}
          onFermer={() => setOuvert(false)}
        />
      )}
    </div>
  );
}
