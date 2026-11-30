"use client";

/**
 * Les établissements amenés, et les deux gestes qui n'appartiennent qu'à
 * l'administration : RATTACHER un établissement déjà inscrit (rétroactivement,
 * depuis une date choisie) et CORRIGER un rattachement.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ ON VOIT AVANT D'ÉCRIRE.                                                  │
 * │                                                                          │
 * │ Rattacher depuis une date passée fait naître des commissions sur des     │
 * │ paiements déjà encaissés. L'aperçu les liste, avec ce que chacun         │
 * │ rapporterait, avant que rien ne soit écrit. Une correction contrepasse   │
 * │ dans le mois courant : les mois clos ne bougent jamais.                  │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
import { ArrowLeft, ArrowRight, BellRing, Check, Eye, Link2, PencilLine, Store, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";

import { appelParrainage } from "@/actions/parrainage.actions";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { ChoixTitulaire, type Titulaire } from "@/components/parrainage/admin/choix-titulaire";
import { ResultatsTronques } from "@/components/parrainage/commun/champ-recherche";
import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { useOnglet } from "@/components/parrainage/commun/use-onglet";
import { BoutonsJoindre, RaisonsRelance } from "@/components/parrainage/pilotage/carte-a-relancer";
import { Usage } from "@/components/parrainage/commun/usage";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { MenuLigne } from "@/components/parrainage/tableau/menu-ligne";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { compte, montant } from "@/lib/admin/format";
import { aujourdhui, jourCourt } from "@/lib/parrainage/dates";
import { ISSUES, SOURCES, STATUTS_ABONNEMENT, TON_ABONNEMENT } from "@/lib/parrainage/libelles";
import type { ApercuPaiement, Page, Rattachement, Relance } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useJeton, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";
import { cn } from "@/lib/utils";

/** Le début du jour choisi, à l'heure du navigateur : une date se lit en jour local. */
function debutDuJour(jour: string): string {
  return new Date(`${jour}T00:00:00`).toISOString();
}

function corpsTitulaire(t: Titulaire | null) {
  if (!t) return {};
  return t.type === "partner" ? { partner: t.id } : { agent: t.id };
}

const PORTEES = [
  { valeur: "ouverts", libelle: "En cours" },
  { valeur: "tous", libelle: "Historique complet" },
];

const STATUTS = [
  { valeur: "tous", libelle: "Tous les abonnements" },
  { valeur: "trial", libelle: "Essai" },
  { valeur: "active", libelle: "Actifs" },
  { valeur: "past_due", libelle: "En retard" },
  { valeur: "expired", libelle: "Expirés" },
  { valeur: "aucun", libelle: "Sans abonnement" },
];

function AmenePar({ r }: { r: Rattachement }) {
  const titulaire = r.agent ?? r.partner;
  const href = r.agent ? `/admin/parrainage/agents/${r.agent.id}` : r.partner ? `/admin/parrainage/partenaires/${r.partner.id}` : null;
  return (
    <div className="min-w-0 space-y-1">
      {titulaire && href ? (
        <Link href={href} className="block truncate font-medium hover:underline">
          {titulaire.name}
        </Link>
      ) : (
        <span className="text-muted-foreground">-</span>
      )}
      <div className="truncate text-xs text-muted-foreground">
        {r.agent && r.partner ? `pour ${r.partner.name} · ` : ""}
        {SOURCES[r.source] ?? r.source}
      </div>
    </div>
  );
}

function Abonnement({ r }: { r: Rattachement }) {
  if (!r.subscription) return <Pastille>Sans abonnement</Pastille>;
  const statut = r.subscription.status;
  return (
    <div className="space-y-1">
      <Pastille ton={TON_ABONNEMENT[statut] ?? "neutre"} point>
        {STATUTS_ABONNEMENT[statut] ?? statut}
      </Pastille>
      {r.subscription.plan && <div className="text-xs text-muted-foreground">{r.subscription.plan}</div>}
    </div>
  );
}

export default function PageEtablissements() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <Etablissements />
    </Suspense>
  );
}

function Etablissements() {
  const [onglet, setOnglet] = useOnglet(["rattachements", "relancer"] as const, "rattachements");
  return (
    <Tabs value={onglet} onValueChange={setOnglet} className="space-y-4">
      <TabsList className="h-auto">
        <TabsTrigger value="rattachements" className="gap-1.5">
          <Store className="h-4 w-4" aria-hidden /> Rattachements
        </TabsTrigger>
        <TabsTrigger value="relancer" className="gap-1.5">
          <BellRing className="h-4 w-4" aria-hidden /> À relancer
        </TabsTrigger>
      </TabsList>
      <TabsContent value="rattachements">
        <Rattachements />
      </TabsContent>
      <TabsContent value="relancer">
        <ARelancer />
      </TabsContent>
    </Tabs>
  );
}

