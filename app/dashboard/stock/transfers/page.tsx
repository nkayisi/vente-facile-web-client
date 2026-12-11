"use client";

import { messageDeRefus } from "@/lib/perimeter-refusal";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelectAsyncWithEmpty } from "@/components/ui/searchable-select-async-empty";
import { useEntrepots } from "@/hooks/use-entrepots";
import { usePermissions } from "@/components/auth/permissions-provider";
import {
  cotesDuTransfert,
  destinationsDeTransfert,
  filtrerParTerme,
  libelleEntrepot,
} from "@/lib/stock/entrepots";
import { SearchableSelectAsync } from "@/components/ui/searchable-select-async";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Search,
  ArrowLeft,
  Loader2,
  Plus,
  ArrowLeftRight,
  MoreVertical,
  Eye,
  Truck,
  PackageCheck,
  XCircle,
  CheckCircle,
  Clock,
  Filter,
  Warehouse as WarehouseIcon,
  Package,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { formatDate } from "@/lib/format";
import { checkAvailability, getProduct, Product } from "@/actions/products.actions";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RendreDisponibleIci } from "@/components/products/rendre-disponible-ici";
import { createProductSearchHandler } from "@/lib/product-search";
import { retenirArticles } from "@/lib/articles-trouves";
import { getPackaging, formatPackagedSplit } from "@/lib/packaging";
import {
  afficherPartage,
  alerteDisponible,
  resumeConversion,
  verifierQuantite,
  type ErreursQuantite,
  type PartageStock,
  type SaisieQuantite,
} from "@/lib/stock/lignes-conditionnees";
import { PackagedQuantityInput } from "@/components/stock/packaged-quantity-input";
import {
  getStockTransfers,
  createStockTransfer,
  approveStockTransfer,
  shipStockTransfer,
  receiveStockTransfer,
  cancelStockTransfer,
  getStocks,
  Stock,
  StockTransfer,
  Warehouse,
  TransferStatus,
  CreateStockTransferData,
} from "@/actions/stock.actions";
import { DataPagination } from "@/components/shared/DataPagination";
import { useOrganization } from "@/components/auth/organization-checker";
import { PerimeterFilters, type PerimeterValue } from "@/components/filters/perimeter-filters";
import { usePerimeter } from "@/hooks/use-perimeter";
import { pluriel } from "@/lib/accord";

const STATUS_CONFIG: Record<TransferStatus, { label: string; color: string; icon: any }> = {
  draft: { label: "Brouillon", color: "bg-gray-100 text-gray-700", icon: Clock },
  pending: { label: "En attente", color: "bg-yellow-100 text-yellow-700", icon: Clock },
  in_transit: { label: "En transit", color: "bg-blue-100 text-blue-700", icon: Truck },
  completed: { label: "Terminé", color: "bg-green-100 text-green-700", icon: CheckCircle },
  cancelled: { label: "Annulé", color: "bg-red-100 text-red-700", icon: XCircle },
};

