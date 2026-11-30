"use client";

/**
 * Les partenaires de terrain : leur code, leur taux, leur contrat, leurs agents,
 * les boutiques qu'ils tiennent en ce moment.
 *
 * Le tri et les filtres partent au SERVEUR (`?tri=`, `?etat=`, `?contrat=`) :
 * ils portent sur toute la liste, pas sur la page affichée.
 */
import { Eye, FileSignature, Handshake, KeyRound, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { FormulaireCompte } from "@/components/parrainage/admin/formulaire-compte";
import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { EtatContrat } from "@/components/parrainage/commun/etat-contrat";
import { Personne } from "@/components/parrainage/commun/personne";
import { MotDePasseProvisoire } from "@/components/parrainage/mot-de-passe-provisoire";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { MenuLigne } from "@/components/parrainage/tableau/menu-ligne";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import { Button } from "@/components/ui/button";
import { compte } from "@/lib/admin/format";
import { resumeDesTaux } from "@/lib/parrainage/commissions";
import { corpsDuCompte } from "@/lib/parrainage/formulaires";
import type { Page, Partenaire } from "@/lib/parrainage/types";
import { RefusParrainage, messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";

const FILTRES = [
  { valeur: "tous", libelle: "Tous" },
  { valeur: "ouvert", libelle: "Ouverts" },
  { valeur: "bientot", libelle: "Fin sous 30 jours" },
  { valeur: "sans_fin", libelle: "Sans date de fin" },
  { valeur: "echu", libelle: "Contrat échu" },
  { valeur: "ferme", libelle: "Fermés" },
];

/** Une puce = un filtre serveur : l'état du compte, ou celui du contrat. */
function paramsDuFiltre(f: string): { etat?: string; contrat?: string } {
  if (f === "ouvert" || f === "ferme") return { etat: f };
  if (f === "bientot" || f === "echu" || f === "sans_fin") return { contrat: f, etat: "ouvert" };
  return {};
}

const lien = (p: Partenaire) => `/admin/parrainage/partenaires/${p.id}`;

export default function Partenaires() {
  const { hasPlatformPermission } = useAdminPermissions();
  const gerer = hasPlatformPermission("partners.manage");
  const liste = useListe({ filtres: { vue: "tous" } });
  const { vue, ...reste } = liste.params as Record<string, string>;
  const lecture = useLecture<Page<Partenaire>>(
    "/partners/admin/partenaires/",
    { ...reste, ...paramsDuFiltre(vue ?? "tous") },
    true,
    { garderPrecedent: true },
  );
  const creer = useEcriture<Partenaire & { temporary_password: string }>();
  const [ouvert, setOuvert] = useState(false);
  const [mot, setMot] = useState<{ mot: string; pour: string } | null>(null);

  const colonnes: Colonne<Partenaire>[] = [
    {
      cle: "nom",
      entete: "Partenaire",
      tri: "nom",
      rendu: (p) => <Personne nom={p.name} detail={[p.email, p.zone].filter(Boolean).join(" · ")} />,
    },
    { cle: "code", entete: "Code", rendu: (p) => <CodeParrainage code={p.code?.code} copiable /> },
    { cle: "taux", entete: "Taux", className: "tabular-nums", rendu: (p) => resumeDesTaux(p.rate, p.equipment_rate) },
    {
      cle: "contrat",
      entete: "Contrat",
      tri: "fin_contrat",
      rendu: (p) => <EtatContrat debut={p.contract_start} fin={p.contract_end} ferme={!p.is_open} echu={p.contract_ended} />,
    },
    { cle: "boutiques", entete: "Boutiques", tri: "boutiques", className: "text-right tabular-nums", rendu: (p) => p.shops_count },
    { cle: "agents", entete: "Agents", tri: "agents", className: "text-right tabular-nums", rendu: (p) => p.agents_count },
    {
      cle: "actions",
      entete: <span className="sr-only">Actions</span>,
      className: "w-10 text-right",
      rendu: (p) => (
        <MenuLigne
          libelle={`Actions pour ${p.name}`}
          actions={[
            { libelle: "Ouvrir la fiche", icone: Eye, href: lien(p) },
            gerer && { libelle: "Conditions", icone: FileSignature, href: `${lien(p)}?onglet=fiche` },
            gerer && !p.code?.used && { libelle: "Changer le code", icone: KeyRound, href: `${lien(p)}?onglet=fiche` },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <BarreOutils
        recherche={liste.recherche}
        onRecherche={liste.chercher}
        placeholder="Nom, e-mail, zone ou code"
        total={lecture.data?.count}
        unite={["partenaire", "partenaires"]}
        actions={
          gerer && (
            <Button onClick={() => setOuvert(true)}>
              <Plus className="h-4 w-4" aria-hidden /> Nouveau partenaire
            </Button>
          )
        }
        filtres={
          <PucesFiltres
            libelle="Filtrer les partenaires"
            valeur={liste.filtres.vue}
            onChange={(v) => liste.filtrer("vue", v)}
            options={FILTRES}
          />
        }
      />

      {lecture.isError ? (
        <EtatVide titre="La liste n'a pas pu être lue" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Partenaires"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(p) => p.id}
          hrefDe={lien}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={Handshake}
              titre="Aucun partenaire pour l'instant"
              description="Un partenaire signe un contrat avec Vente Facile et amène des boutiques avec son code."
              filtre={liste.filtre}
              onEffacer={liste.effacer}
              action={
                gerer && (
                  <Button size="sm" onClick={() => setOuvert(true)}>
                    <Plus className="h-4 w-4" aria-hidden /> Nouveau partenaire
                  </Button>
                )
              }
            />
          }
          carte={(p) => (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <Personne nom={p.name} detail={p.zone || p.email} />
                <EtatContrat debut={p.contract_start} fin={p.contract_end} ferme={!p.is_open} echu={p.contract_ended} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <CodeParrainage code={p.code?.code} />
                <span className="text-muted-foreground">
                  {resumeDesTaux(p.rate, p.equipment_rate)} · {compte(p.shops_count, "boutique", "boutiques")} · {compte(p.agents_count, "agent", "agents")}
                </span>
              </div>
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}

      <FormulaireCompte
        ouvert={ouvert}
        titre="Nouveau partenaire"
        genre="partenaire"
        enCours={creer.isPending}
        erreurs={creer.error instanceof RefusParrainage ? creer.error.champs : undefined}
        onFermer={() => {
          setOuvert(false);
          creer.reset();
        }}
        onValider={(d) =>
          creer.mutate(
            { methode: "POST", chemin: "/partners/admin/partenaires/", corps: corpsDuCompte(d, "partenaire") },
            {
              onSuccess: (r) => {
                setOuvert(false);
                setMot({ mot: r.temporary_password, pour: r.name });
                toast.success("Partenaire créé.");
              },
              onError: (e) => toast.error(messageDe(e)),
            },
          )
        }
      />
      <MotDePasseProvisoire motDePasse={mot?.mot ?? null} pour={mot?.pour ?? ""} onFermer={() => setMot(null)} />
    </div>
  );
}
