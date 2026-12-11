"use client";

import { CreateProductSuggestion } from "@/components/products/create-product-suggestion";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { StatValue } from "@/components/shared/StatValue";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { PermissionGate } from "@/components/auth/permission-gate";
import { SearchableSelectAsyncWithEmpty } from "@/components/ui/searchable-select-async-empty";
import {
    createCategorySearchHandler,
    createBrandSearchHandler,
} from "@/lib/select-search-handlers";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Package,
    Plus,
    Search,
    Filter,
    MoreVertical,
    Edit,
    Trash2,
    Eye,
    Loader2,
    AlertTriangle,
    Barcode,
    Tag,
    X,
    FolderTree,
    Ruler,
    Download,
    Upload,
    FileSpreadsheet,
    FileText,
    CheckCircle2,
    XCircle,
    Store,
} from "lucide-react";
import {
    getProducts,
    getCategories,
    getBrands,
    getUnits,
    deleteProduct,
    downloadImportTemplate,
    importProducts,
    exportProducts,
    getAvailabilitySummary,
    Product,
    ProductFilters,
    ImportResult,
} from "@/actions/products.actions";
import { useQuery } from "@tanstack/react-query";
import { AUCUN_ENTREPOT_CHOISI, cochesInitiales } from "@vente-facile/core";
import { ChoixEntrepots, type EntrepotCochable } from "@/components/shared/choix-entrepots";
import { useEntrepots } from "@/hooks/use-entrepots";
import { usePermissions } from "@/components/auth/permissions-provider";
import {
    DisponibiliteGroupeeDialog,
    type ActionGroupee,
} from "@/components/products/disponibilite-groupee-dialog";
import { libelleEntrepot } from "@/lib/stock/entrepots";
import { ExportMenu, type ExportTarget } from "@/components/shared/ExportMenu";
import { formatApiErrorBody } from "@/lib/api/drf-error";
import { cn } from "@/lib/utils";
import { TAILLE_MAX_IMPORT_MO } from "@/lib/uploads";
import { formatFixedFr } from "@vente-facile/core";
import { DataPagination } from "@/components/shared/DataPagination";
import { ProductsDataTable, type DataTableColumn } from "@/components/shared/ProductsDataTable";
import { useOrganization } from "@/components/auth/organization-checker";
import {
    RetailPriceCell,
    WholesalePriceCell,
    StockCell,
} from "@/components/products/product-cells";
import { accord, pluriel } from "@/lib/accord";

