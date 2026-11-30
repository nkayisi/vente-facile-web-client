"use client";

/**
 * Les agents de terrain. Les agents DIRECTS sont ceux de Vente Facile : ils
 * touchent un pourcentage du paiement, dans les dates de leur contrat. Les
 * agents d'un partenaire se lisent ici, mais se règlent chez leur partenaire.
 */
import { Eye, Plus, UserCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { FormulaireCompte } from "@/components/parrainage/admin/formulaire-compte";
import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { Pastille } from "@/components/parrainage/commun/pastille";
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
import type { Agent, Page } from "@/lib/parrainage/types";
import { RefusParrainage, messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";

const GENRES = [
  { valeur: "direct", libelle: "Agents de Vente Facile" },
  { valeur: "partenaire", libelle: "Agents des partenaires" },
  { valeur: "tous", libelle: "Tous" },
];

const ETATS = [
  { valeur: "tous", libelle: "Tous les états" },
  { valeur: "actif", libelle: "Actifs" },
  { valeur: "inactif", libelle: "Désactivés" },
];

const lien = (a: Agent) => `/admin/parrainage/agents/${a.id}`;

/** Désactivé (définitif) n'est pas « suspendu avec son partenaire » (réversible). */
function EtatAgent({ agent }: { agent: Agent }) {
  if (agent.deactivated_at) return <Pastille ton="neutre">Désactivé</Pastille>;
  if (agent.suspended_with_partner) return <Pastille ton="attention" point>Partenaire fermé</Pastille>;
  return <Pastille ton="succes" point>Actif</Pastille>;
}

function Rattache({ agent }: { agent: Agent }) {
  if (agent.is_direct || !agent.partner_id) return <span className="text-muted-foreground">Vente Facile</span>;
  return (
    <Link href={`/admin/parrainage/partenaires/${agent.partner_id}`} className="hover:underline">
      {agent.partner_name}
    </Link>
  );
}

export default function Agents() {
  const { hasPlatformPermission } = useAdminPermissions();
  const gerer = hasPlatformPermission("partners.manage");
  const liste = useListe({ filtres: { type: "direct", etat: "tous" } });
  const lecture = useLecture<Page<Agent>>("/partners/admin/agents/", liste.params, true, { garderPrecedent: true });
  const creer = useEcriture<Agent & { temporary_password: string }>();
  const [ouvert, setOuvert] = useState(false);
  const [mot, setMot] = useState<{ mot: string; pour: string } | null>(null);

  const colonnes: Colonne<Agent>[] = [
    {
      cle: "nom",
      entete: "Agent",
      tri: "nom",
      rendu: (a) => <Personne nom={a.name} detail={[a.email, a.zone].filter(Boolean).join(" · ")} />,
    },
    { cle: "code", entete: "Code", rendu: (a) => <CodeParrainage code={a.code?.code} copiable /> },
    {
      cle: "taux",
      entete: "Taux",
      className: "tabular-nums",
      rendu: (a) => (
        <span>
          {resumeDesTaux(a.rate, a.equipment_rate)}
          <span className="block text-xs text-muted-foreground">{a.is_direct ? "du paiement" : "de la commission"}</span>
        </span>
      ),
    },
    { cle: "partenaire", entete: "Rattaché à", tri: "partenaire", rendu: (a) => <Rattache agent={a} /> },
    { cle: "boutiques", entete: "Boutiques", tri: "boutiques", className: "text-right tabular-nums", rendu: (a) => a.shops_count },
    { cle: "etat", entete: "État", rendu: (a) => <EtatAgent agent={a} /> },
    {
      cle: "actions",
      entete: <span className="sr-only">Actions</span>,
      className: "w-10 text-right",
      rendu: (a) => <MenuLigne libelle={`Actions pour ${a.name}`} actions={[{ libelle: "Ouvrir la fiche", icone: Eye, href: lien(a) }]} />,
    },
  ];

  return (
    <div className="space-y-4">
      <BarreOutils
        recherche={liste.recherche}
        onRecherche={liste.chercher}
        placeholder="Nom, e-mail, zone ou code"
        total={lecture.data?.count}
        unite={["agent", "agents"]}
        actions={
          gerer && (
            <Button onClick={() => setOuvert(true)}>
              <Plus className="h-4 w-4" aria-hidden /> Nouvel agent direct
            </Button>
          )
        }
        filtres={
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <PucesFiltres
              libelle="Type d'agent"
              valeur={liste.filtres.type}
              onChange={(v) => liste.filtrer("type", v)}
              options={GENRES}
            />
            <PucesFiltres
              libelle="État de l'agent"
              valeur={liste.filtres.etat}
              onChange={(v) => liste.filtrer("etat", v)}
              options={ETATS}
            />
          </div>
        }
      />

      {lecture.isError ? (
        <EtatVide titre="La liste n'a pas pu être lue" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Agents"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(a) => a.id}
          hrefDe={lien}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={UserCheck}
              titre="Aucun agent pour l'instant"
              description="Un agent direct inscrit des boutiques pour Vente Facile ; un partenaire gère les siens depuis son espace."
              filtre={liste.filtres.type !== "direct" || liste.filtres.etat !== "tous" || Boolean(liste.recherche.trim())}
              onEffacer={liste.effacer}
            />
          }
          carte={(a) => (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <Personne nom={a.name} detail={a.zone || a.email} />
                <EtatAgent agent={a} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <CodeParrainage code={a.code?.code} />
                <span className="text-muted-foreground">
                  {resumeDesTaux(a.rate, a.equipment_rate)} · {compte(a.shops_count, "boutique", "boutiques")}
                </span>
              </div>
              <div className="text-xs text-muted-foreground">
                Rattaché à <Rattache agent={a} />
              </div>
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}

      <FormulaireCompte
        ouvert={ouvert}
        titre="Nouvel agent direct"
        genre="agent"
        enCours={creer.isPending}
        erreurs={creer.error instanceof RefusParrainage ? creer.error.champs : undefined}
        onFermer={() => {
          setOuvert(false);
          creer.reset();
        }}
        onValider={(d) =>
          creer.mutate(
            { methode: "POST", chemin: "/partners/admin/agents/", corps: corpsDuCompte(d, "agent") },
            {
              onSuccess: (r) => {
                setOuvert(false);
                setMot({ mot: r.temporary_password, pour: r.name });
                toast.success("Agent créé.");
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
