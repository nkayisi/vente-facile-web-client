"use client";

/**
 * Mes finances : un résumé (ce qu'on me doit, ce que j'ai gagné, ce que j'ai
 * reçu ; pour un partenaire, ce qu'il doit à ses agents), puis des onglets
 * dans l'adresse (`?onglet=`) : commissions, mes agents (partenaire),
 * demandes de versement, versements, relevés.
 *
 * ⚠ CHAQUE DEVISE A SA LIGNE, aucun total ne mêle un franc et un dollar.
 * ⚠ L'AGENT NE VOIT NI TAUX, NI ASSIETTE, NI MONTANT DE PAIEMENT : le serveur
 *   ne les lui envoie pas (le montant d'un paiement est l'assiette d'un agent
 *   direct).
 */
import { ArrowDownLeft, ArrowUpRight, FileText, HandCoins, Inbox, PiggyBank, Receipt, Undo2, Users, Wallet } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { useOnglet } from "@/components/parrainage/commun/use-onglet";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { Personne } from "@/components/parrainage/commun/personne";
import { DialogueVersement, type DemandeVersement } from "@/components/parrainage/dialogue-versement";
import { MenuExport } from "@/components/parrainage/menu-export";
import { OngletDemandesEspace } from "@/components/parrainage/espace/demandes";
import { useMoi } from "@/components/parrainage/espace/moi";
import { TuileKpi } from "@/components/parrainage/pilotage/tuile-kpi";
import { LexiqueDesChiffres } from "@/components/parrainage/espace/lexique-chiffres";
import { LEXIQUE } from "@/lib/parrainage/lexique";
import { Soldes } from "@/components/parrainage/soldes";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { MenuLigne } from "@/components/parrainage/tableau/menu-ligne";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { montant, pourcentage } from "@/lib/admin/format";
import { jourCourt } from "@/lib/parrainage/dates";
import { GENRES_DE_LIGNE } from "@/lib/parrainage/libelles";
import { estPositif, sommeDecimale, totauxParDevise } from "@/lib/parrainage/montants";
import { relevesParMois } from "@/lib/parrainage/releves";
import type { Commission, Page, Releve, SoldesEspace, Versement } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";
import { sourceDeLaLigne, titreDeLaLigne, verbeDuPaiement } from "@/lib/parrainage/commissions";
import { useListe } from "@/lib/parrainage/use-liste";
import { cn } from "@/lib/utils";

const ONGLETS = ["commissions", "agents", "demandes", "versements", "releves"] as const;

function moisLisible(iso: string) {
  const texte = new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

function Squelettes({ n = 3 }: { n?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  );
}

export default function PageFinance() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <Finance />
    </Suspense>
  );
}

