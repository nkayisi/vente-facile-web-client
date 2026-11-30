"use client";

import { messageDeRefus } from "@/lib/perimeter-refusal";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  ArrowDownLeft,
  Wallet,
  TrendingUp,
  TrendingDown,
  Plus,
  Receipt,
  ArrowRightLeft,
  Calendar,
  Search,
  MoreHorizontal,
  XCircle,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { formatDateTime } from "@/lib/format";
import { createMoneyHelpers } from "@/lib/currency";
import { movementTypeLabel } from "@/lib/cashbook/movement-types";
import { useCurrency } from "@/components/providers/currency-provider";
import {
  } from "@/actions/organization.actions";
import {
  getOrganizationCurrencies,
  OrganizationCurrency,
} from "@/actions/settings.actions";
import {
  getCashBalance,
  getCashMovements,
  createCashMovement,
  cancelCashMovement,
  createIncomeCategory,
  CashBalance,
  CashMovement,
  CurrencyBalance,
  CreateCashMovementData,
  CashMovementFilters,
} from "@/actions/cashbook.actions";
import { DataPagination } from "@/components/shared/DataPagination";
import { StatStrip, StatStripItem } from "@/components/shared/StatStrip";
import { MultiCurrencyTotal } from "@/components/shared/MultiCurrencyTotal";
import { CurrencyAmountInput } from "@/components/shared/CurrencyAmountInput";
import { PermissionGate } from "@/components/auth/permission-gate";
import { SearchableSelectAsync, type AsyncSelectOption } from "@/components/ui/searchable-select-async";
import { createIncomeCategorySearchHandler } from "@/lib/select-search-handlers";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useOrganization } from "@/components/auth/organization-checker";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PerimeterFilters, type PerimeterValue } from "@/components/filters/perimeter-filters";
import { usePerimeter } from "@/hooks/use-perimeter";


