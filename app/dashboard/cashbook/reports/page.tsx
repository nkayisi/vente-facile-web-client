"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  CalendarDays,
  CalendarRange,
  CalendarClock,
  Wallet,
  Scale,
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
} from "lucide-react";
import { toast } from "sonner";
import { useCurrency } from "@/components/providers/currency-provider";
import { movementTypeLabel } from "@/lib/cashbook/movement-types";
import {
  } from "@/actions/organization.actions";
import {
  getOrganizationCurrencies,
  OrganizationCurrency,
} from "@/actions/settings.actions";
import {
  getDailyReport,
  getMonthlyReport,
  getAnnualReport,
  getCustomReport,
  DailyReport,
  MonthlyReport,
  AnnualReport,
  CustomReport,
  CurrencyReportRow,
  type CashMovement,
} from "@/actions/cashbook.actions";
import { ExportMenu, type ExportTarget } from "@/components/shared/ExportMenu";
import type { ExportFormat } from "@/lib/export/fetch-export";
import { exportCashReport } from "@/actions/cashbook.actions";
import { BilanDeCaisseDialog } from "@/components/cashbook/rapports/bilan-de-caisse-dialog";
import { TableauParDevise } from "@/components/cashbook/rapports/tableau-par-devise";
import {
  cellulesDeLaPeriode,
  cellulesDuMouvement,
  decalerJour,
  devisesDuRapport,
  jourLocal,
  ongletAvecBilan,
  premierDuMois,
  VUES_BILAN,
  type PeriodePivotee,
} from "@/lib/cashbook/rapport-caisse";

/** Les quatre onglets, dans les mots qu'ils portent à l'écran. */
const LIBELLES_RAPPORT: Record<string, string> = {
  daily: "Rapport journalier de caisse",
  monthly: "Rapport mensuel de caisse",
  annual: "Rapport annuel de caisse",
  custom: "Rapport de caisse personnalisé",
};

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { DataPagination } from "@/components/shared/DataPagination";
import { useOrganization } from "@/components/auth/organization-checker";
import { ValeurAjustee } from "@/components/shared/ValeurAjustee";
import { cn } from "@/lib/utils";


/**
 * Une flèche de navigation fait 36 px ; sa cible en fait 40, par un
 * pseudo-élément. Les deux flèches sont à 8 px au moins de leur voisin : les
 * cibles ne se recouvrent pas.
 */
const CIBLE_40 = "relative after:absolute after:-inset-0.5";

/**
 * Un rapport d'onglet : la roue tant qu'aucun n'est arrivé, puis le rapport.
 *
 * Pendant le chargement d'un autre jour ou d'un autre mois, le rapport d'avant
 * reste, en sourdine. Le remplacer par un sablier repliait la page à 128 px
 * puis la redéployait, à chaque clic sur une flèche.
 */
function RapportCharge<T>({
  rapport,
  chargement,
  children,
}: {
  rapport: T | null;
  chargement: boolean;
  children: (rapport: T) => React.ReactNode;
}) {
  if (rapport) {
    return (
      <div
        aria-busy={chargement}
        className={cn("space-y-4 transition-opacity duration-200", chargement && "opacity-60")}
      >
        {children(rapport)}
      </div>
    );
  }
  if (chargement) {
    return (
      <div className="flex items-center justify-center h-32">
        <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
      </div>
    );
  }
  return null;
}

const MONTH_NAMES = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

