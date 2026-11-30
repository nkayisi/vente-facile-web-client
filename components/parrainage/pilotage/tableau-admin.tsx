"use client";

/**
 * Le tableau de bord du parrainage, côté administration : tout le module, ou un
 * partenaire, ou un agent (la « Vue d'ensemble » de sa fiche). Un seul
 * composant, une seule route serveur : les trois ne peuvent pas compter
 * différemment.
 *
 * ⚠ La période vit dans l'adresse (`?periode=`) et part au serveur : les seaux,
 * la période précédente et les comparaisons sont les siens.
 */
import {
  Activity,
  BadgePercent,
  Coins,
  Handshake,
  HandCoins,
  Landmark,
  Store,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";

import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { Personne } from "@/components/parrainage/commun/personne";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { compte, montant } from "@/lib/admin/format";
import { ecartEnPoints, evolution, pourCent, precedenteDe } from "@/lib/parrainage/periodes";
import type { MontantCompare, MontantDevise, TableauAdmin } from "@/lib/parrainage/types";
import { messageDe, useLecture } from "@/lib/parrainage/use-parrainage";

import { CarteARelancer } from "./carte-a-relancer";
import { CarteEstimation } from "./carte-estimation";
import { CarteAttention } from "./carte-attention";
import { CarteDemarchage } from "./carte-demarchage";
import { Classement } from "./classement";
import { Entonnoir } from "./entonnoir";
import { Evolution } from "./evolution";
import { GraphiqueFinance } from "./graphique-finance";
import { GraphiqueComptes } from "./graphique-comptes";
import { RangeeMateriel } from "./rangee-materiel";
import { SelecteurPeriode } from "./selecteur-periode";
import { TuileKpi } from "./tuile-kpi";
import { usePeriode } from "./use-periode";

function lignesMontants(liste: MontantCompare[] | undefined, precedente: string) {
  return (liste ?? []).map((m) => ({
    cle: m.currency,
    valeur: montant(m.value, m.currency),
    evolution: <Evolution lecture={evolution(m.variation, m.value, precedente)} />,
  }));
}

function MontantsParDevise({ liste, vide = "Rien" }: { liste: MontantDevise[] | undefined; vide?: string }) {
  if (!liste?.length) return <span className="text-muted-foreground">{vide}</span>;
  return (
    <>
      {liste.map((m) => (
        <span key={m.currency} className="block font-semibold tabular-nums">
          {montant(m.amount, m.currency)}
        </span>
      ))}
    </>
  );
}

export function TableauDeBordAdmin({ partner, agent, demandes }: { partner?: string; agent?: string; demandes?: number }) {
  const [periode, setPeriode] = usePeriode();
  const lecture = useLecture<TableauAdmin>(
    "/partners/admin/tableau-de-bord/",
    { periode, partner, agent },
    true,
    { garderPrecedent: true },
  );
  const t = lecture.data;
  const charge = lecture.isLoading;
  const precedente = precedenteDe(periode);
  const grain = t?.period.grain ?? "jour";
  const global = !partner && !agent;

  if (lecture.isError) {
    return <EtatVide titre="Le tableau de bord n'a pas pu être lu" description={messageDe(lecture.error)} />;
  }

  const k = t?.kpis;
  return (
    <div className={lecture.isPlaceholderData ? "space-y-4 opacity-70 transition-opacity" : "space-y-4"} aria-busy={lecture.isFetching || undefined}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {t ? `Du ${new Date(`${t.period.start}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} à aujourd'hui, comparé ${precedente}.` : " "}
        </p>
        <SelecteurPeriode valeur={periode} onChange={setPeriode} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TuileKpi
          titre="Boutiques inscrites"
          icone={Store}
          chargement={charge}
          valeur={k ? String(k.shops_registered.value) : undefined}
          evolution={k && <Evolution lecture={evolution(k.shops_registered.variation, k.shops_registered.value, precedente)} />}
          aide="Inscrites avec un code ou par le réseau."
        />
        <TuileKpi
          titre="Boutiques qui ont payé"
          icone={Wallet}
          chargement={charge}
          valeur={k ? String(k.shops_paying.value) : undefined}
          evolution={k && <Evolution lecture={evolution(k.shops_paying.variation, k.shops_paying.value, precedente)} />}
          aide={k ? `dont ${compte(k.first_payments.value, "premier paiement", "premiers paiements")}` : undefined}
        />
        <TuileKpi
          titre="Inscrites qui ont payé"
          icone={BadgePercent}
          chargement={charge}
          valeur={k ? pourCent(k.conversion.value) : undefined}
          evolution={k && <Evolution lecture={ecartEnPoints(k.conversion.points, precedente)} />}
          aide={k ? `${k.conversion.converted} sur ${compte(k.conversion.registered, "boutique inscrite", "boutiques inscrites")}` : undefined}
        />
        <TuileKpi
          titre="Boutiques qui vendent"
          icone={Activity}
          chargement={charge}
          valeur={k ? String(k.active_shops.value) : undefined}
          aide={k ? `Ont vendu ces 30 derniers jours, sur ${compte(k.active_shops.open, "boutique", "boutiques")}` : undefined}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <TuileKpi
          titre={global ? "Commissions du réseau" : "Commissions gagnées"}
          icone={Coins}
          chargement={charge}
          lignes={lignesMontants(t?.money.commissions, precedente)}
          aide="Contrepassations déduites."
        />
        <TuileKpi titre="Versements effectués" icone={HandCoins} chargement={charge} lignes={lignesMontants(t?.money.payouts, precedente)} />
        <TuileKpi
          titre="Abonnements encaissés"
          icone={Landmark}
          chargement={charge}
          lignes={lignesMontants(t?.money.collected, precedente)}
          aide="Par Vente Facile : paiements Mobile Money confirmés des boutiques rattachées."
        />
        <CarteEstimation estimation={t?.estimate} public="admin" chargement={charge} />
      </div>

      <RangeeMateriel
        materiel={t?.equipment}
        commissions={t?.money.commissions_by_origin?.equipment}
        precedente={precedente}
        chargement={charge}
        titreCommissions={global ? "Commissions du réseau sur le matériel" : "Commissions sur le matériel"}
      />

      <CarteARelancer
        resume={t?.relances}
        lienTout={`/admin/parrainage/etablissements?onglet=relancer${partner ? `&partner=${partner}` : agent ? `&agent=${agent}` : ""}`}
        avecAgent={!agent}
        avecPartenaire={global}
      />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <GraphiqueComptes seaux={t?.series.buckets} grain={grain} inscrites={t?.series.shops_registered} payantes={t?.series.shops_paying} chargement={charge} />
        </div>
        <div className="space-y-3">
          <Entonnoir donnees={t?.funnel} chargement={charge} />
          <CarteDemarchage comptes={t?.prospects} chargement={charge} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <GraphiqueFinance
            titre="Commissions et versements"
            description="Commissions du réseau et versements effectués, dans une devise."
            seaux={t?.series.buckets}
            grain={grain}
            chargement={charge}
            series={[
              { cle: "commissions", libelle: "Commissions", couleur: "var(--chart-1)", parDevise: t?.series.commissions },
              { cle: "versements", libelle: "Versements", couleur: "var(--chart-2)", parDevise: t?.series.payouts },
            ]}
          />
        </div>
        {global ? (
          <div className="space-y-3">
            <CarteRestes
              titre="Restes à verser"
              lignes={[
                { libelle: "À verser par Vente Facile", liste: t?.money.due_now?.platform },
                { libelle: "À payer par les partenaires à leurs agents", liste: t?.money.due_now?.partners },
              ]}
              chargement={charge}
              lien="/admin/parrainage/finance"
            />
            <CarteAttention anomalies={t?.attention?.anomalies_open} contrats={t?.attention?.contracts_ending} demandes={demandes} chargement={charge} />
          </div>
        ) : partner ? (
          <CarteRestes
            titre="Restes à verser"
            lignes={[
              { libelle: "À lui verser", liste: t?.money.due_to_me },
              { libelle: "Qu'il doit à ses agents", liste: t?.money.due_to_agents },
            ]}
            chargement={charge}
            lien={`/admin/parrainage/finance?partner=${partner}`}
          />
        ) : (
          <CarteRestes
            titre="Reste dû"
            lignes={[{ libelle: "À lui verser", liste: t?.money.due_now?.to_me }]}
            chargement={charge}
            lien={`/admin/parrainage/finance?agent=${agent}`}
          />
        )}
      </div>

      {global && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Classement titre="Meilleurs partenaires" icone={Handshake} membres={t?.leaderboard?.partners} chargement={charge} lienDe={(m) => `/admin/parrainage/partenaires/${m.id}`} />
          <Classement titre="Meilleurs agents" icone={UserCheck} membres={t?.leaderboard?.agents} chargement={charge} lienDe={(m) => `/admin/parrainage/agents/${m.id}`} />
        </div>
      )}

      {partner && t?.team && <CarteEquipe equipe={t.team} />}
    </div>
  );
}

