"use client";

/**
 * Les pièces communes aux fiches d'un partenaire et d'un agent : le fil
 * d'Ariane et l'en-tête, les onglets (dans l'adresse, `?onglet=`), et la liste
 * des boutiques d'un titulaire.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { Personne } from "@/components/parrainage/commun/personne";
import { Usage } from "@/components/parrainage/commun/usage";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Card } from "@/components/ui/card";
import { jourCourt } from "@/lib/parrainage/dates";
import { SOURCES, STATUTS_ABONNEMENT, TON_ABONNEMENT } from "@/lib/parrainage/libelles";
import type { Page, Rattachement } from "@/lib/parrainage/types";
import { messageDe, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";

export { useOnglet } from "@/components/parrainage/commun/use-onglet";

export function EnTeteFiche({
  section,
  sectionHref,
  nom,
  detail,
  pastilles,
  code,
  codeEmploye,
  actions,
}: {
  section: string;
  sectionHref: string;
  nom: string;
  detail: ReactNode;
  pastilles?: ReactNode;
  code: string | null | undefined;
  codeEmploye?: boolean;
  actions?: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/admin/parrainage">Parrainage</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href={sectionHref}>{section}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="max-w-48 truncate">{nom}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <Card className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Personne nom={nom} taille="lg" detail={detail} />
            {pastilles}
          </div>
        </div>
        <div className="flex flex-col gap-1 lg:items-end">
          <span className="text-xs text-muted-foreground">Code de parrainage</span>
          <div className="flex items-center gap-2">
            <CodeParrainage code={code} taille="md" copiable />
            {code && <span className="text-xs text-muted-foreground">{codeEmploye ? "employé, figé" : "pas encore employé"}</span>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-2 lg:border-l lg:pl-4">{actions}</div>}
      </Card>
    </div>
  );
}

const STATUTS = [
  { valeur: "tous", libelle: "Toutes" },
  { valeur: "trial", libelle: "Essai" },
  { valeur: "active", libelle: "Abonnées" },
  { valeur: "past_due", libelle: "En retard" },
  { valeur: "expired", libelle: "Expirées" },
];

/** Les boutiques rattachées EN CE MOMENT à un partenaire (agents compris) ou à un agent. */
export function BoutiquesDe({ partner, agent }: { partner?: string; agent?: string }) {
  const liste = useListe({ filtres: { statut: "tous" } });
  const lecture = useLecture<Page<Rattachement>>(
    "/partners/admin/rattachements/",
    { ...liste.params, partner, agent, open: "true" },
    true,
    { garderPrecedent: true },
  );

  const colonnes: Colonne<Rattachement>[] = [
    {
      cle: "nom",
      entete: "Établissement",
      tri: "nom",
      rendu: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{r.organization.name}</p>
          <p className="truncate text-xs text-muted-foreground">{[r.organization.city, r.organization.phone].filter(Boolean).join(" · ") || "-"}</p>
        </div>
      ),
    },
    ...(partner
      ? [{ cle: "agent", entete: "Inscrite par", rendu: (r: Rattachement) => (r.agent ? <Personne taille="sm" nom={r.agent.name} /> : <span className="text-sm">Le partenaire</span>) }]
      : []),
    { cle: "depuis", entete: "Depuis", tri: "depuis", rendu: (r) => <span className="text-sm">{jourCourt(r.valid_from)}</span> },
    {
      cle: "abonnement",
      entete: "Abonnement",
      rendu: (r) =>
        r.subscription ? (
          <Pastille ton={TON_ABONNEMENT[r.subscription.status] ?? "neutre"} point>
            {STATUTS_ABONNEMENT[r.subscription.status] ?? r.subscription.status}
          </Pastille>
        ) : (
          <Pastille>Sans abonnement</Pastille>
        ),
    },
    { cle: "usage", entete: "Usage (30 j)", tri: "jours_actifs", rendu: (r) => <Usage jours={r.usage.active_days_30} derniereVente={r.usage.last_sale} /> },
    { cle: "source", entete: "Origine", rendu: (r) => <span className="text-xs text-muted-foreground">{SOURCES[r.source] ?? r.source}</span> },
  ];

  return (
    <div className="space-y-3">
      <BarreOutils
        recherche={liste.recherche}
        onRecherche={liste.chercher}
        placeholder="Établissement ou code"
        total={lecture.data?.count}
        unite={["boutique", "boutiques"]}
        filtres={<PucesFiltres libelle="Abonnement" valeur={liste.filtres.statut} onChange={(v) => liste.filtrer("statut", v)} options={STATUTS} />}
      />
      {lecture.isError ? (
        <EtatVide titre="Les boutiques n'ont pas pu être lues" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Boutiques rattachées"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(r) => r.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={<EtatVide titre="Aucune boutique rattachée" description="Les boutiques inscrites avec ce code apparaissent ici." filtre={liste.filtre} onEffacer={liste.effacer} />}
          carte={(r) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.organization.name}</p>
                  <p className="text-xs text-muted-foreground">depuis le {jourCourt(r.valid_from)}</p>
                </div>
                {r.subscription ? (
                  <Pastille ton={TON_ABONNEMENT[r.subscription.status] ?? "neutre"} point>
                    {STATUTS_ABONNEMENT[r.subscription.status] ?? r.subscription.status}
                  </Pastille>
                ) : (
                  <Pastille>Sans abonnement</Pastille>
                )}
              </div>
              <Usage jours={r.usage.active_days_30} derniereVente={r.usage.last_sale} />
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}
    </div>
  );
}
