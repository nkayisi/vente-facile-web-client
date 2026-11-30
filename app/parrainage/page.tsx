"use client";

/**
 * L'accueil de l'espace : un vrai tableau de bord, pensé pour le téléphone.
 *
 * Mon code (à dire, à partager), mes boutiques et ce qu'elles deviennent, ce
 * que j'ai gagné et reçu sur la période, ce qui m'est dû aujourd'hui ; pour le
 * partenaire, son équipe et son contrat. Une section sans donnée est ABSENTE,
 * jamais une carte vide : sur un petit écran, chaque carte doit servir.
 *
 * ⚠ L'agent ne voit ni taux, ni assiette, ni ce que son partenaire touche : sa
 * réponse serveur ne les porte pas (clés figées par un test).
 */
import { Activity, BadgePercent, CalendarClock, ClipboardList, Coins, HandCoins, Inbox, Store, Target, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { Suspense, useState } from "react";

import { Personne } from "@/components/parrainage/commun/personne";
import { CarteCode } from "@/components/parrainage/espace/carte-code";
import { LexiqueDesChiffres } from "@/components/parrainage/espace/lexique-chiffres";
import { useMoi } from "@/components/parrainage/espace/moi";
import { CarteARelancer } from "@/components/parrainage/pilotage/carte-a-relancer";
import { CarteEstimation } from "@/components/parrainage/pilotage/carte-estimation";
import { DialogueObjectif, type SujetObjectif } from "@/components/parrainage/pilotage/dialogue-objectif";
import { Entonnoir } from "@/components/parrainage/pilotage/entonnoir";
import { Evolution } from "@/components/parrainage/pilotage/evolution";
import { GraphiqueFinance } from "@/components/parrainage/pilotage/graphique-finance";
import { GraphiqueComptes } from "@/components/parrainage/pilotage/graphique-comptes";
import { BarresObjectif, ProgressionObjectifCarte } from "@/components/parrainage/pilotage/progression-objectif";
import { SelecteurPeriode } from "@/components/parrainage/pilotage/selecteur-periode";
import { RangeeMateriel } from "@/components/parrainage/pilotage/rangee-materiel";
import { TuileKpi } from "@/components/parrainage/pilotage/tuile-kpi";
import { usePeriode } from "@/components/parrainage/pilotage/use-periode";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { compte, dateHeure, montant } from "@/lib/admin/format";
import { jourCourt } from "@/lib/parrainage/dates";
import { LEXIQUE } from "@/lib/parrainage/lexique";
import { phraseDeNotification } from "@/lib/parrainage/notifications";
import { ecartEnPoints, evolution, pourCent, precedenteDe } from "@/lib/parrainage/periodes";
import type { CiblesObjectif, Evenement, MontantCompare, MontantDevise, Page, TableauEspace } from "@/lib/parrainage/types";
import { useLecture } from "@/lib/parrainage/use-parrainage";

function lignesMontants(liste: MontantCompare[] | undefined, precedente: string) {
  return (liste ?? []).map((m) => ({
    cle: m.currency,
    valeur: montant(m.value, m.currency),
    evolution: <Evolution lecture={evolution(m.variation, m.value, precedente)} />,
  }));
}

function lignesDues(liste: MontantDevise[] | undefined) {
  return (liste ?? []).map((m) => ({ cle: m.currency, valeur: montant(m.amount, m.currency) }));
}

function Accueil() {
  const moi = useMoi();
  const [periode, setPeriode] = usePeriode();
  const lecture = useLecture<TableauEspace>("/partners/espace/tableau-de-bord/", { periode }, true, { garderPrecedent: true });
  const evenements = useLecture<Page<Evenement>>("/partners/espace/evenements/", { page_size: 5 });
  const demandesAgents = useLecture<Page<unknown>>(
    "/partners/espace/demandes-versement/",
    { sens: "a_regler", statut: "pending", page_size: 1 },
    moi.role === "partenaire",
  );
  const t = lecture.data;
  const k = t?.kpis;
  const charge = lecture.isLoading;
  const precedente = precedenteDe(periode);
  const grain = t?.period.grain ?? "jour";
  const partenaire = moi.role === "partenaire";
  const prenom = moi.name.split(" ")[0] ?? moi.name;
  const contrat = t?.contract;
  const finProche = contrat?.days_left !== null && contrat?.days_left !== undefined && contrat.days_left >= 0 && contrat.days_left <= 30;
  const [objectifDe, setObjectifDe] = useState<{ sujet: SujetObjectif; actuel: CiblesObjectif | null } | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Bonjour, {prenom}</h1>
          <p className="text-sm text-muted-foreground">
            {partenaire ? "Partenaire" : moi.partner ? `Agent de ${moi.partner.name}` : "Agent de Vente Facile"}
          </p>
        </div>
        <SelecteurPeriode valeur={periode} onChange={setPeriode} />
      </div>

      {partenaire && contrat && (contrat.ended || finProche) && (
        <Card className="flex flex-row items-center gap-3 border-warning/30 bg-warning/5 p-4">
          <CalendarClock className="h-5 w-5 shrink-0 text-warning" aria-hidden />
          <p className="text-sm">
            {contrat.ended
              ? "Votre contrat est terminé : plus aucune commission n'est calculée. Contactez Vente Facile pour le prolonger."
              : `Votre contrat se termine ${contrat.days_left === 0 ? "aujourd'hui" : `dans ${compte(contrat.days_left, "jour", "jours")}`} (le ${jourCourt(contrat.end)}). Pensez à le prolonger.`}
          </p>
        </Card>
      )}

      <CarteCode />

      <CarteARelancer resume={t?.relances} lienTout="/parrainage/boutiques?onglet=relancer" avecAgent={partenaire} />

      <ProgressionObjectifCarte objectif={t?.objective} />

      {(t?.prospects?.to_follow_up ?? 0) > 0 && (
        <Link
          href="/parrainage/prospects"
          className="flex items-center gap-3 rounded-xl border border-warning/30 bg-warning/5 p-4 transition-colors hover:bg-warning/10"
        >
          <ClipboardList className="h-5 w-5 shrink-0 text-warning" aria-hidden />
          <span className="flex-1 text-sm">
            <span className="font-medium">{compte(t!.prospects.to_follow_up, "prospect à revoir", "prospects à revoir")}</span>{" "}
            aujourd&apos;hui dans votre carnet.
          </span>
          <span className="text-sm font-medium text-primary">Voir</span>
        </Link>
      )}

      {(demandesAgents.data?.count ?? 0) > 0 && (
        <Link
          href="/parrainage/finance?onglet=demandes"
          className="flex items-center gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4 transition-colors hover:bg-primary/10"
        >
          <Inbox className="h-5 w-5 shrink-0 text-primary" aria-hidden />
          <span className="flex-1 text-sm">
            <span className="font-medium">
              {compte(demandesAgents.data!.count, "demande de versement", "demandes de versement")}
            </span>{" "}
            de vos agents {demandesAgents.data!.count > 1 ? "attendent" : "attend"} votre réponse.
          </span>
          <span className="text-sm font-medium text-primary">Répondre</span>
        </Link>
      )}

      <div className={lecture.isPlaceholderData ? "space-y-4 opacity-70 transition-opacity" : "space-y-4"}>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <TuileKpi
            titre={LEXIQUE.inscrites.titre}
            icone={Store}
            chargement={charge}
            valeur={k ? String(k.shops_registered.value) : undefined}
            evolution={k && <Evolution lecture={evolution(k.shops_registered.variation, k.shops_registered.value, precedente)} />}
            aide={partenaire ? "Par moi ou mon équipe, sur la période." : "Avec mon code, sur la période."}
          />
          <TuileKpi
            titre={LEXIQUE.ont_paye.titre}
            icone={Wallet}
            chargement={charge}
            valeur={k ? String(k.shops_paying.value) : undefined}
            evolution={k && <Evolution lecture={evolution(k.shops_paying.variation, k.shops_paying.value, precedente)} />}
            aide="Au moins un abonnement payé sur la période."
          />
          <TuileKpi
            titre={LEXIQUE.part_qui_paie.titre}
            icone={BadgePercent}
            chargement={charge}
            valeur={k ? pourCent(k.conversion.value) : undefined}
            evolution={k && <Evolution lecture={ecartEnPoints(k.conversion.points, precedente)} />}
            aide={k ? `${k.conversion.converted} sur ${compte(k.conversion.registered, "boutique inscrite", "boutiques inscrites")}.` : undefined}
          />
          <TuileKpi
            titre={LEXIQUE.qui_vendent.titre}
            icone={Activity}
            chargement={charge}
            valeur={k ? String(k.active_shops.value) : undefined}
            aide={k ? `Ont vendu ces 30 derniers jours, sur ${compte(k.active_shops.open, "boutique", "boutiques")}.` : undefined}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <TuileKpi
            titre={LEXIQUE.commissions.titre}
            icone={Coins}
            chargement={charge}
            lignes={lignesMontants(t?.money.earned, precedente)}
            vide="Rien encore"
            aide="Sur la période."
          />
          <TuileKpi
            titre={LEXIQUE.deja_recu.titre}
            icone={HandCoins}
            chargement={charge}
            lignes={lignesMontants(t?.money.received, precedente)}
            vide="Aucun versement"
            aide="Versé à moi sur la période."
          />
          <TuileKpi
            titre={LEXIQUE.reste_a_recevoir.titre}
            icone={Wallet}
            chargement={charge}
            lignes={lignesDues(t?.money.due_to_me)}
            aide={
              <>
                Gagné, pas encore versé.{" "}
                <Link href="/parrainage/finance?onglet=demandes" className="text-primary hover:underline">
                  Demander un versement
                </Link>
              </>
            }
          />
          {partenaire && (
            <TuileKpi
              titre={LEXIQUE.a_payer_agents.titre}
              icone={Users}
              chargement={charge}
              lignes={lignesDues(t?.money.due_to_agents)}
              aide={
                <>
                  Leur part, pas encore versée.{" "}
                  <Link href="/parrainage/finance?onglet=agents" className="text-primary hover:underline">
                    Payer mes agents
                  </Link>
                </>
              }
            />
          )}
        </div>

        <RangeeMateriel
          materiel={t?.equipment}
          commissions={t?.money.earned_by_origin?.equipment}
          precedente={precedente}
          chargement={charge}
        />

        <div className="flex justify-end">
          <LexiqueDesChiffres />
        </div>

        <CarteEstimation estimation={t?.estimate} public={partenaire ? "partenaire" : "agent"} chargement={charge} />

        <GraphiqueComptes seaux={t?.series.buckets} grain={grain} inscrites={t?.series.shops_registered} payantes={t?.series.shops_paying} chargement={charge} />

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <GraphiqueFinance
              titre="Mes commissions et versements"
              description="Ce que j'ai gagné et ce que j'ai déjà reçu, dans une devise."
              seaux={t?.series.buckets}
              grain={grain}
              chargement={charge}
              series={[
                { cle: "gagne", libelle: LEXIQUE.commissions.titre, couleur: "var(--chart-1)", parDevise: t?.series.earned },
                { cle: "recu", libelle: LEXIQUE.deja_recu.titre, couleur: "var(--chart-2)", parDevise: t?.series.received },
              ]}
            />
          </div>
          <Entonnoir donnees={t?.funnel} chargement={charge} />
        </div>

        {partenaire && (t?.team?.length ?? 0) > 0 && (
          <Card className="gap-0 py-0">
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b py-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4 text-primary" aria-hidden /> Mon équipe
              </CardTitle>
              <Link href="/parrainage/agents" className="text-sm font-medium text-primary hover:underline">
                Gérer
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              <ul className="divide-y">
                {t!.team!.map((a) => (
                  <li key={a.id} className="space-y-2.5 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Personne nom={a.name} detail={compte(a.shops_open, "boutique", "boutiques")} className="min-w-0 flex-1" />
                      <div className="text-right text-xs">
                        <span className="block font-medium tabular-nums">{compte(a.shops_paying, "a payé", "ont payé")}</span>
                        <span className="text-muted-foreground tabular-nums">{compte(a.shops_registered, "inscrite", "inscrites")}</span>
                      </div>
                      {a.is_active && !moi.read_only && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-9 shrink-0"
                          aria-label={`Fixer l'objectif de ${a.name}`}
                          onClick={() =>
                            setObjectifDe({ sujet: { type: "agent", id: a.id, nom: a.name }, actuel: a.objective?.target ?? null })
                          }
                        >
                          <Target className="h-4 w-4" aria-hidden />
                        </Button>
                      )}
                    </div>
                    {a.objective && <BarresObjectif cibles={a.objective.target} faits={a.objective.done} compacte />}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>

      {(evenements.data?.results.length ?? 0) > 0 && (
        <Card className="gap-3">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">Dernières notifications</CardTitle>
            <Link href="/parrainage/notifications" className="text-sm font-medium text-primary hover:underline">
              Tout voir
            </Link>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {evenements.data!.results.map((e) => (
                <li key={e.id} className="flex gap-3 text-sm">
                  <span className={e.read_at ? "mt-1.5 h-2 w-2 shrink-0 rounded-full bg-muted" : "mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"} aria-hidden />
                  <span className="min-w-0">
                    <span className={e.read_at ? "" : "font-semibold"}>{phraseDeNotification(e)}</span>
                    <span className="block text-xs text-muted-foreground">{dateHeure(e.created_at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {objectifDe && (
        <DialogueObjectif
          chemin="/partners/espace/objectifs/"
          sujet={objectifDe.sujet}
          actuel={objectifDe.actuel}
          onFermer={() => setObjectifDe(null)}
        />
      )}
    </div>
  );
}

export default function PageAccueil() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <Accueil />
    </Suspense>
  );
}