function CarteRestes({
  titre,
  lignes,
  chargement,
  lien,
}: {
  titre: string;
  lignes: Array<{ libelle: string; liste: MontantDevise[] | undefined }>;
  chargement?: boolean;
  lien: string;
}) {
  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <CardTitle className="text-base">{titre}</CardTitle>
        <Link href={lien} className="text-sm font-medium text-primary hover:underline">
          Voir les finances
        </Link>
      </CardHeader>
      <CardContent className="space-y-3">
        {chargement ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          lignes.map((l) => (
            <div key={l.libelle} className="flex items-start justify-between gap-3 text-sm">
              <span className="text-muted-foreground">{l.libelle}</span>
              <span className="text-right">
                <MontantsParDevise liste={l.liste} />
              </span>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function CarteEquipe({ equipe }: { equipe: NonNullable<TableauAdmin["team"]> }) {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="h-4 w-4 text-primary" aria-hidden /> Son équipe
        </CardTitle>
        <CardDescription>Ce que chaque agent a fait sur la période, et ce que le partenaire lui doit.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {!equipe.length ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Ce partenaire n&apos;a pas encore d&apos;agent.</p>
        ) : (
          <ul className="divide-y">
            {equipe.map((a) => (
              <li key={a.id}>
                <Link href={`/admin/parrainage/agents/${a.id}`} className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center">
                  <Personne nom={a.name} detail={compte(a.shops_open, "boutique rattachée", "boutiques rattachées")} className="sm:flex-1" />
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <CodeParrainage code={a.code} />
                    {!a.is_active && <Pastille>Désactivé</Pastille>}
                    <Pastille ton="info">{compte(a.shops_registered, "inscrite", "inscrites")}</Pastille>
                    <Pastille ton="succes">{compte(a.shops_paying, "a payé", "ont payé")}</Pastille>
                  </div>
                  <div className="text-right text-sm sm:w-32">
                    <span className="block text-xs text-muted-foreground">Dû</span>
                    <MontantsParDevise liste={a.due} vide="-" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
