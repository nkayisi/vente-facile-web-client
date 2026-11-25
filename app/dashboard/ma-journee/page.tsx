"use client";

/**
 * « Ma journée » : ce que la journée a produit, à l'instant où on la regarde.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ TOUJOURS AUJOURD'HUI, ET PAR DÉFAUT MES PROPRES OPÉRATIONS.             │
 * │                                                                          │
 * │ Aucune période à choisir : la journée est celle du marchand, et le       │
 * │ serveur la borne lui-même. Les filtres ÉLARGISSENT : choisir son         │
 * │ entrepôt montre toute sa journée, choisir une personne montre la sienne. │
 * │ Le caissier n'a aucun filtre (`core/journee.ts`, et le serveur refuse).  │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ LA LISTE DES VENTES VIENT DE LA MÊME RÉPONSE QUE LES CHIFFRES. Elle ne
 * passe pas par `/sales/`, dont le défaut et les définitions diffèrent : la
 * liste et le total au-dessus d'elle ne peuvent pas dire deux choses.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Boxes,
  CalendarCheck,
  Clock,
  Loader2,
  Printer,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import { buildDayReport } from "@vente-facile/core/receipt";

import {
  exportMyDay,
  getMyDay,
  type MyDayReport,
} from "@/actions/reports.actions";
import { useOrganization } from "@/components/auth/organization-checker";
import { PerimeterFilters, type PerimeterValue } from "@/components/filters/perimeter-filters";
import { useCurrency } from "@/components/providers/currency-provider";
import { ExportMenu } from "@/components/shared/ExportMenu";
import { SaleStatusBadge } from "@/components/shared/SaleStatusBadge";
import { StatStrip, StatStripItem } from "@/components/shared/StatStrip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useReceiptChrome } from "@/hooks/use-receipt-chrome";
import { useReceiptPrinter } from "@/hooks/use-receipt-printer";
import { usePerimeter } from "@/hooks/use-perimeter";
import { accord } from "@/lib/accord";
import { chargeDuJeton } from "@/lib/auth/charge-du-jeton";
import { createMoneyHelpers } from "@/lib/currency";
import {
  choixVide,
  jourEnLettres,
  montreLeVendeur,
  parametresDeMaJournee,
  ticketDeLaJournee,
} from "@/lib/reports/ma-journee";
import { jourISO } from "@/lib/stock/nombres";
import { cn } from "@/lib/utils";

const PAR_PAGE = 20;

const nombre = (v: string | number | null | undefined) => {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export default function MaJourneePage() {
  const { data: session } = useSession();
  const { organization } = useOrganization();
  const { currency } = useCurrency();
  const perimetre = usePerimeter();
  const printer = useReceiptPrinter();
  const { chrome, paperWidth } = useReceiptChrome(session?.accessToken, organization);

  const jeton = session?.accessToken;
  const orgId = organization?.id;
  const idDuJeton = chargeDuJeton(jeton)?.user_id;
  const moi = typeof idDuJeton === "string" ? idDuJeton : "";

  const [choix, setChoix] = useState<PerimeterValue>({ warehouse: null, user: null });
  const [page, setPage] = useState(1);

  const params = useMemo(
    () =>
      parametresDeMaJournee(
        perimetre.membre,
        { entrepot: choix.warehouse, utilisateur: choix.user },
        moi,
      ),
    [perimetre.membre, choix.warehouse, choix.user, moi],
  );

  // Le jour fait partie de la clé : revenir sur l'onglet le lendemain matin
  // relit la nouvelle journée au lieu de montrer celle d'hier.
  const jour = jourISO();
  const requete = useQuery({
    queryKey: ["ma-journee", orgId, jour, params],
    enabled: Boolean(jeton && orgId),
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const r = await getMyDay(jeton as string, orgId as string, params);
      if (!r.success || !r.data) throw new Error(r.message || "La journée n'a pas pu être chargée.");
      return r.data;
    },
  });
  const data = requete.data;

  const money = useMemo(() => createMoneyHelpers([], currency), [currency]);
  const principal = (v: string | number) => money.money(nombre(v), data?.currency ?? money.primaryCode);

  function changerLaPortee(v: PerimeterValue) {
    setChoix(v);
    setPage(1);
  }

  function imprimerLeTicket() {
    const job = printer.begin();
    if (!data || !chrome) {
      job.abort();
      return;
    }
    job.present(buildDayReport(ticketDeLaJournee(data, chrome, session?.user?.name ?? undefined)), {
      filename: `rapport-journee-${data.date}.pdf`,
      paperWidth,
      successMessage: "Rapport de la journée",
    });
  }

  const lignes = data?.sales.lines ?? null;
  const pages = lignes ? Math.max(1, Math.ceil(lignes.length / PAR_PAGE)) : 1;
  // Les plus récentes d'abord à l'écran : c'est la dernière vente qu'on cherche.
  const visibles = lignes
    ? [...lignes].reverse().slice((page - 1) * PAR_PAGE, page * PAR_PAGE)
    : [];

  return (
    <div className="@container space-y-6">
      {/* En-tête : le titre, le jour, la portée ; puis les actions. */}
      <div className="flex flex-col gap-4 @4xl:flex-row @4xl:items-start @4xl:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-6 w-6 shrink-0 text-orange-600" />
            <h1 className="text-2xl font-bold text-gray-900">Ma journée</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {jourEnLettres(data?.date ?? jour)}
            {data && (
              <>
                {" · "}
                <span className="font-medium text-foreground">{data.scope.label}</span>
                {" · arrêtée à "}
                {data.as_of}
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => requete.refetch()}
            disabled={requete.isFetching}
            className="gap-2"
          >
            <RefreshCw className={cn("h-4 w-4", requete.isFetching && "animate-spin")} />
            Actualiser
          </Button>
          <Button
            variant="outline"
            onClick={imprimerLeTicket}
            disabled={!data || !chrome}
            className="gap-2"
          >
            <Printer className="h-4 w-4" />
            Imprimer le ticket
          </Button>
          <ExportMenu
            size="default"
            label="Rapport"
            disabled={!jeton || !orgId || !data}
            disabledReason="La journée n'est pas encore chargée"
            targets={[
              {
                key: "journee",
                label: "Rapport de la journée",
                description: "Synthèse et ventes du jour, sur la portée affichée",
                run: (format) => exportMyDay(jeton as string, orgId as string, format, params),
              },
            ]}
          />
        </div>
      </div>

      <PerimeterFilters mode="journee" value={choix} onChange={changerLaPortee} />

      {requete.isError ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-6">
            <p className="text-sm text-destructive">{(requete.error as Error).message}</p>
            {!choixVide({ entrepot: choix.warehouse, utilisateur: choix.user }) && (
              <Button variant="outline" onClick={() => changerLaPortee({ warehouse: null, user: null })}>
                Revenir à mes opérations
              </Button>
            )}
          </CardContent>
        </Card>
      ) : !data ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2">
            <Skeleton className="h-56" />
            <Skeleton className="h-56" />
          </div>
        </div>
      ) : (
        <>
          <StatStrip className="lg:grid-cols-2 @3xl:grid-cols-4 2xl:grid-cols-4">
            <StatStripItem
              icon={ShoppingCart}
              label={`Ventes (${data.sales.count})`}
              value={principal(data.sales.total)}
              hint={
                nombre(data.sales.on_credit) > 0
                  ? `dont ${principal(data.sales.on_credit)} à crédit`
                  : undefined
              }
            />
            <StatStripItem
              icon={Banknote}
              label="Encaissé net"
              value={principal(data.payments.net)}
              tone="accent"
              hint="Billets remis par les clients, moins la monnaie rendue"
            />
            <StatStripItem
              icon={Receipt}
              label={`Dépenses (${data.expenses.count})`}
              value={principal(data.expenses.total)}
            />
            <StatStripItem icon={Wallet} label="Caisse nette" value={principal(data.cash.net)} />
          </StatStrip>
          {nombre(data.sales.on_credit) > 0 && (
            <p className="-mt-3 text-sm text-warning">
              Dont {principal(data.sales.on_credit)} à crédit sur{" "}
              {data.sales.on_credit_count} {accord(data.sales.on_credit_count, "vente", "ventes")}.
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2">
            <CarteMoyens data={data} principal={principal} />
            <CarteHeures data={data} principal={principal} />
            <CarteCaisse data={data} principal={principal} />
            {data.stock && <CarteStock stock={data.stock} />}
          </div>

          {data.can_list_sales && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
                <CardTitle className="text-base">Ventes de la journée</CardTitle>
                <span className="text-sm text-muted-foreground">
                  {lignes?.length ?? 0} {accord(lignes?.length ?? 0, "vente", "ventes")}
                </span>
              </CardHeader>
              <CardContent className="space-y-3">
                {!lignes || lignes.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Aucune vente aujourd&apos;hui sur cette portée.
                  </p>
                ) : (
                  <>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-16">Heure</TableHead>
                          <TableHead>Référence</TableHead>
                          <TableHead>Client</TableHead>
                          {montreLeVendeur(data) && <TableHead>Vendeur</TableHead>}
                          <TableHead>Statut</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead className="text-right">Reste dû</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {visibles.map((v) => (
                          <TableRow key={v.id}>
                            <TableCell className="tabular-nums text-muted-foreground">{v.time}</TableCell>
                            <TableCell>
                              <Link
                                href={`/dashboard/sales/${v.id}`}
                                className="font-mono text-sm text-orange-700 hover:underline"
                              >
                                {v.reference}
                              </Link>
                            </TableCell>
                            <TableCell className="max-w-[12rem] truncate">
                              {v.customer ?? <span className="text-muted-foreground">Client anonyme</span>}
                            </TableCell>
                            {montreLeVendeur(data) && (
                              <TableCell className="max-w-[10rem] truncate">{v.seller ?? "-"}</TableCell>
                            )}
                            <TableCell>
                              <SaleStatusBadge status={v.status} />
                            </TableCell>
                            <TableCell className="text-right font-medium tabular-nums">
                              {money.money(nombre(v.total), v.currency)}
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right tabular-nums",
                                nombre(v.amount_due) > 0 ? "text-warning" : "text-muted-foreground",
                              )}
                            >
                              {nombre(v.amount_due) > 0 ? money.money(nombre(v.amount_due), v.currency) : "-"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    {pages > 1 && (
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="text-muted-foreground">
                          Page {page} sur {pages}
                        </span>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                            Précédente
                          </Button>
                          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                            Suivante
                          </Button>
                        </div>
                      </div>
                    )}
                    {data.sales.truncated && (
                      <p className="text-sm text-muted-foreground">
                        Seules les 500 ventes les plus récentes sont listées : le rapport
                        exporté et l&apos;historique des ventes les portent toutes.
                      </p>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {requete.isFetching && data && (
        <span className="sr-only" role="status">
          <Loader2 className="h-4 w-4 animate-spin" /> Actualisation
        </span>
      )}
    </div>
  );
}

type Principal = (v: string | number) => string;

function CarteMoyens({ data, principal }: { data: MyDayReport; principal: Principal }) {
  const max = Math.max(0, ...data.payments.by_method.map((m) => nombre(m.total)));
  return (
    <Card>
      <CardHeader className="space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Banknote className="h-4 w-4 text-muted-foreground" />
          Encaissé par moyen
        </CardTitle>
      </CardHeader>
      <CardContent>
        {data.payments.by_method.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun encaissement aujourd&apos;hui.</p>
        ) : (
          <ul className="space-y-3">
            {data.payments.by_method.map((m) => (
              <li key={m.method} className="space-y-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">
                    {m.method}{" "}
                    <span className="text-muted-foreground">({m.count} {accord(m.count, "règlement", "règlements")})</span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">{principal(m.total)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-success"
                    style={{ width: `${max > 0 ? Math.max(2, (nombre(m.total) / max) * 100) : 0}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        {nombre(data.payments.change) > 0 && (
          <dl className="mt-4 space-y-1 border-t pt-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Monnaie rendue</dt>
              <dd className="tabular-nums text-destructive">-{principal(data.payments.change)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="font-medium">Encaissé net</dt>
              <dd className="font-semibold tabular-nums">{principal(data.payments.net)}</dd>
            </div>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

function CarteHeures({ data, principal }: { data: MyDayReport; principal: Principal }) {
  const max = Math.max(0, ...data.hours.map((h) => nombre(h.total)));
  const vendues = data.hours.filter((h) => h.count > 0);
  // Une étiquette sur deux au-delà de douze heures : elles se chevaucheraient.
  const pas = data.hours.length > 12 ? 2 : 1;
  return (
    <Card>
      <CardHeader className="space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Clock className="h-4 w-4 text-muted-foreground" />
          Ventes heure par heure
        </CardTitle>
      </CardHeader>
      <CardContent>
        {vendues.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune vente aujourd&apos;hui.</p>
        ) : vendues.length === 1 ? (
          // ⚠ Un graphique de comparaison exige DEUX heures VENDUES : une seule
          // barre à côté de seaux vides se lit comme un défaut d'affichage. Le
          // terminal suit la même règle.
          <p className="text-sm text-muted-foreground">
            Toutes les ventes de la journée à {Number(vendues[0].hour)} h :{" "}
            {vendues[0].count} {accord(vendues[0].count, "vente", "ventes")},{" "}
            <span className="font-medium text-foreground">{principal(vendues[0].total)}</span>.
          </p>
        ) : (
          <div>
            <div className="flex h-36 items-end gap-1" role="list">
              {data.hours.map((h) => {
                const hauteur = max > 0 ? (nombre(h.total) / max) * 100 : 0;
                return (
                  <div
                    key={h.hour}
                    role="listitem"
                    className="flex h-full min-w-0 max-w-10 flex-1 flex-col justify-end"
                    title={`${h.hour} h : ${h.count} ${accord(h.count, "vente", "ventes")}, ${principal(h.total)}`}
                  >
                    {/* Une heure vide garde un filet : une barre absente se lit
                        comme une donnée manquante, pas comme un zéro. */}
                    <div
                      className={cn("w-full rounded-t", h.count > 0 ? "bg-orange-500" : "bg-muted")}
                      style={{ height: `${h.count > 0 ? Math.max(4, hauteur) : 2}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex gap-1">
              {data.hours.map((h, i) => (
                <span key={h.hour} className="min-w-0 max-w-10 flex-1 text-center text-[10px] tabular-nums text-muted-foreground">
                  {i % pas === 0 ? `${Number(h.hour)}h` : ""}
                </span>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CarteCaisse({ data, principal }: { data: MyDayReport; principal: Principal }) {
  return (
    <Card>
      <CardHeader className="space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Wallet className="h-4 w-4 text-muted-foreground" />
          Caisse et dépenses
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="flex items-center gap-1.5 text-muted-foreground">
              <ArrowDownRight className="h-4 w-4 text-success" />
              Entrées de caisse
            </dt>
            <dd className="font-medium tabular-nums">{principal(data.cash.cash_in)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="flex items-center gap-1.5 text-muted-foreground">
              <ArrowUpRight className="h-4 w-4 text-destructive" />
              Sorties de caisse
            </dt>
            <dd className="font-medium tabular-nums">{principal(data.cash.cash_out)}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t pt-2">
            <dt className="font-medium">Solde net</dt>
            <dd className="font-semibold tabular-nums">{principal(data.cash.net)}</dd>
          </div>
          <div className="flex justify-between gap-3 pt-2">
            <dt className="text-muted-foreground">
              Dépenses ({data.expenses.count}), dont payées
            </dt>
            <dd className="tabular-nums">
              {principal(data.expenses.total)}
              <span className="text-muted-foreground"> · {principal(data.expenses.paid)}</span>
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

function CarteStock({ stock }: { stock: NonNullable<MyDayReport["stock"]> }) {
  return (
    <Card className="@3xl:col-span-2">
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Boxes className="h-4 w-4 text-muted-foreground" />
          Mouvements de stock
        </CardTitle>
        <span className="text-sm text-muted-foreground">
          {stock.count} {accord(stock.count, "mouvement", "mouvements")}
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        {stock.count === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun mouvement aujourd&apos;hui (hors ventes et retours clients).
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {stock.by_type.map((t) => (
                <span key={t.type} className="rounded-full bg-muted px-3 py-1 text-xs">
                  {t.label} <span className="font-semibold tabular-nums">{t.count}</span>
                </span>
              ))}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Heure</TableHead>
                  <TableHead>Article</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Quantité</TableHead>
                  <TableHead>Entrepôt</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stock.lines.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="tabular-nums text-muted-foreground">{m.time}</TableCell>
                    <TableCell className="max-w-[14rem] truncate">{m.product}</TableCell>
                    <TableCell>{m.label}</TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        m.direction === "in" ? "text-success" : "text-destructive",
                      )}
                    >
                      {m.direction === "in" ? "+" : "-"}
                      {m.quantity.replace(/^-/, "")}
                    </TableCell>
                    <TableCell className="max-w-[10rem] truncate">{m.warehouse ?? "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {stock.truncated && (
              <p className="text-sm text-muted-foreground">
                Les 50 mouvements les plus récents sont affichés ; le rapport exporté les porte tous.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