function Finance() {
  const moi = useMoi();
  const partenaire = moi.role === "partenaire";
  const valides = partenaire ? ONGLETS : ONGLETS.filter((o) => o !== "agents");
  const [onglet, setOnglet] = useOnglet(valides, "commissions");
  const soldes = useLecture<SoldesEspace>("/partners/espace/soldes/");
  const ecrire = useEcriture();
  const [demande, setDemande] = useState<(DemandeVersement & { agent: string }) | null>(null);
  // Le compteur de l'onglet, pour un partenaire : ce que ses agents attendent de lui.
  const aRegler = useLecture<Page<unknown>>(
    "/partners/espace/demandes-versement/",
    { sens: "a_regler", statut: "pending", page_size: 1 },
    partenaire,
  );

  const mien = soldes.data?.mine ?? [];
  const lignes = (cle: "due" | "earned" | "paid") =>
    mien.filter((s) => estPositif(s[cle])).map((s) => ({ cle: s.currency, valeur: montant(s[cle], s.currency) }));
  const dusAuxAgents = totauxParDevise(
    (soldes.data?.owed_to_agents ?? []).flatMap((a) => a.balances.map((b) => ({ currency: b.currency, montant: b.due }))),
  ).filter((t) => estPositif(t.total));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Mes finances</h1>
        <p className="text-sm text-muted-foreground">
          {moi.role === "agent" && moi.partner
            ? `Vos commissions vous sont versées par ${moi.partner.name}.`
            : "Une commission est due dès que le paiement de la boutique est confirmé par l'opérateur."}
        </p>
      </div>

      {soldes.isError ? (
        <EtatVide titre="Vos soldes n'ont pas pu être lus" description={messageDe(soldes.error)} />
      ) : (
        <div className={cn("grid grid-cols-2 gap-3", partenaire ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
          <TuileKpi
            titre={LEXIQUE.reste_a_recevoir.titre}
            icone={PiggyBank}
            lignes={lignes("due")}
            vide="Rien"
            chargement={soldes.isLoading}
            aide="Gagné, pas encore versé."
            className="col-span-2 lg:col-span-1"
          />
          <TuileKpi
            titre={LEXIQUE.commissions.titre}
            icone={HandCoins}
            lignes={lignes("earned")}
            vide="Rien encore"
            chargement={soldes.isLoading}
            aide="Depuis le début."
          />
          <TuileKpi
            titre={LEXIQUE.deja_recu.titre}
            icone={Wallet}
            lignes={lignes("paid")}
            vide="Aucun versement"
            chargement={soldes.isLoading}
            aide="Depuis le début."
          />
          {partenaire && (
            <TuileKpi
              titre={LEXIQUE.a_payer_agents.titre}
              icone={Users}
              lignes={dusAuxAgents.map((t) => ({ cle: t.currency, valeur: montant(t.total, t.currency) }))}
              vide="Rien"
              chargement={soldes.isLoading}
              aide="Leur part, pas encore versée."
              className="col-span-2 lg:col-span-1"
            />
          )}
        </div>
      )}

      <div className="-mt-1 flex justify-end">
        <LexiqueDesChiffres />
      </div>

      <Tabs value={onglet} onValueChange={setOnglet} className="space-y-4">
        <TabsList className="h-auto w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="commissions" className="gap-1.5">
            <Receipt className="h-4 w-4" aria-hidden /> Commissions
          </TabsTrigger>
          {partenaire && (
            <TabsTrigger value="agents" className="gap-1.5">
              <Users className="h-4 w-4" aria-hidden /> Mes agents
            </TabsTrigger>
          )}
          <TabsTrigger value="demandes" className="gap-1.5">
            <Inbox className="h-4 w-4" aria-hidden /> Demandes
            {partenaire && Boolean(aRegler.data?.count) && (
              <span className="ml-0.5 rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-primary-foreground tabular-nums">
                {aRegler.data?.count}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="versements" className="gap-1.5">
            <Wallet className="h-4 w-4" aria-hidden /> Versements
          </TabsTrigger>
          <TabsTrigger value="releves" className="gap-1.5">
            <FileText className="h-4 w-4" aria-hidden /> Relevés
          </TabsTrigger>
        </TabsList>
        <TabsContent value="commissions">
          <OngletCommissions sens="mien" />
        </TabsContent>
        {partenaire && (
          <TabsContent value="agents" className="space-y-4">
            <OngletAgents soldes={soldes.data} chargement={soldes.isLoading} onVerser={setDemande} />
            <OngletCommissions sens="du" />
          </TabsContent>
        )}
        <TabsContent value="demandes">
          <OngletDemandesEspace mien={mien} chargement={soldes.isLoading} />
        </TabsContent>
        <TabsContent value="versements">
          <OngletVersements />
        </TabsContent>
        <TabsContent value="releves">
          <OngletReleves />
        </TabsContent>
      </Tabs>

      {demande && (
        <DialogueVersement
          demande={demande}
          enCours={ecrire.isPending}
          onFermer={() => setDemande(null)}
          onValider={(v) =>
            ecrire.mutate(
              { methode: "POST", chemin: "/partners/espace/versements/", corps: { agent: demande.agent, ...v } },
              {
                onSuccess: () => {
                  toast.success("Versement enregistré : l'agent en est prévenu.");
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

/** Ce que le partenaire doit à chacun de ses agents, et le geste de leur verser. */
function OngletAgents({
  soldes,
  chargement,
  onVerser,
}: {
  soldes: SoldesEspace | undefined;
  chargement: boolean;
  onVerser: (d: DemandeVersement & { agent: string }) => void;
}) {
  if (chargement) return <Squelettes n={2} />;
  const agents = soldes?.owed_to_agents ?? [];
  if (!agents.length) {
    return (
      <Card>
        <EtatVide icone={Users} titre="Rien à verser à vos agents" description="Leur part apparaît ici dès qu'une boutique qu'ils ont amenée paie." />
      </Card>
    );
  }
  return (
    <Card className="gap-0 divide-y py-0">
      {agents.map((ligne) => (
        <div key={ligne.agent.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <Personne nom={ligne.agent.name} className="sm:w-52" />
          <div className="min-w-0 flex-1">
            <Soldes valeurs={ligne.balances} />
          </div>
          {/* Ce qu'il doit à ses agents reste dû après son contrat : le geste reste ouvert. */}
          <div className="flex flex-wrap gap-2">
            {ligne.balances
              .filter((b) => estPositif(b.due))
              .map((b) => (
                <Button
                  key={b.currency}
                  size="sm"
                  onClick={() => onVerser({ agent: ligne.agent.id, beneficiaire: ligne.agent.name, devise: b.currency, reste: b.due })}
                >
                  <ArrowUpRight className="h-4 w-4" aria-hidden /> Verser {b.currency}
                </Button>
              ))}
          </div>
        </div>
      ))}
    </Card>
  );
}

const TRIS_COMMISSIONS = [
  { valeur: "recentes", libelle: "Les plus récentes", tri: "" },
  { valeur: "montant", libelle: "Les plus grosses", tri: "-montant" },
  { valeur: "mois", libelle: "Par mois", tri: "-mois" },
] as const;

function OngletCommissions({ sens }: { sens: "mien" | "du" }) {
  const moi = useMoi();
  const partenaire = moi.role === "partenaire";
  const liste = useListe({ filtres: { ordre: "recentes" } });
  const tri = TRIS_COMMISSIONS.find((t) => t.valeur === liste.filtres.ordre)?.tri ?? "";
  const lecture = useLecture<Page<Commission>>(
    "/partners/espace/commissions/",
    { page: liste.params.page, sens: sens === "du" ? "du" : undefined, tri: tri || undefined },
    true,
    { garderPrecedent: true },
  );
  const lignes = lecture.data?.results ?? [];

  return (
    <div className="space-y-3">
      <BarreOutils
        total={lecture.data?.count}
        unite={sens === "du" ? ["part due à un agent", "parts dues aux agents"] : ["commission", "commissions"]}
        actions={
          <Select value={liste.filtres.ordre} onValueChange={(v) => liste.filtrer("ordre", v)}>
            <SelectTrigger className="h-9 w-full sm:w-48" aria-label="Trier">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TRIS_COMMISSIONS.map((t) => (
                <SelectItem key={t.valeur} value={t.valeur}>
                  {t.libelle}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {lecture.isLoading && <Squelettes />}
      {lecture.isError && <EtatVide titre="Les commissions n'ont pas pu être lues" description={messageDe(lecture.error)} />}
      {lecture.data && !lignes.length && (
        <Card>
          <EtatVide
            icone={Receipt}
            titre={sens === "du" ? "Aucune part due à vos agents" : "Aucune commission pour l'instant"}
            description="Une commission naît quand une de mes boutiques paie son abonnement par Mobile Money."
          />
        </Card>
      )}
      {lignes.length > 0 && (
        <Card className={cn("gap-0 divide-y py-0", lecture.isPlaceholderData && "opacity-60")}>
          {lignes.map((c) => {
            const negatif = c.amount.startsWith("-");
            return (
              <div key={c.id} className="flex items-start gap-3 p-4">
                <span
                  className={cn(
                    "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full",
                    negatif ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success",
                  )}
                >
                  {negatif ? <Undo2 className="h-4 w-4" aria-hidden /> : <ArrowDownLeft className="h-4 w-4" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate font-medium">{titreDeLaLigne(c)}</p>
                  <p className="text-xs text-muted-foreground">
                    {sourceDeLaLigne(c)} · {verbeDuPaiement(c).toLowerCase()} {jourCourt(c.paid_at)}
                    {partenaire && c.payment_amount ? ` · ${montant(c.payment_amount, c.currency)}` : ""}
                    {partenaire && c.rate ? ` à ${pourcentage(c.rate)}` : ""}
                    {sens === "du" ? ` · pour ${c.creditor.name}` : ""}
                  </p>
                  {c.kind !== "normal" && (
                    <Pastille ton={c.kind === "reversal" ? "danger" : "info"}>{GENRES_DE_LIGNE[c.kind] ?? c.kind}</Pastille>
                  )}
                </div>
                <p className={cn("shrink-0 font-semibold tabular-nums", negatif && "text-destructive")}>{montant(c.amount, c.currency)}</p>
              </div>
            );
          })}
        </Card>
      )}
      {lecture.data && lecture.data.count > 0 && <AdminPagination page={liste.page} total={lecture.data.count} onPage={liste.setPage} />}
    </div>
  );
}

function OngletVersements() {
  const moi = useMoi();
  const partenaire = moi.role === "partenaire";
  const liste = useListe({ filtres: { sens: "tous" } });
  const lecture = useLecture<Page<Versement>>(
    "/partners/espace/versements/",
    { page: liste.params.page, sens: partenaire ? liste.params.sens : undefined },
    true,
    { garderPrecedent: true },
  );
  const ecrire = useEcriture();
  const [aAnnuler, setAAnnuler] = useState<Versement | null>(null);
  const lignes = lecture.data?.results ?? [];

  return (
    <div className="space-y-3">
      <BarreOutils
        total={lecture.data?.count}
        unite={["versement", "versements"]}
        filtres={
          partenaire && (
            <PucesFiltres
              libelle="Sens"
              valeur={liste.filtres.sens}
              onChange={(v) => liste.filtrer("sens", v)}
              options={[
                { valeur: "tous", libelle: "Tous" },
                { valeur: "recus", libelle: "Reçus" },
                { valeur: "verses", libelle: "Versés à mes agents" },
              ]}
            />
          )
        }
      />
      {lecture.isLoading && <Squelettes />}
      {lecture.isError && <EtatVide titre="Les versements n'ont pas pu être lus" description={messageDe(lecture.error)} />}
      {lecture.data && !lignes.length && (
        <Card>
          <EtatVide icone={Wallet} titre="Aucun versement pour l'instant" description="Chaque versement enregistré apparaît ici, avec sa date et sa référence." />
        </Card>
      )}
      {lignes.length > 0 && (
        <Card className={cn("gap-0 divide-y py-0", lecture.isPlaceholderData && "opacity-60")}>
          {lignes.map((v) => {
            const recu = v.creditor.type === (partenaire ? "partner" : "agent");
            const annulable = partenaire && !recu && !v.is_cancelled;
            return (
              <div key={v.id} className="flex items-start gap-3 p-4">
                <span
                  className={cn(
                    "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full",
                    recu ? "bg-chart-2/15 text-chart-2" : "bg-primary/10 text-primary",
                  )}
                >
                  {recu ? <ArrowDownLeft className="h-4 w-4" aria-hidden /> : <ArrowUpRight className="h-4 w-4" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-medium">{recu ? `Reçu de ${v.debtor?.name ?? "Vente Facile"}` : `Versé à ${v.creditor.name}`}</p>
                  <p className="text-xs text-muted-foreground">
                    Le {jourCourt(v.paid_on)}
                    {v.reference ? ` · réf. ${v.reference}` : ""}
                    {v.on_behalf ? " · par Vente Facile, pour le compte du partenaire" : ""}
                  </p>
                  {v.is_cancelled && (
                    <Pastille ton="danger">Annulé{v.cancel_reason ? ` : ${v.cancel_reason}` : ""}</Pastille>
                  )}
                </div>
                <div className="flex shrink-0 items-start gap-1">
                  <p className={cn("font-semibold tabular-nums", v.is_cancelled && "text-muted-foreground line-through")}>
                    {montant(v.amount, v.currency)}
                  </p>
                  {annulable && (
                    <MenuLigne
                      libelle="Actions du versement"
                      actions={[{ libelle: "Annuler ce versement", icone: Undo2, destructif: true, onSelect: () => setAAnnuler(v) }]}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}
      {lecture.data && lecture.data.count > 0 && <AdminPagination page={liste.page} total={lecture.data.count} onPage={liste.setPage} />}
      <ConfirmDialog
        open={Boolean(aAnnuler)}
        onOpenChange={(o) => !o && setAAnnuler(null)}
        title="Annuler ce versement"
        entityName={aAnnuler ? `${aAnnuler.creditor.name}, ${montant(aAnnuler.amount, aAnnuler.currency)}` : undefined}
        description="Le montant redevient dû à l'agent. Un relevé déjà arrêté ne change pas."
        confirmLabel="Annuler le versement"
        destructive
        reason="required"
        onConfirm={(motif) =>
          new Promise<boolean>((resolve) =>
            ecrire.mutate(
              { methode: "POST", chemin: `/partners/espace/versements/${aAnnuler?.id}/annuler/`, corps: { reason: motif } },
              {
                onSuccess: () => {
                  toast.success("Versement annulé.");
                  setAAnnuler(null);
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

function OngletReleves() {
  const [page, setPage] = useState(1);
  const lecture = useLecture<Page<Releve>>("/partners/espace/releves/", { page }, true, { garderPrecedent: true });
  const lignes = lecture.data?.results ?? [];
  if (lecture.isLoading) return <Squelettes />;
  if (lecture.isError) return <EtatVide titre="Les relevés n'ont pas pu être lus" description={messageDe(lecture.error)} />;
  if (!lignes.length) {
    return (
      <Card>
        <EtatVide icone={FileText} titre="Aucun relevé pour l'instant" description="Un relevé s'arrête le 1er de chaque mois, pour le mois écoulé." />
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Un relevé par mois écoulé. Le document téléchargé détaille chaque commission et chaque versement du mois.
      </p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {relevesParMois(lignes).map(({ mois, releves }) => (
          <Card key={mois} className="gap-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{moisLisible(releves[0].month)}</p>
              <MenuExport
                chemin="/partners/espace/releves/export/"
                filtres={{ month: mois }}
                taille="sm"
                libelle="Télécharger"
              />
            </div>
            {releves.map((r) => (
              <dl key={r.id} className="grid grid-cols-2 gap-x-4 gap-y-1 border-t pt-2 text-sm tabular-nums first-of-type:border-t-0 first-of-type:pt-0">
                {releves.length > 1 && (
                  <dt className="col-span-2 text-xs font-medium text-muted-foreground">{r.currency}</dt>
                )}
                <dt className="text-muted-foreground">Report</dt>
                <dd className="text-right">{montant(r.opening, r.currency)}</dd>
                <dt className="text-muted-foreground">Gagné</dt>
                <dd className="text-right">{montant(sommeDecimale(r.commissions, r.catch_up, r.reversals), r.currency)}</dd>
                <dt className="text-muted-foreground">Versé</dt>
                <dd className="text-right">{montant(r.payouts, r.currency)}</dd>
                <dt className="border-t pt-1 font-medium">Reste à la fin du mois</dt>
                <dd className="border-t pt-1 text-right font-semibold">{montant(r.closing, r.currency)}</dd>
              </dl>
            ))}
          </Card>
        ))}
      </div>
      <AdminPagination page={page} total={lecture.data?.count ?? 0} onPage={setPage} />
    </div>
  );
}