export default function CashbookReportsPage() {
  const { data: session } = useSession();
  const { currency: defaultCurrency } = useCurrency();
  const { organization } = useOrganization();
  // L'identité de l'établissement n'est plus lue ici : c'est le SERVEUR qui la
  // pose sur le document, depuis l'organisation authentifiée.
  const [orgCurrencies, setOrgCurrencies] = useState<OrganizationCurrency[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Formatage par devise (CDF = 0 déc., USD/EUR = 2). Jamais de mélange.
  const decimalsOf = (code: string) => {
    const c = orgCurrencies.find((x) => x.currency_code === code);
    return c ? c.currency_decimal_places : (defaultCurrency.decimal_places ?? 2);
  };
  // Montant SANS symbole (le code de devise sert de label → pas de doublon).
  const amountOnly = (amount: string | number, code: string) => {
    const n = typeof amount === "string" ? parseFloat(amount) : amount;
    return new Intl.NumberFormat("fr-CD", {
      minimumFractionDigits: 0,
      maximumFractionDigits: decimalsOf(code),
    }).format(isNaN(n) ? 0 : n);
  };

  // Signe affiché uniquement si le montant est non nul (évite « -0 » / « +0 »).
  const sgn = (amount: string | number, sign: string) =>
    (parseFloat(String(amount)) || 0) !== 0 ? sign : "";

  // Une carte-métrique (Ouverture/Entrées/…) listant une ligne « CODE : montant »
  // par devise, sans jamais additionner ni répéter la devise.
  const renderReportMetricCard = (
    title: string,
    icon: ReactNode,
    iconBg: string,
    rows: CurrencyReportRow[] | undefined,
    pick: (r: CurrencyReportRow) => string,
    opts?: { sign?: string; className?: string; colorBySign?: boolean },
  ) => (
    <Card className="gap-0">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-gray-600">{title}</CardTitle>
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${iconBg}`}>{icon}</div>
      </CardHeader>
      <CardContent className="pt-0">
        {!rows || rows.length === 0 ? (
          <ValeurAjustee className="text-lg font-bold">
            {amountOnly(0, defaultCurrency.code)} {defaultCurrency.code}
          </ValeurAjustee>
        ) : (
          <div className="space-y-1">
            {rows.map((r) => {
              const val = pick(r);
              const cls = opts?.colorBySign
                ? parseFloat(val) >= 0 ? "text-green-600" : "text-red-600"
                : opts?.className ?? "";
              const texte = `${sgn(val, opts?.sign ?? "")}${amountOnly(val, r.currency)}`;
              // Le code de devise garde sa largeur ; le montant prend le reste
              // de la rangée et y réduit son corps s'il le faut : sur un
              // téléphone à deux colonnes, « +150 163 646 » sortait du cadre.
              return (
                <div key={r.currency} className="flex items-baseline gap-2">
                  <span className="shrink-0 text-xs font-medium text-gray-400">{r.currency}</span>
                  <ValeurAjustee className={cn("flex-1 text-right text-lg font-bold", cls)} title={texte}>
                    {texte}
                  </ValeurAjustee>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );

  // 4 cartes-métriques par devise : Ouverture, Entrées, Sorties, Clôture.
  const renderReportSummaryCards = (rows?: CurrencyReportRow[]) => (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {renderReportMetricCard(
        "Solde d'ouverture",
        <Wallet className="h-5 w-5 text-gray-600" />, "bg-gray-100",
        rows, (r) => r.opening_balance,
      )}
      {renderReportMetricCard(
        "Total entrées",
        <TrendingUp className="h-5 w-5 text-green-600" />, "bg-green-100",
        rows, (r) => r.total_in, { sign: "+", className: "text-green-600" },
      )}
      {renderReportMetricCard(
        "Total sorties",
        <TrendingDown className="h-5 w-5 text-red-600" />, "bg-red-100",
        rows, (r) => r.total_out, { sign: "-", className: "text-red-600" },
      )}
      {renderReportMetricCard(
        "Solde de clôture",
        <ArrowRightLeft className="h-5 w-5 text-blue-600" />, "bg-blue-100",
        rows, (r) => r.closing_balance, { className: "text-blue-600" },
      )}
    </div>
  );

  // Daily report. Le jour LOCAL : `toISOString()` rendait la veille entre
  // minuit et une heure du matin à Kinshasa.
  const [selectedDate, setSelectedDate] = useState(() => jourLocal());
  const [dailyReport, setDailyReport] = useState<DailyReport | null>(null);
  const [dailyMovementsPage, setDailyMovementsPage] = useState(1);

  // Monthly report
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [monthlyReport, setMonthlyReport] = useState<MonthlyReport | null>(null);

  // Annual report
  const [annualYear, setAnnualYear] = useState(new Date().getFullYear());
  const [annualReport, setAnnualReport] = useState<AnnualReport | null>(null);

  // Custom report
  const [customDateFrom, setCustomDateFrom] = useState(() => premierDuMois());
  const [customDateTo, setCustomDateTo] = useState(() => jourLocal());
  const [customReport, setCustomReport] = useState<CustomReport | null>(null);

  const [activeTab, setActiveTab] = useState("daily");

  /**
   * Le numéro de la DERNIÈRE demande de rapport. Deux clics sur une flèche
   * lancent deux requêtes : sans ce garde, la plus lente, revenue en dernier,
   * remplaçait le rapport du jour affiché par celui du jour d'avant, sous la
   * date nouvelle. Seule la réponse à la dernière demande est retenue.
   */
  const derniereDemande = useRef(0);

  // La fenêtre « Bilan de caisse » : montée à l'ouverture seulement.
  const [bilanOuvert, setBilanOuvert] = useState(false);

  // Les devises de l'organisation, elle-même fournie par le contexte
  // d'`OrganizationChecker` : la redemander ici retardait cet appel
  // d'un aller-retour complet.
  useEffect(() => {
    async function fetchCurrencies() {
      if (!session?.accessToken || !organization?.id) return;
      const ccyRes = await getOrganizationCurrencies(session.accessToken, organization.id);
      if (ccyRes.success && ccyRes.data) {
        setOrgCurrencies(Array.isArray(ccyRes.data) ? ccyRes.data : []);
      }
    }
    fetchCurrencies();
  }, [session?.accessToken, organization?.id]);

  useEffect(() => {
    if (organization && session?.accessToken) {
      if (activeTab === "daily") fetchDailyReport();
      else if (activeTab === "monthly") fetchMonthlyReport();
      else if (activeTab === "annual") fetchAnnualReport();
      else if (activeTab === "custom") fetchCustomReport();
    }
  }, [organization, session?.accessToken, activeTab, selectedDate, selectedYear, selectedMonth, annualYear, customDateFrom, customDateTo, dailyMovementsPage]);

  /**
   * Charge le rapport d'un onglet. Seule la réponse à la DERNIÈRE demande est
   * retenue ; et un refus ne laisse pas le rapport d'avant à l'écran, où il se
   * lirait comme celui de la fenêtre affichée : il est retiré, et le refus dit.
   */
  async function chargerRapport<T>(
    appel: (jeton: string, orgId: string) => Promise<{ success: boolean; data?: T; error?: string }>,
    poser: (rapport: T | null) => void,
    repli: string,
  ) {
    if (!session?.accessToken || !organization) return;
    const demande = ++derniereDemande.current;
    setIsLoading(true);
    try {
      const res = await appel(session.accessToken, organization.id);
      if (demande !== derniereDemande.current) return;
      if (res.success && res.data) {
        poser(res.data);
      } else {
        poser(null);
        toast.error(res.error || repli);
      }
    } catch {
      if (demande === derniereDemande.current) toast.error(repli);
    } finally {
      if (demande === derniereDemande.current) setIsLoading(false);
    }
  }

  const fetchDailyReport = () =>
    chargerRapport(
      (jeton, orgId) => getDailyReport(jeton, orgId, selectedDate, dailyMovementsPage),
      setDailyReport,
      "Erreur lors du chargement du rapport",
    );

  const fetchMonthlyReport = () =>
    chargerRapport(
      (jeton, orgId) => getMonthlyReport(jeton, orgId, selectedYear, selectedMonth),
      setMonthlyReport,
      "Erreur lors du chargement du rapport",
    );

  const fetchAnnualReport = () =>
    chargerRapport(
      (jeton, orgId) => getAnnualReport(jeton, orgId, annualYear),
      setAnnualReport,
      "Erreur lors du chargement du rapport annuel",
    );

  const fetchCustomReport = () =>
    chargerRapport(
      (jeton, orgId) => getCustomReport(jeton, orgId, customDateFrom, customDateTo),
      setCustomReport,
      "Erreur lors du chargement du rapport personnalisé",
    );

  /**
   * Changer de jour repart de la page 1 : la page 3 d'un jour qui n'en a
   * qu'une rendait « Aucun mouvement ce jour » sous un titre qui en comptait.
   */
  function choisirJour(jour: string) {
    setSelectedDate(jour);
    setDailyMovementsPage(1);
  }

  function navigateDay(offset: number) {
    choisirJour(decalerJour(selectedDate, offset));
  }

  function navigateMonth(offset: number) {
    let m = selectedMonth + offset;
    let y = selectedYear;
    if (m > 12) { m = 1; y++; }
    if (m < 1) { m = 12; y--; }
    setSelectedMonth(m);
    setSelectedYear(y);
  }

  // Une date seule se lit en heure LOCALE : `new Date("2026-10-03")` est minuit
  // UTC, donc la veille à l'ouest de Greenwich.
  function dateLocale(dateStr: string) {
    const [a, m, j] = dateStr.slice(0, 10).split("-").map(Number);
    return new Date(a, (m || 1) - 1, j || 1);
  }

  function formatDayShort(dateStr: string) {
    return dateLocale(dateStr).toLocaleDateString("fr-CD", {
      day: "2-digit",
      month: "short",
    });
  }


  /**
   * Les quatre rapports, fabriqués par le SERVEUR.
   *
   * ┌──────────────────────────────────────────────────────────────────┐
   * │ ILS ÉTAIENT DESSINÉS ICI, EN jsPDF.                              │
   * │                                                                  │
   * │ Quatre fonctions de tracé et un `renderCurrencySections`, avec    │
   * │ leurs styles et leur bandeau tenus en phase à la main avec ceux   │
   * │ du serveur. PDF seul, aucun classeur, aucun CSV.                  │
   * │                                                                  │
   * │ ⚠ Et le journalier ne mettait dans son tableau que la PAGE        │
   * │ affichée, sous une synthèse qui annonçait toute la journée : le   │
   * │ document mentait sur son propre contenu.                          │
   * └──────────────────────────────────────────────────────────────────┘
   */
  // La fenêtre de l'onglet, telle que le serveur la lit : le rapport, le bilan
  // et leurs documents partent des MÊMES paramètres.
  const parametres = useMemo(
    (): Record<string, string> =>
      activeTab === "daily"
        ? { scope: "daily", date: selectedDate }
        : activeTab === "monthly"
          ? {
              scope: "monthly",
              year: String(selectedYear),
              month: String(selectedMonth),
            }
          : activeTab === "annual"
            ? { scope: "annual", year: String(annualYear) }
            : {
                scope: "custom",
                date_from: customDateFrom,
                date_to: customDateTo,
              },
    [activeTab, selectedDate, selectedYear, selectedMonth, annualYear, customDateFrom, customDateTo]
  );

  /**
   * Le rapport de l'onglet, puis, sur le mois, l'année et la période,
   * l'Actif, le Passif et la Synthèse de la même fenêtre. Depuis ce menu, le
   * bilan est rangé dans l'ordre alphabétique : le tri se choisit dans la
   * fenêtre « Bilan de caisse ».
   */
  const cibleExport: ExportTarget[] = useMemo(() => {
    const exporter = (extra: Record<string, string>) => (format: ExportFormat) =>
      exportCashReport(session!.accessToken!, organization!.id, format, {
        ...parametres,
        ...extra,
      });
    const cibles: ExportTarget[] = [
      {
        key: `caisse-${activeTab}`,
        label: LIBELLES_RAPPORT[activeTab] ?? "Rapport de caisse",
        run: exporter({}),
      },
    ];
    if (ongletAvecBilan(activeTab)) {
      for (const vue of VUES_BILAN) {
        cibles.push({
          key: `caisse-${activeTab}-${vue.value}`,
          label: vue.titre,
          run: exporter({ vue: vue.value }),
        });
      }
    }
    return cibles;
  }, [activeTab, parametres, session, organization]);

  /** Le libellé de la fenêtre, tel que la fenêtre « Bilan de caisse » le titre. */
  function libelleDeLaFenetre(): string {
    switch (activeTab) {
      case "monthly":
        return `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`;
      case "annual":
        return `Année ${annualYear}`;
      default:
        return `Du ${formatDayShort(customDateFrom)} au ${formatDayShort(customDateTo)}`;
    }
  }

  /** Les actions d'un onglet : le bilan (mois, année, période), puis l'export. */
  const actionsDeLOnglet = (
    <div className="flex flex-wrap items-center gap-2">
      {ongletAvecBilan(activeTab) && (
        <Button variant="outline" size="sm" onClick={() => setBilanOuvert(true)}>
          <Scale className="h-4 w-4" />
          Bilan de caisse
        </Button>
      )}
      <ExportMenu targets={cibleExport} />
    </div>
  );

  /**
   * Les colonnes de tête du journal du jour. Les montants suivent, une
   * colonne « Entrées », « Sorties » et « Solde » par devise : la colonne
   * « Devise » et le « Montant » unique mêlaient les monnaies dans une même
   * colonne, que l'œil ne pouvait plus additionner.
   */
  const teteDuJournal = [
    {
      intitule: "Heure",
      className: "text-sm text-gray-600 tabular-nums",
      rendu: (m: CashMovement) =>
        new Date(m.movement_date).toLocaleTimeString("fr-CD", {
          hour: "2-digit",
          minute: "2-digit",
        }),
    },
    {
      intitule: "Référence",
      className: "font-mono text-xs",
      rendu: (m: CashMovement) => m.reference,
    },
    {
      intitule: "Type",
      rendu: (m: CashMovement) => (
        <Badge
          className={
            m.direction === "in"
              ? "bg-green-100 text-green-700 hover:bg-green-100"
              : "bg-red-100 text-red-700 hover:bg-red-100"
          }
        >
          {movementTypeLabel(m.movement_type, m.movement_type_display)}
        </Badge>
      ),
    },
    {
      intitule: "Description",
      className: "max-w-[250px] truncate text-sm",
      rendu: (m: CashMovement) => m.description,
    },
  ];

  /** La colonne de tête du détail : la date du jour, ou le mois. */
  const teteDesPeriodes = (intitule: string) => [
    {
      intitule,
      className: "font-medium whitespace-nowrap tabular-nums",
      rendu: (p: PeriodePivotee) => p.label,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/dashboard/cashbook" aria-label="Retour au livre de caisse">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-balance text-gray-900">
            Rapports de caisse
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Rapports journaliers et mensuels des entrées/sorties
          </p>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4">
          <TabsTrigger value="daily">
            <Calendar className="h-4 w-4" />
            Journalier
          </TabsTrigger>
          <TabsTrigger value="monthly">
            <CalendarDays className="h-4 w-4" />
            Mensuel
          </TabsTrigger>
          <TabsTrigger value="annual">
            <CalendarRange className="h-4 w-4" />
            Annuel
          </TabsTrigger>
          <TabsTrigger value="custom">
            <CalendarClock className="h-4 w-4" />
            Personnalisé
          </TabsTrigger>
        </TabsList>

        {/* ============ DAILY REPORT ============ */}
        <TabsContent value="daily" className="space-y-4 mt-6 sm:mt-0">
          {/* Date Navigation */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <Button variant="outline" size="icon" className={CIBLE_40} onClick={() => navigateDay(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => choisirJour(e.target.value)}
                className="flex-1 sm:w-[180px]"
              />
              <Button variant="outline" size="icon" className={CIBLE_40} onClick={() => navigateDay(1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            {dailyReport && (
              <ExportMenu targets={cibleExport} />
            )}
          </div>

          <RapportCharge rapport={dailyReport} chargement={isLoading}>
            {(dailyReport) => (
              <>
                {/* Synthèse par devise */}
                {renderReportSummaryCards(dailyReport.by_currency)}

                {/* Movements List */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Détail des mouvements ({dailyReport.movements.count})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <TableauParDevise<CashMovement>
                      devises={devisesDuRapport(dailyReport, defaultCurrency.code)}
                      tete={teteDuJournal}
                      lignes={dailyReport.movements.results}
                      cle={(m) => m.id}
                      montants={cellulesDuMouvement}
                      formater={amountOnly}
                      vide="Aucun mouvement ce jour"
                    />
                    {dailyReport.movements.total_pages > 1 && (
                      <div className="p-4 border-t">
                        <DataPagination
                          currentPage={dailyReport.movements.page}
                          totalPages={dailyReport.movements.total_pages}
                          onPageChange={setDailyMovementsPage}
                          hasNext={dailyReport.movements.page < dailyReport.movements.total_pages}
                          hasPrevious={dailyReport.movements.page > 1}
                        />
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </RapportCharge>
        </TabsContent>

        {/* ============ MONTHLY REPORT ============ */}
        <TabsContent value="monthly" className="space-y-4 mt-6 sm:mt-0">
          {/* Month Navigation */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <Button variant="outline" size="icon" className={CIBLE_40} onClick={() => navigateMonth(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="text-base sm:text-lg font-semibold flex-1 sm:min-w-[200px] text-center">
                {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
              </div>
              <Button variant="outline" size="icon" className={CIBLE_40} onClick={() => navigateMonth(1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            {monthlyReport && actionsDeLOnglet}
          </div>

          <RapportCharge rapport={monthlyReport} chargement={isLoading}>
            {(monthlyReport) => (
              <>
                {/* Synthèse par devise */}
                {renderReportSummaryCards(monthlyReport.by_currency)}

                {/* Daily Breakdown */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Détail par jour</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <TableauParDevise<PeriodePivotee>
                      devises={devisesDuRapport(monthlyReport, defaultCurrency.code)}
                      tete={teteDesPeriodes("Date")}
                      lignes={monthlyReport.periods ?? []}
                      cle={(p) => p.key}
                      montants={cellulesDeLaPeriode}
                      formater={amountOnly}
                      vide="Aucun mouvement ce mois"
                    />
                  </CardContent>
                </Card>
              </>
            )}
          </RapportCharge>
        </TabsContent>

        {/* ============ ANNUAL REPORT ============ */}
        <TabsContent value="annual" className="space-y-4 mt-6 sm:mt-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <Button variant="outline" size="icon" className={CIBLE_40} onClick={() => setAnnualYear(annualYear - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="text-base sm:text-lg font-semibold tabular-nums flex-1 sm:min-w-[100px] text-center">
                {annualYear}
              </div>
              <Button variant="outline" size="icon" className={CIBLE_40} onClick={() => setAnnualYear(annualYear + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            {annualReport && actionsDeLOnglet}
          </div>

          <RapportCharge rapport={annualReport} chargement={isLoading}>
            {(annualReport) => (
              <>
                {/* Synthèse par devise */}
                {renderReportSummaryCards(annualReport.by_currency)}

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Détail par mois</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <TableauParDevise<PeriodePivotee>
                      devises={devisesDuRapport(annualReport, defaultCurrency.code)}
                      tete={teteDesPeriodes("Mois")}
                      lignes={annualReport.periods ?? []}
                      cle={(p) => p.key}
                      montants={cellulesDeLaPeriode}
                      formater={amountOnly}
                      vide="Aucun mouvement cette année"
                    />
                  </CardContent>
                </Card>
              </>
            )}
          </RapportCharge>
        </TabsContent>

        {/* ============ CUSTOM REPORT ============ */}
        <TabsContent value="custom" className="space-y-4 mt-6 sm:mt-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex items-center gap-2">
                <Label className="text-sm min-w-[30px]">Du</Label>
                <Input
                  type="date"
                  value={customDateFrom}
                  max={customDateTo || undefined}
                  onChange={(e) => setCustomDateFrom(e.target.value)}
                  className="flex-1 sm:w-[160px]"
                />
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-sm min-w-[30px]">Au</Label>
                <Input
                  type="date"
                  value={customDateTo}
                  min={customDateFrom || undefined}
                  onChange={(e) => setCustomDateTo(e.target.value)}
                  className="flex-1 sm:w-[160px]"
                />
              </div>
            </div>
            {customReport && actionsDeLOnglet}
          </div>

          <RapportCharge rapport={customReport} chargement={isLoading}>
            {(customReport) => (
              <>
                {/* Synthèse par devise */}
                {renderReportSummaryCards(customReport.by_currency)}

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Détail par jour</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <TableauParDevise<PeriodePivotee>
                      devises={devisesDuRapport(customReport, defaultCurrency.code)}
                      tete={teteDesPeriodes("Date")}
                      lignes={customReport.periods ?? []}
                      cle={(p) => p.key}
                      montants={cellulesDeLaPeriode}
                      formater={amountOnly}
                      vide="Aucun mouvement sur cette période"
                    />
                  </CardContent>
                </Card>
              </>
            )}
          </RapportCharge>
        </TabsContent>
      </Tabs>

      {bilanOuvert && ongletAvecBilan(activeTab) && (
        <BilanDeCaisseDialog
          onFermer={() => setBilanOuvert(false)}
          parametres={parametres}
          libelle={libelleDeLaFenetre()}
          devises={orgCurrencies}
        />
      )}
    </div>
  );
}
