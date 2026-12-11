"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Warehouse as WarehouseIcon,
  Package,
  ArrowLeftRight,
  ClipboardList,
  AlertTriangle,
  TrendingDown,
  Plus,
  Search,
  MoreVertical,
  MapPin,
  Eye,
  Pencil,
  Trash2,
  Loader2,
  ArrowDownToLine,
  ArrowUpFromLine,
  Activity,
  PackageCheck,
  PackageX,
  BarChart3,
  Boxes,
  ShoppingBasket,
  SlidersHorizontal,
  CalendarClock,
} from "lucide-react";
import { dateFrDuJour, joursRestants, phraseJoursRestants } from "@vente-facile/core";
import { jourISO } from "@/lib/stock/nombres";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { usePermissions } from "@/components/auth/permissions-provider";
import { WarehouseFormDialog } from "@/components/stock/warehouse-form-dialog";
import { useEntrepots } from "@/hooks/use-entrepots";
import { peutModifierEntrepot } from "@/lib/stock/entrepots";
import { formatPrice, formatDecimal, formatDateTime } from "@/lib/format";
import { StatStrip, StatStripItem } from "@/components/shared/StatStrip";
import { ActionTile } from "@/components/shared/ActionTile";
import {
  deleteWarehouse,
  getLowStock,
  getLots,
  getStockMovements,
  getStocks,
  Warehouse,
  Stock,
  StockBatch,
  StockMovement,
} from "@/actions/stock.actions";
import { useSubscription } from "@/components/auth/subscription-guard";
import { useOrganization } from "@/components/auth/organization-checker";