export default function TransfersPage() {
  const { data: session } = useSession();
  const router = useRouter();

  // State
  const [isLoading, setIsLoading] = useState(true);
  const { organization } = useOrganization();
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  // La SOURCE se choisit parmi ses entrepôts ; la DESTINATION dans l'annuaire,
  // qui porte tous les entrepôts actifs de l'établissement, noms seuls.
  const entrepots = useEntrepots({ liste: true, annuaire: true });
  const warehouses: Warehouse[] = entrepots.tous;
  const { relireSiRefus } = usePermissions();
  const [products, setProducts] = useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const pageSize = 20;

  // Dialog states
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const queryClient = useQueryClient();

  // Form state
  const [formData, setFormData] = useState<CreateStockTransferData>({
    source_warehouse: "",
    destination_warehouse: "",
    notes: "",
    items: [],
  });

  // Item being added
  const [newItem, setNewItem] = useState<{
    product: string;
    quantity_requested: number;
    package_quantity?: number;
    loose_quantity?: number;
  }>({
    product: "",
    quantity_requested: 0,
  });

  /** Messages sous les champs de quantité. Un appui doit RÉPONDRE. */
  const [newItemErrors, setNewItemErrors] = useState<ErreursQuantite>({});

  /**
   * La ligne de stock de l'article choisi, DANS L'ENTREPÔT SOURCE.
   *
   * ⚠ Elle est demandée à l'unité (`getStocks({ warehouse, product })`) et non
   * lue dans une liste : `stocks/by-warehouse/` est PAGINÉ côté serveur, et
   * `getStockByWarehouse` n'en garde que la première page. Sur un dépôt qui
   * porte plus d'une page de rayons, tout article au-delà serait annoncé sans
   * stock - ce qui, sur un transfert, ferait taire l'avertissement là où il
   * compte le plus.
   */
  const [sourceStock, setSourceStock] = useState<Stock | null>(null);

  /** Conditionnement du produit en cours de saisie, `null` s'il se vend à l'unité. */
  const newItemPackaging = getPackaging(products.find(p => p.id === newItem.product));

  const sourceWarehouse = warehouses.find(w => w.id === formData.source_warehouse) ?? null;

  /**
   * Le disponible de la source, réservations imputées comme le fait le serveur.
   *
   * `null` n'est PAS zéro : sans ligne de stock dans ce dépôt, on ne fabrique
   * pas un « 0 » qui affirmerait une rupture qu'on n'a pas constatée.
   */
  const disponible: PartageStock | null = sourceStock
    ? {
        contenants: Number(sourceStock.available_packages ?? 0),
        vrac: Number(sourceStock.available_loose ?? 0),
        total: Number(sourceStock.available_quantity ?? 0),
      }
    : null;

  const saisie: SaisieQuantite = {
    conditionnement: newItemPackaging,
    contenants: newItem.package_quantity ?? null,
    vrac: newItemPackaging
      ? (newItem.loose_quantity ?? null)
      : (newItem.quantity_requested || null),
  };
  const recap = resumeConversion(saisie, "transférez");
  const alerte = alerteDisponible(saisie, disponible);

  // Les articles DISPONIBLES dans l'entrepôt source, page par page : on
  // n'expédie que ce qu'il vend. La destination, elle, est contrôlée par le
  // serveur à la création, qui nomme les articles qu'elle ne vend pas.
  const sourceDuTransfert = formData.source_warehouse;
  const searchProducts = useMemo(
    () =>
      session?.accessToken && organization
        ? createProductSearchHandler(session.accessToken, organization.id, {
            perimetre: { entrepot: sourceDuTransfert },
            onResults: results => setProducts(prev => retenirArticles(prev, results)),
          })
        : async () => [],
    [session?.accessToken, organization, sourceDuTransfert]
  );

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

          // Fetch transfers
          await fetchTransfers(org.id);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
        toast.error("Erreur lors du chargement des données");
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [session?.accessToken, organization?.id]);

  // Fetch transfers with filters
  const perimetre = usePerimeter();
  const [perimeterValue, setPerimeterValue] = useState<PerimeterValue>({
    warehouse: null,
    user: null,
  });

  const fetchTransfers = useCallback(async (orgId?: string) => {
    if (!session?.accessToken) return;
    const id = orgId || organization?.id;
    if (!id) return;

    const filters: any = { page: currentPage, page_size: pageSize };
    if (selectedStatus !== "all") filters.status = selectedStatus;
    if (searchQuery) filters.search = searchQuery;
    // ENTREPÔT SEUL : ni un transfert ni un ajustement ne se filtre par
    // utilisateur - ce sont des mouvements de marchandise, pas des journées de
    // travail. Le serveur applique la sémantique OU sur un transfert (source
    // OU destination) : le borner sur la seule source cacherait au magasinier
    // de destination ce qu'il doit réceptionner.
    {
      const scope = perimetre.effective({
        warehouse: perimeterValue.warehouse ?? undefined,
      });
      if (scope.warehouse) filters.warehouse = scope.warehouse;
    }

    const result = await getStockTransfers(session.accessToken, id, filters);
    if (result.success && result.data) {
      setTransfers(result.data.results);
      setTotalCount(result.data.count);
      setHasNext(result.data.next !== null);
      setHasPrevious(result.data.previous !== null);
    }
    // `perimetre` et l'entrepôt choisi EN DÉPENDANCE : sans eux, changer de
    // dépôt ne relance pas la requête, et le filtre est inerte - l'écran
    // annonce un périmètre qu'il n'a jamais appliqué.
  }, [
    session?.accessToken, organization?.id, currentPage, pageSize,
    selectedStatus, searchQuery, perimetre, perimeterValue.warehouse,
  ]);

  /**
   * Changer un filtre remet à la page 1.
   *
   * ⚠ Cette fonction était écrite pour cela et n'avait AUCUN appelant : les
   * trois filtres de la page posaient leur `setState` en direct. Depuis la
   * page 3, filtrer rendait donc « Aucun résultat » sur un écran qui en a -
   * un vide qui se lit comme une absence de données. La câbler, c'est traiter
   * le défaut qu'elle signalait.
   *
   * Générique : le périmètre n'est pas une chaîne, et c'est le filtre qu'on
   * oubliait le plus souvent.
   */
  const handleFilterChange = <T,>(setter: (value: T) => void, value: T) => {
    setter(value);
    setCurrentPage(1);
  };

  const totalPages = Math.ceil(totalCount / pageSize);

  // Refetch when filters or page change
  useEffect(() => {
    if (organization) {
      fetchTransfers();
    }
  }, [organization, fetchTransfers]);

  /**
   * Le disponible de l'article choisi, dans l'entrepôt source.
   *
   * Les dépendances sont PRIMITIVES : un objet reconstruit à chaque rendu
   * relancerait l'effet sans fin, sans erreur et sans rien à l'écran. C'est la
   * famille de défaut qui a fait tourner l'écran d'encaissement du terminal en
   * boucle.
   */
  useEffect(() => {
    const produit = newItem.product;
    const depot = formData.source_warehouse;
    if (!session?.accessToken || !organization?.id || !produit || !depot) {
      setSourceStock(null);
      return;
    }
    let vivant = true;
    getStocks(session.accessToken, organization.id, { warehouse: depot, product: produit }).then(
      res => {
        // Une réponse arrivée APRÈS un changement d'article ne doit pas se
        // ranger : elle décrirait le stock du précédent.
        if (vivant) setSourceStock(res.success && res.data?.length ? res.data[0] : null);
      }
    );
    return () => {
      vivant = false;
    };
  }, [newItem.product, formData.source_warehouse, session?.accessToken, organization?.id]);

  const addItem = async () => {
    if (!newItem.product) {
      toast.error("Veuillez sélectionner un produit");
      return;
    }

    let product = products.find(p => p.id === newItem.product);
    if (!product && session?.accessToken && organization) {
      const res = await getProduct(session.accessToken, organization.id, newItem.product);
      const refus = messageDeRefus(res);
      if (refus) toast.error(refus);
      if (res.success && res.data) {
        product = res.data;
        setProducts(prev => (prev.some(p => p.id === product!.id) ? prev : [...prev, product!]));
      }
    }
    if (!product) {
      toast.error("Produit introuvable");
      return;
    }

    const packaging = getPackaging(product);
    const packages = newItem.package_quantity ?? 0;
    const loose = newItem.loose_quantity ?? 0;

    // Le message va SOUS le champ fautif, et il nomme les canaux réellement
    // offerts. Un toast « quantité valide » ne dit ni où corriger, ni en quoi
    // se compte l'article, et il disparaît avant qu'on ait relu le formulaire.
    const erreurs = verifierQuantite({
      conditionnement: packaging,
      contenants: newItem.package_quantity ?? null,
      vrac: packaging ? (newItem.loose_quantity ?? null) : (newItem.quantity_requested || null),
    });
    setNewItemErrors(erreurs);
    if (Object.keys(erreurs).length > 0) return;

    const ligne = {
      product: newItem.product,
      // Produit vendu par contenant : on charge le camion en cartons, le
      // serveur convertit en unité de détail. `quantity_requested` ne part
      // alors PAS - le serveur le recompose, et le lui souffler ferait
      // cohabiter deux vérités sur la même ligne.
      ...(packaging
        ? {
            package_quantity: packages,
            // Une valeur restée d'un article précédent ne doit pas partir : sur
            // un article vendu en gros seul, le champ n'existe pas à l'écran, et
            // le serveur refuserait la ligne.
            loose_quantity: packaging.packageOnly ? 0 : loose,
          }
        : { quantity_requested: newItem.quantity_requested }),
    };

    setFormData({
      ...formData,
      // Le même article deux fois n'est pas deux lignes : la seconde saisie
      // REMPLACE la première. Deux lignes sur le même produit se lisent comme
      // un doublon à l'expédition, et personne ne sait laquelle fait foi.
      items: [...formData.items.filter(i => i.product !== newItem.product), ligne],
    });

    setNewItem({ product: "", quantity_requested: 0 });
    setNewItemErrors({});
  };

  // Remove item from transfer
  const removeItem = (index: number) => {
    setFormData({
      ...formData,
      items: formData.items.filter((_, i) => i !== index),
    });
  };

  // ┌────────────────────────────────────────────────────────────────────────┐
  // │ LA DESTINATION DOIT VENDRE CE QU'ON LUI EXPÉDIE.                       │
  // │                                                                        │
  // │ Le serveur refuse à la création un transfert dont un article n'est pas │
  // │ disponible à destination (décision 11). On le vérifie dès que les      │
  // │ lignes et la destination sont connues, pour le dire AVANT l'envoi, et  │
  // │ proposer de l'y rendre disponible à qui en a le droit.                 │
  // └────────────────────────────────────────────────────────────────────────┘
  const destinationDuTransfert = formData.destination_warehouse;
  const articlesDuTransfert = useMemo(
    () => [...new Set(formData.items.map((i) => i.product))].sort(),
    [formData.items]
  );
  const verification = useQuery({
    queryKey: ["transfert-destination", organization?.id, destinationDuTransfert, articlesDuTransfert],
    queryFn: async () => {
      const r = await checkAvailability(
        session?.accessToken ?? "",
        organization?.id ?? "",
        destinationDuTransfert,
        articlesDuTransfert
      );
      if (!r.success || !r.data) throw new Error(r.message);
      return r.data;
    },
    enabled: Boolean(
      showCreateDialog && session?.accessToken && organization?.id &&
        destinationDuTransfert && articlesDuTransfert.length > 0
    ),
  });
  const indisponiblesADestination =
    destinationDuTransfert && articlesDuTransfert.length > 0 ? verification.data?.indisponibles ?? [] : [];

  // Handle form submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.accessToken || !organization?.id) return;

    if (!formData.source_warehouse || !formData.destination_warehouse) {
      toast.error("Veuillez sélectionner les entrepôts source et destination");
      return;
    }

    if (formData.source_warehouse === formData.destination_warehouse) {
      toast.error("Les entrepôts source et destination doivent être différents");
      return;
    }

    if (formData.items.length === 0) {
      toast.error("Veuillez ajouter au moins un article");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await createStockTransfer(session.accessToken, organization.id, formData);
      if (result.success) {
        toast.success("Transfert créé avec succès");
        setShowCreateDialog(false);
        fetchTransfers();
        setFormData({
          source_warehouse: "",
          destination_warehouse: "",
          notes: "",
          items: [],
        });
      } else {
        relireSiRefus(result);
        toast.error(result.message || "Erreur lors de la création");
      }
    } catch (error) {
      toast.error("Une erreur est survenue");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle transfer actions
  const handleAction = async (
    transferId: string,
    action: "approve" | "ship" | "receive" | "cancel"
  ) => {
    if (!session?.accessToken || !organization?.id) return;

    setIsSubmitting(true);

    try {
      let result;
      switch (action) {
        case "approve":
          result = await approveStockTransfer(session.accessToken, organization.id, transferId);
          break;
        case "ship":
          result = await shipStockTransfer(session.accessToken, organization.id, transferId);
          break;
        case "receive":
          result = await receiveStockTransfer(session.accessToken, organization.id, transferId);
          break;
        case "cancel":
          result = await cancelStockTransfer(session.accessToken, organization.id, transferId);
          break;
      }

      if (result?.success) {
        toast.success(result.message);
        fetchTransfers();
      } else {
        if (result) relireSiRefus(result);
        toast.error(result?.message || "Erreur lors de l'action");
      }
    } catch (error) {
      toast.error("Une erreur est survenue");
    } finally {
      setIsSubmitting(false);
    }
  };


  if (isLoading) {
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
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Transferts de stock</h1>
            <p className="text-sm text-gray-500 mt-1">
              Gérez les transferts entre entrepôts ({totalCount} au total)
            </p>
          </div>
        </div>
        <Button
          onClick={() => setShowCreateDialog(true)}
          className="bg-orange-500 hover:bg-orange-600"
        >
          <Plus className="h-4 w-4 mr-2" />
          Nouveau transfert
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div className="relative flex-1 max-w-lg">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Rechercher par référence..."
            value={searchQuery}
            onChange={e => handleFilterChange(setSearchQuery, e.target.value)}
            className="pl-9"
          />
        </div>

        <PerimeterFilters
          value={perimeterValue}
          onChange={v => handleFilterChange(setPerimeterValue, v)}
          withUser={false}
        />

        <Select value={selectedStatus} onValueChange={v => handleFilterChange(setSelectedStatus, v)}>
          <SelectTrigger className="max-w-max">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Statut" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les statuts</SelectItem>
            {Object.entries(STATUS_CONFIG).map(([value, config]) => (
              <SelectItem key={value} value={value}>
                {config.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Transfers List */}
      {transfers.length === 0 ? (
        <Card className="p-0">
          <CardContent className="p-8 text-center">
            <ArrowLeftRight className="h-12 w-12 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">Aucun transfert</h3>
            <p className="text-sm text-gray-500 mb-4">
              Créez un transfert pour déplacer des produits entre entrepôts
            </p>
            <Button
              onClick={() => setShowCreateDialog(true)}
              className="bg-orange-500 hover:bg-orange-600"
            >
              <Plus className="h-4 w-4 mr-2" />
              Créer un transfert
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {transfers.map(transfer => {
            const statusConfig = STATUS_CONFIG[transfer.status];
            const StatusIcon = statusConfig.icon;

            return (
              <Card key={transfer.id} className="p-0">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 flex-1">
                      {/* Icon */}
                      <div className={`p-2 rounded-lg ${statusConfig.color}`}>
                        <StatusIcon className="h-5 w-5" />
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="font-medium text-gray-900">{transfer.reference}</h3>
                          <Badge className={statusConfig.color}>{statusConfig.label}</Badge>
                        </div>

                        <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
                          <WarehouseIcon className="h-4 w-4" />
                          <span>{transfer.source_warehouse_name}</span>
                          <ArrowLeftRight className="h-4 w-4 text-gray-400" />
                          <span>{transfer.destination_warehouse_name}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                          <span>{pluriel(transfer.items_count ?? 0, "article", "articles")}</span>
                          <span>Créé le {formatDate(transfer.requested_at)}</span>
                          {transfer.requested_by_name && (
                            <span>Par: {transfer.requested_by_name}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() =>
                            router.push(`/dashboard/stock/transfers/${transfer.id}`)
                          }
                        >
                          <Eye className="h-4 w-4 mr-2" />
                          Voir détails
                        </DropdownMenuItem>

                        {transfer.status === "draft" && cotesDuTransfert(entrepots.membre, transfer).source && (
                          <DropdownMenuItem
                            onClick={() => handleAction(transfer.id, "approve")}
                          >
                            <CheckCircle className="h-4 w-4 mr-2" />
                            Approuver
                          </DropdownMenuItem>
                        )}

                        {(transfer.status === "draft" || transfer.status === "pending") &&
                          cotesDuTransfert(entrepots.membre, transfer).source && (
                          <DropdownMenuItem onClick={() => handleAction(transfer.id, "ship")}>
                            <Truck className="h-4 w-4 mr-2" />
                            Expédier
                          </DropdownMenuItem>
                        )}

                        {transfer.status === "in_transit" &&
                          cotesDuTransfert(entrepots.membre, transfer).destination && (
                          <DropdownMenuItem
                            onClick={() => handleAction(transfer.id, "receive")}
                          >
                            <PackageCheck className="h-4 w-4 mr-2" />
                            Réceptionner
                          </DropdownMenuItem>
                        )}

                        {transfer.status !== "completed" &&
                          transfer.status !== "cancelled" &&
                          cotesDuTransfert(entrepots.membre, transfer).source && (
                          <DropdownMenuItem
                            onClick={() => handleAction(transfer.id, "cancel")}
                            className="text-red-600"
                          >
                            <XCircle className="h-4 w-4 mr-2" />
                            Annuler
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-6">
              <DataPagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                hasNext={hasNext}
                hasPrevious={hasPrevious}
              />
            </div>
          )}
        </div>
      )}

      {/* Create Transfer Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nouveau transfert de stock</DialogTitle>
            <DialogDescription>
              Transférez des produits d'un entrepôt à un autre
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Entrepôt source *</Label>
                <SearchableSelectAsyncWithEmpty
                  value={formData.source_warehouse || null}
                  onValueChange={value =>
                    setFormData({ ...formData, source_warehouse: value || "" })
                  }
                  onSearch={entrepots.chercher.action}
                  emptyLabel="-"
                  placeholder="Source"
                  searchPlaceholder="Rechercher un entrepôt..."
                  disabled={!session?.accessToken || !organization?.id}
                />
              </div>

              <div className="space-y-2">
                <Label>Entrepôt destination *</Label>
                <SearchableSelectAsyncWithEmpty
                  value={formData.destination_warehouse || null}
                  onValueChange={value =>
                    setFormData({ ...formData, destination_warehouse: value || "" })
                  }
                  // ⚠ L'ANNUAIRE, PAS LA LISTE DE LECTURE : on expédie vers
                  // n'importe quel entrepôt actif, même hors de son périmètre.
                  // La liste de lecture ne montrait que les siens, si bien qu'un
                  // magasinier ne pouvait expédier qu'à lui-même. La SOURCE est
                  // retirée : un transfert sur place se refuserait au serveur.
                  onSearch={async (q: string) =>
                    filtrerParTerme(
                      destinationsDeTransfert(entrepots.annuaire, formData.source_warehouse),
                      q
                    ).map(e => ({ value: e.id, label: libelleEntrepot(e, "action") }))
                  }
                  resetKey={`${formData.source_warehouse}|${entrepots.annuaire.length}`}
                  emptyLabel="-"
                  placeholder="Destination"
                  searchPlaceholder="Rechercher un entrepôt..."
                  disabled={
                    !session?.accessToken || !organization?.id || !formData.source_warehouse
                  }
                />
                {!formData.source_warehouse && (
                  <p className="text-xs text-muted-foreground">
                    Choisissez d&apos;abord la source.
                  </p>
                )}
                {entrepots.annuaireDegrade && (
                  <p className="text-xs text-muted-foreground">
                    Seuls vos entrepôts sont proposés : la liste de tout l&apos;établissement
                    n&apos;est pas disponible sur ce serveur.
                  </p>
                )}
              </div>
            </div>

            {/*
              LE BOUTON SUIT LES CHAMPS QU'IL VALIDE.

              Il était posé SUR LA MÊME LIGNE que le sélecteur de produit, donc
              AU-DESSUS du bloc de quantités qu'il enregistre : on lisait
              « produit, ajouter », puis on découvrait des cases en dessous.
              L'ordre de lecture doit être l'ordre du geste - choisir, compter,
              ajouter.
            */}
            <div className="space-y-3 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-2">
                <Label>Ajouter un article</Label>
                {formData.items.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {formData.items.length} déjà au bordereau
                  </span>
                )}
              </div>

              <SearchableSelectAsync
                onSearch={searchProducts}
                resetKey={formData.source_warehouse}
                disabled={!formData.source_warehouse}
                value={newItem.product || undefined}
                onValueChange={value => {
                  setNewItem({
                    ...newItem,
                    product: value,
                    quantity_requested: 0,
                    package_quantity: undefined,
                    loose_quantity: undefined,
                  });
                  setNewItemErrors({});
                }}
                placeholder="Sélectionner un produit"
                searchPlaceholder="Rechercher un produit..."
                className="w-full"
              />

              {!formData.source_warehouse ? (
                <p className="text-sm text-muted-foreground">
                  Choisissez d&apos;abord l&apos;entrepôt source : c&apos;est lui qui dit ce
                  qui est disponible.
                </p>
              ) : !newItem.product ? (
                <p className="text-sm text-muted-foreground">
                  Cherchez un article par son nom, son code ou son code-barres.
                </p>
              ) : (
                <>
                  {/* Le disponible est RELEVÉ sur la ligne de stock de la
                      source. `null` n'est pas zéro : sans ligne dans ce dépôt,
                      on le DIT plutôt que d'afficher « 0 », qui affirmerait une
                      rupture qu'on n'a pas constatée. */}
                  <p className="text-xs text-muted-foreground">
                    {disponible
                      ? `Disponible dans ${sourceWarehouse?.name ?? "la source"} : `
                      : `Aucune ligne de stock dans ${sourceWarehouse?.name ?? "la source"}.`}
                    {disponible && (
                      <span className="font-medium text-foreground">
                        {afficherPartage(newItemPackaging, disponible)}
                      </span>
                    )}
                  </p>

                  <PackagedQuantityInput
                    packaging={newItemPackaging}
                    packages={newItem.package_quantity}
                    loose={newItem.loose_quantity}
                    quantity={newItem.quantity_requested || undefined}
                    onChange={next => {
                      setNewItem({
                        ...newItem,
                        package_quantity: next.packages,
                        loose_quantity: next.loose,
                        quantity_requested: next.quantity ?? 0,
                      });
                      setNewItemErrors({});
                    }}
                    recap={recap}
                    alerte={alerte}
                    erreurs={newItemErrors}
                    simpleLabel="Quantité à transférer"
                    idPrefix="transfer"
                  />

                  <Button type="button" variant="outline" className="w-full" onClick={addItem}>
                    <Plus className="mr-2 h-4 w-4" />
                    Ajouter au bordereau
                  </Button>
                </>
              )}
            </div>

            {/* Items List */}
            {formData.items.length > 0 && (
              <div className="border rounded-lg divide-y">
                {formData.items.map((item, index) => {
                  const product = products.find(p => p.id === item.product);
                  return (
                    <div key={index} className="flex items-center justify-between p-3">
                      <div>
                        <p className="font-medium text-sm">{product?.name}</p>
                        <p className="text-xs text-gray-500">{product?.sku}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-medium">
                          {(() => {
                            const packaging = getPackaging(product);
                            if (!packaging) return item.quantity_requested;
                            // La saisie porte DÉJÀ les deux compteurs : la
                            // recomposer en total pour la redécouper ferait
                            // d'une demande de « 1 casier + 30 bouteilles »
                            // un « 2 casiers + 6 bouteilles ».
                            return formatPackagedSplit(
                              packaging,
                              item.package_quantity ?? 0,
                              item.loose_quantity ?? 0
                            );
                          })()}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-red-500"
                          onClick={() => removeItem(index)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea
                value={formData.notes}
                onChange={e => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Notes optionnelles..."
                rows={2}
              />
            </div>

            {verification.data ? (
              <RendreDisponibleIci
                articles={indisponiblesADestination}
                entrepot={verification.data.warehouse}
                peutGerer={verification.data.peut_gerer_ici}
                onFait={() =>
                  void queryClient.invalidateQueries({ queryKey: ["transfert-destination"] })
                }
              />
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowCreateDialog(false)}>
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={
                  isSubmitting || formData.items.length === 0 || indisponiblesADestination.length > 0
                }
                className="bg-orange-500 hover:bg-orange-600"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Créer le transfert
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