export default function ProductsPage() {
    const { data: session } = useSession();
    const router = useRouter();

    // State
  const { organization } = useOrganization();
    const [products, setProducts] = useState<Product[]>([]);
    // Combien d'articles correspondent à la recherche HORS de la liste : la
    // création n'est proposée que si c'est zéro.
    const [ailleurs, setAilleurs] = useState<number | null>(null);
    const [categoriesCount, setCategoriesCount] = useState(0);
    const [brandsCount, setBrandsCount] = useState(0);
    const [unitsCount, setUnitsCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Filters
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedCategory, setSelectedCategory] = useState<string>("all");
    const [selectedCategoryLabel, setSelectedCategoryLabel] = useState<string>("");
    const [selectedBrand, setSelectedBrand] = useState<string>("all");
    const [selectedBrandLabel, setSelectedBrandLabel] = useState<string>("");
    const [selectedStatus, setSelectedStatus] = useState<string>("all");
    // La disponibilité : « all » (le défaut du membre), un entrepôt, ou
    // « nulle_part » (le propriétaire : les articles qu'il reste à affecter).
    const [selectedDispo, setSelectedDispo] = useState<string>("all");
    const [showFilters, setShowFilters] = useState(false);
    const { membre, tous: entrepotsLisibles, actionnables, chargementListe } = useEntrepots({ liste: true });
    const estProprietaire = membre?.role === "owner";
    const [cochesImport, setCochesImport] = useState<string[] | null>(null);
    const cochesDeLImport = cochesImport ?? cochesInitiales(actionnables);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [hasNext, setHasNext] = useState(false);
    const [hasPrevious, setHasPrevious] = useState(false);
    const [pageSize] = useState(20);

    // La sélection de l'action groupée, bornée à la page affichée : elle se
    // vide quand la liste change, sinon un geste porterait sur des articles
    // qu'on ne voit plus.
    const { hasPermission } = usePermissions();
    const peutGererDispo = hasPermission("products.manage_availability");
    const [selection, setSelection] = useState<string[]>([]);
    // Le geste en cours, avec une COPIE de la sélection prise à l'ouverture :
    // `onTermine` recharge la liste, qui vide la sélection, et le bilan du
    // dialogue (« N articles ») lirait sinon zéro.
    const [actionGroupee, setActionGroupee] = useState<{
        action: ActionGroupee;
        produits: string[];
    } | null>(null);

    // Delete dialog
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [productToDelete, setProductToDelete] = useState<Product | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    // Import dialog
    const [importDialogOpen, setImportDialogOpen] = useState(false);
    const [importFile, setImportFile] = useState<File | null>(null);
    const [isImporting, setIsImporting] = useState(false);
    const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
    const [importResult, setImportResult] = useState<ImportResult | null>(null);

    // Export


    // Counts uniquement : la liste réelle est chargée à la volée par les
    // ``SearchableSelectAsyncWithEmpty`` (page_size=1 pour minimiser le payload).
    useEffect(() => {
        async function fetchFiltersData() {
            if (!session?.accessToken || !organization?.id) return;

            const [categoriesResult, brandsResult, unitsResult] = await Promise.all([
                getCategories(session.accessToken, organization.id, { page_size: 1 }),
                getBrands(session.accessToken, organization.id, { page_size: 1 }),
                getUnits(session.accessToken, organization.id, { page_size: 1 }),
            ]);

            if (categoriesResult.success && categoriesResult.data) {
                setCategoriesCount(categoriesResult.data.count || 0);
            }
            if (brandsResult.success && brandsResult.data) {
                setBrandsCount(brandsResult.data.count || 0);
            }
            if (unitsResult.success && unitsResult.data) {
                setUnitsCount(unitsResult.data.count || 0);
            }
        }
        fetchFiltersData();
    }, [session?.accessToken, organization?.id]);

    // Fetch products
    const fetchProducts = useCallback(async () => {
        if (!session?.accessToken || !organization?.id) {
            setIsLoading(false);
            return;
        }

        setIsLoading(true);
        setError(null);

        const filters: ProductFilters = {
            page: currentPage,
            page_size: pageSize,
        };
        if (selectedDispo === "nulle_part") filters.disponibilite = "nulle_part";
        else if (selectedDispo !== "all") filters.warehouse = selectedDispo;

        if (searchQuery) filters.search = searchQuery;
        if (selectedCategory && selectedCategory !== "all") filters.category = selectedCategory;
        if (selectedBrand && selectedBrand !== "all") filters.brand = selectedBrand;
        if (selectedStatus === "active") filters.is_active = true;
        if (selectedStatus === "inactive") filters.is_active = false;

        const result = await getProducts(session.accessToken, organization.id, filters);

        if (result.success && result.data) {
            setProducts(result.data.results || []);
            setSelection([]);
            setAilleurs(result.data.ailleurs ?? null);
            setTotalCount(result.data.count || 0);
            setHasNext(result.data.next !== null);
            setHasPrevious(result.data.previous !== null);
        } else {
            setError(result.message || "Erreur lors du chargement des produits");
        }

        setIsLoading(false);
    }, [session?.accessToken, organization, currentPage, pageSize, searchQuery, selectedCategory, selectedBrand, selectedStatus, selectedDispo]);

    useEffect(() => {
        fetchProducts();
    }, [fetchProducts]);

    // Handle search with debounce
    useEffect(() => {
        const timer = setTimeout(() => {
            setCurrentPage(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    // Handle delete
    const handleDelete = async () => {
        if (!productToDelete || !session?.accessToken || !organization?.id) return;

        setIsDeleting(true);
        const result = await deleteProduct(session.accessToken, organization.id, productToDelete.id);

        if (result.success) {
            fetchProducts();
            setDeleteDialogOpen(false);
            setProductToDelete(null);
        } else {
            setError(result.message || "Erreur lors de la suppression");
        }
        setIsDeleting(false);
    };

    // Clear filters
    const clearFilters = () => {
        setSearchQuery("");
        setSelectedCategory("all");
        setSelectedBrand("all");
        setSelectedStatus("all");
        setSelectedDispo("all");
        setCurrentPage(1);
    };

    const hasActiveFilters = searchQuery || selectedCategory !== "all" || selectedBrand !== "all" || selectedStatus !== "all" || selectedDispo !== "all";
    const activeFilterCount = [selectedCategory !== "all", selectedBrand !== "all", selectedStatus !== "all", selectedDispo !== "all"].filter(Boolean).length;
    const libelleDispo =
        selectedDispo === "nulle_part"
            ? "Disponibles nulle part"
            : entrepotsLisibles.find((e) => e.id === selectedDispo)?.name ?? "Entrepôt";

    // Le compteur des articles à affecter : le propriétaire seul.
    const resume = useQuery({
        queryKey: ["assortiment-resume", organization?.id],
        queryFn: async () => {
            const r = await getAvailabilitySummary(session?.accessToken ?? "", organization?.id ?? "");
            if (!r.success || !r.data) throw new Error(r.message);
            return r.data;
        },
        enabled: Boolean(estProprietaire && session?.accessToken && organization?.id),
        staleTime: 30 * 1000,
    });
    const aAffecter = resume.data?.nulle_part ?? 0;

    // Handle download template
    const handleDownloadTemplate = async () => {
        if (!session?.accessToken || !organization?.id) return;

        setIsDownloadingTemplate(true);
        try {
            const result = await downloadImportTemplate(session.accessToken, organization.id);
            if (result && result.data) {
                // Convertir le tableau de nombres en Uint8Array puis en Blob
                const uint8Array = new Uint8Array(result.data);
                const blob = new Blob([uint8Array], { type: result.contentType });

                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'template_import_produits.xlsx';
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
                toast.success("Template téléchargé avec succès");
            } else {
                toast.error("Erreur lors du téléchargement du template. Vérifiez vos permissions.");
            }
        } catch (error: unknown) {
            console.error("Download template error:", error);
            const message = error instanceof Error ? error.message : "Erreur lors du téléchargement du template";
            toast.error(message);
        } finally {
            setIsDownloadingTemplate(false);
        }
    };

    // Handle export (excel | pdf)
    /**
     * Le catalogue, fabriqué par le serveur, sur le PÉRIMÈTRE FILTRÉ.
     *
     * ┌──────────────────────────────────────────────────────────────────┐
     * │ L'EXPORT SUIT L'ÉCRAN, ET IL NE LE FAISAIT PAS.                  │
     * │                                                                  │
     * │ Deux endpoints séparés, aucun CSV, et surtout : le fichier       │
     * │ sortait TOUT l'établissement quels que soient les filtres posés  │
     * │ ici. On filtrait sur une catégorie, on exportait, et on recevait │
     * │ le catalogue entier - sans que rien ne le signale.                │
     * └──────────────────────────────────────────────────────────────────┘
     */
    const cibleExport: ExportTarget[] = useMemo(
        () => [
            {
                key: "catalogue",
                label: "Catalogue des produits",
                run: (format) =>
                    exportProducts(session!.accessToken!, organization!.id, format, {
                        search: searchQuery || undefined,
                        category:
                            selectedCategory !== "all" ? selectedCategory : undefined,
                        brand: selectedBrand !== "all" ? selectedBrand : undefined,
                        is_active:
                            selectedStatus === "active"
                                ? true
                                : selectedStatus === "inactive"
                                  ? false
                                  : undefined,
                    }),
            },
        ],
        [
            session,
            organization,
            searchQuery,
            selectedCategory,
            selectedBrand,
            selectedStatus,
        ]
    );

    // Handle import
    const handleImport = async () => {
        if (!session?.accessToken || !organization?.id || !importFile) return;

        setIsImporting(true);
        setImportResult(null);

        /**
         * ⚠ LE `try/catch` N'EST PAS DE L'HYGIÈNE : SANS LUI, LA FENÊTRE RESTE
         * EN CHARGEMENT POUR TOUJOURS.
         *
         * Une server action peut rejeter AVANT d'entrer dans son corps - corps
         * de requête trop gros, 413 d'un proxy inverse, coupure - et son
         * `try/catch` interne ne rend alors aucun `{ success: false }`. Le rejet
         * emportait donc `setIsImporting(false)` avec lui, et le marchand
         * restait devant un bouton qui tourne sans fin, sans un mot.
         */
        if (cochesDeLImport.length === 0) {
            toast.error(AUCUN_ENTREPOT_CHOISI);
            setIsImporting(false);
            return;
        }
        let result: Awaited<ReturnType<typeof importProducts>>;
        try {
            result = await importProducts(session.accessToken, organization.id, importFile, cochesDeLImport);
        } catch (erreur) {
            // Jamais silencieux : un jet ici désigne un défaut de serveur ou de
            // proxy, et cette ligne en est la seule trace.
            console.error("[Produits] Import du catalogue :", erreur);
            toast.error("Le fichier n'a pas pu être envoyé", {
                description: `Vérifiez votre connexion, et que le fichier ne dépasse pas ${TAILLE_MAX_IMPORT_MO} Mo.`,
            });
            setIsImporting(false);
            return;
        }

        if (result.success && result.data) {
            setImportResult(result.data);
            // Le toast dit la même chose que le panneau : un « importé avec succès »
            // sur un fichier entièrement refusé enverrait le marchand fermer la
            // fenêtre avant d'avoir lu le détail des lignes ignorées.
            const renommes = result.data.renamed?.length ?? 0;
            if (result.data.created > 0) {
                if (result.data.skipped > 0) {
                    toast.warning(
                        `${pluriel(result.data.created, "produit importé", "produits importés")}, ${pluriel(result.data.skipped, "ignoré", "ignorés")}`
                    );
                } else if (renommes > 0) {
                    // Un code dérivé n'est pas un échec, mais le marchand doit le
                    // savoir AVANT de fermer la fenêtre : c'est là, et là seulement,
                    // que le rapprochement avec son fichier est encore possible.
                    toast.warning(
                        `${pluriel(result.data.created, "produit importé", "produits importés")}, ${pluriel(renommes, "code SKU modifié", "codes SKU modifiés")}`
                    );
                } else {
                    toast.success(`${pluriel(result.data.created, "produit importé", "produits importés")} avec succès`);
                }
                fetchProducts();
            } else {
                toast.error(
                    result.data.skipped > 0
                        ? `Aucun produit importé : ${pluriel(result.data.skipped, "ligne refusée", "lignes refusées")}`
                        : "Aucun produit à importer dans ce fichier"
                );
            }
        } else {
            const msg = result.message || "Erreur lors de l'importation";
            toast.error(msg);
            const data = result.data;
            if (data) {
                const errorDisplay =
                    typeof data.error === "string"
                        ? data.error
                        : data.error != null
                          ? formatApiErrorBody(
                                { error: data.error, detail: data.error } as Record<string, unknown>,
                                msg
                            )
                          : msg;
                setImportResult({
                    ...data,
                    success: false,
                    error: errorDisplay,
                });
            } else {
                setImportResult({
                    success: false,
                    error: msg,
                    created: 0,
                    updated: 0,
                    skipped: 0,
                    errors: [],
                });
            }
        }

        setIsImporting(false);
    };

    // Reset import dialog
    const resetImportDialog = () => {
        setImportFile(null);
        setImportResult(null);
        setCochesImport(null);
        setImportDialogOpen(false);
    };

    // Calculate total pages
    const totalPages = Math.ceil(totalCount / pageSize);

    const productColumns = useMemo<DataTableColumn<Product>[]>(
        () => [
            {
                id: "product",
                header: "Produit",
                className: "min-w-[220px]",
                cell: (product) => (
                    <div className="flex items-center gap-3">
                        <Avatar className="size-9 shrink-0 rounded-md">
                            {product.image ? (
                                <AvatarImage
                                    src={product.image}
                                    alt=""
                                    className="rounded-md object-cover ring-1 ring-black/10"
                                />
                            ) : null}
                            <AvatarFallback className="rounded-md">
                                <Package />
                            </AvatarFallback>
                        </Avatar>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <Link
                                href={`/dashboard/products/${product.id}`}
                                className="truncate font-medium text-foreground hover:underline"
                            >
                                {product.name}
                            </Link>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                <Barcode className="h-3 w-3 shrink-0 opacity-70" />
                                <span className="truncate tabular-nums">{product.sku}</span>
                            </div>
                        </div>
                    </div>
                ),
            },
            {
                id: "category",
                header: "Catégorie",
                className: "min-w-[120px]",
                cell: (product) => (
                    <span className="text-muted-foreground">{product.category_name?.trim() || "-"}</span>
                ),
            },
            {
                id: "brand",
                header: "Marque",
                className: "min-w-[100px]",
                cell: (product) => (
                    <span className="text-muted-foreground">{product.brand_name?.trim() || "-"}</span>
                ),
            },
            {
                id: "price",
                header: "Prix détail",
                className: "text-right tabular-nums",
                cell: (product) => <RetailPriceCell product={product} />,
            },
            {
                id: "wholesale_price",
                header: "Prix gros",
                className: "text-right tabular-nums",
                cell: (product) => <WholesalePriceCell product={product} />,
            },
            {
                id: "stock",
                header: "Stock",
                className: "text-right tabular-nums",
                cell: (product) => <StockCell product={product} />,
            },
            {
                id: "status",
                header: "Statut",
                cell: (product) => (
                    <Badge variant={product.is_active ? "default" : "secondary"}>
                        {product.is_active ? "Actif" : "Inactif"}
                    </Badge>
                ),
            },
            {
                id: "actions",
                header: <span className="sr-only">Actions</span>,
                className: "w-[52px] text-right",
                cell: (product) => (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-10 shrink-0"
                                aria-label={`Actions pour ${product.name}`}
                            >
                                <MoreVertical className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem
                                className="gap-2"
                                onClick={() => router.push(`/dashboard/products/${product.id}`)}
                            >
                                <Eye className="h-4 w-4" />
                                Voir
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                className="gap-2"
                                onClick={() => router.push(`/dashboard/products/${product.id}/edit`)}
                            >
                                <Edit className="h-4 w-4" />
                                Modifier
                            </DropdownMenuItem>
                            <PermissionGate permission="products.delete">
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    className="gap-2 text-destructive focus:text-destructive"
                                    onClick={() => {
                                        setProductToDelete(product);
                                        setDeleteDialogOpen(true);
                                    }}
                                >
                                    <Trash2 className="h-4 w-4" />
                                    Supprimer
                                </DropdownMenuItem>
                            </PermissionGate>
                        </DropdownMenuContent>
                    </DropdownMenu>
                ),
            },
        ],
        [router]
    );

    const idsDeLaPage = products.map((p) => p.id);
    const toutLaPage = idsDeLaPage.length > 0 && idsDeLaPage.every((id) => selection.includes(id));
    const colonnes: DataTableColumn<Product>[] =
            peutGererDispo
                ? [
                      {
                          id: "selection",
                          className: "w-10",
                          header: (
                              <input
                                  type="checkbox"
                                  aria-label="Sélectionner les articles de la page"
                                  className="size-4 accent-primary"
                                  checked={toutLaPage}
                                  onChange={() => setSelection(toutLaPage ? [] : idsDeLaPage)}
                              />
                          ),
                          cell: (product) => (
                              <input
                                  type="checkbox"
                                  aria-label={`Sélectionner ${product.name}`}
                                  className="size-4 accent-primary"
                                  checked={selection.includes(product.id)}
                                  onChange={() =>
                                      setSelection((s) =>
                                          s.includes(product.id)
                                              ? s.filter((x) => x !== product.id)
                                              : [...s, product.id]
                                      )
                                  }
                              />
                          ),
                      },
                      ...productColumns,
                  ]
                : productColumns;

    return (
        <div className="space-y-4 lg:space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-balance text-xl lg:text-2xl font-bold text-gray-900">Produits</h1>
                    {/* « au total » n'est vrai QUE sans filtre : `totalCount` est le
                        compte du périmètre demandé. Sur une recherche qui rend deux
                        lignes, l'écran annonçait « 2 produits au total » d'un
                        établissement qui en compte cent, ce qui se lit comme une
                        perte de données. */}
                    <p className="text-sm text-gray-500 mt-1">
                        {totalCount} produit{totalCount > 1 ? "s" : ""}{" "}
                        {hasActiveFilters ? "trouvé" : "au total"}
                        {hasActiveFilters && totalCount > 1 ? "s" : ""}
                    </p>
                    {estProprietaire && aAffecter > 0 && selectedDispo !== "nulle_part" ? (
                        <button
                            type="button"
                            onClick={() => { setSelectedDispo("nulle_part"); setCurrentPage(1); }}
                            className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-warning/20"
                        >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            À affecter : {aAffecter}
                        </button>
                    ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDownloadTemplate}
                        disabled={isDownloadingTemplate}
                    >
                        {isDownloadingTemplate ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                            <Download className="h-4 w-4 mr-2" />
                        )}
                        Télécharger le Template Excel
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setImportDialogOpen(true)}
                    >
                        <Upload className="h-4 w-4 mr-2" />
                        Importer les Produits
                    </Button>
                    <Link href="/dashboard/products/new">
                        <Button className="bg-orange-500 hover:bg-orange-600" size="sm">
                            <Plus className="h-4 w-4 mr-2" />
                            Nouveau produit
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Quick Links */}
            <div className="flex flex-wrap gap-2">
                <Link href="/dashboard/products/categories">
                    <Button variant="outline" size="sm" className="gap-2">
                        <FolderTree className="h-4 w-4" />
                        Catégories
                        {categoriesCount > 0 && (
                            <span className="ml-1 px-1.5 py-0.5 text-xs bg-gray-100 rounded">
                                {categoriesCount}
                            </span>
                        )}
                    </Button>
                </Link>
                <Link href="/dashboard/products/brands">
                    <Button variant="outline" size="sm" className="gap-2">
                        <Tag className="h-4 w-4" />
                        Marques
                        {brandsCount > 0 && (
                            <span className="ml-1 px-1.5 py-0.5 text-xs bg-gray-100 rounded">
                                {brandsCount}
                            </span>
                        )}
                    </Button>
                </Link>
                <Link href="/dashboard/products/units">
                    <Button variant="outline" size="sm" className="gap-2">
                        <Ruler className="h-4 w-4" />
                        Unités
                        {unitsCount > 0 && (
                            <span className="ml-1 px-1.5 py-0.5 text-xs bg-gray-100 rounded">
                                {unitsCount}
                            </span>
                        )}
                    </Button>
                </Link>
            </div>

            {/* Search and Filters */}
            <div className="space-y-3">
                <div className="flex justify-between gap-2">
                    <div className="relative flex-1 max-w-sm">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <Input
                            type="search"
                            placeholder="Rechercher par nom, SKU ou code-barres..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-10"
                        />
                    </div>

                    <div className="flex gap-2 shrink-0">
                        <ExportMenu
                            targets={cibleExport}
                            disabled={totalCount === 0}
                            disabledReason="Aucun produit à exporter"
                        />

                        <Popover open={showFilters} onOpenChange={setShowFilters}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    className={cn(
                                        "gap-2",
                                        (showFilters || activeFilterCount > 0) && "bg-orange-50 border-orange-200 text-orange-700"
                                    )}
                                >
                                    <Filter className="h-4 w-4" />
                                    <span className="hidden sm:inline">Filtres</span>
                                    {activeFilterCount > 0 && (
                                        <span className="bg-orange-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">
                                            {activeFilterCount}
                                        </span>
                                    )}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-80 p-4" align="end">
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between">
                                        <h4 className="font-medium text-sm text-gray-900">Filtrer les produits</h4>
                                        {hasActiveFilters && (
                                            <button
                                                onClick={clearFilters}
                                                className="text-xs text-orange-600 hover:text-orange-700 font-medium"
                                            >
                                                Réinitialiser
                                            </button>
                                        )}
                                    </div>

                                    <div className="space-y-3">
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-medium text-gray-500">Catégorie</label>
                                            <SearchableSelectAsyncWithEmpty
                                                value={selectedCategory === "all" ? null : selectedCategory}
                                                onValueChange={(value, label) => {
                                                    setSelectedCategory(value ?? "all");
                                                    setSelectedCategoryLabel(label ?? "");
                                                }}
                                                onSearch={
                                                    session?.accessToken && organization?.id
                                                        ? createCategorySearchHandler(session.accessToken, organization.id)
                                                        : async () => []
                                                }
                                                emptyLabel="Toutes les catégories"
                                                placeholder="Catégorie"
                                                searchPlaceholder="Rechercher une catégorie..."
                                                disabled={!session?.accessToken || !organization?.id}
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-medium text-gray-500">Marque</label>
                                            <SearchableSelectAsyncWithEmpty
                                                value={selectedBrand === "all" ? null : selectedBrand}
                                                onValueChange={(value, label) => {
                                                    setSelectedBrand(value ?? "all");
                                                    setSelectedBrandLabel(label ?? "");
                                                }}
                                                onSearch={
                                                    session?.accessToken && organization?.id
                                                        ? createBrandSearchHandler(session.accessToken, organization.id)
                                                        : async () => []
                                                }
                                                emptyLabel="Toutes les marques"
                                                placeholder="Marque"
                                                searchPlaceholder="Rechercher une marque..."
                                                disabled={!session?.accessToken || !organization?.id}
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-medium text-gray-500">Disponibilité</label>
                                            <Select
                                                value={selectedDispo}
                                                onValueChange={(v) => { setSelectedDispo(v); setCurrentPage(1); }}
                                            >
                                                <SelectTrigger className="w-full">
                                                    <SelectValue placeholder="Disponibilité" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">
                                                        {estProprietaire ? "Tous les articles" : "Mes entrepôts"}
                                                    </SelectItem>
                                                    {entrepotsLisibles.map((e) => (
                                                        <SelectItem key={e.id} value={e.id}>
                                                            {libelleEntrepot(e, "lecture")}
                                                        </SelectItem>
                                                    ))}
                                                    {estProprietaire ? (
                                                        <SelectItem value="nulle_part">Disponibles nulle part</SelectItem>
                                                    ) : null}
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-medium text-gray-500">Statut</label>
                                            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                                                <SelectTrigger className="w-full">
                                                    <SelectValue placeholder="Statut" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">Tous les statuts</SelectItem>
                                                    <SelectItem value="active">Actif</SelectItem>
                                                    <SelectItem value="inactive">Inactif</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                </div>
                            </PopoverContent>
                        </Popover>
                    </div>

                </div>

                {/* Active filter badges */}
                {activeFilterCount > 0 && (
                    <div className="flex flex-wrap gap-2">
                        {selectedCategory !== "all" && (
                            <Badge variant="secondary" className="gap-1 pl-2 pr-1 py-1 bg-orange-50 text-orange-700 border border-orange-200">
                                {selectedCategoryLabel || "Catégorie filtrée"}
                                <button onClick={() => { setSelectedCategory("all"); setSelectedCategoryLabel(""); }} className="ml-1 hover:bg-orange-200 rounded-full p-0.5">
                                    <X className="h-3 w-3" />
                                </button>
                            </Badge>
                        )}
                        {selectedBrand !== "all" && (
                            <Badge variant="secondary" className="gap-1 pl-2 pr-1 py-1 bg-orange-50 text-orange-700 border border-orange-200">
                                {selectedBrandLabel || "Marque filtrée"}
                                <button onClick={() => { setSelectedBrand("all"); setSelectedBrandLabel(""); }} className="ml-1 hover:bg-orange-200 rounded-full p-0.5">
                                    <X className="h-3 w-3" />
                                </button>
                            </Badge>
                        )}
                        {selectedDispo !== "all" && (
                            <Badge variant="secondary" className="gap-1 pl-2 pr-1 py-1 bg-orange-50 text-orange-700 border border-orange-200">
                                {libelleDispo}
                                <button onClick={() => setSelectedDispo("all")} className="ml-1 hover:bg-orange-200 rounded-full p-0.5">
                                    <X className="h-3 w-3" />
                                </button>
                            </Badge>
                        )}
                        {selectedStatus !== "all" && (
                            <Badge variant="secondary" className="gap-1 pl-2 pr-1 py-1 bg-orange-50 text-orange-700 border border-orange-200">
                                {selectedStatus === "active" ? "Actif" : "Inactif"}
                                <button onClick={() => setSelectedStatus("all")} className="ml-1 hover:bg-orange-200 rounded-full p-0.5">
                                    <X className="h-3 w-3" />
                                </button>
                            </Badge>
                        )}
                    </div>
                )}
            </div>

            {/* Error message */}
            {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-3">
                    <AlertTriangle className="h-5 w-5 shrink-0 text-red-500" />
                    <p className="text-sm text-red-700">{error}</p>
                </div>
            )}

            {selection.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
                    <span className="text-sm font-medium tabular-nums">
                        {pluriel(selection.length, "article sélectionné", "articles sélectionnés")}
                    </span>
                    <span className="flex-1" />
                    <Button size="sm" onClick={() => setActionGroupee({ action: "ajout", produits: [...selection] })}>
                        <Store className="h-4 w-4" />
                        Rendre disponible
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setActionGroupee({ action: "retrait", produits: [...selection] })}>
                        Retirer
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setSelection([])}>
                        Désélectionner
                    </Button>
                </div>
            ) : null}

            {actionGroupee ? (
                <DisponibiliteGroupeeDialog
                    action={actionGroupee.action}
                    produits={actionGroupee.produits}
                    onClose={() => setActionGroupee(null)}
                    onTermine={() => void fetchProducts()}
                />
            ) : null}

            <ProductsDataTable<Product>
                columns={colonnes}
                data={products}
                isLoading={isLoading}
                emptyMessage={hasActiveFilters ? "Aucun produit trouvé" : "Aucun produit"}
                emptyDescription={
                    hasActiveFilters
                        ? "Aucun produit ne correspond à vos critères de recherche."
                        : "Commencez par ajouter votre premier produit."
                }
                emptyIcon={<Package className="h-8 w-8" />}
                emptyAction={
                    hasActiveFilters ? (
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            <Button variant="outline" onClick={clearFilters}>
                                Effacer les filtres
                            </Button>
                            {/* L'article cherché n'existe pas : on propose de le
                                créer avec ce qui a déjà été tapé. */}
                            <CreateProductSuggestion terme={searchQuery} ailleurs={ailleurs} />
                        </div>
                    ) : (
                        <Link href="/dashboard/products/new">
                            <Button className="bg-orange-500 hover:bg-orange-600">
                                <Plus className="h-4 w-4" data-icon="inline-start" />
                                Ajouter un produit
                            </Button>
                        </Link>
                    )
                }
                tableFooter={
                    !isLoading && products.length > 0 && totalPages > 1 ? (
                        <DataPagination
                            currentPage={currentPage}
                            totalPages={totalPages}
                            onPageChange={setCurrentPage}
                            hasNext={hasNext}
                            hasPrevious={hasPrevious}
                        />
                    ) : null
                }
            />

            {/* Delete Dialog */}
            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Supprimer ce produit ?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Êtes-vous sûr de vouloir supprimer <strong>{productToDelete?.name}</strong> ?
                            Cette action est irréversible.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeleting}>Annuler</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            disabled={isDeleting}
                            className="bg-red-500 hover:bg-red-600"
                        >
                            {isDeleting ? (
                                <>
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                    Suppression...
                                </>
                            ) : (
                                "Supprimer"
                            )}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Import Dialog */}
            <ImportDialog
                open={importDialogOpen}
                onOpenChange={setImportDialogOpen}
                importFile={importFile}
                setImportFile={setImportFile}
                isImporting={isImporting}
                importResult={importResult}
                onImport={handleImport}
                onReset={resetImportDialog}
                onDownloadTemplate={handleDownloadTemplate}
                isDownloadingTemplate={isDownloadingTemplate}
                entrepots={actionnables}
                coches={cochesDeLImport}
                onCoches={setCochesImport}
                chargementEntrepots={chargementListe}
            />
        </div>
    );
}