export default function CashbookPage() {
  const { data: session } = useSession();
  const { currency: defaultCurrency } = useCurrency();
  const { organization } = useOrganization();
  const [isLoading, setIsLoading] = useState(true);

  // Data
  const [balance, setBalance] = useState<CashBalance | null>(null);
  const [movements, setMovements] = useState<CashMovement[]>([]);
  // Le type d'une entrée se cherche au serveur : la liste s'arrêtait aux 20
  // premiers, sans le dire. On garde l'option choisie pour afficher son nom.
  const [typeChoisi, setTypeChoisi] = useState<AsyncSelectOption | null>(null);
  const typesInitiaux = useMemo(() => (typeChoisi ? [typeChoisi] : []), [typeChoisi]);
  const jetonTypes = session?.accessToken;
  const orgTypes = organization?.id;
  const chercherType = useMemo(
    () => (jetonTypes && orgTypes ? createIncomeCategorySearchHandler(jetonTypes, orgTypes) : async () => []),
    [jetonTypes, orgTypes]
  );
  const [orgCurrencies, setOrgCurrencies] = useState<OrganizationCurrency[]>([]);

  // Formatage par devise : chaque montant est affiché avec le symbole et le
  // nombre de décimales de SA devise (CDF = 0, USD/EUR = 2). Jamais de mélange.
  const moneyHelpers = useMemo(
    () => createMoneyHelpers(orgCurrencies, defaultCurrency),
    [orgCurrencies, defaultCurrency]
  );
  const { money, primaryCode } = moneyHelpers;

  /**
   * Les lignes « DEVISE : montant » d'un relevé, via le composant partagé.
   *
   * ┌──────────────────────────────────────────────────────────────────────┐
   * │ CE RENDU ÉTAIT ÉCRIT À LA MAIN, AVEC SES COULEURS EN DUR.            │
   * │                                                                      │
   * │ `text-green-600`, `text-red-600`, `text-gray-400` et un `text-lg`    │
   * │ figé : c'est la quatrième copie d'un composant que le dépôt a extrait │
   * │ précisément pour ça (`MultiCurrencyTotal`), et la seule qui ne passe  │
   * │ pas par `statValueSize`. Un montant en CDF à sept chiffres y tombait  │
   * │ donc à taille fixe, au lieu de céder sur la taille du texte.          │
   * └──────────────────────────────────────────────────────────────────────┘
   */
  const currencyRows = (pick: (c: CurrencyBalance) => string, sign?: -1) =>
    (balance?.by_currency ?? []).map((cb) => ({
      currency: cb.currency,
      amount: (sign ?? 1) * (parseFloat(pick(cb)) || 0),
    }));

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const pageSize = 20;

  // Filters
  const [searchQuery, setSearchQueryRaw] = useState("");
  const [directionFilter, setDirectionFilterRaw] = useState("all");
  const [typeFilter, setTypeFilterRaw] = useState("all");
  const [currencyFilter, setCurrencyFilterRaw] = useState("all");
  const [dateFrom, setDateFromRaw] = useState("");
  const [dateTo, setDateToRaw] = useState("");

  /**
   * ┌──────────────────────────────────────────────────────────────────────┐
   * │ CHANGER UN FILTRE REMET À LA PAGE 1.                                 │
   * │                                                                      │
   * │ `handleFilterChange` existait et n'était appelé QUE par le filtre de │
   * │ devise : les cinq autres posaient leur `setState` en direct. Depuis  │
   * │ la page 3, filtrer sur « Sorties » demandait donc la page 3 d'un      │
   * │ résultat qui n'en a qu'une, et la page rendait « Aucun mouvement      │
   * │ trouvé » - un vide qui se lit comme une absence de données, sur un    │
   * │ écran qui en a.                                                       │
   * └──────────────────────────────────────────────────────────────────────┘
   */
  const filtrer =
    <T,>(setter: (v: T) => void) =>
    (valeur: T) => {
      setter(valeur);
      setCurrentPage(1);
    };
  const setSearchQuery = filtrer(setSearchQueryRaw);
  const setDirectionFilter = filtrer(setDirectionFilterRaw);
  const setTypeFilter = filtrer(setTypeFilterRaw);
  const setCurrencyFilter = filtrer(setCurrencyFilterRaw);
  const setDateFrom = filtrer(setDateFromRaw);
  const setDateTo = filtrer(setDateToRaw);

  // Dialogs
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [createForm, setCreateForm] = useState<CreateCashMovementData>({
    direction: "in",
    movement_type: "other_in",
    amount: "",
    description: "",
    movement_date: new Date().toISOString(),
    notes: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inline type creation
  const [showNewTypeInput, setShowNewTypeInput] = useState(false);
  const [newTypeName, setNewTypeName] = useState("");
  const [isCreatingType, setIsCreatingType] = useState(false);

  // Cancel dialog
  const [cancelTarget, setCancelTarget] = useState<CashMovement | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  // Devise de l'entrée en cours de saisie (repli : devise principale).
  const movementCurrency = createForm.currency || primaryCode;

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

  const perimetre = usePerimeter();
  const [perimeterValue, setPerimeterValueRaw] = useState<PerimeterValue>({
    warehouse: null,
    user: null,
  });
  // Le périmètre est un filtre comme les autres : il repasse par `filtrer`.
  // C'était le SEUL de la page à recevoir le setter brut, si bien que changer
  // d'entrepôt depuis la page 3 redemandait la page 3 d'un résultat qui n'en a
  // qu'une - le vide que l'encadré ci-dessus dit avoir corrigé.
  const setPerimeter = filtrer(setPerimeterValueRaw);

  useEffect(() => {
    if (organization && session?.accessToken) {
      fetchData();
    }
    // `perimeterValue` en dépendance : sans lui, changer d'entrepôt ne
    // relance pas la lecture, et l'écran annonce un filtre qu'il n'a jamais
    // appliqué - un filtre inerte est pire qu'un filtre absent.
  }, [organization, session?.accessToken, directionFilter, typeFilter, currencyFilter, dateFrom, dateTo, currentPage, perimeterValue]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (organization && session?.accessToken) {
        fetchMovements();
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);


  async function fetchData() {
    if (!session?.accessToken || !organization) return;
    setIsLoading(true);
    try {
      const filters: CashMovementFilters = {
        ...perimetre.effective({
          warehouse: perimeterValue.warehouse ?? undefined,
          user: perimeterValue.user ?? undefined,
        }),
        direction: directionFilter !== "all" ? directionFilter : undefined,
        movement_type: typeFilter !== "all" ? typeFilter : undefined,
        currency: currencyFilter !== "all" ? currencyFilter : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        search: searchQuery || undefined,
        is_cancelled: "false",
        page: currentPage,
        page_size: pageSize,
      };

      const [balanceRes, movementsRes] = await Promise.all([
        getCashBalance(session.accessToken, organization.id),
        getCashMovements(session.accessToken, organization.id, filters),
      ]);

      if (balanceRes.success && balanceRes.data) setBalance(balanceRes.data);
      if (movementsRes.success && movementsRes.data) {
        setMovements(movementsRes.data.results);
        setTotalCount(movementsRes.data.count);
        setHasNext(movementsRes.data.next !== null);
        setHasPrevious(movementsRes.data.previous !== null);
      }
    } catch {
      toast.error("Erreur lors du chargement des données");
    } finally {
      setIsLoading(false);
    }
  }

  async function fetchMovements() {
    if (!session?.accessToken || !organization) return;
    try {
      const filters: CashMovementFilters = {
        ...perimetre.effective({
          warehouse: perimeterValue.warehouse ?? undefined,
          user: perimeterValue.user ?? undefined,
        }),
        direction: directionFilter !== "all" ? directionFilter : undefined,
        movement_type: typeFilter !== "all" ? typeFilter : undefined,
        currency: currencyFilter !== "all" ? currencyFilter : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        search: searchQuery || undefined,
        is_cancelled: "false",
        page: currentPage,
        page_size: pageSize,
      };

      const res = await getCashMovements(session.accessToken, organization.id, filters);
      const refus = messageDeRefus(res);
      if (refus) toast.error(refus);
      if (res.success && res.data) {
        setMovements(res.data.results);
        setTotalCount(res.data.count);
        setHasNext(res.data.next !== null);
        setHasPrevious(res.data.previous !== null);
      }
    } catch {
      // silent
    }
  }


  const totalPages = Math.ceil(totalCount / pageSize);

  function openCreateDialog() {
    setCreateForm({
      direction: "in",
      movement_type: "other_in",
      amount: "",
      currency: primaryCode,
      description: "",
      movement_date: new Date().toISOString(),
      notes: "",
    });
    setShowNewTypeInput(false);
    setNewTypeName("");
    setTypeChoisi(null);
    setShowCreateDialog(true);
  }

  async function handleCreateType() {
    if (!session?.accessToken || !organization) return;
    if (!newTypeName.trim()) {
      toast.error("Le nom du type est requis");
      return;
    }

    setIsCreatingType(true);
    const result = await createIncomeCategory(session.accessToken, organization.id, {
      name: newTypeName.trim(),
      is_active: true,
    });
    setIsCreatingType(false);

    if (result.success && result.data) {
      toast.success("Type créé");
      setNewTypeName("");
      setShowNewTypeInput(false);
      setTypeChoisi({ value: result.data.id, label: result.data.name, color: result.data.color || undefined });
      setCreateForm({ ...createForm, income_category: result.data.id });
    } else {
      toast.error(result.error || "Erreur lors de la création du type");
    }
  }

  async function handleCreate() {
    if (!session?.accessToken || !organization) return;
    // ┌──────────────────────────────────────────────────────────────────────┐
    // │ « TYPE D'ENTRÉE * » ÉTAIT ÉTOILÉ SANS ÊTRE EXIGÉ.                    │
    // │                                                                      │
    // │ Et il ne POUVAIT pas l'être : `IncomeCategoryCreateSerializer`       │
    // │ n'exposait pas `id`, donc la création en ligne d'un type rendait     │
    // │ `result.data.id === undefined` et ne resélectionnait rien. Exiger le │
    // │ champ aurait bloqué le marchand juste après qu'il ait créé son type. │
    // │ Le serializer rend désormais l'`id` : l'étoile devient vraie.        │
    // └──────────────────────────────────────────────────────────────────────┘
    if (!createForm.income_category) {
      toast.error("Choisissez un type d'entrée");
      return;
    }
    if (!createForm.amount || !createForm.description) {
      toast.error("Veuillez remplir tous les champs obligatoires");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createCashMovement(
        session.accessToken,
        organization.id,
        createForm
      );
      if (res.success) {
        toast.success("Entrée de caisse enregistrée");
        setShowCreateDialog(false);
        fetchData();
      } else {
        toast.error(res.error || "Erreur lors de la création");
      }
    } catch {
      toast.error("Erreur lors de la création");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCancel() {
    if (!session?.accessToken || !organization || !cancelTarget) return;
    setIsSubmitting(true);
    try {
      const res = await cancelCashMovement(
        session.accessToken,
        organization.id,
        cancelTarget.id,
        cancelReason
      );
      if (res.success) {
        toast.success("Mouvement annulé");
        setCancelTarget(null);
        setCancelReason("");
        fetchData();
      } else {
        toast.error(res.error || "Erreur lors de l'annulation");
      }
    } catch {
      toast.error("Erreur lors de l'annulation");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading && !movements.length) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Livre de caisse</h1>
          <p className="text-gray-500 text-sm mt-1">
            Suivi des entrées et sorties de caisse
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <PermissionGate permission="cashbook.create_expense">
            <Link href="/dashboard/cashbook/expenses">
              <Button variant="outline" size="sm">
                <Receipt className="h-4 w-4 mr-2" />
                Dépenses
              </Button>
            </Link>
          </PermissionGate>
          <PermissionGate permission="cashbook.view_reports">
            <Link href="/dashboard/cashbook/reports">
              <Button variant="outline" size="sm">
                <Calendar className="h-4 w-4 mr-2" />
                Rapports de caisse
              </Button>
            </Link>
          </PermissionGate>
          <PermissionGate permission="cashbook.create_movement">
            <Button
              size="sm"
              className="bg-green-600 hover:bg-green-700"
              onClick={() => openCreateDialog()}
            >
              <ArrowDownLeft className="h-4 w-4 mr-2" />
              Entrée
            </Button>
          </PermissionGate>
        </div>
      </div>

      {/* ┌──────────────────────────────────────────────────────────────────┐
          │ LES QUATRE RELEVÉS SONT UN CADRAN, PAS QUATRE CARTES.            │
          │                                                                  │
          │ Ils vivaient dans quatre `Card` : même fond, même ombre, même    │
          │ rayon que les tuiles cliquables du reste du tableau de bord, et  │
          │ rien pour dire que ces quatre-là ne réagissent pas au clic.      │
          │ C'est le défaut « deux registres, deux formes » déjà corrigé sur │
          │ « Gestion de stock » ; le livre de caisse en était le dernier    │
          │ porteur. `StatStrip` en fait UN panneau à filets, et ses         │
          │ pastilles de couleur en dur (`bg-blue-100`…) laissent la place   │
          │ aux jetons.                                                       │
          └──────────────────────────────────────────────────────────────────┘ */}
      <StatStrip className="lg:grid-cols-4 2xl:grid-cols-4">
        <StatStripItem label="Solde de caisse" icon={Wallet}>
          <MultiCurrencyTotal rows={currencyRows((c) => c.balance)} money={moneyHelpers} />
        </StatStripItem>
        <StatStripItem label="Entrées du jour" icon={TrendingUp}>
          <MultiCurrencyTotal
            rows={currencyRows((c) => c.today_in)}
            money={moneyHelpers}
            color="text-success"
          />
        </StatStripItem>
        <StatStripItem label="Sorties du jour" icon={TrendingDown}>
          {/* Le SIGNE est porté par le montant : « -12 500 FC » sous un
              libellé qui dit déjà « sorties » se lit une fois, pas deux. */}
          <MultiCurrencyTotal
            rows={currencyRows((c) => c.today_out, -1)}
            money={moneyHelpers}
            color="text-destructive"
          />
        </StatStripItem>
        <StatStripItem label="Net du jour" icon={ArrowRightLeft}>
          <MultiCurrencyTotal rows={currencyRows((c) => c.today_net)} money={moneyHelpers} />
        </StatStripItem>
      </StatStrip>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Rechercher..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <PerimeterFilters value={perimeterValue} onChange={setPerimeter} />

        <Select value={directionFilter} onValueChange={setDirectionFilter}>
          <SelectTrigger className="w-full sm:w-[160px]">
            <SelectValue placeholder="Direction" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes</SelectItem>
            <SelectItem value="in">Entrées</SelectItem>
            <SelectItem value="out">Sorties</SelectItem>
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-full sm:w-[200px]">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les types</SelectItem>
            <SelectItem value="sale">Vente</SelectItem>
            <SelectItem value="expense">Dépense</SelectItem>
            <SelectItem value="fund_in">Apport de fonds</SelectItem>
            <SelectItem value="fund_out">Retrait de fonds</SelectItem>
            <SelectItem value="debt_collection">Recouvrement</SelectItem>
            <SelectItem value="purchase">Achat fournisseur</SelectItem>
            <SelectItem value="sale_return">Remb. client</SelectItem>
            <SelectItem value="supplier_refund">Remb. fournisseur</SelectItem>
            <SelectItem value="adjustment">Ajustement</SelectItem>
            <SelectItem value="other_in">Autre entrée</SelectItem>
            <SelectItem value="other_out">Autre sortie</SelectItem>
          </SelectContent>
        </Select>
        {orgCurrencies.length > 1 && (
          <Select
            value={currencyFilter}
            onValueChange={setCurrencyFilter}
          >
            <SelectTrigger className="w-full sm:w-[140px]">
              <SelectValue placeholder="Devise" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes devises</SelectItem>
              {orgCurrencies.map((c) => (
                <SelectItem key={c.currency_code} value={c.currency_code}>
                  {c.currency_code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="w-full sm:w-[150px]"
          placeholder="Du"
        />
        <Input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="w-full sm:w-[150px]"
          placeholder="Au"
        />
      </div>

      {/* Movements Table */}
      <Card className="gap-2.5">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">
              Mouvements ({totalCount})
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Référence</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Montant</TableHead>
                <TableHead className="text-right hidden md:table-cell">
                  Solde après
                </TableHead>
                <TableHead className="hidden lg:table-cell">Par</TableHead>
                <TableHead className="w-10"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12 text-gray-500">
                    Aucun mouvement trouvé
                  </TableCell>
                </TableRow>
              ) : (
                movements.map((m) => (
                  <TableRow key={m.id} className={m.is_cancelled ? "opacity-50" : ""}>
                    <TableCell className="font-mono text-xs">
                      {m.reference}
                    </TableCell>
                    <TableCell className="text-sm text-gray-600">
                      {formatDateTime(m.movement_date)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={m.direction === "in" ? "default" : "destructive"}
                        className={
                          m.direction === "in"
                            ? "bg-green-100 text-green-700 hover:bg-green-100"
                            : "bg-red-100 text-red-700 hover:bg-red-100"
                        }
                      >
                        {m.direction === "in" ? "↓" : "↑"}{" "}
                        {movementTypeLabel(m.movement_type, m.movement_type_display)}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate text-sm">
                      {m.description}
                      {m.sale_reference && (
                        <span className="text-xs text-gray-400 ml-1">
                          ({m.sale_reference})
                        </span>
                      )}
                      {m.expense_reference && (
                        <span className="text-xs text-gray-400 ml-1">
                          ({m.expense_reference})
                        </span>
                      )}
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold ${m.direction === "in" ? "text-green-600" : "text-red-600"
                        }`}
                    >
                      {m.direction === "in" ? "+" : "-"}
                      {money(m.amount, m.currency)}
                    </TableCell>
                    <TableCell className="text-right text-sm text-gray-600 hidden md:table-cell">
                      {money(m.balance_after, m.currency)}
                    </TableCell>
                    <TableCell className="text-sm text-gray-500 hidden lg:table-cell">
                      {m.created_by_name}
                    </TableCell>
                    <TableCell>
                      {!m.is_cancelled && (
                        <PermissionGate permission="cashbook.cancel_movement">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                className="text-red-600"
                                onClick={() => {
                                  setCancelTarget(m);
                                  setCancelReason("");
                                }}
                              >
                                <XCircle className="h-4 w-4 mr-2" />
                                Annuler
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </PermissionGate>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-4 border-t">
              <DataPagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                hasNext={hasNext}
                hasPrevious={hasPrevious}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Movement Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouvelle entrée de caisse</DialogTitle>
            <DialogDescription>
              Enregistrer une entrée de caisse manuelle
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Type d&apos;entrée *</Label>
              {showNewTypeInput ? (
                <div className="flex gap-2">
                  <Input
                    value={newTypeName}
                    onChange={(e) => setNewTypeName(e.target.value)}
                    placeholder="Nom du nouveau type..."
                    onKeyDown={(e) => e.key === "Enter" && handleCreateType()}
                    autoFocus
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleCreateType}
                    disabled={isCreatingType || !newTypeName.trim()}
                  >
                    {isCreatingType ? <Loader2 className="h-4 w-4 animate-spin" /> : "OK"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setShowNewTypeInput(false);
                      setNewTypeName("");
                    }}
                  >
                    <XCircle className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <SearchableSelectAsync
                      value={createForm.income_category || ""}
                      onValueChange={(value) =>
                        setCreateForm({
                          ...createForm,
                          income_category: value,
                          movement_type: "other_in"
                        })
                      }
                      onSelectOption={setTypeChoisi}
                      onSearch={chercherType}
                      initialOptions={typesInitiaux}
                      placeholder="Sélectionner un type"
                      searchPlaceholder="Rechercher un type"
                      emptyMessage="Aucun type ne correspond."
                    />
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    onClick={() => setShowNewTypeInput(true)}
                    title="Créer un nouveau type"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
            <CurrencyAmountInput
              id="movement-amount"
              label="Montant"
              amount={createForm.amount}
              currency={movementCurrency}
              currencies={orgCurrencies}
              money={moneyHelpers}
              onAmountChange={(amount) =>
                setCreateForm({ ...createForm, amount })
              }
              onCurrencyChange={(currency, amount) =>
                setCreateForm({ ...createForm, currency, amount })
              }
            />
            <div className="space-y-2">
              <Label>Description *</Label>
              <Input
                value={createForm.description}
                onChange={(e) =>
                  setCreateForm({ ...createForm, description: e.target.value })
                }
                placeholder="Description du mouvement"
              />
            </div>
            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea
                value={createForm.notes}
                onChange={(e) =>
                  setCreateForm({ ...createForm, notes: e.target.value })
                }
                placeholder="Notes supplémentaires..."
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowCreateDialog(false)}
            >
              Annuler
            </Button>
            <Button
              onClick={handleCreate}
              disabled={isSubmitting}
              className="bg-green-600 hover:bg-green-700"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Dialog */}
      <Dialog
        open={!!cancelTarget}
        onOpenChange={(open) => !open && setCancelTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Annuler le mouvement</DialogTitle>
            <DialogDescription>
              Êtes-vous sûr de vouloir annuler le mouvement{" "}
              <strong>{cancelTarget?.reference}</strong> ?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Raison (optionnel)</Label>
            <Textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Raison de l'annulation..."
              rows={2}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Non, garder
            </Button>
            <Button
              variant="destructive"
              onClick={handleCancel}
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Oui, annuler
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
