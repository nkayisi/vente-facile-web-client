"use client";

/**
 * Les finances du parrainage : ce qui reste dû, les commissions, les versements, les
 * relevés mensuels.
 *
 * ⚠ CHAQUE DEVISE A SA LIGNE. Aucun total ne mêle un franc et un dollar.
 * ⚠ L'ADMINISTRATION VERSE AU PARTENAIRE ET À L'AGENT DIRECT. L'agent d'un
 * partenaire est payé par son partenaire, sauf quand ce partenaire est FERMÉ :
 * l'administration verse alors pour son compte, et la ligne le dit.
 *
 * L'onglet ouvert vit dans l'adresse (`?onglet=`) : un lien depuis une fiche
 * ou un compteur de la navigation ouvre le bon onglet, et le retour du
 * navigateur y ramène.
 */
import { Ban, BookOpenCheck, Coins, HandCoins, Inbox, Landmark, ReceiptText, Wallet, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { OngletDemandes } from "@/components/parrainage/admin/onglet-demandes";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { Personne } from "@/components/parrainage/commun/personne";
import { DialogueVersement, type DemandeVersement } from "@/components/parrainage/dialogue-versement";
import { MenuExport } from "@/components/parrainage/menu-export";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { MenuLigne } from "@/components/parrainage/tableau/menu-ligne";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ValeurAjustee } from "@/components/shared/ValeurAjustee";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { montant, pourcentage } from "@/lib/admin/format";
import { jourCourt } from "@/lib/parrainage/dates";
import { GENRES_DE_LIGNE, ORIGINES } from "@/lib/parrainage/libelles";
import { estPositif, sommeDecimale, totauxParDevise } from "@/lib/parrainage/montants";
import type { Commission, Page, Releve, SoldeAdmin, SoldeParDevise, Versement } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";
import { sourceDeLaLigne, titreDeLaLigne, verbeDuPaiement } from "@/lib/parrainage/commissions";
import { useListe } from "@/lib/parrainage/use-liste";

type Filtres = { partner?: string; agent?: string };

const ONGLETS = ["soldes", "demandes", "commissions", "versements", "releves"] as const;
type Onglet = (typeof ONGLETS)[number];

const MOYENS: Record<string, string> = { mobile_money: "Mobile Money", bank: "Virement bancaire" };