// Import Dialog Component
function ImportDialog({
    open,
    onOpenChange,
    importFile,
    setImportFile,
    isImporting,
    importResult,
    onImport,
    onReset,
    onDownloadTemplate,
    isDownloadingTemplate,
    entrepots,
    coches,
    onCoches,
    chargementEntrepots,
}: {
    entrepots: readonly EntrepotCochable[];
    coches: readonly string[];
    onCoches: (ids: string[]) => void;
    chargementEntrepots: boolean;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    importFile: File | null;
    setImportFile: (file: File | null) => void;
    isImporting: boolean;
    importResult: ImportResult | null;
    onImport: () => void;
    onReset: () => void;
    onDownloadTemplate: () => void;
    isDownloadingTemplate: boolean;
}) {
    /**
     * Le refus d'un fichier trop gros se dit SOUS LE CHAMP, au moment du choix.
     *
     * ⚠ Attendre l'appui sur « Importer » le ferait découvrir après le voyage,
     * et pour rien : le fichier n'atteindrait de toute façon pas le serveur, la
     * borne du corps d'une server action étant dérivée de celle-ci.
     */
    const [refusFichier, setRefusFichier] = useState<string | null>(null);

    const choisirFichier = (fichier: File | null) => {
        if (fichier && fichier.size > TAILLE_MAX_IMPORT_MO * 1024 * 1024) {
            setRefusFichier(
                // ⚠ `toFixed` écrirait un point décimal anglais, sous une
                // interface qui écrit des virgules partout ailleurs.
                `Le fichier ne doit pas dépasser ${TAILLE_MAX_IMPORT_MO} Mo (celui-ci en fait ${formatFixedFr(
                    fichier.size / (1024 * 1024),
                    1
                )} Mo).`
            );
            setImportFile(null);
            return;
        }
        setRefusFichier(null);
        setImportFile(fichier);
    };

    // Un import « réussi » qui n'a rien créé, qui a écarté des lignes ou qui a
    // dû dériver un code demande une lecture, pas une coche verte.
    const nbRenommes = importResult?.renamed?.length ?? 0;
    const aBesoinDAttention =
        !!importResult &&
        (importResult.created === 0 || importResult.skipped > 0 || nbRenommes > 0);

    return (
        <Dialog open={open} onOpenChange={(isOpen) => {
            // ⚠ Le sous-composant n'est pas démonté à la fermeture : sans cet
            // effacement, le refus d'un fichier trop gros s'afficherait encore
            // à la réouverture, au-dessus d'un champ redevenu vide.
            if (!isOpen) {
                setRefusFichier(null);
                onReset();
            }
            else onOpenChange(isOpen);
        }}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <FileSpreadsheet className="h-5 w-5 text-orange-500" />
                        Importer des produits
                    </DialogTitle>
                    <DialogDescription>
                        Importez vos produits depuis un fichier Excel basé sur notre template.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    {!importResult ? (
                        <>
                            {/* Instructions */}
                            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 text-sm">
                                <p className="font-medium text-orange-800 mb-2">Instructions :</p>
                                <ol className="list-decimal list-inside space-y-1 text-orange-700">
                                    <li>Téléchargez le template Excel officiel</li>
                                    <li>Remplissez vos produits dans le fichier</li>
                                    <li>Ne modifiez pas les en-têtes ni la structure</li>
                                    <li>Importez le fichier complété ici</li>
                                </ol>
                                <p className="mt-3 text-orange-700">
                                    Nouveau : les prix de gros et de détail ont chacun leur
                                    colonne, et une colonne « Mode de vente » dit comment vous
                                    vendez le produit. Vos anciens fichiers restent acceptés.
                                </p>
                            </div>

                            {/* Download template button */}
                            <Button
                                variant="outline"
                                className="w-full"
                                onClick={onDownloadTemplate}
                                disabled={isDownloadingTemplate}
                            >
                                {isDownloadingTemplate ? (
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                ) : (
                                    <Download className="h-4 w-4 mr-2" />
                                )}
                                Télécharger le template Excel
                            </Button>

                            {/* File input */}
                            <div className="space-y-2">
                                <label className="block text-sm font-medium text-gray-700">
                                    Fichier Excel à importer
                                </label>
                                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-orange-400 transition-colors">
                                    <input
                                        type="file"
                                        accept=".xlsx,.xls"
                                        onChange={(e) => choisirFichier(e.target.files?.[0] || null)}
                                        className="hidden"
                                        id="import-file"
                                    />
                                    <label htmlFor="import-file" className="cursor-pointer">
                                        {importFile ? (
                                            <div className="flex items-center justify-center gap-2 text-green-600">
                                                <CheckCircle2 className="h-8 w-8" />
                                                <div className="text-left">
                                                    <p className="font-medium">{importFile.name}</p>
                                                    <p className="text-xs text-gray-500">
                                                        {(importFile.size / 1024).toFixed(1)} Ko
                                                    </p>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="text-gray-500">
                                                <Upload className="h-8 w-8 mx-auto mb-2" />
                                                <p>Cliquez pour sélectionner un fichier</p>
                                                <p className="text-xs">ou glissez-déposez ici</p>
                                            </div>
                                        )}
                                    </label>
                                </div>
                                {refusFichier && (
                                    <p className="text-sm text-red-500">{refusFichier}</p>
                                )}
                            </div>

                            {/* Les articles CRÉÉS deviennent disponibles dans
                                ces entrepôts ; une ligne écartée n'y touche pas. */}
                            <div className="space-y-2">
                                <label className="block text-sm font-medium text-gray-700">
                                    Disponibles dans
                                </label>
                                <ChoixEntrepots
                                    idPrefix="import-entrepot"
                                    entrepots={entrepots}
                                    coches={coches}
                                    onChange={onCoches}
                                    chargement={chargementEntrepots}
                                />
                            </div>
                        </>
                    ) : (
                        /* Import Results */
                        <div className="space-y-4">
                            {importResult.success !== false ? (
                                /*
                                 * ┌──────────────────────────────────────────────────────────┐
                                 * │ « IMPORTATION TERMINÉE », EN VERT, SUR ZÉRO PRODUIT.     │
                                 * │                                                          │
                                 * │ Le serveur répond `success: true` dès que le fichier est │
                                 * │ LISIBLE, même si toutes ses lignes ont été refusées. Le  │
                                 * │ marchand qui réimporte son fichier - le geste le plus     │
                                 * │ courant, puisque les SKU existants sont ignorés - lisait  │
                                 * │ une coche verte et repartait convaincu que son catalogue  │
                                 * │ était à jour. Le détail des erreurs était bien là, sous   │
                                 * │ le vert, et on ne lit pas ce qu'un bandeau vert coiffe.   │
                                 * │                                                          │
                                 * │ Trois états, parce qu'il y a trois issues : tout est      │
                                 * │ passé, une partie seulement, ou rien.                     │
                                 * └──────────────────────────────────────────────────────────┘
                                 */
                                <div
                                    className={cn(
                                        "rounded-lg border p-4",
                                        aBesoinDAttention
                                            ? "border-amber-300 bg-amber-50"
                                            : "border-green-200 bg-green-50"
                                    )}
                                >
                                    <div
                                        className={cn(
                                            "mb-2 flex items-center gap-2 font-medium",
                                            aBesoinDAttention ? "text-amber-800" : "text-green-700"
                                        )}
                                    >
                                        {aBesoinDAttention ? (
                                            <AlertTriangle className="h-5 w-5" />
                                        ) : (
                                            <CheckCircle2 className="h-5 w-5" />
                                        )}
                                        {importResult.created === 0
                                            ? "Aucun produit importé"
                                            : importResult.skipped > 0
                                              ? "Importation partielle"
                                              : nbRenommes > 0
                                                ? "Importation terminée, codes à vérifier"
                                                : "Importation terminée"}
                                    </div>
                                    <div
                                        className={cn(
                                            "grid gap-4 text-center",
                                            importResult.updated > 0 ? "grid-cols-3" : "grid-cols-2"
                                        )}
                                    >
                                        <div>
                                            <StatValue value={String(importResult.created)} color="text-green-600" />
                                            <p className="text-xs text-gray-600">{accord(importResult.created, "Créé", "Créés")}</p>
                                        </div>
                                        {/* « Mis à jour » n'est affiché que s'il bouge : l'import
                                            ne modifie aucun produit existant (un SKU déjà pris est
                                            ignoré), et un compteur figé à 0 laisse croire qu'une
                                            mise à jour était attendue et a échoué. */}
                                        {importResult.updated > 0 && (
                                            <div>
                                                <StatValue value={String(importResult.updated)} color="text-blue-600" />
                                                <p className="text-xs text-gray-600">Mis à jour</p>
                                            </div>
                                        )}
                                        <div>
                                            <StatValue value={String(importResult.skipped)} color="text-orange-600" />
                                            <p className="text-xs text-gray-600">{accord(importResult.skipped, "Ignoré", "Ignorés")}</p>
                                        </div>
                                    </div>
                                    {importResult.skipped > 0 && (
                                        <p className="mt-3 text-sm text-amber-900">
                                            Les lignes ignorées sont détaillées ci-dessous. Un produit
                                            déjà au catalogue sous le même nom et le même code
                                            n&apos;est jamais réécrit : modifiez-le depuis sa fiche.
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                                    <div className="flex items-center gap-2 text-red-700 font-medium mb-2">
                                        <XCircle className="h-5 w-5" />
                                        Erreur d&apos;importation
                                    </div>
                                    <p className="text-sm text-red-600">
                                        {typeof importResult.error === "string"
                                            ? importResult.error
                                            : importResult.error
                                              ? formatApiErrorBody(
                                                    importResult.error as Record<string, unknown>,
                                                    "Erreur d'importation"
                                                )
                                              : "Erreur d'importation"}
                                    </p>
                                </div>
                            )}

                            {/*
                              * CODES MODIFIÉS - une section À PART, ni erreur ni silence.
                              *
                              * Ces produits SONT au catalogue : les ranger sous « Erreurs »
                              * ferait croire à un échec et le marchand les ressaisirait.
                              * Mais son fichier dit « COCA-33 » et la base dit « COCA-33-2 » :
                              * ne rien dire lui ferait chercher un article qu'il ne
                              * retrouverait ni à la recherche, ni à la douchette. On nomme
                              * donc les DEUX codes, ligne par ligne.
                              */}
                            {importResult.renamed && importResult.renamed.length > 0 && (
                                <div className="overflow-hidden rounded-lg border border-amber-300">
                                    <div className="border-b border-amber-300 bg-amber-50 px-4 py-2">
                                        <p className="text-sm font-medium text-amber-900">
                                            Codes SKU modifiés ({importResult.renamed.length})
                                        </p>
                                        <p className="mt-0.5 text-xs text-amber-800">
                                            Ces produits ont été créés, mais leur code était déjà
                                            porté par un autre article. Notez les nouveaux codes.
                                        </p>
                                    </div>
                                    <div className="max-h-48 overflow-y-auto">
                                        {importResult.renamed.map((r, idx) => (
                                            <div
                                                key={idx}
                                                className="border-b px-4 py-2 text-sm last:border-0"
                                            >
                                                <p className="font-medium text-gray-700">
                                                    Ligne {r.row}: {r.name}
                                                </p>
                                                <p className="mt-1 text-xs text-gray-600">
                                                    <span className="tabular-nums line-through">
                                                        {r.requested_sku}
                                                    </span>
                                                    {" → "}
                                                    <span className="font-semibold tabular-nums text-amber-900">
                                                        {r.assigned_sku}
                                                    </span>
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Error details */}
                            {importResult.errors && importResult.errors.length > 0 && (
                                <div className="border rounded-lg overflow-hidden">
                                    <div className="bg-gray-50 px-4 py-2 border-b">
                                        <p className="font-medium text-sm">
                                            Erreurs détectées ({importResult.errors.length})
                                        </p>
                                    </div>
                                    <div className="max-h-48 overflow-y-auto">
                                        {importResult.errors.map((err, idx) => (
                                            <div key={idx} className="px-4 py-2 border-b last:border-0 text-sm">
                                                <p className="font-medium text-gray-700">
                                                    Ligne {err.row}: {err.name}
                                                </p>
                                                <ul className="list-disc list-inside text-red-600 text-xs mt-1">
                                                    {err.errors.map((e, i) => (
                                                        <li key={i}>{e}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <DialogFooter>
                    {!importResult ? (
                        <>
                            <Button variant="outline" onClick={onReset}>
                                Annuler
                            </Button>
                            <Button
                                onClick={onImport}
                                disabled={!importFile || isImporting || coches.length === 0}
                                className="bg-orange-500 hover:bg-orange-600"
                            >
                                {isImporting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        Importation...
                                    </>
                                ) : (
                                    <>
                                        <Upload className="h-4 w-4 mr-2" />
                                        Importer
                                    </>
                                )}
                            </Button>
                        </>
                    ) : (
                        <Button onClick={onReset} className="bg-orange-500 hover:bg-orange-600">
                            Fermer
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