export default function StockPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const { subscriptionStatus, refreshSubscription } = useSubscription();

  // State
  const [isLoading, setIsLoading] = useState(true);
  const { organization } = useOrganization();
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [lowStockItems, setLowStockItems] = useState<Stock[]>([]);
  // Les lots périmés d'abord, puis ceux qui approchent de leur date. Le compte
  // vient du SERVEUR : la liste n'en garde que les premiers.
  const [peremptions, setPeremptions] = useState<{
    perimes: StockBatch[];
    bientot: StockBatch[];
    nbPerimes: number;
    nbBientot: number;
  }>({ perimes: [], bientot: [], nbPerimes: 0, nbBientot: 0 });
  const [recentMovements, setRecentMovements] = useState<StockMovement[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  // Dialog states
  // `undefined` : fermé ; `null` : création ; un entrepôt : modification.
  const [formulaireEntrepot, setFormulaireEntrepot] = useState<Warehouse | null | undefined>(undefined);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [selectedWarehouse, setSelectedWarehouse] = useState<Warehouse | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [refusSuppression, setRefusSuppression] = useState<string | null>(null);

  const { isRole, hasPermission, relireSiRefus } = usePermissions();
  // ⚠ LA LISTE VIENT DE `useEntrepots`, rangée sous l'empreinte du périmètre :
  // un entrepôt que le propriétaire vient d'affecter apparaît au retour sur
  // l'onglet, sans recharger la page.
  const {
    membre,
    tous: warehouses,
    chargementListe,
    invalider: invaliderEntrepots,
  } = useEntrepots({ liste: true });
  // ⚠ CRÉER ET SUPPRIMER : LE PROPRIÉTAIRE SEUL. Un gérant tenait
  // `warehouses.create` par son rôle ; l'entrepôt qu'il créait n'était affecté
  // à personne, donc il disparaissait de sa propre liste au rechargement.
  const proprietaire = isRole("owner");
  const peutModifier = (w: Warehouse) =>
    membre !== null && peutModifierEntrepot(membre, hasPermission("warehouses.edit"), w.id);


  // Fetch data
  useEffect(() => {
    const fetchData = async () => {
      if (!session?.accessToken) return;

      try {
        // L'organisation vient du contexte d'`OrganizationChecker`,
        // qui ne rend ses enfants qu'une fois celle-ci chargée. La
        // redemander ici plaçait un `GET /organizations/` en tête
        // d'attente, avant la première requête utile de la page.
        if (organization) {
          const org = organization;

          const [stocksResult, lowStockResult, perimesResult, bientotResult, movementsResult] =
            await Promise.all([
              getStocks(session.accessToken, org.id),
              getLowStock(session.accessToken, org.id),
              getLots(session.accessToken, org.id, { etat: "perime", page_size: 4 }),
              getLots(session.accessToken, org.id, { etat: "bientot", page_size: 4 }),
              getStockMovements(session.accessToken, org.id, { page_size: 10 }),
            ]);

          if (stocksResult.success && stocksResult.data) {
            setStocks(stocksResult.data);
          }
          if (lowStockResult.success && lowStockResult.data) {
            setLowStockItems(lowStockResult.data);
          }
          setPeremptions({
            perimes: perimesResult.data?.results ?? [],
            bientot: bientotResult.data?.results ?? [],
            nbPerimes: perimesResult.data?.count ?? 0,
            nbBientot: bientotResult.data?.count ?? 0,
          });
          if (movementsResult.success && movementsResult.data) {
            setRecentMovements(movementsResult.data.results || []);
          }
        }
      } catch (error) {
        console.error("Error fetching stock data:", error);
        toast.error("Erreur lors du chargement des données");
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [session?.accessToken, organization?.id]);

  // Après création ou modification : l'objet du serveur, s'il porte son `id`.
  const apresEnregistrement = async (_entrepot: Warehouse | null, cree: boolean) => {
    setFormulaireEntrepot(undefined);
    toast.success(cree ? "Entrepôt créé avec succès" : "Entrepôt mis à jour avec succès");
    // ⚠ ON RELIT, ON N'INSÈRE PAS. Un serveur antérieur rend l'entrepôt créé
    // sans `id` : inséré tel quel, sa carte menait à « introuvable ». Relire la
    // liste vaut pour les deux cas, et porte la valeur de stock à jour.
    await invaliderEntrepots();
    if (cree) await refreshSubscription();
  };

  // Handle delete
  const handleDelete = async () => {
    if (!session?.accessToken || !organization?.id || !selectedWarehouse) return;

    setIsSubmitting(true);
    setRefusSuppression(null);

    try {
      const result = await deleteWarehouse(
        session.accessToken,
        organization.id,
        selectedWarehouse.id
      );
      if (result.success) {
        toast.success("Entrepôt supprimé avec succès");
        setShowDeleteDialog(false);
        setSelectedWarehouse(null);
        await invaliderEntrepots();
      } else {
        // Le serveur NOMME ce qui bloque : on l'écrit dans la boîte.
        relireSiRefus(result);
        setRefusSuppression(result.message || "La suppression a été refusée.");
      }
    } catch (error) {
      toast.error("Une erreur est survenue");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openCreateDialog = () => setFormulaireEntrepot(null);
  const openEditDialog = (warehouse: Warehouse) => setFormulaireEntrepot(warehouse);

  // Filter warehouses
  const filteredWarehouses = (Array.isArray(warehouses) ? warehouses : []).filter(
    w =>
      w.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      w.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Computed stats
  const safeStocks = Array.isArray(stocks) ? stocks : [];
  const safeWarehouses = Array.isArray(warehouses) ? warehouses : [];
  const safeLowStock = Array.isArray(lowStockItems) ? lowStockItems : [];
  const lotsAffiches = [...peremptions.perimes, ...peremptions.bientot].slice(0, 4);
  const aPeremptions = peremptions.nbPerimes + peremptions.nbBientot > 0;
  const aujourdhui = jourISO();

  const warehouseQuota = subscriptionStatus?.quotas?.warehouses;
  const warehouseLimit = warehouseQuota?.limit;
  const warehouseCurrent = warehouseQuota?.current ?? safeWarehouses.length;
  const warehouseQuotaReached =
    warehouseLimit != null && warehouseCurrent >= warehouseLimit;

  const totalProducts = new Set(safeStocks.map(s => s.product)).size;
  const totalQuantity = safeStocks.reduce((sum, s) => sum + parseFloat(s.quantity || "0"), 0);
  const totalValue = safeWarehouses.reduce((sum, w) => sum + parseFloat(w.stock_value || "0"), 0);
  const outOfStock = safeStocks.filter(s => parseFloat(s.quantity) <= 0).length;

  // Movement type config
  const getMovementConfig = (type: string) => {
    const configs: Record<string, { icon: typeof ArrowDownToLine; color: string; bg: string }> = {
      purchase: { icon: ArrowDownToLine, color: "text-green-600", bg: "bg-green-50" },
      sale: { icon: ArrowUpFromLine, color: "text-blue-600", bg: "bg-blue-50" },
      return_in: { icon: ArrowDownToLine, color: "text-cyan-600", bg: "bg-cyan-50" },
      return_out: { icon: ArrowUpFromLine, color: "text-orange-600", bg: "bg-orange-50" },
      transfer_in: { icon: ArrowDownToLine, color: "text-indigo-600", bg: "bg-indigo-50" },
      transfer_out: { icon: ArrowUpFromLine, color: "text-indigo-600", bg: "bg-indigo-50" },
      adjustment_in: { icon: ArrowDownToLine, color: "text-amber-600", bg: "bg-amber-50" },
      adjustment_out: { icon: ArrowUpFromLine, color: "text-amber-600", bg: "bg-amber-50" },
      damage: { icon: PackageX, color: "text-red-600", bg: "bg-red-50" },
      expired: { icon: PackageX, color: "text-red-600", bg: "bg-red-50" },
      initial: { icon: PackageCheck, color: "text-green-600", bg: "bg-green-50" },
    };
    return configs[type] || { icon: Activity, color: "text-gray-600", bg: "bg-gray-50" };
  };

  if (isLoading || chargementListe) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Gestion de stock</h1>
          <p className="text-sm text-gray-500 mt-1">
            Vue d&apos;ensemble de vos entrepôts, niveaux de stock et mouvements
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => router.push("/dashboard/stock/movements")}
          >
            <Activity className="h-4 w-4 mr-2" />
            Entrée de stock
          </Button>
          {proprietaire && (
            <Button
              onClick={openCreateDialog}
              className="bg-orange-500 hover:bg-orange-600"
              disabled={warehouseQuotaReached}
              title={
                warehouseQuotaReached
                  ? "Limite d'entrepôts atteinte pour votre formule"
                  : undefined
              }
            >
              <Plus className="h-4 w-4 mr-2" />
              Nouvel entrepôt
            </Button>
          )}
        </div>
      </div>
      {proprietaire && warehouseQuotaReached && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
          Limite d&apos;entrepôts atteinte ({warehouseCurrent}/{warehouseLimit}). Passez à une
          offre supérieure pour en ajouter.
        </p>
      )}

      {/* Relevés. Un seul panneau, sans ombre ni coin détaché : ce bloc se
          lit, il ne se clique pas. La séparation d'avec les raccourcis
          ci-dessous passe par la forme, pas par un liseré de couleur. */}
      <StatStrip>
        <StatStripItem
          label="Entrepôts"
          value={String(safeWarehouses.length)}
          icon={WarehouseIcon}
        />
        <StatStripItem
          label="Produits en stock"
          value={String(totalProducts)}
          icon={Package}
        />
        <StatStripItem
          label="Unités au total"
          value={formatDecimal(totalQuantity)}
          icon={Boxes}
          hint="Somme en unités de détail, tous produits confondus. Les contenants scellés y comptent pour leur contenu."
        />
        <StatStripItem
          label="Stock bas"
          value={String(safeLowStock.length)}
          icon={TrendingDown}
          tone="warn"
        />
        <StatStripItem
          label="En rupture"
          value={String(outOfStock)}
          icon={PackageX}
          tone="alert"
        />
        <StatStripItem
          label="Valeur totale"
          value={formatPrice(totalValue)}
          icon={BarChart3}
          tone="accent"
        />
      </StatStrip>

      {/* Raccourcis. Même largeur de colonne que le bandeau, mais tout leur
          comportement dit qu'on peut appuyer dessus. */}
      <div>
        <h2 className="mb-3 text-base font-semibold text-gray-900">Opérations</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <ActionTile
            href="/dashboard/stock/stock-levels"
            title="Niveaux de stock"
            description="Ce qui reste en rayon"
            icon={Package}
            accent="purple"
          />
          <ActionTile
            href="/dashboard/stock/movements"
            title="Mouvements"
            description="Entrées et sorties"
            icon={ClipboardList}
            accent="indigo"
          />
          <ActionTile
            href="/dashboard/stock/transfers"
            title="Transferts"
            description="D'un entrepôt à l'autre"
            icon={ArrowLeftRight}
            accent="cyan"
          />
          <ActionTile
            href="/dashboard/stock/adjustments"
            title="Ajustements"
            description="Corriger un écart"
            icon={SlidersHorizontal}
            accent="amber"
          />
          {/* ⚠ Une RÉQUISITION n'achète rien et ne bouge aucun stock : elle dit
              « il nous manque ceci ». Elle est ici parce que c'est devant le
              rayon qu'on la constate, pas dans un écran d'achats. */}
          <ActionTile
            href="/dashboard/stock/peremptions"
            title="Péremptions"
            description="Lots périmés et à surveiller"
            icon={CalendarClock}
            accent="amber"
          />
          <ActionTile
            href="/dashboard/stock/requisitions"
            title="Réquisitions"
            description="Ce qu'il faut acheter"
            icon={ShoppingBasket}
            accent="indigo"
          />
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column: Warehouses + Alerts */}
        <div className="min-w-0 lg:col-span-2 space-y-6">
          {/* Warehouses */}
          <div>
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="text-base font-semibold text-gray-900">Entrepôts</h2>
              <div className="relative w-full max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Rechercher..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-sm max-w-md"
                />
              </div>
            </div>

            {filteredWarehouses.length === 0 ? (
              <Card className="p-0">
                <CardContent className="p-8 text-center">
                  <WarehouseIcon className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">Aucun entrepôt</h3>
                  {searchQuery.trim() ? (
                    <p className="text-sm text-gray-500">
                      Aucun entrepôt ne correspond à « {searchQuery.trim()} ».
                    </p>
                  ) : proprietaire ? (
                    <>
                      <p className="text-sm text-gray-500 mb-4">
                        Créez votre premier entrepôt pour commencer à gérer votre stock.
                      </p>
                      <Button
                        onClick={openCreateDialog}
                        className="bg-orange-500 hover:bg-orange-600"
                        disabled={warehouseQuotaReached}
                        title={
                          warehouseQuotaReached
                            ? "Limite d'entrepôts atteinte pour votre formule"
                            : undefined
                        }
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        Créer un entrepôt
                      </Button>
                    </>
                  ) : (
                    // ⚠ Un membre sans entrepôt ne voit RIEN, et ce n'est pas une
                    // panne : on lui dit à qui demander, plutôt qu'un « créez-en
                    // un » qu'il ne peut pas faire.
                    <p className="text-sm text-gray-500">
                      Aucun entrepôt ne vous est assigné. Demandez au propriétaire de vous en
                      affecter un.
                    </p>
                  )}
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredWarehouses.map(warehouse => (
                  <Card key={warehouse.id} className="p-0 hover:shadow-md transition-shadow">
                    <CardContent className="p-4">
                      <div
                        role="link"
                        tabIndex={0}
                        className="cursor-pointer rounded-md -m-1 p-1 outline-none hover:bg-gray-50/80 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
                        onClick={() =>
                          router.push(`/dashboard/stock/warehouses/${warehouse.id}`)
                        }
                        onKeyDown={e => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            router.push(`/dashboard/stock/warehouses/${warehouse.id}`);
                          }
                        }}
                      >
                        <div className="flex items-start justify-between mb-3 gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="p-2 bg-blue-100 rounded-lg shrink-0">
                              <WarehouseIcon className="h-5 w-5 text-blue-600" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-medium text-gray-900 truncate">
                                {warehouse.name}
                              </h3>
                              <p className="text-xs text-gray-500">{warehouse.code}</p>
                            </div>
                          </div>
                          <div
                            className="shrink-0"
                            onClick={e => e.stopPropagation()}
                            onPointerDown={e => e.stopPropagation()}
                          >
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() =>
                                    router.push(`/dashboard/stock/warehouses/${warehouse.id}`)
                                  }
                                >
                                  <Eye className="h-4 w-4 mr-2" />
                                  Voir détails
                                </DropdownMenuItem>
                                {peutModifier(warehouse) && (
                                  <DropdownMenuItem onClick={() => openEditDialog(warehouse)}>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Modifier
                                  </DropdownMenuItem>
                                )}
                                {proprietaire && (
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setSelectedWarehouse(warehouse);
                                      setRefusSuppression(null);
                                      setShowDeleteDialog(true);
                                    }}
                                    className="text-destructive"
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Supprimer
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>

                        {warehouse.address && (
                          <div className="flex items-start gap-2 text-sm text-gray-500 mb-3">
                            <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
                            <span className="line-clamp-1">{warehouse.address}</span>
                          </div>
                        )}

                        <div className="flex items-center gap-2 mb-3">
                          {warehouse.is_default && (
                            <Badge variant="secondary" className="text-xs">
                              Principal
                            </Badge>
                          )}
                          <Badge
                            variant={warehouse.is_active ? "default" : "secondary"}
                            className={warehouse.is_active ? "bg-success/15 text-success" : ""}
                          >
                            {warehouse.is_active ? "Actif" : "Inactif"}
                          </Badge>
                        </div>

                        <div className="pt-3 border-t">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-gray-500">Valeur du stock</span>
                            <span className="font-semibold">
                              {formatPrice(warehouse.stock_value || "0")}
                            </span>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Recent Movements */}
        <div className="flex flex-col gap-5">

          {/* Alerts */}
          {(safeLowStock.length > 0 || aPeremptions) && (
            <div className="space-y-4">
              {safeLowStock.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm flex items-center gap-2">
                      <TrendingDown className="h-4 w-4 text-orange-500" />
                      Stock bas ({safeLowStock.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="space-y-2">
                      {safeLowStock.slice(0, 4).map(item => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between p-2 bg-orange-50 rounded-lg"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-sm truncate">{item.product_name}</p>
                            <p className="text-xs text-gray-500">{item.warehouse_name}</p>
                          </div>
                          <span className="font-semibold text-orange-600 text-sm ml-2 text-right">
                            {item.stock_display?.trim() || formatDecimal(item.quantity)}
                          </span>
                        </div>
                      ))}
                      {safeLowStock.length > 4 && (
                        <Link
                          href="/dashboard/stock/stock-levels?filter=low"
                          className="block text-center text-sm text-orange-600 hover:underline pt-1"
                        >
                          Voir tous →
                        </Link>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {aPeremptions && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm flex items-center gap-2">
                      <CalendarClock className="h-4 w-4 text-red-500" />
                      Péremptions
                    </CardTitle>
                    <div className="flex flex-wrap gap-1.5">
                      {peremptions.nbPerimes > 0 && (
                        <Badge variant="destructive">
                          {peremptions.nbPerimes} {peremptions.nbPerimes < 2 ? "lot périmé" : "lots périmés"}
                        </Badge>
                      )}
                      {peremptions.nbBientot > 0 && (
                        <Badge variant="outline" className="border-warning text-warning">
                          {peremptions.nbBientot} bientôt
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="space-y-2">
                      {lotsAffiches.map(lot => {
                        const reste = lot.expiry_date ? joursRestants(lot.expiry_date, aujourdhui) : null;
                        const perime = lot.etat === "perime";
                        return (
                          <Link
                            key={lot.id}
                            href={`/dashboard/stock/peremptions?lot=${lot.id}`}
                            className={`flex items-center justify-between gap-2 rounded-lg p-2 ${
                              perime ? "bg-red-50" : "bg-amber-50"
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-sm truncate">{lot.product_name}</p>
                              <p className="text-xs text-gray-500 truncate">
                                {lot.warehouse_name} · Lot {lot.batch_number}
                              </p>
                            </div>
                            <div className="ml-2 shrink-0 text-right">
                              <p className={`text-sm font-semibold tabular-nums ${perime ? "text-red-600" : "text-amber-700"}`}>
                                {dateFrDuJour(lot.expiry_date)}
                              </p>
                              {reste !== null && (
                                <p className="text-xs text-gray-500">{phraseJoursRestants(reste)}</p>
                              )}
                            </div>
                          </Link>
                        );
                      })}
                      <Link
                        href="/dashboard/stock/peremptions"
                        className="block text-center text-sm text-red-600 hover:underline pt-1"
                      >
                        Voir les péremptions →
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Activity className="h-4 w-4 text-indigo-500" />
                  Derniers mouvements
                </CardTitle>
                <Link
                  href="/dashboard/stock/movements"
                  className="text-xs text-orange-600 hover:underline"
                >
                  Voir tout →
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {recentMovements.length === 0 ? (
                <div className="text-center py-8">
                  <ClipboardList className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm text-gray-500">Aucun mouvement récent</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {recentMovements.slice(0, 4).map(movement => {
                    const config = getMovementConfig(movement.movement_type);
                    const MovIcon = config.icon;
                    const qty = parseFloat(movement.quantity);
                    return (
                      <div
                        key={movement.id}
                        className={`flex items-center gap-3 p-2 rounded-lg ${config.bg}`}
                      >
                        <div className={`p-1.5 rounded ${config.color}`}>
                          <MovIcon className="h-3.5 w-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">
                            {movement.product_name}
                          </p>
                          <p className="text-xs text-gray-500">
                            {movement.movement_type_display} • {movement.warehouse_name}
                          </p>
                        </div>
                        <div className="text-right">
                          <p
                            className={`text-sm font-semibold ${qty > 0 ? "text-green-600" : qty < 0 ? "text-red-600" : "text-gray-600"
                              }`}
                          >
                            {qty > 0 ? "+" : qty < 0 ? "-" : ""}
                            {movement.quantity_display?.trim() || formatDecimal(Math.abs(qty))}
                          </p>
                          <p className="text-xs text-gray-400">
                            {formatDateTime(movement.created_at)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Create/Edit Warehouse Dialog - monté à l'ouverture */}
      {formulaireEntrepot !== undefined && (
        <WarehouseFormDialog
          entrepot={formulaireEntrepot}
          onClose={() => setFormulaireEntrepot(undefined)}
          onSaved={apresEnregistrement}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Supprimer l&apos;entrepôt</DialogTitle>
            <DialogDescription>
              Êtes-vous sûr de vouloir supprimer l&apos;entrepôt &quot;{selectedWarehouse?.name}&quot; ?
              Cette action est irréversible. Les caisses rattachées seront désactivées.
            </DialogDescription>
          </DialogHeader>
          {refusSuppression && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{refusSuppression}</span>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
              Annuler
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