function moisLisible(iso: string) {
  return new Date(`${iso.slice(0, 7)}-15T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
}

/** Les devises connues du module : celles où une commission a déjà été comptée. */
function devisesDe(soldes: SoldeAdmin[] | undefined): string[] {
  return [...new Set((soldes ?? []).flatMap((s) => s.balances.map((b) => b.currency)))].sort();
}

function Finance() {
  const recherche = useSearchParams();
  const router = useRouter();
  const chemin = usePathname();
  const filtres: Filtres = { partner: recherche.get("partner") ?? undefined, agent: recherche.get("agent") ?? undefined };
  const demande = recherche.get("onglet");
  const onglet: Onglet = (ONGLETS as readonly string[]).includes(demande ?? "") ? (demande as Onglet) : "soldes";
  const soldes = useLecture<SoldeAdmin[]>("/partners/admin/soldes/", filtres);
  // Le compteur de l'onglet : ce qui attend un geste de Vente Facile (même lecture que la navigation).
  const enAttente = useLecture<Page<unknown>>("/partners/admin/demandes-versement/", { page_size: 1, statut: "pending" });
  const devises = devisesDe(soldes.data);

  const changerOnglet = (o: string) => {
    const p = new URLSearchParams(recherche.toString());
    if (o === "soldes") p.delete("onglet");
    else p.set("onglet", o);
    router.replace(p.size ? `${chemin}?${p}` : chemin, { scroll: false });
  };

  const titulaireFiltre = filtres.partner ?? filtres.agent;
  const nomFiltre = titulaireFiltre ? soldes.data?.find((s) => s.creditor.id === titulaireFiltre)?.creditor.name : undefined;

  return (
    <div className="space-y-5">
      {titulaireFiltre && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Restreint à</span>
          <Pastille ton="info">{nomFiltre ?? (filtres.partner ? "un partenaire" : "un agent")}</Pastille>
          <Button variant="ghost" size="sm" asChild>
            <Link href={onglet === "soldes" ? chemin : `${chemin}?onglet=${onglet}`}>
              <X className="h-4 w-4" aria-hidden /> Tout voir
            </Link>
          </Button>
        </div>
      )}

      <ResumeFinance soldes={soldes.data} chargement={soldes.isLoading} />

      <Tabs value={onglet} onValueChange={changerOnglet} className="space-y-4">
        <TabsList className="h-auto w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="soldes" className="gap-1.5">
            <Wallet className="h-4 w-4" aria-hidden /> Restes à verser
          </TabsTrigger>
          <TabsTrigger value="demandes" className="gap-1.5">
            <Inbox className="h-4 w-4" aria-hidden /> Demandes
            {Boolean(enAttente.data?.count) && (
              <span className="ml-0.5 rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-primary-foreground tabular-nums">
                {enAttente.data?.count}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="commissions" className="gap-1.5">
            <Coins className="h-4 w-4" aria-hidden /> Commissions
          </TabsTrigger>
          <TabsTrigger value="versements" className="gap-1.5">
            <HandCoins className="h-4 w-4" aria-hidden /> Versements
          </TabsTrigger>
          <TabsTrigger value="releves" className="gap-1.5">
            <ReceiptText className="h-4 w-4" aria-hidden /> Relevés
          </TabsTrigger>
        </TabsList>
        <TabsContent value="soldes">
          <OngletSoldes soldes={soldes} />
        </TabsContent>
        <TabsContent value="demandes">
          <OngletDemandes filtres={filtres} />
        </TabsContent>
        <TabsContent value="commissions">
          <OngletCommissions filtres={filtres} devises={devises} />
        </TabsContent>
        <TabsContent value="versements">
          <OngletVersements filtres={filtres} devises={devises} />
        </TabsContent>
        <TabsContent value="releves">
          <OngletReleves filtres={filtres} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function PageFinance() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
      <Finance />
    </Suspense>
  );
}

/**
 * Deux relevés en tête, par devise : ce que Vente Facile doit verser (aux
 * partenaires et aux agents directs), et ce que les partenaires doivent à leurs
 * agents. Ce sont deux caisses différentes : on ne les additionne pas.
 */
function ResumeFinance({ soldes, chargement }: { soldes: SoldeAdmin[] | undefined; chargement: boolean }) {
  const plateforme = totauxParDevise(
    (soldes ?? []).filter((s) => !s.debtor || !s.debtor.is_open).flatMap((s) => s.balances.map((b) => ({ currency: b.currency, montant: b.due }))),
  );
  const partenaires = totauxParDevise(
    (soldes ?? []).filter((s) => s.debtor?.is_open).flatMap((s) => s.balances.map((b) => ({ currency: b.currency, montant: b.due }))),
  );
  const gagne = totauxParDevise((soldes ?? []).flatMap((s) => s.balances.map((b) => ({ currency: b.currency, montant: b.earned }))));
  const tuiles = [
    { titre: "À verser par Vente Facile", aide: "Partenaires, agents directs, et agents d'un partenaire fermé", icone: Landmark, lignes: plateforme },
    { titre: "À payer par les partenaires", aide: "À leurs propres agents", icone: HandCoins, lignes: partenaires },
    { titre: "Commissions du réseau", aide: "Depuis le début, contrepassations déduites", icone: Coins, lignes: gagne },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {tuiles.map((t) => {
        const Icone = t.icone;
        return (
          <Card key={t.titre} className="gap-2 p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icone className="h-4 w-4" aria-hidden />
              </span>
              <span className="min-w-0 font-medium leading-tight text-foreground">{t.titre}</span>
            </div>
            {chargement ? (
              <Skeleton className="h-7 w-32" />
            ) : t.lignes.length ? (
              <div className="space-y-0.5">
                {t.lignes.map((l) => (
                  <ValeurAjustee key={l.currency} className="text-xl font-semibold" title={montant(l.total, l.currency)}>
                    {montant(l.total, l.currency)}
                  </ValeurAjustee>
                ))}
              </div>
            ) : (
              <p className="py-1 text-sm text-muted-foreground">Rien pour l&apos;instant</p>
            )}
            <p className="text-xs text-muted-foreground">{t.aide}</p>
          </Card>
        );
      })}
    </div>
  );
}

/** Le mois (`type=month`) et la devise : les deux filtres communs aux listes de la finance. */
function MoisEtDevise({
  mois,
  onMois,
  devise,
  onDevise,
  devises,
}: {
  mois: string;
  onMois: (v: string) => void;
  devise?: string;
  onDevise?: (v: string) => void;
  devises?: string[];
}) {
  return (
    <>
      <Input type="month" className="h-9 w-full sm:w-44" value={mois} onChange={(e) => onMois(e.target.value)} aria-label="Mois" />
      {onDevise && devises && devises.length > 1 && (
        <Select value={devise || "tous"} onValueChange={(v) => onDevise(v === "tous" ? "" : v)}>
          <SelectTrigger className="h-9 w-full sm:w-40" aria-label="Devise">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="tous">Toutes les devises</SelectItem>
            {devises.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </>
  );
}

type LigneSolde = { s: SoldeAdmin; b: SoldeParDevise };

const PORTEE_SOLDES = [
  { valeur: "du", libelle: "Avec un reste dû" },
  { valeur: "tous", libelle: "Tous" },
];

function OngletSoldes({ soldes }: { soldes: ReturnType<typeof useLecture<SoldeAdmin[]>> }) {
  const { hasPlatformPermission } = useAdminPermissions();
  const peutVerser = hasPlatformPermission("partner_payouts.create");
  const ecrire = useEcriture();
  const [demande, setDemande] = useState<(DemandeVersement & { cible: Record<string, string> }) | null>(null);
  const [portee, setPortee] = useState("du");
  const [recherche, setRecherche] = useState("");

  const lignes = useMemo<LigneSolde[]>(() => {
    const terme = recherche.trim().toLowerCase();
    return (soldes.data ?? [])
      .filter((s) => !terme || s.creditor.name.toLowerCase().includes(terme) || s.debtor?.name.toLowerCase().includes(terme))
      .flatMap((s) => s.balances.map((b) => ({ s, b })))
      .filter((l) => portee === "tous" || estPositif(l.b.due));
  }, [soldes.data, portee, recherche]);

  const verser = (l: LigneSolde) =>
    setDemande({
      beneficiaire: l.s.creditor.name,
      devise: l.b.currency,
      reste: l.b.due,
      pourLeCompte: l.s.debtor && !l.s.debtor.is_open ? l.s.debtor.name : undefined,
      cible: l.s.creditor.type === "partner" ? { partner: l.s.creditor.id } : { agent: l.s.creditor.id },
    });
  // L'administration ne verse à l'agent d'un partenaire que si ce partenaire est fermé.
  const versable = (l: LigneSolde) => peutVerser && (!l.s.debtor || !l.s.debtor.is_open) && estPositif(l.b.due);

  const colonnes: Colonne<LigneSolde>[] = [
    {
      cle: "beneficiaire",
      entete: "Bénéficiaire",
      rendu: (l) => <Personne nom={l.s.creditor.name} detail={l.s.creditor.type === "partner" ? "Partenaire" : "Agent"} />,
    },
    {
      cle: "verse_par",
      entete: "Versé par",
      rendu: (l) =>
        l.s.debtor ? (
          <span className="flex flex-wrap items-center gap-1.5 text-sm">
            {l.s.debtor.name}
            {!l.s.debtor.is_open && <Pastille ton="attention">Fermé : versé par Vente Facile</Pastille>}
          </span>
        ) : (
          <span className="text-sm">Vente Facile</span>
        ),
    },
    { cle: "gagne", entete: "Gagné", className: "text-right tabular-nums", rendu: (l) => montant(l.b.earned, l.b.currency) },
    { cle: "verse", entete: "Versé", className: "text-right tabular-nums", rendu: (l) => montant(l.b.paid, l.b.currency) },
    {
      cle: "reste",
      entete: "Reste dû",
      className: "text-right tabular-nums",
      rendu: (l) => <span className="font-semibold">{montant(l.b.due, l.b.currency)}</span>,
    },
    {
      cle: "actions",
      entete: <span className="sr-only">Actions</span>,
      className: "w-24 text-right",
      rendu: (l) =>
        versable(l) && (
          <Button size="sm" variant="outline" onClick={() => verser(l)}>
            Verser
          </Button>
        ),
    },
  ];

  return (
    <div className="space-y-3">
      <BarreOutils
        recherche={recherche}
        onRecherche={setRecherche}
        placeholder="Bénéficiaire ou partenaire"
        total={lignes.length}
        unite={["ligne", "lignes"]}
        filtres={<PucesFiltres libelle="Restes à verser" valeur={portee} onChange={setPortee} options={PORTEE_SOLDES} />}
      />
      {soldes.isError ? (
        <EtatVide titre="Les soldes n'ont pas pu être lus" description={messageDe(soldes.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Restes à verser"
          colonnes={colonnes}
          lignes={soldes.data ? lignes : undefined}
          cleDe={(l) => `${l.s.creditor.type}-${l.s.creditor.id}-${l.b.currency}`}
          chargement={soldes.isLoading}
          vide={
            <EtatVide
              icone={Wallet}
              titre={portee === "du" ? "Rien n'est dû" : "Aucune commission encore"}
              description={portee === "du" ? "Tout ce qui a été gagné a été versé." : "Les commissions naissent des paiements Mobile Money confirmés."}
              filtre={Boolean(recherche.trim())}
              onEffacer={() => setRecherche("")}
            />
          }
          carte={(l) => (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <Personne nom={l.s.creditor.name} detail={l.s.debtor ? `Versé par ${l.s.debtor.name}` : "Versé par Vente Facile"} />
                <span className="text-right">
                  <span className="block text-xs text-muted-foreground">Reste dû</span>
                  <span className="font-semibold tabular-nums">{montant(l.b.due, l.b.currency)}</span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  Gagné {montant(l.b.earned, l.b.currency)} · versé {montant(l.b.paid, l.b.currency)}
                </span>
                {versable(l) && (
                  <Button size="sm" variant="outline" onClick={() => verser(l)}>
                    Verser
                  </Button>
                )}
              </div>
            </div>
          )}
        />
      )}
      {demande && (
        <DialogueVersement
          demande={demande}
          enCours={ecrire.isPending}
          onFermer={() => setDemande(null)}
          onValider={(v) =>
            ecrire.mutate(
              { methode: "POST", chemin: "/partners/admin/versements/", corps: { ...demande.cible, ...v } },
              {
                onSuccess: () => {
                  toast.success("Versement enregistré.");
                  setDemande(null);
                },
                onError: (e) => toast.error(messageDe(e)),
              },
            )
          }
        />
      )}
    </div>
  );
}

const GENRES = [
  { valeur: "tous", libelle: "Toutes" },
  { valeur: "normal", libelle: "Commissions" },
  { valeur: "catch_up", libelle: "Rattrapages" },
  { valeur: "reversal", libelle: "Contrepassations" },
];

/** D'où vient une commission : un abonnement payé, ou un appareil vendu. */
const SOURCES_COMMISSION = [
  { valeur: "tous", libelle: "Toutes les sources" },
  ...Object.entries(ORIGINES).map(([valeur, libelle]) => ({ valeur, libelle })),
];

function OngletCommissions({ filtres, devises }: { filtres: Filtres; devises: string[] }) {
  const { hasPlatformPermission } = useAdminPermissions();
  const liste = useListe({ filtres: { kind: "tous", origin: "tous", month: "", currency: "" } });
  const lecture = useLecture<Page<Commission>>("/partners/admin/commissions/", { ...filtres, ...liste.params }, true, { garderPrecedent: true });
  const { kind, origin, month, currency } = liste.filtres;
  const document = {
    ...filtres,
    kind: kind === "tous" ? undefined : kind,
    origin: origin === "tous" ? undefined : origin,
    month: month || undefined,
    currency: currency || undefined,
  };

  const colonnes: Colonne<Commission>[] = [
    {
      cle: "mois",
      entete: "Mois",
      tri: "mois",
      rendu: (c) => (
        <div className="space-y-1">
          <span className="text-sm capitalize">{moisLisible(c.month)}</span>
          {c.kind !== "normal" && (
            <div>
              <Pastille ton={c.kind === "reversal" ? "danger" : "info"}>{GENRES_DE_LIGNE[c.kind]}</Pastille>
            </div>
          )}
        </div>
      ),
    },
    {
      cle: "beneficiaire",
      entete: "Bénéficiaire",
      rendu: (c) => <Personne taille="sm" nom={c.creditor.name} detail={`dû par ${c.debtor ? c.debtor.name : "Vente Facile"}`} />,
    },
    {
      cle: "etablissement",
      entete: "Établissement ou acheteur",
      rendu: (c) => (
        <div className="min-w-0 text-sm">
          <p className="truncate">{titreDeLaLigne(c)}</p>
          <p className="text-xs text-muted-foreground">
            {sourceDeLaLigne(c)} · {verbeDuPaiement(c).toLowerCase()} {jourCourt(c.paid_at)}
          </p>
        </div>
      ),
    },
    { cle: "paye", entete: "Paiement", className: "text-right tabular-nums", rendu: (c) => montant(c.payment_amount, c.currency) },
    { cle: "taux", entete: "Taux", className: "text-right tabular-nums", rendu: (c) => pourcentage(c.rate) },
    {
      cle: "montant",
      entete: "Commission",
      tri: "montant",
      className: "text-right tabular-nums",
      rendu: (c) => <span className={c.kind === "reversal" ? "font-semibold text-destructive" : "font-semibold"}>{montant(c.amount, c.currency)}</span>,
    },
  ];

  return (
    <div className="space-y-3">
      <BarreOutils
        total={lecture.data?.count}
        unite={["ligne", "lignes"]}
        actions={
          <>
            <MoisEtDevise mois={month} onMois={(v) => liste.filtrer("month", v)} devise={currency} onDevise={(v) => liste.filtrer("currency", v)} devises={devises} />
            {hasPlatformPermission("exports.run") && <MenuExport chemin="/partners/admin/commissions/export/" filtres={document} />}
          </>
        }
        filtres={
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <PucesFiltres libelle="Source de la commission" valeur={origin} onChange={(v) => liste.filtrer("origin", v)} options={SOURCES_COMMISSION} />
            <PucesFiltres libelle="Nature de la ligne" valeur={kind} onChange={(v) => liste.filtrer("kind", v)} options={GENRES} />
          </div>
        }
      />
      {lecture.isError ? (
        <EtatVide titre="Les commissions n'ont pas pu être lues" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Commissions"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(c) => c.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={Coins}
              titre="Aucune commission"
              description="Une commission naît d'un paiement Mobile Money confirmé sur une boutique rattachée."
              filtre={liste.filtre}
              onEffacer={liste.effacer}
            />
          }
          carte={(c) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <Personne taille="sm" nom={c.creditor.name} detail={`${titreDeLaLigne(c)} · ${sourceDeLaLigne(c)}`} />
                <span className={c.kind === "reversal" ? "font-semibold tabular-nums text-destructive" : "font-semibold tabular-nums"}>
                  {montant(c.amount, c.currency)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="capitalize">{moisLisible(c.month)}</span>
                <span className="tabular-nums">
                  {pourcentage(c.rate)} de {montant(c.payment_amount, c.currency)}
                </span>
              </div>
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}
    </div>
  );
}

const ETATS_VERSEMENT = [
  { valeur: "tous", libelle: "Tous" },
  { valeur: "actif", libelle: "Valides" },
  { valeur: "annule", libelle: "Annulés" },
];

function OngletVersements({ filtres, devises }: { filtres: Filtres; devises: string[] }) {
  const { hasPlatformPermission } = useAdminPermissions();
  const peutVerser = hasPlatformPermission("partner_payouts.create");
  const liste = useListe({ filtres: { etat: "tous", month: "", currency: "" } });
  const lecture = useLecture<Page<Versement>>("/partners/admin/versements/", { ...filtres, ...liste.params }, true, { garderPrecedent: true });
  const ecrire = useEcriture();
  const [aAnnuler, setAAnnuler] = useState<Versement | null>(null);
  const { etat, month, currency } = liste.filtres;
  const document = { ...filtres, etat: etat === "tous" ? undefined : etat, month: month || undefined, currency: currency || undefined };

  const colonnes: Colonne<Versement>[] = [
    {
      cle: "date",
      entete: "Date",
      tri: "date",
      rendu: (v) => (
        <div className="text-sm">
          {jourCourt(v.paid_on)}
          {v.reference && <div className="font-mono text-xs text-muted-foreground">{v.reference}</div>}
        </div>
      ),
    },
    { cle: "beneficiaire", entete: "Bénéficiaire", rendu: (v) => <Personne taille="sm" nom={v.creditor.name} detail={v.creditor.type === "partner" ? "Partenaire" : "Agent"} /> },
    {
      cle: "payeur",
      entete: "Payé par",
      rendu: (v) => (
        <div className="space-y-1 text-sm">
          <span>{v.debtor ? v.debtor.name : "Vente Facile"}</span>
          {v.on_behalf && (
            <div>
              <Pastille ton="attention">Pour le compte du partenaire</Pastille>
            </div>
          )}
        </div>
      ),
    },
    { cle: "moyen", entete: "Moyen", rendu: (v) => <span className="text-sm">{MOYENS[v.method] ?? (v.method || "-")}</span> },
    {
      cle: "montant",
      entete: "Montant",
      tri: "montant",
      className: "text-right tabular-nums",
      rendu: (v) =>
        v.is_cancelled ? (
          <div>
            <span className="text-muted-foreground line-through">{montant(v.amount, v.currency)}</span>
            <div>
              <Pastille>Annulé</Pastille>
            </div>
          </div>
        ) : (
          <span className="font-semibold">{montant(v.amount, v.currency)}</span>
        ),
    },
    {
      cle: "actions",
      entete: <span className="sr-only">Actions</span>,
      className: "w-10 text-right",
      rendu: (v) =>
        peutVerser &&
        !v.is_cancelled && (
          <MenuLigne libelle={`Actions pour le versement à ${v.creditor.name}`} actions={[{ libelle: "Annuler ce versement", icone: Ban, destructif: true, onSelect: () => setAAnnuler(v) }]} />
        ),
    },
  ];

  return (
    <div className="space-y-3">
      <BarreOutils
        total={lecture.data?.count}
        unite={["versement", "versements"]}
        actions={
          <>
            <MoisEtDevise mois={month} onMois={(v) => liste.filtrer("month", v)} devise={currency} onDevise={(v) => liste.filtrer("currency", v)} devises={devises} />
            {hasPlatformPermission("exports.run") && <MenuExport chemin="/partners/admin/versements/export/" filtres={document} />}
          </>
        }
        filtres={<PucesFiltres libelle="État du versement" valeur={etat} onChange={(v) => liste.filtrer("etat", v)} options={ETATS_VERSEMENT} />}
      />
      {lecture.isError ? (
        <EtatVide titre="Les versements n'ont pas pu être lus" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Versements"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(v) => v.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide icone={HandCoins} titre="Aucun versement" description="Un versement s'enregistre depuis l'onglet « Restes à verser »." filtre={liste.filtre} onEffacer={liste.effacer} />
          }
          carte={(v) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <Personne taille="sm" nom={v.creditor.name} detail={`le ${jourCourt(v.paid_on)} · ${v.debtor ? v.debtor.name : "Vente Facile"}`} />
                <span className={v.is_cancelled ? "tabular-nums text-muted-foreground line-through" : "font-semibold tabular-nums"}>
                  {montant(v.amount, v.currency)}
                </span>
              </div>
              {(v.on_behalf || v.is_cancelled) && (
                <div className="flex flex-wrap gap-1.5">
                  {v.on_behalf && <Pastille ton="attention">Pour le compte du partenaire</Pastille>}
                  {v.is_cancelled && <Pastille>Annulé : {v.cancel_reason}</Pastille>}
                </div>
              )}
              {peutVerser && !v.is_cancelled && (
                <Button variant="outline" size="sm" className="w-full" onClick={() => setAAnnuler(v)}>
                  Annuler ce versement
                </Button>
              )}
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}
      <ConfirmDialog
        open={Boolean(aAnnuler)}
        onOpenChange={(o) => !o && setAAnnuler(null)}
        title="Annuler ce versement"
        entityName={aAnnuler ? `${aAnnuler.creditor.name}, ${montant(aAnnuler.amount, aAnnuler.currency)}` : undefined}
        description="Le montant redevient dû. L'annulation compte dans le mois courant : un relevé déjà arrêté ne change pas."
        confirmLabel="Annuler le versement"
        destructive
        reason="required"
        onConfirm={(motif) =>
          new Promise<boolean>((resolve) =>
            ecrire.mutate(
              { methode: "POST", chemin: `/partners/admin/versements/${aAnnuler?.id}/annuler/`, corps: { reason: motif } },
              {
                onSuccess: () => {
                  toast.success("Versement annulé.");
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

function OngletReleves({ filtres }: { filtres: Filtres }) {
  const liste = useListe({ filtres: { month: "" } });
  const lecture = useLecture<Page<Releve>>("/partners/admin/releves/", { ...filtres, ...liste.params }, true, { garderPrecedent: true });

  const colonnes: Colonne<Releve>[] = [
    { cle: "mois", entete: "Mois", tri: "mois", rendu: (r) => <span className="text-sm capitalize">{moisLisible(r.month)}</span> },
    { cle: "beneficiaire", entete: "Bénéficiaire", rendu: (r) => <Personne taille="sm" nom={r.creditor.name} detail={r.creditor.type === "partner" ? "Partenaire" : "Agent"} /> },
    { cle: "ouverture", entete: "Ouverture", className: "text-right tabular-nums", rendu: (r) => montant(r.opening, r.currency) },
    {
      cle: "gagne",
      entete: "Gagné",
      className: "text-right tabular-nums",
      rendu: (r) => montant(sommeDecimale(r.commissions, r.catch_up, r.reversals), r.currency),
    },
    { cle: "verse", entete: "Versé", className: "text-right tabular-nums", rendu: (r) => montant(r.payouts, r.currency) },
    { cle: "cloture", entete: "Clôture", tri: "cloture", className: "text-right tabular-nums", rendu: (r) => <span className="font-semibold">{montant(r.closing, r.currency)}</span> },
  ];

  return (
    <div className="space-y-3">
      <BarreOutils
        total={lecture.data?.count}
        unite={["relevé", "relevés"]}
        actions={<MoisEtDevise mois={liste.filtres.month} onMois={(v) => liste.filtrer("month", v)} />}
      />
      {lecture.isError ? (
        <EtatVide titre="Les relevés n'ont pas pu être lus" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Relevés mensuels"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(r) => r.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={BookOpenCheck}
              titre="Aucun relevé"
              description="Les relevés s'arrêtent le 1er de chaque mois, pour le mois écoulé."
              filtre={liste.filtre}
              onEffacer={liste.effacer}
            />
          }
          carte={(r) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <Personne taille="sm" nom={r.creditor.name} detail={moisLisible(r.month)} />
                <span className="text-right">
                  <span className="block text-xs text-muted-foreground">Clôture</span>
                  <span className="font-semibold tabular-nums">{montant(r.closing, r.currency)}</span>
                </span>
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                Ouverture {montant(r.opening, r.currency)} · gagné {montant(sommeDecimale(r.commissions, r.catch_up, r.reversals), r.currency)} · versé{" "}
                {montant(r.payouts, r.currency)}
              </p>
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}
    </div>
  );
}
