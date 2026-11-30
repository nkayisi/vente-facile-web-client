"use client";

/**
 * Les boutiques que j'ai amenées : leur abonnement, leur usage, ce qu'elles
 * m'ont rapporté, et de quoi les joindre.
 *
 * ⚠ Jamais un montant de vente : l'usage dit si la boutique travaille (jours
 * actifs sur 30, dernière vente), sans révéler son chiffre.
 *
 * La recherche et le tri passent par le serveur ; les puces et le filtre par
 * agent se font ici (`lib/parrainage/boutiques.ts`), la liste n'étant pas paginée.
 */
import { BellRing, Check, Phone, Store, UserPlus } from "lucide-react";
import { Suspense, useState } from "react";

import { ChampRecherche } from "@/components/parrainage/commun/champ-recherche";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { useOnglet } from "@/components/parrainage/commun/use-onglet";
import { LigneRelance } from "@/components/parrainage/pilotage/carte-a-relancer";
import { Usage } from "@/components/parrainage/commun/usage";
import { useInscription } from "@/components/parrainage/espace/inscription/contexte";
import { useMoi } from "@/components/parrainage/espace/moi";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CommandItem } from "@/components/ui/command";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { montant } from "@/lib/admin/format";
import { comptesDesPuces, filtrerBoutiques, PUCES_BOUTIQUES, type PuceBoutique } from "@/lib/parrainage/boutiques";
import { jourCourt } from "@/lib/parrainage/dates";
import { STATUTS_ABONNEMENT, TON_ABONNEMENT } from "@/lib/parrainage/libelles";
import type { AgentDuPartenaire, EtablissementAmene, Page, Relance } from "@/lib/parrainage/types";
import { messageDe, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";
import { cn } from "@/lib/utils";

/** Le tri d'une liste en cartes ne passe pas par des en-têtes de colonnes : un choix. */
const TRIS = [
  { valeur: "recentes", libelle: "Les plus récentes", tri: "" },
  { valeur: "nom", libelle: "Par nom", tri: "nom" },
  { valeur: "actives", libelle: "Les plus actives", tri: "-jours_actifs" },
  { valeur: "vente", libelle: "Dernière vente", tri: "-derniere_vente" },
] as const;

function Abonnement({ b }: { b: EtablissementAmene }) {
  if (!b.is_open) return <Pastille>Ne compte plus pour vous</Pastille>;
  if (!b.subscription) return <Pastille>Sans abonnement</Pastille>;
  return (
    <Pastille ton={TON_ABONNEMENT[b.subscription.status] ?? "neutre"} point>
      {STATUTS_ABONNEMENT[b.subscription.status] ?? b.subscription.status}
    </Pastille>
  );
}

function CarteBoutique({ b, partenaire }: { b: EtablissementAmene; partenaire: boolean }) {
  const ville = b.organization.city || "Ville non renseignée";
  return (
    <Card className={cn("gap-3 p-4", !b.is_open && "opacity-70")}>
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Store className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{b.organization.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {ville} · depuis le {jourCourt(b.since)}
          </p>
        </div>
        <Abonnement b={b} />
      </div>
      <Usage jours={b.usage.active_days_30} derniereVente={b.usage.last_sale} />
      <div className="flex flex-wrap items-end justify-between gap-2 border-t pt-3">
        <div className="min-w-0 text-sm">
          {partenaire && <p className="text-xs text-muted-foreground">{b.agent ? `Inscrite par ${b.agent.name}` : "Inscrite par moi"}</p>}
          {b.earned.length ? (
            <p>
              <span className="text-muted-foreground">M&apos;a rapporté </span>
              {b.earned.map((g, i) => (
                <span key={g.currency} className="font-semibold tabular-nums">
                  {i > 0 && <span className="font-normal text-muted-foreground"> · </span>}
                  {montant(g.amount, g.currency)}
                </span>
              ))}
            </p>
          ) : (
            <p className="text-muted-foreground">Pas encore de commission</p>
          )}
        </div>
        {b.organization.phone && (
          <Button asChild variant="outline" size="sm" className="min-h-10">
            <a href={`tel:${b.organization.phone}`}>
              <Phone className="h-4 w-4" aria-hidden /> Appeler
            </a>
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function PageBoutiques() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <Boutiques />
    </Suspense>
  );
}

const RAISONS = [
  { valeur: "tous", libelle: "Toutes" },
  { valeur: "trial_ending", libelle: "Essai qui finit" },
  { valeur: "past_due", libelle: "En retard" },
  { valeur: "inactive", libelle: "Sans vente" },
] as const;

/** Les boutiques à relancer, les plus urgentes d'abord ; filtrables par raison. */
function ARelancer({ relances, chargement, erreur }: { relances: Relance[] | undefined; chargement: boolean; erreur: unknown }) {
  const moi = useMoi();
  const liste = useListe({ filtres: { raison: "tous" } });
  const raison = liste.filtres.raison;
  const toutes = relances ?? [];
  const visibles = raison === "tous" ? toutes : toutes.filter((r) => r.reasons.includes(raison as Relance["reasons"][number]));
  return (
    <div className="space-y-3">
      <PucesFiltres
        libelle="Raison"
        valeur={raison}
        onChange={(v) => liste.filtrer("raison", v)}
        options={RAISONS.map((r) => ({
          ...r,
          compte: relances ? (r.valeur === "tous" ? toutes.length : toutes.filter((x) => x.reasons.includes(r.valeur)).length) : undefined,
        }))}
      />
      {chargement && <Skeleton className="h-40 w-full rounded-xl" />}
      {Boolean(erreur) && <EtatVide titre="Les relances n'ont pas pu être lues" description={messageDe(erreur)} />}
      {relances && !visibles.length && (
        <Card>
          <EtatVide
            icone={BellRing}
            titre="Personne à relancer"
            description="Ici paraissent les essais qui finissent sous 3 jours, les paiements en retard et les boutiques sans vente depuis 14 jours."
            filtre={raison !== "tous"}
            onEffacer={liste.effacer}
          />
        </Card>
      )}
      {visibles.length > 0 && (
        <Card className="gap-0 divide-y py-0">
          {visibles.map((r) => (
            <LigneRelance key={r.id} r={r} avecAgent={moi.role === "partenaire"} />
          ))}
        </Card>
      )}
    </div>
  );
}

function Boutiques() {
  const [onglet, setOnglet] = useOnglet(["toutes", "relancer"] as const, "toutes");
  const relances = useLecture<Relance[]>("/partners/espace/a-relancer/");
  const moi = useMoi();
  const { ouvrir } = useInscription();
  const partenaire = moi.role === "partenaire";
  return (
    <Tabs value={onglet} onValueChange={setOnglet} className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Mes boutiques</h1>
          <p className="text-sm text-muted-foreground">Les boutiques inscrites avec mon code{partenaire ? " ou par mon équipe" : ""}.</p>
        </div>
        {/* Sur un téléphone, le bouton central de la barre du bas ouvre la même modale. */}
        {!moi.read_only && (
          <Button size="sm" className="hidden sm:inline-flex" onClick={() => ouvrir()}>
            <UserPlus className="h-4 w-4" aria-hidden /> Inscrire
          </Button>
        )}
      </div>

      <TabsList className="h-auto">
        <TabsTrigger value="toutes" className="gap-1.5">
          <Store className="h-4 w-4" aria-hidden /> Toutes
        </TabsTrigger>
        <TabsTrigger value="relancer" className="gap-1.5">
          <BellRing className="h-4 w-4" aria-hidden /> À relancer
          {Boolean(relances.data?.length) && (
            <span className="rounded-full bg-warning/20 px-1.5 text-xs font-semibold tabular-nums text-warning">{relances.data!.length}</span>
          )}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="toutes">
        <ListeBoutiques />
      </TabsContent>
      <TabsContent value="relancer">
        <ARelancer relances={relances.data} chargement={relances.isLoading} erreur={relances.error} />
      </TabsContent>
    </Tabs>
  );
}

function ListeBoutiques() {
  const moi = useMoi();
  const { ouvrir } = useInscription();
  const partenaire = moi.role === "partenaire";
  const liste = useListe({ filtres: { puce: "tous", agent: "tous", ordre: "recentes" } });
  const tri = TRIS.find((t) => t.valeur === liste.filtres.ordre)?.tri ?? "";
  const lecture = useLecture<EtablissementAmene[]>(
    "/partners/espace/etablissements/",
    { q: liste.params.q, tri: tri || undefined },
    true,
    { garderPrecedent: true },
  );

  const toutes = lecture.data ?? [];
  const puce = liste.filtres.puce as PuceBoutique;
  const comptes = comptesDesPuces(toutes, liste.filtres.agent);
  const visibles = filtrerBoutiques(toutes, puce, liste.filtres.agent);
  // ⚠ L'équipe vient du SERVEUR, plus des boutiques chargées : un agent disparaissait
  // du filtre dès qu'une recherche ne gardait aucune de ses boutiques.
  const equipe = useLecture<Page<AgentDuPartenaire>>("/partners/espace/agents/", { page_size: 1 }, partenaire);
  const [agentFiltre, setAgentFiltre] = useState<string | null>(null);
  const filtreAgent = (valeur: string, nom: string | null) => {
    setAgentFiltre(nom);
    liste.filtrer("agent", valeur);
  };
  const filtrePose = Boolean(liste.params.q) || puce !== "tous" || liste.filtres.agent !== "tous";

  return (
    <div className="space-y-4">
      <BarreOutils
        recherche={liste.recherche}
        onRecherche={liste.chercher}
        placeholder="Nom ou ville"
        total={lecture.data ? visibles.length : undefined}
        unite={["boutique", "boutiques"]}
        actions={
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {partenaire && ((equipe.data?.count ?? 0) > 0 || liste.filtres.agent !== "tous") && (
              <ChampRecherche<AgentDuPartenaire>
                libelleAccessible="Inscrite par"
                className="flex-1 sm:w-44 sm:flex-none"
                chemin="/partners/espace/agents/"
                valeur={liste.filtres.agent === "moi" ? "Par moi" : liste.filtres.agent === "tous" ? null : agentFiltre}
                placeholder="Toute l'équipe"
                placeholderRecherche="Nom, zone ou code de l'agent"
                vide="Aucun de vos agents ne correspond."
                cle={(a) => a.id}
                estChoisi={(a) => a.id === liste.filtres.agent}
                onChoisir={(a) => filtreAgent(a.id, a.name)}
                rendu={(a) => (
                  <>
                    <p className="truncate">{a.name}</p>
                    {!a.is_active && <p className="text-xs text-muted-foreground">Désactivé</p>}
                  </>
                )}
                avant={(fermer) => (
                  <>
                    {[
                      { valeur: "tous", libelle: "Toute l'équipe" },
                      { valeur: "moi", libelle: "Par moi" },
                    ].map((o) => (
                      <CommandItem
                        key={o.valeur}
                        value={`choix-${o.valeur}`}
                        onSelect={() => {
                          filtreAgent(o.valeur, null);
                          fermer();
                        }}
                        className="justify-between"
                      >
                        {o.libelle}
                        <Check className={cn("h-4 w-4", liste.filtres.agent === o.valeur ? "opacity-100" : "opacity-0")} aria-hidden />
                      </CommandItem>
                    ))}
                  </>
                )}
              />
            )}
            <Select value={liste.filtres.ordre} onValueChange={(v) => liste.filtrer("ordre", v)}>
              <SelectTrigger className="h-9 flex-1 sm:w-44 sm:flex-none" aria-label="Trier">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRIS.map((t) => (
                  <SelectItem key={t.valeur} value={t.valeur}>
                    {t.libelle}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
        filtres={
          <PucesFiltres
            libelle="Abonnement et usage"
            valeur={puce}
            onChange={(v) => liste.filtrer("puce", v)}
            options={PUCES_BOUTIQUES.map((p) => ({ ...p, compte: lecture.data ? comptes[p.valeur] : undefined }))}
          />
        }
      />

      {lecture.isLoading && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      )}
      {lecture.isError && <EtatVide titre="Les boutiques n'ont pas pu être lues" description={messageDe(lecture.error)} />}
      {lecture.data && !visibles.length && (
        <Card>
          <EtatVide
            icone={Store}
            titre="Aucune boutique pour l'instant"
            description="Inscrivez-en une, ou donnez votre code à un vendeur : elle apparaîtra ici."
            action={
              !moi.read_only && (
                <Button size="sm" onClick={() => ouvrir()}>
                  Inscrire une boutique
                </Button>
              )
            }
            filtre={filtrePose}
            onEffacer={liste.effacer}
          />
        </Card>
      )}
      {visibles.length > 0 && (
        <ul className={cn("grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3", lecture.isPlaceholderData && "opacity-60")}>
          {visibles.map((b) => (
            <li key={b.id}>
              <CarteBoutique b={b} partenaire={partenaire} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