const RAISONS = [
  { valeur: "tous", libelle: "Toutes les raisons" },
  { valeur: "trial_ending", libelle: "Essai qui finit" },
  { valeur: "past_due", libelle: "En retard" },
  { valeur: "inactive", libelle: "Sans vente" },
];

/** Les boutiques à relancer, toutes ou celles d'un titulaire (`?partner=` / `?agent=` dans l'adresse). */
function ARelancer() {
  const recherche = useSearchParams();
  const router = useRouter();
  const partner = recherche.get("partner") ?? undefined;
  const agent = recherche.get("agent") ?? undefined;
  const liste = useListe({ filtres: { raison: "tous" } });
  const lecture = useLecture<Page<Relance>>(
    "/partners/admin/a-relancer/",
    { ...liste.params, partner, agent },
    true,
    { garderPrecedent: true },
  );
  const lignes = lecture.data?.results;
  const borne = lignes?.[0] && (partner ? lignes[0].partner?.name : agent ? lignes[0].agent?.name : null);

  const colonnes: Colonne<Relance>[] = [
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
    {
      cle: "amene",
      entete: "Amené par",
      rendu: (r) => (
        <div className="min-w-0 text-sm">
          <p className="truncate">{r.agent?.name ?? r.partner?.name ?? "-"}</p>
          {r.agent && r.partner && <p className="truncate text-xs text-muted-foreground">{r.partner.name}</p>}
        </div>
      ),
    },
    { cle: "raisons", entete: "Pourquoi", rendu: (r) => <RaisonsRelance r={r} /> },
    { cle: "usage", entete: "Usage (30 j)", rendu: (r) => <Usage jours={r.usage.active_days_30} derniereVente={r.usage.last_sale} /> },
    { cle: "joindre", entete: <span className="sr-only">Joindre</span>, className: "text-right", rendu: (r) => <BoutonsJoindre r={r} compact /> },
  ];

  return (
    <div className="space-y-4">
      <BarreOutils
        total={lecture.data?.count}
        unite={["boutique à relancer", "boutiques à relancer"]}
        actions={
          (partner || agent) && (
            <Button variant="outline" size="sm" onClick={() => router.replace("/admin/parrainage/etablissements?onglet=relancer", { scroll: false })}>
              <X className="h-4 w-4" aria-hidden /> {borne ? `Seulement ${borne}` : "Restreint à un titulaire"}
            </Button>
          )
        }
        filtres={<PucesFiltres libelle="Raison" valeur={liste.filtres.raison} onChange={(v) => liste.filtrer("raison", v)} options={RAISONS} />}
      />
      {lecture.isError ? (
        <EtatVide titre="La liste n'a pas pu être lue" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Boutiques à relancer"
          colonnes={colonnes}
          lignes={lignes}
          cleDe={(r) => r.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={BellRing}
              titre="Personne à relancer"
              description="Ici paraissent les essais qui finissent sous 3 jours, les paiements en retard et les boutiques sans vente depuis 14 jours."
              filtre={liste.filtres.raison !== "tous"}
              onEffacer={liste.effacer}
            />
          }
          carte={(r) => (
            <div className="space-y-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{r.organization.name}</p>
                <p className="truncate text-xs text-muted-foreground">{r.agent?.name ?? r.partner?.name ?? "-"}</p>
              </div>
              <RaisonsRelance r={r} />
              <div className="flex items-center justify-between gap-3">
                <div className="w-28">
                  <Usage jours={r.usage.active_days_30} derniereVente={r.usage.last_sale} compact />
                </div>
                <BoutonsJoindre r={r} />
              </div>
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}
    </div>
  );
}

function Rattachements() {
  const { hasPlatformPermission } = useAdminPermissions();
  const peutGerer = hasPlatformPermission("partners.manage");
  const liste = useListe({ filtres: { portee: "ouverts", statut: "tous" } });
  const { portee, ...reste } = liste.params as Record<string, string>;
  const lecture = useLecture<Page<Rattachement>>(
    "/partners/admin/rattachements/",
    { ...reste, open: portee === "tous" ? undefined : "true" },
    true,
    { garderPrecedent: true },
  );
  const [rattacher, setRattacher] = useState(false);
  const [aCorriger, setACorriger] = useState<Rattachement | null>(null);
  const filtre = Boolean(liste.recherche.trim()) || liste.filtres.statut !== "tous" || liste.filtres.portee !== "ouverts";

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
    { cle: "amene", entete: "Amené par", rendu: (r) => <AmenePar r={r} /> },
    { cle: "code", entete: "Code", rendu: (r) => <CodeParrainage code={r.code} /> },
    {
      cle: "depuis",
      entete: "Depuis",
      tri: "depuis",
      rendu: (r) => (
        <div className="text-sm">
          {jourCourt(r.valid_from)}
          {!r.is_open && <div className="text-xs text-muted-foreground">clos le {jourCourt(r.valid_to)}</div>}
        </div>
      ),
    },
    { cle: "abonnement", entete: "Abonnement", rendu: (r) => <Abonnement r={r} /> },
    {
      cle: "usage",
      entete: "Usage (30 j)",
      tri: "jours_actifs",
      rendu: (r) => <Usage jours={r.usage.active_days_30} derniereVente={r.usage.last_sale} />,
    },
    {
      cle: "actions",
      entete: <span className="sr-only">Actions</span>,
      className: "w-10 text-right",
      rendu: (r) => (
        <MenuLigne
          libelle={`Actions pour ${r.organization.name}`}
          actions={[
            r.agent && { libelle: "Voir l'agent", icone: Eye, href: `/admin/parrainage/agents/${r.agent.id}` },
            r.partner && { libelle: "Voir le partenaire", icone: Eye, href: `/admin/parrainage/partenaires/${r.partner.id}` },
            peutGerer && r.is_open && { libelle: "Corriger le rattachement", icone: PencilLine, onSelect: () => setACorriger(r), separee: true },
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
        placeholder="Établissement ou code"
        total={lecture.data?.count}
        unite={["établissement", "établissements"]}
        actions={
          peutGerer && (
            <Button onClick={() => setRattacher(true)}>
              <Link2 className="h-4 w-4" aria-hidden /> Rattacher un établissement
            </Button>
          )
        }
        filtres={
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <PucesFiltres libelle="Période des rattachements" valeur={liste.filtres.portee} onChange={(v) => liste.filtrer("portee", v)} options={PORTEES} />
            <PucesFiltres libelle="Statut de l'abonnement" valeur={liste.filtres.statut} onChange={(v) => liste.filtrer("statut", v)} options={STATUTS} />
          </div>
        }
      />

      {lecture.isError ? (
        <EtatVide titre="La liste n'a pas pu être lue" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Établissements rattachés"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(r) => r.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={Store}
              titre="Aucun établissement rattaché"
              description="Une boutique est rattachée quand elle s'inscrit avec un code, ou quand l'administration la rattache."
              filtre={filtre}
              onEffacer={liste.effacer}
            />
          }
          carte={(r) => (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.organization.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{r.organization.city || r.organization.phone || "-"}</p>
                </div>
                <Abonnement r={r} />
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <AmenePar r={r} />
                <CodeParrainage code={r.code} />
              </div>
              <Usage jours={r.usage.active_days_30} derniereVente={r.usage.last_sale} />
              {peutGerer && r.is_open && (
                <Button variant="outline" size="sm" className="w-full" onClick={() => setACorriger(r)}>
                  <PencilLine className="h-4 w-4" aria-hidden /> Corriger
                </Button>
              )}
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}

      {rattacher && <DialogueRattacher onFermer={() => setRattacher(false)} />}
      {aCorriger && <DialogueCorriger rattachement={aCorriger} onFermer={() => setACorriger(null)} />}
    </div>
  );
}

const ETAPES = ["Établissement", "Titulaire et date", "Vérifier"] as const;

function Etapes({ actuelle }: { actuelle: number }) {
  return (
    <ol className="flex items-center gap-2 text-xs" aria-label="Étapes">
      {ETAPES.map((e, i) => {
        const faite = i < actuelle;
        const courante = i === actuelle;
        return (
          <li key={e} className="flex min-w-0 flex-1 items-center gap-2" aria-current={courante ? "step" : undefined}>
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold tabular-nums",
                faite && "border-primary bg-primary text-primary-foreground",
                courante && "border-primary text-primary",
                !faite && !courante && "text-muted-foreground",
              )}
            >
              {faite ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
            </span>
            <span className={cn("truncate", courante ? "font-medium text-foreground" : "text-muted-foreground")}>{e}</span>
            {i < ETAPES.length - 1 && <span className="hidden h-px flex-1 bg-border sm:block" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

type Libre = { id: string; name: string; city: string; phone: string };

function DialogueRattacher({ onFermer }: { onFermer: () => void }) {
  const jeton = useJeton();
  const [etape, setEtape] = useState(0);
  const [recherche, setRecherche] = useState("");
  const q = useDebouncedValue(recherche, 300);
  const libres = useLecture<Page<Libre>>("/partners/admin/etablissements-libres/", { q, page_size: 8 });
  const [etablissement, setEtablissement] = useState<Libre | null>(null);
  const [titulaire, setTitulaire] = useState<Titulaire | null>(null);
  const [depuis, setDepuis] = useState("");
  const [motif, setMotif] = useState("");
  const [apercu, setApercu] = useState<ApercuPaiement[] | null>(null);
  const [enApercu, setEnApercu] = useState(false);
  const ecrire = useEcriture();
  const etape2Complete = Boolean(titulaire && depuis && motif.trim().length >= 5);
  const corps = () => ({
    organization: etablissement?.id,
    since: debutDuJour(depuis),
    reason: motif.trim(),
    ...corpsTitulaire(titulaire),
  });

  const voir = async () => {
    if (!jeton || !etablissement || !etape2Complete) return;
    setEnApercu(true);
    const r = await appelParrainage<{ payments: ApercuPaiement[] }>(jeton, "POST", "/partners/admin/rattachements/apercu/", corps());
    setEnApercu(false);
    if (r.ok) {
      setApercu(r.data.payments);
      setEtape(2);
    } else toast.error(r.message);
  };

  const commissionnes = (apercu ?? []).filter((p) => p.lines.length > 0).length;

  return (
    <Dialog open onOpenChange={(o) => !o && !ecrire.isPending && onFermer()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Rattacher un établissement</DialogTitle>
          <DialogDescription>
            Pour un établissement déjà inscrit sans code. Les paiements confirmés depuis la date choisie seront évalués aussitôt, aux
            conditions en vigueur au jour de chacun.
          </DialogDescription>
        </DialogHeader>

        <Etapes actuelle={etape} />

        {etape === 0 && (
          <Command shouldFilter={false} className="rounded-lg border">
            <div className="relative">
              <CommandInput placeholder="Chercher un établissement non rattaché" value={recherche} onValueChange={setRecherche} />
              {libres.isFetching && <Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />}
            </div>
            <CommandList className="max-h-72">
              {!libres.isFetching && <CommandEmpty>Aucun établissement libre ne correspond.</CommandEmpty>}
              <CommandGroup>
                {(libres.data?.results ?? []).map((o) => (
                  <CommandItem
                    key={o.id}
                    value={o.id}
                    onSelect={() => {
                      setEtablissement(o);
                      setApercu(null);
                      setEtape(1);
                    }}
                    className="gap-3"
                  >
                    <Store className="h-4 w-4 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">
                      {o.name}
                      {(o.city || o.phone) && <span className="text-muted-foreground"> · {[o.city, o.phone].filter(Boolean).join(" · ")}</span>}
                    </span>
                    <Check className={cn("h-4 w-4", etablissement?.id === o.id ? "opacity-100" : "opacity-0")} aria-hidden />
                  </CommandItem>
                ))}
              </CommandGroup>
              <ResultatsTronques montres={libres.data?.results.length ?? 0} total={libres.data?.count} />
            </CommandList>
          </Command>
        )}

        {etape === 1 && etablissement && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
              <Store className="h-4 w-4 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-medium">{etablissement.name}</span>
              <Button variant="ghost" size="sm" onClick={() => setEtape(0)}>
                Changer
              </Button>
            </div>
            <div className="space-y-2">
              <Label>Amené par</Label>
              <ChoixTitulaire
                valeur={titulaire}
                onChange={(t) => {
                  setTitulaire(t);
                  setApercu(null);
                }}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ra-depuis">Compte depuis le</Label>
                <Input
                  id="ra-depuis"
                  type="date"
                  value={depuis}
                  max={aujourdhui()}
                  onChange={(e) => {
                    setDepuis(e.target.value);
                    setApercu(null);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ra-motif">Motif *</Label>
                <Textarea id="ra-motif" rows={2} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : inscrit au marché sans le code" />
              </div>
            </div>
          </div>
        )}

        {etape === 2 && apercu && etablissement && titulaire && (
          <div className="space-y-3">
            <dl className="grid grid-cols-1 gap-3 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Établissement</dt>
                <dd className="truncate font-medium">{etablissement.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Amené par</dt>
                <dd className="truncate font-medium">{titulaire.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Depuis le</dt>
                <dd className="font-medium">{jourCourt(depuis)}</dd>
              </div>
            </dl>
            <div className="overflow-hidden rounded-lg border">
              <p className="border-b bg-muted/40 px-3 py-2 text-sm font-medium">
                {apercu.length
                  ? `${compte(apercu.length, "paiement déjà confirmé", "paiements déjà confirmés")} depuis cette date, dont ${compte(commissionnes, "rapporte", "rapportent")} une commission`
                  : "Aucun paiement confirmé depuis cette date : rien ne sera calculé maintenant."}
              </p>
              <ul className="max-h-60 divide-y overflow-y-auto text-sm">
                {apercu.map((p) => (
                  <li key={p.payment_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="tabular-nums">
                      {jourCourt(p.paid_at)} · {montant(p.amount, p.currency)}
                    </span>
                    <span className="flex items-center gap-2">
                      <Pastille ton={p.lines.length ? "succes" : "neutre"}>{ISSUES[p.outcome] ?? p.outcome}</Pastille>
                      {p.lines.length > 0 && (
                        <span className="tabular-nums text-muted-foreground">{p.lines.map((l) => montant(l.amount, p.currency)).join(" + ")}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          {etape > 0 ? (
            <Button variant="ghost" onClick={() => setEtape(etape - 1)} disabled={ecrire.isPending}>
              <ArrowLeft className="h-4 w-4" aria-hidden /> Retour
            </Button>
          ) : (
            <span />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" onClick={onFermer} disabled={ecrire.isPending}>
              Annuler
            </Button>
            {etape === 1 && (
              <Button onClick={voir} disabled={!etape2Complete || enApercu}>
                {enApercu ? <Spinner /> : <ArrowRight className="h-4 w-4" aria-hidden />} Voir l&apos;aperçu
              </Button>
            )}
            {etape === 2 && (
              <Button
                disabled={ecrire.isPending}
                onClick={() =>
                  ecrire.mutate(
                    { methode: "POST", chemin: "/partners/admin/rattachements/", corps: corps() },
                    {
                      onSuccess: () => {
                        toast.success("Établissement rattaché.");
                        onFermer();
                      },
                      onError: (e) => toast.error(messageDe(e)),
                    },
                  )
                }
              >
                {ecrire.isPending ? <Spinner /> : <Link2 className="h-4 w-4" aria-hidden />} Rattacher
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DialogueCorriger({ rattachement, onFermer }: { rattachement: Rattachement; onFermer: () => void }) {
  const [titulaire, setTitulaire] = useState<Titulaire | null>(null);
  const [aPartirDu, setAPartirDu] = useState("");
  const [motif, setMotif] = useState("");
  const ecrire = useEcriture();
  const actuel = rattachement.agent ?? rattachement.partner;
  return (
    <Dialog open onOpenChange={(o) => !o && !ecrire.isPending && onFermer()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Corriger le rattachement</DialogTitle>
          <DialogDescription>
            {rattachement.organization.name}
            {actuel ? `, amené aujourd'hui par ${actuel.name}` : ""}. Les commissions des paiements faits depuis la date choisie (depuis le
            début si vous n&apos;en donnez pas) sont contrepassées dans le mois courant, puis recalculées pour le nouveau titulaire. Sans
            nouveau titulaire, le rattachement est simplement clos.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Nouveau titulaire (facultatif)</Label>
            <ChoixTitulaire valeur={titulaire} onChange={setTitulaire} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="co-date">À partir du</Label>
              <Input id="co-date" type="date" value={aPartirDu} max={aujourdhui()} onChange={(e) => setAPartirDu(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="co-motif">Motif *</Label>
              <Textarea id="co-motif" rows={2} value={motif} onChange={(e) => setMotif(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFermer} disabled={ecrire.isPending}>
            Annuler
          </Button>
          <Button
            variant="destructive"
            disabled={motif.trim().length < 5 || ecrire.isPending}
            onClick={() =>
              ecrire.mutate(
                {
                  methode: "POST",
                  chemin: `/partners/admin/rattachements/${rattachement.id}/corriger/`,
                  corps: { reason: motif.trim(), effective_from: aPartirDu ? debutDuJour(aPartirDu) : null, ...corpsTitulaire(titulaire) },
                },
                {
                  onSuccess: () => {
                    toast.success("Rattachement corrigé.");
                    onFermer();
                  },
                  onError: (e) => toast.error(messageDe(e)),
                },
              )
            }
          >
            {ecrire.isPending && <Spinner />} {titulaire ? "Corriger" : "Clore le rattachement"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
