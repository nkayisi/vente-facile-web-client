"use client";

import { chromeDeSecours } from "@/lib/receipt/chrome";
import { flattenDrfErrors } from "@/lib/api/drf-error";
import { Customer, getCustomer, getCustomers, createCustomer, CreateCustomerData } from "@/actions/contacts.actions";
import { compte } from "@/lib/admin/format";
import { getProducts, Product, searchProductByBarcode } from "@/actions/products.actions";
import { CreateProductSuggestion } from "@/components/products/create-product-suggestion";
import { ScanCameraDialog } from "@/components/sales/scan-camera-dialog";
import { useDouchette } from "@/hooks/use-douchette";
import { preRemplissageDeCreation } from "@/lib/products/terme-creation";
import { getLockedProducts } from "@/actions/inventory.actions";
import { getOrganizationCurrencies, OrganizationCurrency, getCustomerLoyalty, CustomerLoyalty, getLoyaltyProgram, LoyaltyProgram, getOrganizationSettings, OrganizationSettings } from "@/actions/settings.actions";
import {
  closeSession,
  CreatePaymentData,
  createSale,
  CreateSaleItemData,
  getCurrentSession,
  getPaymentMethods,
  markReceiptPrinted,
  PaymentMethod,
  RegisterSession,
} from "@/actions/sales.actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LoyaltyCreditPicker } from "@/components/sales/loyalty-credit-picker";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Building2,
  Check,
  CreditCard,
  Loader2,
  LogOut,
  Minus,
  Package,
  MapPin,
  Pencil,
  Phone,
  Tag,
  Plus,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  User,
  UserPlus,
  X,
  Printer,
  Receipt,
  FileText,
  HandCoins,
  CircleDollarSign,
  Gift,
  ScanBarcode,
  Lock,
  CalendarX,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { toast } from "sonner";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { StatValue } from "@/components/shared/StatValue";
import { ProductThumb } from "@/components/products/product-thumb";
import { PackagedSelection, QuantityPicker } from "@/components/sales/quantity-picker";
import {
  ChannelAvailability,
  remainingChannels,
  roundQuantity,
  formatQuantity,
  MIN_QUANTITY,
} from "@/lib/packaging";
import {
  MONEY_EPS,
  r2,
  createCurrencyTable,
  basketTotals,
  maxGlobalDiscount,
  totalInSaleCurrency,
  tendersIn,
  monnaieARendre,
  lineGross as coreLineGross,
  packagingFactorOf as corePackagingFactorOf,
  looseQuantityOf as coreLooseQuantityOf,
  maxLoyaltyAmount as coreMaxLoyaltyAmount,
  maxUsableCredit as coreMaxUsableCredit,
  loyaltyDiscount as coreLoyaltyDiscount,
  evaluateCredit as coreEvaluateCredit,
  buildSalePayload,
  totauxParDevise,
  addableBase as coreAddableBase,
  addableChannels as coreAddableChannels,
  addableLoose as coreAddableLoose,
  addableSealed as coreAddableSealed,
  lignesEnRupture,
  quantitePerimee,
  stockVendable,
  candidatsDuScan,
  etatDeLaCarte,
  libelleDuBandeau,
  lieuDeLArticle,
  prixAvecEquivalent,
  saleCurrencyTotals,
  recapitulatifAffiche,
  montantExigible,
  montantApresBasculeDevise,
  manqueAffiche,
  versActive,
  versActiveSansDepasser,
  cagnotteVersPrincipale,
  libelleDuTaux as libelleDuTauxCore,
  type AffichageEnDevise,
  type BasketLine,
  type LigneStockee,
} from "@/lib/pos";
import { versArticleDeCarte } from "@/lib/pos/carte-produit";
import { PAS_DISPONIBLE_ICI, casseDeTitre, getPackaging } from "@vente-facile/core";
import { verrousDeLaCaisse, type ReponseVerrous } from "@/lib/stock/verrous-caisse";
import { jourISO } from "@/lib/stock/nombres";
import { unpackStock } from "@/actions/stock.actions";
import { usePermissions } from "@/components/auth/permissions-provider";
import { formatUnitQuantity, pluralizeUnit } from "@/lib/units";
import { pasDeLigne } from "@/lib/stock/pas-de-ligne";
import { useCurrency } from "@/components/providers/currency-provider";
import {
  buildSaleReceipt,
  echeanceImprimee,
  type SaleReceiptData,
  type SaleReceiptItem,
} from "@/lib/receipt";
import { useCaisseDuTicket } from "@/hooks/use-caisse-du-ticket";
import { useReceiptChrome } from "@/hooks/use-receipt-chrome";
import { useReceiptPrinter } from "@/hooks/use-receipt-printer";
import { useOrganization } from "@/components/auth/organization-checker";
import type { Organization } from "@/actions/organization.actions";
import { createMoneyHelpers } from "@/lib/currency";
import { accord, pluriel } from "@/lib/accord";
import {
  EnregistrementEnCours,
  VenteEnregistree,
  type VenteTerminee,
} from "@/components/sales/apres-vente";
import { estUnDuplicata } from "@/lib/pos/apres-vente";

/**
 * Défaut serveur, et RIEN DE PLUS.
 *
 * Le plafond de remise se règle par organisation ; 50 n'en est que la valeur
 * par défaut. Le coder en dur ici faisait diverger le comptoir du serveur dans
 * les deux sens : un marchand qui abaisse son plafond à 20 voyait la caisse
 * accepter 45 % puis la vente refusée ENTIÈRE, après l'annonce du prix au
 * client ; un marchand qui le relève à 80 ne pouvait pas saisir la remise
 * qu'il avait lui-même autorisée.
 *
 * La valeur résolue arrive maintenant dans `organization.max_sale_discount_percent`
 * (`_get_max_sale_discount_percent`, côté serveur). Ce défaut ne sert plus qu'au
 * cas où le champ manque - backend antérieur, ou organisation pas encore chargée.
 */
const DEFAUT_MAX_SALE_DISCOUNT_PERCENT = 50;

/** Le plafond de l'organisation, borné comme le serveur le borne. */
function maxSaleDiscountOf(organization: Organization | null): number {
  const brut = Number(organization?.max_sale_discount_percent);
  if (!Number.isFinite(brut) || brut < 0) return DEFAUT_MAX_SALE_DISCOUNT_PERCENT;
  return Math.min(100, brut);
}

function clampSaleDiscountPercent(value: number, max: number): number {
  const n = Number.isFinite(value) ? value : 0;
  return Math.min(max, Math.max(0, n));
}

interface CartItem {
  product: Product;
  /**
   * Quantité totale en unité de détail - miroir exact du champ backend.
   * Pour un produit vendu en gros, elle vaut
   * `packageQuantity × contenu + part vendue à l'unité`.
   */
  quantity: number;
  /** Conditionnements entiers sur cette ligne (0 pour une vente à l'unité) */
  packageQuantity: number;
  unit_price: number;
  discount_percentage: number;
  /**
   * Devise dans laquelle le prix de CETTE ligne est annoncé au client.
   *
   * ⚠ `unit_price` RESTE EN DEVISE PRINCIPALE, comme le noyau le documente :
   * ce champ ne dit QUE la monnaie d'annonce, et la conversion a lieu à
   * l'affichage et à l'envoi. Lui faire porter la devise déplacerait la
   * conversion dans les CONTRÔLES - plafond de crédit, valeur des points.
   *
   * Absente : la ligne suit la facture, ce que toute vente a fait jusqu'ici.
   */
  priceCurrency?: string;
}

/** Contenu d'un conditionnement, ou `null` si le produit se vend à l'unité. */
function packagingFactorOf(product: Product): number | null {
  return corePackagingFactorOf(product);
}

/** Part de la ligne vendue à l'unité - dérivée, jamais stockée. */
function looseQuantityOf(item: CartItem): number {
  return coreLooseQuantityOf(item as BasketLine);
}


/**
 * Bouton d'édition de la quantité d'une ligne vendue en gros.
 *
 * Il n'édite rien lui-même : il sert d'ancre au même sélecteur que l'ajout,
 * pour que modifier une ligne et la créer soient un seul geste appris une fois.
 * Les produits à l'unité conservent le compteur plus / moins.
 */
function PackagedQuantityTrigger({
  item,
  onClick,
  open,
  className,
  ...anchorProps
}: Omit<React.ComponentProps<"button">, "onClick"> & {
  item: CartItem;
  onClick: () => void;
  open: boolean;
}) {
  const packLabel = item.product.packaging_unit_symbol || "pqt";
  const unitLabel = item.product.unit_symbol || "u";
  const loose = looseQuantityOf(item);

  return (
    <button
      // `PopoverAnchor asChild` pose sa ref ici : sans ce passe-plat, le
      // popover n'a pas d'ancre et ne s'affiche nulle part sur desktop.
      {...anchorProps}
      type="button"
      data-qty-anchor
      onClick={onClick}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={`Modifier la quantité de ${item.product.name}`}
      className={cn(
        "flex h-10 items-center gap-2 rounded-lg border px-2.5 text-sm font-semibold tabular-nums outline-none transition-[background-color,border-color,transform] focus-visible:ring-2 focus-visible:ring-orange-500 active:scale-[0.96]",
        open
          ? "border-orange-400 bg-orange-50 text-slate-900"
          : "border-slate-200 bg-white text-slate-900 hover:border-orange-300 hover:bg-orange-50/50",
        className
      )}
    >
      {item.packageQuantity > 0 ? (
        <span>
          {formatQuantity(item.packageQuantity)}
          <span className="ml-0.5 text-xs font-medium text-slate-500">{packLabel}</span>
        </span>
      ) : null}
      {item.packageQuantity > 0 && loose > 0 ? (
        <span className="text-slate-300">+</span>
      ) : null}
      {loose > 0 || item.packageQuantity === 0 ? (
        <span>
          {formatQuantity(loose)}
          <span className="ml-0.5 text-xs font-medium text-slate-500">{unitLabel}</span>
        </span>
      ) : null}
      <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-400" />
    </button>
  );
}

/**
 * Édition d'une ligne du panier : quantité et remise, par le même sélecteur
 * que l'ajout.
 *
 * Les produits vendus à l'unité gardent les boutons moins / plus autour du
 * libellé, où l'ajustement de 1 ne demande aucune réflexion. Les produits
 * vendus en gros n'en ont pas : « plus un » y serait ambigu, une unité ou un
 * conditionnement.
 */
function CartLineQuantityEditor({
  item,
  surface,
  openKey,
  onOpenKeyChange,
  maxBase,
  looseAvailable,
  sealedAvailable,
  lockReference,
  onUnpack,
  maxDiscountPercent,
  currencyCodes,
  invoiceCurrency,
  onConfirm,
  onRemove,
  onStep,
}: {
  item: CartItem;
  surface: "d" | "m";
  openKey: string | null;
  onOpenKeyChange: (key: string | null) => void;
  maxBase: number | null;
  looseAvailable: number | null;
  sealedAvailable: number | null;
  /** Référence de l'inventaire qui bloque l'article ici, ou `null`. */
  lockReference: string | null;
  onUnpack?: (packages: number) => Promise<void>;
  maxDiscountPercent: number;
  /** Devises de l'établissement, pour annoncer une ligne dans l'une d'elles. */
  currencyCodes: string[];
  invoiceCurrency: string;
  onConfirm: (selection: PackagedSelection) => void;
  onRemove: () => void;
  onStep: (delta: number) => void;
}) {
  const key = `${surface}:${item.product.id}`;
  const isOpen = openKey === key;
  const packaged = packagingFactorOf(item.product) !== null;

  return (
    <div className="flex items-center gap-2">
      {!packaged ? (
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0 transition-transform active:scale-[0.96]"
          onClick={() => onStep(-1)}
          aria-label="Retirer une unité"
        >
          <Minus className="h-4 w-4" />
        </Button>
      ) : null}

      <QuantityPicker
        product={item.product}
        open={isOpen}
        onOpenChange={(next) => onOpenKeyChange(next ? key : null)}
        initial={{ packages: item.packageQuantity, loose: looseQuantityOf(item) }}
        maxBase={maxBase}
        looseAvailable={looseAvailable}
        sealedAvailable={sealedAvailable}
        lockReference={lockReference}
        onUnpack={onUnpack}
        discountPercent={item.discount_percentage}
        maxDiscountPercent={maxDiscountPercent}
        currencyCodes={currencyCodes}
        invoiceCurrency={invoiceCurrency}
        initialCurrency={item.priceCurrency}
        onConfirm={onConfirm}
        onRemove={onRemove}
        submitLabel="Mettre à jour"
      >
        <PackagedQuantityTrigger
          item={item}
          open={isOpen}
          onClick={() => onOpenKeyChange(isOpen ? null : key)}
        />
      </QuantityPicker>

      {!packaged ? (
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0 transition-transform active:scale-[0.96]"
          onClick={() => onStep(1)}
          aria-label="Ajouter une unité"
        >
          <Plus className="h-4 w-4" />
        </Button>
      ) : null}
    </div>
  );
}

/** Libellé lisible d'une ligne : « 2 paquets + 3 bouteilles ». */
function describeCartLine(item: CartItem): string {
  const factor = packagingFactorOf(item.product);
  const retail = item.product.unit_name || "unité";
  if (!factor) return formatUnitQuantity(item.quantity, retail);

  const pack = item.product.packaging_unit_name || "conditionnement";
  const loose = looseQuantityOf(item);
  const parts: string[] = [];
  if (item.packageQuantity > 0) {
    parts.push(formatUnitQuantity(item.packageQuantity, pack));
  }
  if (loose > 0 || parts.length === 0) {
    parts.push(formatUnitQuantity(loose, retail));
  }
  return parts.join(" + ");
}

/**
 * Arrondi d'une saisie de points au centième.
 *
 * Les points sont fractionnaires : tronquer à l'entier interdisait au client
 * d'utiliser le solde qu'il vient de gagner (0,58 point devenait 0).
 */
/**
 * Valeur sentinelle du choix « Crédit » dans le sélecteur de moyen de paiement.
 *
 * Le crédit n'est pas un `PaymentMethod` de l'organisation mais un mode de
 * vente ; il partage le sélecteur parce que c'est bien la question posée au
 * caissier. Le préfixe évite toute collision avec un UUID de méthode.
 */
const CREDIT_OPTION = "__credit__";

/** Taille d'une page du catalogue du comptoir. */
const CATALOGUE_PAR_PAGE = 50;
/** Les clients montrés par recherche : au-delà, la boîte demande de préciser. */
const TAILLE_RECHERCHE_CLIENTS = 20;

/**
 * Le catalogue du comptoir : le vendable DISPONIBLE dans l'entrepôt de la
 * caisse, stock de cet entrepôt annoté. ⚠ Pas de `in_stock` : un article
 * disponible à zéro doit se trouver, pour être chiffré sur une proforma. Un
 * article que l'entrepôt ne vend pas n'y paraît pas : le serveur refuserait
 * la vente.
 */
function filtresCatalogue(warehouse: string | undefined, page: number) {
  return {
    is_active: true,
    is_sellable: true,
    page,
    page_size: CATALOGUE_PAR_PAGE,
    ...(warehouse ? { warehouse } : {}),
  };
}

/**
 * Les articles vendables seulement. Le serveur le filtre déjà quand il honore
 * `is_sellable` ; un serveur antérieur l'ignore, et un consommable ne doit pas
 * paraître au comptoir.
 */
function vendables(produits: Product[] | undefined): Product[] {
  return (produits ?? []).filter((p) => p.is_sellable !== false);
}

export default function POSPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const justAddedTimerRef = useRef<number | null>(null);
  const { currency: defaultCurrency } = useCurrency();
  // Même droit que la saisie d'un mouvement de stock : ouvrir un conditionnement
  // est un mouvement, il est simplement déclenché depuis la caisse.
  const { hasPermission } = usePermissions();
  const canCreateStockMovement = hasPermission("stock_movements.create");

  // State
  const [isLoading, setIsLoading] = useState(true);
  const { organization } = useOrganization();
  // Le plafond de remise est celui du MARCHAND, pas une constante du POS.
  const maxSaleDiscountPercent = maxSaleDiscountOf(organization);
  const [currentSession, setCurrentSession] = useState<RegisterSession | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);

  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [globalDiscountAmount, setGlobalDiscountAmount] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  // Chaque frappe (et le panier qui vide la recherche) ouvre une nouvelle
  // génération : une réponse d'une génération passée, recherche ou « Voir
  // plus », arrive trop tard et ne touche plus à rien. Sans elle, la page 2
  // de « co » s'ajoutait sous les résultats de « coca ».
  const generationRecherche = useRef(0);
  // Produit dont le sélecteur de quantité est ouvert depuis la grille.
  const [qtyPickerProductId, setQtyPickerProductId] = useState<string | null>(null);
  /**
   * L'article SCANNÉ, dont la saisie de quantité est ouverte.
   *
   * À part de `qtyPickerProductId` : l'article scanné n'est pas forcément dans
   * la grille, qui pagine par cinquante, donc sa saisie ne s'accroche à aucune
   * carte. Elle s'ouvre dans une boîte, avec les données que le serveur a
   * rendues pour CE code (stock de l'entrepôt de la caisse compris).
   */
  const [articleScanne, setArticleScanne] = useState<Product | null>(null);
  /** Le dernier code scanné qu'aucun article ne porte : on propose de le créer. */
  const [codeIntrouvable, setCodeIntrouvable] = useState<string | null>(null);
  /**
   * Le dernier code scanné dont l'article existe AILLEURS : il n'est pas
   * disponible dans l'entrepôt de la caisse. On le dit, sans rien proposer :
   * le comptoir ne gère pas l'assortiment.
   */
  const [articleAilleurs, setArticleAilleurs] = useState<{ code: string; nom: string } | null>(null);
  /** Combien d'articles correspondent à la recherche HORS de cet entrepôt. */
  const [searchAilleurs, setSearchAilleurs] = useState<number | null>(null);
  // La recherche aussi se lit page par page : elle ne s'arrête pas à la première.
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [searchTotal, setSearchTotal] = useState(0);
  const [cameraOuverte, setCameraOuverte] = useState(false);
  // Ligne de panier dont le sélecteur est ouvert (édition), par id produit.
  const [editingLineProductId, setEditingLineProductId] = useState<string | null>(null);
  // Ligne qui vient d'être ajoutée : sert au retour visuel bref sur la carte.
  const [justAddedProductId, setJustAddedProductId] = useState<string | null>(null);
  // Confirmation avant de quitter la caisse avec un panier non vide.
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);

  // Payment dialog
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  /**
   * La vente qu'on vient d'enregistrer, figée au retour du serveur : la boîte
   * reste ouverte sur elle (monnaie, reçu, duplicata) jusqu'à « Nouvelle vente ».
   */
  const [venteTerminee, setVenteTerminee] = useState<VenteTerminee | null>(null);
  /** Le reçu de cette vente, pour l'imprimer de nouveau sans rien recalculer. */
  const recuDeLaVente = useRef<SaleReceiptData | null>(null);
  const [reimpression, setReimpression] = useState(false);
  // Garde anti double-soumission : synchrone, vérifié AVANT toute attente réseau.
  // useState seul ne suffit pas car React batche les mises à jour et un double-clic
  // rapide peut déclencher 2 fois `handlePayment` avant le re-render.
  const submittingRef = useRef(false);
  const [isGeneratingProforma, setIsGeneratingProforma] = useState(false);
  const [isCreditSale, setIsCreditSale] = useState(false);
  // Échéance de la vente à crédit, envoyée telle quelle en `due_date`.
  const [creditDueDate, setCreditDueDate] = useState("");

  // Multi-currency state
  const [orgCurrencies, setOrgCurrencies] = useState<OrganizationCurrency[]>([]);
  // Devise de la facture (devise de la vente) - défaut = devise principale.
  const [invoiceCurrency, setInvoiceCurrency] = useState<string>("");
  // Devise de la monnaie rendue (choix caissier).
  const [changeCurrency, setChangeCurrency] = useState<string>("");
  // Règlements (encaissement fractionné multi-devise) : une ligne par tender.
  type Tender = { id: string; method: string; currency: string; amount: string; reference: string };
  const [tenders, setTenders] = useState<Tender[]>([]);

  // Customer dialog
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerDialogMode, setCustomerDialogMode] = useState<"search" | "create">("search");
  // ┌────────────────────────────────────────────────────────────────────┐
  // │ LES CLIENTS SE CHERCHENT AU SERVEUR, à l'ouverture de la boîte.     │
  // │                                                                    │
  // │ Le comptoir en chargeait 500 au démarrage puis filtrait dans le    │
  // │ navigateur : au-delà, un client existait et ne se trouvait pas, et │
  // │ « Créer » en faisait naître le doublon. Le serveur cherche dans    │
  // │ nom, code, téléphone, e-mail et raison sociale ; quand il trouve   │
  // │ plus qu'on n'affiche, la boîte le DIT.                             │
  // └────────────────────────────────────────────────────────────────────┘
  const queryClient = useQueryClient();
  const rechercheClient = useDebouncedValue(customerSearch.trim(), 300);
  const jetonClients = session?.accessToken;
  const orgClients = organization?.id;
  const clientsTrouves = useQuery({
    queryKey: ["pos-clients", orgClients, rechercheClient],
    queryFn: async () => {
      const r = await getCustomers(jetonClients!, orgClients!, { search: rechercheClient || undefined, page_size: TAILLE_RECHERCHE_CLIENTS });
      if (!r.success || !r.data) throw new Error(r.message || "Clients illisibles");
      return r.data;
    },
    enabled: showCustomerDialog && customerDialogMode === "search" && Boolean(jetonClients && orgClients),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const clientsAffiches = clientsTrouves.data?.results ?? [];
  const clientsTotal = clientsTrouves.data?.count ?? 0;
  const clientsEnAttente = clientsTrouves.isFetching || customerSearch.trim() !== rechercheClient;
  const [newCustomerData, setNewCustomerData] = useState<CreateCustomerData>({
    name: "",
    phone: "",
    customer_type: "individual",
  });
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);

  // Mobile cart toggle
  const [showMobileCart, setShowMobileCart] = useState(false);

  // Close session dialog
  const [showCloseSessionDialog, setShowCloseSessionDialog] = useState(false);
  const [isClosingSession, setIsClosingSession] = useState(false);

  // Loyalty points
  const [customerLoyalty, setCustomerLoyalty] = useState<CustomerLoyalty | null>(null);
  const [loyaltyProgram, setLoyaltyProgram] = useState<LoyaltyProgram | null>(null);
  const [orgSettings, setOrgSettings] = useState<OrganizationSettings | null>(null);
  // L'en-tête et le pied de la CAISSE ouverte priment sur ceux de l'établissement.
  const caisseDuTicket = useCaisseDuTicket(
    session?.accessToken, organization?.id, currentSession?.register
  );
  const { chrome, paperWidth } = useReceiptChrome(
    session?.accessToken, organization, caisseDuTicket
  );
  const printer = useReceiptPrinter();
  const [useLoyalty, setUseLoyalty] = useState(false);
  const [loyaltyToUse, setLoyaltyToUse] = useState(0);
  const [showLoyaltyPicker, setShowLoyaltyPicker] = useState(false);

  // Un client sans historique n'a pas encore de compte fidélité : l'endpoint
  // renvoie une liste vide et `customerLoyalty` reste null. Ce n'est pas une
  // absence de programme, c'est un solde de zéro - le panneau doit quand même
  // s'afficher, sinon le vendeur ne sait pas où en est son client.
  // ⚠ `Number(...)` : la cagnotte arrive en CHAÎNE depuis le serveur, comme
  // tout montant. La lire telle quelle ferait concaténer au lieu d'additionner.
  const loyaltyBalance = Number(customerLoyalty?.balance ?? 0) || 0;
  const canUseLoyalty = loyaltyBalance > 0;

  // ┌──────────────────────────────────────────────────────────────────────┐
  // │ TOUT LE CATALOGUE VENDABLE, ET RIEN NE FERME L'AJOUT.                 │
  // │                                                                      │
  // │ Le comptoir ne montrait que le disponible > 0 de l'entrepôt de la    │
  // │ caisse, et la première page seulement : un article à zéro était      │
  // │ introuvable, donc impossible à chiffrer sur une proforma ou un devis.│
  // │ On montre tout le catalogue vendable, le stock affiché restant celui │
  // │ de la CAISSE, et tout article s'ajoute en toute quantité, même sans  │
  // │ stock et même sous inventaire. C'est « Encaisser » qui ferme, en     │
  // │ nommant les lignes (`lignesEnRupture` du noyau, la règle du serveur).│
  // └──────────────────────────────────────────────────────────────────────┘
  const [reponseVerrous, setReponseVerrous] = useState<ReponseVerrous | null>(null);
  const [productsPage, setProductsPage] = useState(1);
  const [productsHasMore, setProductsHasMore] = useState(false);
  const [isLoadingMoreProducts, setIsLoadingMoreProducts] = useState(false);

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

          // Check for active session
          const sessionResult = await getCurrentSession(session.accessToken, org.id);
          if (!sessionResult.success) {
            toast.error("Aucune session de caisse ouverte");
            router.push("/dashboard/sales/registers");
            return;
          }
          setCurrentSession(sessionResult.data!);

          // Articles, moyens de paiement, devises, verrous. Les clients, eux, se cherchent au serveur à l'ouverture de leur boîte.
          const posWarehouseId = sessionResult.data?.warehouse || undefined;
          const [productsResult, paymentMethodsResult, currenciesResult, lockedResult] = await Promise.all([
            getProducts(session.accessToken, org.id, filtresCatalogue(posWarehouseId, 1)),
            getPaymentMethods(session.accessToken, org.id, { is_active: true }),
            getOrganizationCurrencies(session.accessToken, org.id),
            getLockedProducts(session.accessToken, org.id, posWarehouseId),
          ]);

          if (productsResult.success && productsResult.data) {
            setProducts(vendables(productsResult.data.results));
            setProductsPage(1);
            setProductsHasMore(Boolean(productsResult.data.next));
          } else {
            toast.error(productsResult.message || "Erreur lors du chargement des produits");
          }
          if (paymentMethodsResult.success && paymentMethodsResult.data) {
            setPaymentMethods(paymentMethodsResult.data);
          }
          if (currenciesResult.success && currenciesResult.data) {
            setOrgCurrencies(currenciesResult.data);
          }

          // Les verrous ne valent que dans l'entrepôt de la caisse.
          if (lockedResult.success && lockedResult.data) {
            setReponseVerrous(lockedResult.data);
            const ici = verrousDeLaCaisse(lockedResult.data, sessionResult.data?.warehouse_name);
            if (ici.size > 0) {
              toast.warning(
                `Inventaire en cours dans cet entrepôt : ${pluriel(ici.size, "article bloqué", "articles bloqués")}. Ils s'ajoutent au panier, mais ne s'encaissent pas avant la fin de l'inventaire.`,
                { duration: 6000 }
              );
            }
          }

          // Fetch loyalty program and org settings
          const [loyaltyResult, settingsResult] = await Promise.all([
            getLoyaltyProgram(session.accessToken, org.id),
            getOrganizationSettings(session.accessToken, org.id),
          ]);
          if (loyaltyResult.success && loyaltyResult.data) {
            setLoyaltyProgram(loyaltyResult.data);
          }
          if (settingsResult.success && settingsResult.data) {
            setOrgSettings(settingsResult.data);
          }
        }
      } catch (error) {
        console.error("Error fetching POS data:", error);
        toast.error("Erreur lors du chargement");
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [session?.accessToken, organization?.id, router]);

  // Focus search on load
  useEffect(() => {
    if (!isLoading && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isLoading]);

  // Load customer loyalty points when customer is selected
  useEffect(() => {
    const loadCustomerLoyalty = async () => {
      if (!session?.accessToken || !organization || !selectedCustomer) {
        setCustomerLoyalty(null);
        setUseLoyalty(false);
        setLoyaltyToUse(0);
        return;
      }
      try {
        const result = await getCustomerLoyalty(session.accessToken, organization.id, selectedCustomer.id);
        if (result.success && result.data) {
          setCustomerLoyalty(result.data);
        } else {
          setCustomerLoyalty(null);
        }
      } catch (error) {
        console.error("Error loading customer loyalty:", error);
        setCustomerLoyalty(null);
      }
    };
    loadCustomerLoyalty();
  }, [session?.accessToken, organization?.id, selectedCustomer]);

  // Le stock qu'une ligne du panier peut atteindre : le VENDABLE, part périmée
  // retirée. Le stock brut laissait corriger une ligne au-delà de ce que
  // « Encaisser » accepte, et le refus n'arrivait qu'au panier.
  const getAvailableStock = (product: Product) => stockVendable(product);

  /** Les verrous d'inventaire de l'entrepôt de la caisse, article par article. */
  const verrous = useMemo(
    () => verrousDeLaCaisse(reponseVerrous, currentSession?.warehouse_name),
    [reponseVerrous, currentSession?.warehouse_name]
  );

  /**
   * Ce qui ferme « Encaisser », ligne par ligne, dans l'ordre du serveur.
   * ⚠ C'est le SEUL refus de stock du comptoir : l'ajout ne refuse plus rien.
   */
  const ruptures = useMemo(
    () => lignesEnRupture(cart as unknown as LigneStockee[], { verrous }),
    [cart, verrous]
  );
  const ruptureDeLaLigne = useMemo(
    () => new Map(ruptures.map((r) => [r.index, r])),
    [ruptures]
  );
  const encaissementFerme = ruptures.length > 0;
  /**
   * Ce qui ferme « Encaisser », écrit au-dessus du bouton. Un bouton grisé sans
   * motif est un cul-de-sac ; la proforma, elle, reste ouverte.
   */
  const blocEncaissementFerme = encaissementFerme ? (
    <div className="space-y-1 rounded-lg border border-warning/40 bg-warning/10 px-2.5 py-2 text-xs text-warning">
      <p className="font-semibold">
        L&apos;encaissement est fermé tant que {ruptures.length > 1 ? "ces lignes ne sont pas couvertes" : "cette ligne n'est pas couverte"} :
      </p>
      <ul className="space-y-0.5">
        {ruptures.map((r) => (
          <li key={`${r.index}-${r.productId}`} className="flex items-start gap-1">
            <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
            <span>{r.raison}</span>
          </li>
        ))}
      </ul>
      <p className="text-[11px] opacity-90">La proforma reste disponible.</p>
    </div>
  ) : null;
  const motifEncaissementFerme = encaissementFerme
    ? ruptures.length === 1
      ? ruptures[0].raison
      : `${pluriel(ruptures.length, "ligne", "lignes")} ne s'encaissent pas encore : ${ruptures.map((r) => r.name).join(", ")}.`
    : null;

  /**
   * Sortie de la caisse vers la liste des caisses.
   *
   * Destination fixe plutôt que `router.back()` : l'historique peut venir
   * d'un encaissement ou d'un rechargement, et la liste des caisses est le
   * parent réel de cet écran (c'est déjà là que la page redirige quand aucune
   * session n'est ouverte). Le panier vit en mémoire : partir sans prévenir le
   * perdrait, d'où la confirmation dès qu'il contient quelque chose.
   */
  const leavePos = () => {
    if (cart.length > 0) {
      setShowLeaveDialog(true);
      return;
    }
    router.push("/dashboard/sales/registers");
  };

  /** Retour visuel bref sur la carte qui vient d'alimenter le panier. */
  const flashAdded = (productId: string) => {
    if (justAddedTimerRef.current) window.clearTimeout(justAddedTimerRef.current);
    setJustAddedProductId(productId);
    justAddedTimerRef.current = window.setTimeout(() => setJustAddedProductId(null), 700);
  };

  useEffect(() => {
    return () => {
      if (justAddedTimerRef.current) window.clearTimeout(justAddedTimerRef.current);
    };
  }, []);

  /**
   * Ajoute une saisie « X conditionnements + Y unités » au panier.
   *
   * Les deux parts restent distinctes jusqu'au serveur : lui seul décide
   * d'ouvrir un conditionnement. La quantité totale n'est qu'un miroir local
   * de `PackagingService.to_base`.
   */
  const addToCart = (product: Product, selection: PackagedSelection) => {
    const factor = packagingFactorOf(product);
    // ⚠ `Math.floor` TRONQUAIT, et le seuil était à 1 : « 0,5 kg de farine »
    // était refusé alors que le serveur l'accepte depuis toujours
    // (`DecimalField(15, 3)` + `MinValueValidator(0.001)`). On quantise, comme
    // le serveur qui travaille en `Decimal`.
    const packages = factor ? Math.max(0, roundQuantity(selection.packages)) : 0;
    const loose = Math.max(0, roundQuantity(selection.loose));
    // ⚠ LE TOTAL AUSSI. Les deux canaux étaient quantisés, pas leur somme :
    // `0,1 + 0,2` rendait `0.30000000000000004`, donc le contrôle de stock
    // ci-dessous refusait « Stock insuffisant » sur un rayon de 0,3 qui
    // couvrait parfaitement la demande.
    const qty = roundQuantity(factor ? packages * factor + loose : loose);

    if (qty < MIN_QUANTITY) {
      toast.error("Quantité invalide");
      return;
    }

    // ⚠ NI LE VERROU NI LE STOCK NE REFUSENT L'AJOUT : la ligne entre au
    // panier (proforma, devis), et « Encaisser » se ferme en la nommant. Le
    // sélecteur l'a déjà annoncé avant le geste ; on ne crie pas une seconde
    // fois ici.
    const existingIndex = cart.findIndex(item => item.product.id === product.id);

    if (existingIndex >= 0) {
      const newCart = [...cart];
      const line = newCart[existingIndex];
      newCart[existingIndex] = {
        ...line,
        // La fusion se quantise elle aussi : deux ajouts de 0,1 et 0,2
        // donnaient `0.30000000000000004`, soit dix-sept décimales dans un
        // champ que le serveur borne à trois. La vente partait en 400 à
        // l'encaissement, ticket déjà imprimé.
        quantity: roundQuantity(line.quantity + qty),
        packageQuantity: roundQuantity(line.packageQuantity + packages),
      };
      setCart(newCart);
    } else {
      setCart([
        ...cart,
        {
          product,
          quantity: qty,
          packageQuantity: packages,
          unit_price: parseFloat(product.selling_price || "0"),
          discount_percentage: 0,
          // La devise d'ANNONCE. Absente : la ligne suit la facture.
          ...(selection.priceCurrency ? { priceCurrency: selection.priceCurrency } : {}),
        },
      ]);
    }

    flashAdded(product.id);
    // La recherche en vol ne reviendra plus : sa roue s'arrête ici.
    generationRecherche.current += 1;
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    setIsSearching(false);
    setSearchQuery("");
    setSearchResults([]);
  };

  /**
   * Remplace la saisie d'une ligne existante par « X conditionnements +
   * Y unités ». Le sélecteur a déjà borné la valeur au stock ; ce garde-fou
   * couvre le cas où le panier a bougé pendant que la feuille était ouverte.
   */
  const setCartLineSelection = (index: number, selection: PackagedSelection) => {
    const item = cart[index];
    if (!item) return;

    const factor = packagingFactorOf(item.product);
    // ⚠ `Math.floor` TRONQUAIT, et le seuil était à 1 : « 0,5 kg de farine »
    // était refusé alors que le serveur l'accepte depuis toujours
    // (`DecimalField(15, 3)` + `MinValueValidator(0.001)`). On quantise, comme
    // le serveur qui travaille en `Decimal`.
    const packages = factor ? Math.max(0, roundQuantity(selection.packages)) : 0;
    const loose = Math.max(0, roundQuantity(selection.loose));
    const nextQuantity = roundQuantity(factor ? packages * factor + loose : loose);

    if (nextQuantity < MIN_QUANTITY) {
      // ⚠ Le message disait « au moins une unité » alors que le seuil testé
      // est `MIN_QUANTITY`, soit un millième : il ENSEIGNAIT au caissier la
      // règle qu'on vient de supprimer. C'est le libellé de `verifierAjout`.
      toast.error("Indiquez une quantité.");
      return;
    }

    // Le stock ne borne plus la ligne : « Encaisser » la nommera s'il ne la
    // couvre pas.
    const newCart = [...cart];
    newCart[index] = {
      ...item,
      packageQuantity: packages,
      quantity: nextQuantity,
      priceCurrency: selection.priceCurrency,
      discount_percentage:
        selection.discountPercentage === undefined
          ? item.discount_percentage
          : clampSaleDiscountPercent(selection.discountPercentage, maxSaleDiscountPercent),
    };
    setCart(newCart);
  };

  /** Unités de détail que le stock couvre encore, `null` pour un article non suivi. */
  // Les bornes de stock vivent dans `@vente-facile/core/pos` : elles décident
  // des REFUS, et deux surfaces qui refusent différemment se remarquent au
  // comptoir, pas en relecture. `lines` est le panier tel quel : le paquet
  // retrouve la ligne d'un produit par `product.id`.
  const addableBase = (product: Product): number | null =>
    coreAddableBase(product, cart as BasketLine[]);

  const addableChannels = (
    product: Product,
    ignoreCartLine = false
  ): ChannelAvailability =>
    coreAddableChannels(product, cart as BasketLine[], { ignoreCartLine });

  const addableLoose = (product: Product, ignoreCartLine = false): number | null =>
    coreAddableLoose(product, cart as BasketLine[], { ignoreCartLine });

  const addableSealed = (product: Product, ignoreCartLine = false): number | null =>
    coreAddableSealed(product, cart as BasketLine[], { ignoreCartLine });

  /**
   * Relit le catalogue après un mouvement de stock, sans perdre ce qui était
   * déjà affiché : on relit d'un coup autant d'articles que de pages chargées.
   */
  const refreshProducts = async () => {
    if (!session?.accessToken || !organization) return;
    const result = await getProducts(session.accessToken, organization.id, {
      ...filtresCatalogue(currentSession?.warehouse || undefined, 1),
      page_size: CATALOGUE_PAR_PAGE * productsPage,
    });
    if (result.success && result.data) {
      setProducts(vendables(result.data.results));
      setProductsHasMore(Boolean(result.data.next));
    }
  };

  /** La page suivante de la RECHERCHE, ajoutée sous ses résultats. */
  const loadMoreSearch = async () => {
    const terme = searchQuery.trim();
    if (!session?.accessToken || !organization || !terme || isLoadingMoreProducts) return;
    const generation = generationRecherche.current;
    setIsLoadingMoreProducts(true);
    try {
      const suivante = searchPage + 1;
      const result = await getProducts(session.accessToken, organization.id, {
        ...filtresCatalogue(currentSession?.warehouse || undefined, suivante),
        search: terme,
      });
      if (generation !== generationRecherche.current) return;
      if (result.success && result.data) {
        const suite = vendables(result.data.results);
        setSearchResults((avant) => {
          const deja = new Set(avant.map((p) => p.id));
          return [...avant, ...suite.filter((p) => !deja.has(p.id))];
        });
        setSearchPage(suivante);
        setSearchHasMore(Boolean(result.data.next));
      } else {
        toast.error(result.message || "Impossible de charger la suite de la recherche");
      }
    } finally {
      setIsLoadingMoreProducts(false);
    }
  };

  /** La page suivante du catalogue, ajoutée sous la grille. */
  const loadMoreProducts = async () => {
    if (!session?.accessToken || !organization || isLoadingMoreProducts) return;
    setIsLoadingMoreProducts(true);
    try {
      const suivante = productsPage + 1;
      const result = await getProducts(
        session.accessToken,
        organization.id,
        filtresCatalogue(currentSession?.warehouse || undefined, suivante)
      );
      if (result.success && result.data) {
        const deja = new Set(products.map((p) => p.id));
        setProducts([...products, ...vendables(result.data.results).filter((p) => !deja.has(p.id))]);
        setProductsPage(suivante);
        setProductsHasMore(Boolean(result.data.next));
      } else {
        toast.error(result.message || "Impossible de charger la suite du catalogue");
      }
    } finally {
      setIsLoadingMoreProducts(false);
    }
  };

  /**
   * Ouvre des conditionnements depuis la caisse, quand le produit interdit le
   * déconditionnement automatique. Sans cela, le sélecteur renvoyait vers un
   * écran de stock qui n'offrait aucune action : impasse pour le caissier.
   *
   * `undefined` quand le droit manque ou qu'aucun entrepôt n'est rattaché à la
   * session : le sélecteur se contente alors d'expliquer le refus.
   */
  const unpackHandlerFor = (product: Product) => {
    if (!canCreateStockMovement || !currentSession?.warehouse) return undefined;
    if (product.allow_auto_unpacking !== false) return undefined;
    return async (packages: number) => {
      if (!session?.accessToken || !organization || !currentSession.warehouse) return;
      const result = await unpackStock(
        session.accessToken,
        organization.id,
        product.id,
        currentSession.warehouse,
        packages
      );
      if (!result.success) {
        toast.error(result.message || "Impossible d'ouvrir le conditionnement");
        return;
      }
      toast.success(`${product.name} : ${result.data?.stock_display ?? "stock mis à jour"}`);
      await refreshProducts();
    };
  };

  // Update cart item quantity
  const updateQuantity = (index: number, delta: number) => {
    const newCart = [...cart];
    const item = newCart[index];
    // ⚠ LE PAS SUIT LA LIGNE. Avec un pas de 1, « − » sur une ligne de 0,5 kg
    // donnait -0,5 et SUPPRIMAIT l'article : ces deux boutons ne sont rendus
    // que pour les produits sans conditionnement, c'est-à-dire exactement ceux
    // qui se pèsent.
    const newQty = roundQuantity(item.quantity + delta * pasDeLigne(item.quantity));

    if (newQty <= 0) {
      newCart.splice(index, 1);
      setCart(newCart);
      return;
    }

    // Le stock ne borne plus la ligne : « Encaisser » la nommera.
    newCart[index].quantity = newQty;
    setCart(newCart);
  };

  // Remove item from cart
  const removeFromCart = (index: number) => {
    const newCart = [...cart];
    newCart.splice(index, 1);
    setCart(newCart);
  };

  // Arrondir à 2 décimales
  // Toute l'arithmétique monétaire du POS vit dans `@vente-facile/core/pos` :
  // le back-office et l'application mobile doivent facturer le même centime.
  // Les fermetures ci-dessous n'existent plus que pour laisser inchangés les
  // ~90 sites d'appel de cette page ; elles ne portent plus aucune règle.

  /** Table de devises de l'organisation, refaite seulement quand elle change. */
  /**
   * Les devises dans lesquelles un prix peut être ANNONCÉ, principale en tête.
   *
   * ⚠ Ce sont celles de l'établissement : annoncer dans une monnaie qu'il ne
   * tient pas n'aurait aucun taux à appliquer, et le serveur refuserait.
   */
  const currencyCodes = useMemo(() => {
    const autres = orgCurrencies
      .map(c => c.currency_code)
      .filter(c => c && c !== defaultCurrency.code);
    return [defaultCurrency.code, ...[...new Set(autres)].sort()];
  }, [orgCurrencies, defaultCurrency]);

  const currencies = useMemo(
    () => createCurrencyTable(orgCurrencies, defaultCurrency),
    [orgCurrencies, defaultCurrency],
  );
  /** Le panier vu par le paquet : mêmes champs, aucun transport. */
  const basket = { lines: cart as BasketLine[], globalDiscountAmount };
  const totals = () => basketTotals(basket);

  const lineGross = (item: CartItem) => coreLineGross(item as BasketLine);
  const calculateSubtotal = () => totals().subtotal;
  const calculateItemDiscount = () => totals().itemDiscount;
  const getMaxGlobalDiscountAmount = () => maxGlobalDiscount(cart as BasketLine[]);
  const calculateGlobalDiscountAmount = () => totals().globalDiscount;
  const calculateTax = () => totals().tax;
  const calculateTotal = () => totals().total;


  const maxLoyaltyAmount = () => coreMaxLoyaltyAmount(calculateTotal(), loyaltyProgram);
  const maxUsableLoyalty = () =>
    coreMaxUsableCredit(calculateTotal(), loyaltyBalance, loyaltyProgram);
  /**
   * `useLoyalty` est un état d'interface, pas une règle : décocher la case se
   * dit au paquet en ne lui passant aucun point.
   */
  const calculateLoyaltyDiscount = () =>
    coreLoyaltyDiscount(calculateTotal(), useLoyalty ? loyaltyToUse : 0, loyaltyProgram);
  const calculateNetTotal = () => r2(calculateTotal() - calculateLoyaltyDiscount());

  // ┌────────────────────────────────────────────────────────────────────────┐
  // │ LA DEVISE D'AFFICHAGE, ET CE N'EST PAS LA DEVISE DE FACTURATION.      │
  // │                                                                        │
  // │ T10 du retour de test : un marchand dont le catalogue est tenu en      │
  // │ dollars doit pouvoir annoncer un prix en francs sans calculer de tête. │
  // │ La facture reste en principale, le ticket n'est pas touché, et la      │
  // │ carte montre les DEUX chiffres.                                        │
  // │                                                                        │
  // │ `aidesMonnaie` et non `currencies` : la seconde est la table           │
  // │ d'ARITHMÉTIQUE du panier, celle-ci l'aide d'AFFICHAGE, et elle seule   │
  // │ porte la liste des devises et la parité lisible.                       │
  // └────────────────────────────────────────────────────────────────────────┘
  const aidesMonnaie = useMemo(
    () =>
      createMoneyHelpers(orgCurrencies, {
        code: defaultCurrency.code,
        name: defaultCurrency.name,
        symbol: defaultCurrency.symbol,
        decimal_places: defaultCurrency.decimal_places,
      }),
    [orgCurrencies, defaultCurrency]
  );
  // ┌────────────────────────────────────────────────────────────────────────┐
  // │ L'ÉQUIVALENT EST TOUJOURS LÀ, ET IL N'Y A PLUS RIEN À CHOISIR.         │
  // │                                                                        │
  // │ La rangée « Afficher en » faisait choisir une devise d'affichage,     │
  // │ gardée par navigateur : le caissier devait savoir qu'elle existait.  │
  // │ Le prix porte désormais son équivalent dans la première autre devise │
  // │ active, comme sur le terminal (`prixAvecEquivalent`).                │
  // └────────────────────────────────────────────────────────────────────────┘
  useEffect(() => {
    try {
      localStorage.removeItem("vf.pos.devise_affichage");
    } catch {
      // Un navigateur qui refuse le stockage n'a rien gardé à effacer.
    }
  }, []);

  const getPrimaryCurrency = () => orgCurrencies.find(c => c.is_primary);
  const primaryCode = () => currencies.primary;
  const symbolOf = (code: string) => currencies.symbolOf(code);
  const convertAmount = (amount: number, from: string, to: string) =>
    currencies.convert(amount, from, to);
  const decimalsOf = (code: string) => currencies.decimalsOf(code);
  const roundMoney = (amount: number, code: string) => currencies.round(amount, code);
  const convMoney = (amount: number, from: string, to: string) =>
    currencies.convertMoney(amount, from, to);
  // Formate un montant avec le bon nombre de décimales pour sa devise.
  const money = (amount: number, code?: string) => {
    const cur = code || saleCurrency();
    const formatted = new Intl.NumberFormat("fr-CD", {
      minimumFractionDigits: 0,
      maximumFractionDigits: decimalsOf(cur),
    }).format(amount);
    return `${formatted} ${symbolOf(cur)}`;
  };
  // Devise de la vente (facture).
  const saleCurrency = () => invoiceCurrency || primaryCode();
  /**
   * Le taux, dit dans le sens où une unité vaut au moins une unité de l'autre.
   * « 1 CDF = 0,000435 $ » ne se lit pas : on écrit « 1 USD = 2 300 FC »,
   * quelle que soit la devise reçue. Même règle que le terminal.
   */
  const libelleDuTaux = (recue: string, facture: string) =>
    libelleDuTauxCore(recue, facture, convMoney, (m, code) => money(m, code));

  /**
   * Les sous-totaux ANNONCÉS, par devise. Une seule entrée quand tout partage
   * la devise de facture, et le bloc disparaît alors.
   */
  const ventilationDuPanier = useMemo(
    () =>
      totauxParDevise({
        lines: cart.map(i => ({ ...i, productId: i.product.id })) as BasketLine[],
        currencies,
        invoiceCurrency: invoiceCurrency || defaultCurrency.code,
      }),
    [cart, currencies, invoiceCurrency, defaultCurrency]
  );
  /**
   * Total de la facture exprimé dans la devise de la vente.
   *
   * `loyaltyDiscountOverride` (en devise principale) sert aux gestionnaires qui
   * viennent de changer les points : le state n'est pas encore répercuté, ils
   * passent la remise qu'ils veulent voir appliquée.
   */
  const totalInSale = (loyaltyDiscountOverride?: number) =>
    totalInSaleCurrency({
      ...basket,
      currencies,
      invoiceCurrency: saleCurrency(),
      loyaltyDiscount: loyaltyDiscountOverride ?? calculateLoyaltyDiscount(),
    });
  /** Somme des règlements, dans la devise de la vente. */
  const paidInSale = () => tendersIn(tenders, currencies, saleCurrency());
  /** Rétro-compat : plusieurs blocs comparent le payé au total EN PRINCIPALE. */
  const getAmountInPrimary = () => tendersIn(tenders, currencies, primaryCode());

  // ┌────────────────────────────────────────────────────────────────────────┐
  // │ UNE SEULE DEVISE POUR TOUTE LA FEUILLE : CELLE DU MONTANT REÇU.       │
  // │                                                                        │
  // │ Le récapitulatif, le total, ce qu'il manque, la cagnotte et la dette   │
  // │ se lisent dans la devise que le caissier ENCAISSE. Sans cela il lisait │
  // │ « 1 150 $ » en encaissant des francs, et convertissait de tête. La     │
  // │ facture, elle, reste libellée en principale : ceci n'est que de        │
  // │ l'affichage, et les règles viennent du noyau, comme sur le terminal.  │
  // └────────────────────────────────────────────────────────────────────────┘
  const devisesActives = orgCurrencies
    .filter(c => c.is_active !== false)
    .map(c => c.currency_code);
  const deviseActive = () => tenders[0]?.currency || saleCurrency();
  const enActive = (): AffichageEnDevise => ({
    deviseFacture: saleCurrency(),
    deviseActive: deviseActive(),
    convertirArrondi: convMoney,
    convertirBrut: convertAmount,
    decimalesDe: decimalsOf,
  });
  /** Un montant de la devise principale, écrit dans la devise active. */
  const principalEnActive = (montant: number) =>
    money(versActive(montant, primaryCode(), enActive()), deviseActive());
  /** Le plus petit montant, dans la devise `vers`, qui SOLDE `totalFacture`. */
  const exigibleEn = (totalFacture: number, vers: string) =>
    montantExigible({
      totalFacture,
      deviseFacture: saleCurrency(),
      deviseReglement: vers,
      convertirBrut: convertAmount,
      decimalesDe: decimalsOf,
    });
  /**
   * Sélectionne un client et relit son solde à jour.
   *
   * La liste chargée à l'ouverture du POS vieillit : après une première vente à
   * crédit, `current_balance` en mémoire était périmé et le contrôle de limite
   * de la vente suivante s'appuyait dessus. On affiche d'abord le client connu
   * pour ne pas faire attendre le caissier, puis on remplace par la version
   * fraîche. Un échec réseau laisse simplement la version en cache : le backend
   * reste l'autorité et refusera la vente si la limite est franchie.
   */
  const selectCustomer = async (customer: Customer) => {
    setSelectedCustomer(customer);
    if (!session?.accessToken || !organization) return;
    const fresh = await getCustomer(session.accessToken, organization.id, customer.id);
    if (fresh.success && fresh.data) {
      setSelectedCustomer((current) =>
        current?.id === customer.id ? fresh.data! : current
      );
    }
  };

  /**
   * Contrôle de crédit du client sélectionné : autorisation et plafond.
   *
   * La règle était réécrite à trois endroits - validation au submit,
   * pré-avertissement dans la modale, `disabled` du bouton Confirmer - avec des
   * variables différentes, et recalculait `credit_limit - current_balance` à la
   * main alors que l'API expose `available_credit`. Une seule fonction ici, que
   * les trois appellent.
   *
   * La comparaison se fait en devise PRINCIPALE : c'est dans cette devise que
   * `current_balance` et `credit_limit` sont tenus côté backend, la facture
   * pouvant être libellée dans une autre.
   */
  const evaluateCredit = () =>
    coreEvaluateCredit(
      selectedCustomer,
      calculateNetTotal(),
      getAmountInPrimary(),
      (amount: number) => formatPrice(amount),
    );

  // Monnaie à rendre, dans la devise choisie par le caissier : depuis les
  // billets remis, avec un seul arrondi (`monnaieARendre`). Passer par le
  // surplus en devise de facture, arrondi au centime, rendait 377 499 FC sur
  // 575 $ réglés 1 700 000 FC. Le serveur rejoue la même règle.
  const changeInChangeCurrency = () =>
    monnaieARendre({
      tenders,
      total: totalInSale(),
      invoiceCurrency: saleCurrency(),
      changeCurrency: changeCurrency || saleCurrency(),
      currencies,
    });

  // Règlement unique (grille de moyens de paiement - un seul règlement).
  const newTenderId = () => Math.random().toString(36).slice(2);
  // Patch du règlement courant (le seul de la liste).
  const patchPayment = (patch: Partial<Tender>) =>
    setTenders(prev => (prev.length ? [{ ...prev[0], ...patch }] : prev));

  /**
   * Recale le montant reçu sur ce qu'il reste réellement à payer.
   *
   * Sans cela, appliquer des points laisse le champ sur le total brut : le
   * caissier lit une « monnaie à rendre » égale à la valeur des points au lieu
   * du reste dû. En vente à crédit le champ est un acompte facultatif, on n'y
   * touche pas.
   *
   * `points` et `creditSale` sont passés explicitement : les `setState` du
   * handler appelant ne sont pas encore répercutés au moment de l'appel.
   */
  const syncTenderToTotal = (
    credit: number, enabled: boolean, creditSale = isCreditSale,
  ) => {
    if (creditSale) return;
    const discount = enabled
      ? coreLoyaltyDiscount(calculateTotal(), credit, loyaltyProgram)
      : 0;
    const netInSale = totalInSale(discount);
    const cur = tenders[0]?.currency || saleCurrency();
    // Le PLAFOND et non l'arrondi au plus proche : 26 681 FC encaissés en
    // dollars demandent 11,61 $, et 11,60 $ ne solderaient jamais la facture.
    patchPayment({ amount: exigibleEn(netInSale, cur).toString() });
  };

  /**
   * « Nouvelle vente » : la boîte se ferme et la recherche reprend la main,
   * prête pour le scan suivant. Le panier est déjà vide depuis l'enregistrement.
   */
  const terminerLaVente = () => {
    setVenteTerminee(null);
    recuDeLaVente.current = null;
    setShowPaymentDialog(false);
    window.setTimeout(() => searchInputRef.current?.focus(), 0);
  };

  /**
   * Imprime de nouveau le reçu de la vente qu'on vient d'enregistrer, sans
   * rien recalculer : ce sont les données du premier reçu. Après un premier
   * reçu sorti, celui-ci porte la pastille DUPLICATA ; après un échec, c'est
   * l'ORIGINAL qui sort.
   */
  const reimprimerLaVente = () => {
    const donnees = recuDeLaVente.current;
    if (!donnees || !venteTerminee) return;
    // L'onglet s'ouvre sur le GESTE, sinon le navigateur le bloque.
    const job = printer.begin();
    setReimpression(true);
    try {
      const duplicata = estUnDuplicata(venteTerminee.recu);
      const recu = job.present(buildSaleReceipt({ ...donnees, isDuplicate: duplicata }), {
        filename: `recu-${donnees.number}${duplicata ? "-duplicata" : ""}.pdf`,
        paperWidth,
        quiet: true,
      });
      setVenteTerminee((v) => (v ? { ...v, recu } : v));
    } finally {
      setReimpression(false);
    }
  };

  // Open payment dialog
  const openPaymentDialog = () => {
    // Le bouton est déjà fermé ; ce garde-fou couvre un appel qui passerait
    // par un autre chemin. Aucun ticket ne sort pour une vente que le serveur
    // refusera.
    if (motifEncaissementFerme) {
      toast.error(motifEncaissementFerme, { duration: 6000 });
      return;
    }
    const totalAmount = calculateTotal();
    if (totalAmount < 0) {
      toast.error("Le total ne peut pas être négatif. Réduisez les remises.");
      return;
    }
    const primary = getPrimaryCurrency();
    const primaryC = primary?.currency_code || "CDF";
    setInvoiceCurrency(primaryC);
    setChangeCurrency(primaryC);
    setIsCreditSale(false);
    // Même raison que les points ci-dessous : une échéance saisie puis annulée
    // ne doit pas s'appliquer silencieusement à l'ouverture suivante.
    setCreditDueDate("");
    // Les points ne sont pas repris d'une modale précédemment annulée : ils
    // appliqueraient une remise fidélité silencieuse à la vente suivante.
    setUseLoyalty(false);
    setLoyaltyToUse(0);
    // Règlement pré-rempli au total, en espèces, dans la devise principale
    // (= devise de facture par défaut), arrondi à ses décimales.
    const cashMethod = paymentMethods.find(m => m.method_type === "cash");
    const firstMethod = cashMethod?.id || paymentMethods[0]?.id || "";
    setTenders([{
      id: newTenderId(),
      method: firstMethod,
      currency: primaryC,
      amount: roundMoney(totalAmount, primaryC).toString(),
      reference: "",
    }]);
    setShowPaymentDialog(true);
  };

  const getMethodById = (id: string) => paymentMethods.find(m => m.id === id);

  // Icône du sélecteur de moyens de paiement selon le type.
  const methodIcon = (type: PaymentMethod["method_type"]) => {
    switch (type) {
      case "cash": return <Banknote className="h-5 w-5" />;
      case "mobile_money": return <Smartphone className="h-5 w-5" />;
      case "card":
      case "bank_transfer": return <CreditCard className="h-5 w-5" />;
      default: return <CircleDollarSign className="h-5 w-5" />;
    }
  };

  // Process payment
  const handlePayment = async () => {
    // Protection double-clic : refuser si une soumission est déjà en cours.
    if (submittingRef.current) {
      return;
    }

    if (!session?.accessToken || !organization || !currentSession) {
      toast.error("Session invalide");
      return;
    }
    if (motifEncaissementFerme) {
      toast.error(motifEncaissementFerme, { duration: 6000 });
      return;
    }

    if (isCreditSale && !selectedCustomer) {
      toast.error("Sélectionnez un client pour une vente à crédit");
      return;
    }

    const invCur = saleCurrency();
    const total = calculateTotal();               // en devise principale
    const totalSale = totalInSale();               // en devise de facture
    const paidSale = paidInSale();                 // en devise de facture
    // Règlements valides (montant > 0 et méthode choisie).
    const validTenders = tenders.filter(t => (parseFloat(t.amount) || 0) > 0 && t.method);
    const creditAmountSale = totalSale - paidSale;

    if (total < 0) {
      toast.error("Le total ne peut pas être négatif.");
      return;
    }

    if (!isCreditSale && validTenders.length === 0) {
      toast.error("Ajoutez au moins un règlement");
      return;
    }
    if (tenders.some(t => (parseFloat(t.amount) || 0) < 0)) {
      toast.error("Un montant de règlement ne peut pas être négatif.");
      return;
    }

    // Vente normale : le total encaissé doit couvrir le total facturé.
    if (!isCreditSale && paidSale + MONEY_EPS < totalSale) {
      toast.error(
        `Le montant payé (${money(paidSale, invCur)}) est inférieur au total (${money(totalSale, invCur)})`
      );
      return;
    }

    // Vente à crédit
    if (isCreditSale && selectedCustomer) {
      if (creditAmountSale < -MONEY_EPS) {
        toast.error(
          "Le montant payé dépasse le total. Pour une vente entièrement réglée, choisissez le mode comptant."
        );
        return;
      }
      const credit = evaluateCredit();
      if (credit?.blocked) {
        toast.error(credit.reason ?? "Crédit refusé pour ce client.");
        return;
      }
    }

    const job = printer.begin();
    // Verrou synchrone AVANT setState pour bloquer le second clic immédiat.
    submittingRef.current = true;
    setIsProcessing(true);

    try {
      // Prix unitaires convertis dans la devise de la facture (le backend
      // recalcule les totaux à partir de ces prix, en devise de vente).
      // Le corps de la requête est construit par `@vente-facile/core/pos`, le
      // même code que l'application mobile appelle. Le backend prouve par test
      // que son opération `sale.create` et cet appel direct laissent le même
      // état ; cette preuve ne tient que si les deux surfaces envoient la même
      // chose, d'où la construction partagée plutôt que deux copies à surveiller.
      const loyaltyDiscountApplied = calculateLoyaltyDiscount();

      const result = await createSale(
        session.accessToken,
        organization.id,
        buildSalePayload({
          lines: cart.map(item => ({ ...item, productId: item.product.id })),
          currencies,
          invoiceCurrency: invCur,
          changeCurrency,
          globalDiscountAmount,
          tenders: validTenders.map(t => ({
            method: t.method,
            currency: t.currency,
            amount: t.amount,
            reference: t.reference,
          })),
          register: currentSession.register,
          warehouse: currentSession.warehouse || undefined,
          customer: selectedCustomer?.id,
          isCredit: isCreditSale,
          dueDate: creditDueDate,
          loyaltyProgram,
          loyaltyToUse: useLoyalty ? loyaltyToUse : 0,
          isPos: true,
        }),
      );

      if (result.success && result.data) {
        // Valeurs autoritatives renvoyées par le backend (peuvent différer du calcul
        // local en cas d'arrondis Decimal vs float ou de cap des points loyauté).
        const saleAuthoritative = result.data;
        const backendTotal = parseFloat(saleAuthoritative.total) || (total - loyaltyDiscountApplied);
        const backendDiscount = parseFloat(saleAuthoritative.discount_amount) || 0;
        const backendLoyaltyRedemption = parseFloat(saleAuthoritative.loyalty_redemption_amount || "0") || 0;
        const backendChange = parseFloat(saleAuthoritative.change_amount) || 0;
        const backendAmountDue = parseFloat(saleAuthoritative.amount_due) || 0;

        {
          const receiptData: SaleReceiptData = {
            kind: backendAmountDue > 0 ? "credit_sale" : "sale",
            chrome: chrome ?? chromeDeSecours(organization),
            number: saleAuthoritative.reference,
            date: new Date().toLocaleString("fr-CD"),
            registerName: currentSession.register_name,
            cashierName: currentSession.opened_by_name,
            // Le dépôt et l'échéance que le ticket du terminal imprime déjà :
            // sans l'échéance, une vente à crédit sortait sans date de paiement.
            warehouseName: currentSession.warehouse_name || undefined,
            dueDate: echeanceImprimee(saleAuthoritative.due_date),
            customerName: selectedCustomer?.name,
            customerPhone: selectedCustomer?.phone || undefined,
            // Lignes reprises de la réponse du serveur, qui fait autorité sur
            // les montants. Une ligne mixte est imprimée en deux sous-lignes
            // lisibles pour le client : « 2 paquets » puis « 3 bouteilles ».
            items: (saleAuthoritative.items || []).flatMap(line => {
              const discount = parseFloat(line.discount_percentage) || 0;
              const packages = parseFloat(line.package_quantity || "0") || 0;
              const loose = parseFloat(line.loose_quantity || "0") || 0;
              const packagePrice = parseFloat(line.package_unit_price || "0") || 0;
              const unitPrice = parseFloat(line.unit_price) || 0;
              const net = (amount: number) => r2(amount * (1 - discount / 100));

              if (packages > 0 && line.packaging_factor) {
                const packWord = pluralizeUnit(
                  line.package_unit_name || "paquet",
                  packages
                );
                const rows: SaleReceiptItem[] = [{
                  name: `${line.product_name} (${packWord})`,
                  quantity: packages,
                  unitPrice: packagePrice,
                  discountPercentage: discount,
                  total: net(packages * packagePrice),
                }];
                if (loose > 0) {
                  rows.push({
                    name: `${line.product_name} (${pluralizeUnit(line.unit_name || "unité", loose)})`,
                    quantity: loose,
                    unitPrice: unitPrice,
                    discountPercentage: discount,
                    total: net(loose * unitPrice),
                  });
                }
                return rows;
              }

              return [{
                name: line.product_name,
                quantity: parseFloat(line.quantity) || 0,
                unitPrice: unitPrice,
                discountPercentage: discount,
                total: parseFloat(line.total) || 0,
              }];
            }),
            subtotal: calculateSubtotal(),
            taxAmount: calculateTax(),
            // discount_amount inclut déjà la part loyauté (calculée par le backend).
            discountAmount: backendDiscount,
            globalDiscountAmount: calculateGlobalDiscountAmount(),
            total: backendTotal,
            payments: (() => {
              // Un ligne par règlement, dans sa devise réelle (tiroir fidèle).
              const receiptPayments: { method: string; amount: number; currency: string }[] =
                validTenders.map(t => ({
                  method: getMethodById(t.method)?.name || "Règlement",
                  amount: parseFloat(t.amount) || 0,
                  currency: t.currency,
                }));
              if (backendAmountDue > 0) {
                receiptPayments.push({
                  method: "À crédit",
                  amount: backendAmountDue,
                  currency: invCur,
                });
              }
              return receiptPayments;
            })(),
            changeAmount: !isCreditSale ? backendChange : 0,
            // `change_amount` est exprimé dans `change_currency` : sans elle, une
            // monnaie rendue en francs s'imprimait sous le symbole du dollar.
            changeCurrency: saleAuthoritative.change_currency || invCur,
            currency: invCur,
            amountDue: backendAmountDue,
            loyalty: {
              show: !!(
                orgSettings?.show_loyalty_on_receipt &&
                selectedCustomer &&
                saleAuthoritative.loyalty_program_active
              ),
              // Valeurs telles qu'écrites au registre par le serveur. Le POS
              // rejouait auparavant le barème lui-même, et le reçu annonçait
              // dix fois ce qui était réellement crédité.
              earned: Number(saleAuthoritative.loyalty_earned ?? 0) || 0,
              used: Number(saleAuthoritative.loyalty_used ?? 0) || 0,
              balance: Number(saleAuthoritative.loyalty_balance ?? 0) || 0,
              // ⚠ LA CAGNOTTE EST EN DEVISE PRINCIPALE, pas en devise de
              // facture : sous le symbole de la facture, le papier afficherait
              // un montant faux.
              currency: primaryCode(),
            },
            loyaltyRedemptionAmount: backendLoyaltyRedemption,
          };

          const recu = job.present(buildSaleReceipt(receiptData), {
            filename: `recu-${result.data.reference}.pdf`,
            paperWidth,
            // La boîte le dit elle-même, et elle reste à l'écran.
            quiet: true,
          });
          recuDeLaVente.current = receiptData;
          const { facture, equivalent } = prixAvecEquivalent(backendTotal, aidesMonnaie);
          const deviseMonnaie = saleAuthoritative.change_currency || invCur;
          setVenteTerminee({
            reference: saleAuthoritative.reference,
            credit: backendAmountDue > 0,
            // La facture est en principale sur ce comptoir : son équivalent
            // suit, comme sur la carte d'un article.
            total: invCur === aidesMonnaie.primaryCode ? facture : money(backendTotal, invCur),
            equivalent: invCur === aidesMonnaie.primaryCode ? equivalent : null,
            monnaie: !isCreditSale && backendChange > MONEY_EPS
              ? money(backendChange, deviseMonnaie)
              : null,
            resteDu: backendAmountDue > MONEY_EPS ? money(backendAmountDue, invCur) : null,
            recu,
          });
        }

        // Emballages ouverts automatiquement : le caissier est informé après
        // coup, sans modale ni clic supplémentaire. L'opération a déjà eu lieu.
        for (const notice of saleAuthoritative.unpacking_notices || []) {
          toast.warning(notice.product_name, {
            description: notice.message,
            duration: 6000,
          });
        }

        // Mark receipt as printed - on attend la réponse pour pouvoir signaler
        // une éventuelle erreur (le statut DB doit refléter la réalité).
        try {
          const printedRes = await markReceiptPrinted(session.accessToken, organization.id, result.data.id);
          if (printedRes && printedRes.success === false) {
            toast.error("Le reçu n'a pas pu être marqué comme imprimé côté serveur. Vérifiez dans l'historique.");
          }
        } catch (err: unknown) {
          console.error("Failed to mark receipt as printed:", err);
          toast.error("Impossible de mettre à jour le statut d'impression du reçu.");
        }

        // Reset cart
        setCart([]);
        setSelectedCustomer(null);
        setGlobalDiscountAmount(0);
        setIsCreditSale(false);
        setCreditDueDate("");
        // La boîte RESTE ouverte : elle passe à « Vente enregistrée ».
        setUseLoyalty(false);
        setLoyaltyToUse(0);
        setCustomerLoyalty(null);

        // Le stock affiché suit la vente : on relit ce qui était chargé.
        await refreshProducts();
      } else {
        // Parse backend errors récursivement : DRF retourne souvent des structures
        // imbriquées (errors.payments[0].amount = ["..."], errors.items[2].quantity).
        // Sans ce dépliage, le toast affichait "[object Object]" ou du JSON brut.
        const errors = result.errors;
        let errorMsg = result.message || "Erreur lors de la création de la vente";
        let description: string | undefined;

        if (errors) {
          const flat = flattenDrfErrors(errors);
          if (flat.length > 0) {
            errorMsg = flat[0];
            if (flat.length > 1) {
              description = flat.slice(1).join(" • ");
            }
          }
        }

        toast.error(errorMsg, {
          duration: 6000,
          description: description ?? (errorMsg.toLowerCase().includes("stock")
            ? "Veuillez ajuster les quantités dans le panier."
            : undefined),
        });

        if (errorMsg.includes("Stock") || errorMsg.includes("stock")) {
          setShowPaymentDialog(false);
        }
        job.abort();
      }
    } catch (error) {
      job.abort();
      toast.error("Une erreur est survenue lors du paiement");
    } finally {
      setIsProcessing(false);
      submittingRef.current = false;
    }
  };

  /** PDF proforma uniquement - aucun appel API vente, pas de mouvement de stock. */
  const handleGenerateProforma = () => {
    const total = calculateTotal();
    if (cart.length === 0) {
      toast.error("Le panier est vide");
      return;
    }
    if (total < 0) {
      toast.error("Le total ne peut pas être négatif.");
      return;
    }
    if (!organization || !currentSession) {
      toast.error("Session invalide");
      return;
    }

    const job = printer.begin();
    setIsGeneratingProforma(true);

    try {
      const dateCompact = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      // Préfixe aligné sur la taxinomie des documents : une proforma se
      // distingue d'une vente par son numéro autant que par son bandeau.
      const ref = `PRO-${dateCompact}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const primaryCode = getPrimaryCurrency()?.currency_code || "CDF";

      const receiptData: SaleReceiptData = {
        kind: "proforma",
        chrome: chrome ?? chromeDeSecours(organization),
        number: ref,
        date: new Date().toLocaleString("fr-CD"),
        registerName: currentSession.register_name,
        cashierName: currentSession.opened_by_name,
        customerName: selectedCustomer?.name,
        customerPhone: selectedCustomer?.phone || undefined,
        items: cart.map((item) => ({
          name: item.product.name,
          quantity: item.quantity,
          quantityLabel: packagingFactorOf(item.product)
            ? describeCartLine(item)
            : undefined,
          unitPrice: item.unit_price,
          discountPercentage: item.discount_percentage,
          total: r2(item.quantity * item.unit_price * (1 - item.discount_percentage / 100)),
        })),
        subtotal: calculateSubtotal(),
        taxAmount: calculateTax(),
        discountAmount: r2(calculateItemDiscount() + calculateGlobalDiscountAmount()),
        globalDiscountAmount: calculateGlobalDiscountAmount(),
        // Total BRUT, pas le net : une proforma ne réserve aucun point, et le
        // document supprime son bloc fidélité. Prendre le net annoncerait une
        // remise absente des lignes, un devis qui ne s'additionne pas.
        total: calculateTotal(),
        payments: [],
        currency: primaryCode,
      };

      job.present(buildSaleReceipt(receiptData), {
        filename: `proforma-${ref}.pdf`,
        paperWidth,
        successMessage: `Proforma ${ref}`,
      });

      setCart([]);
      setSelectedCustomer(null);
      setGlobalDiscountAmount(0);
      setIsCreditSale(false);
      setCreditDueDate("");
      setShowPaymentDialog(false);
      setUseLoyalty(false);
      setLoyaltyToUse(0);
      setCustomerLoyalty(null);
      setShowMobileCart(false);
    } catch {
      job.abort();
      toast.error("Erreur lors de la génération du PDF");
    } finally {
      setIsGeneratingProforma(false);
    }
  };

  // Close session handler
  const handleCloseSession = async () => {
    if (!session?.accessToken || !organization || !currentSession) return;

    setIsClosingSession(true);
    try {
      const result = await closeSession(session.accessToken, organization.id, currentSession.id);

      if (result.success) {
        toast.success("Session de caisse fermée avec succès");
        router.push("/dashboard/sales/registers");
      } else {
        toast.error(result.message || "Erreur lors de la fermeture de la session");
      }
    } catch (error) {
      toast.error("Une erreur est survenue");
    } finally {
      setIsClosingSession(false);
    }
  };

  // Create customer inline from POS
  const handleCreateCustomer = async () => {
    if (!session?.accessToken || !organization) return;
    if (!newCustomerData.name.trim()) {
      toast.error("Le nom du client est obligatoire");
      return;
    }
    if (!newCustomerData.phone?.trim()) {
      toast.error("Le téléphone est obligatoire");
      return;
    }

    setIsCreatingCustomer(true);
    try {
      const result = await createCustomer(session.accessToken, organization.id, newCustomerData);
      if (result.success && result.data) {
        toast.success(`Client "${result.data.name}" créé avec succès`);
        // La prochaine recherche le trouve : les réponses gardées ne le connaissent pas.
        void queryClient.invalidateQueries({ queryKey: ["pos-clients"] });
        setSelectedCustomer(result.data);
        setShowCustomerDialog(false);
        setCustomerDialogMode("search");
        setNewCustomerData({ name: "", phone: "", customer_type: "individual" });
      } else {
        toast.error(result.message || "Erreur lors de la création du client");
      }
    } catch (error) {
      toast.error("Une erreur est survenue");
    } finally {
      setIsCreatingCustomer(false);
    }
  };

  // Recherche backend des produits avec debounce
  const handleProductSearch = useCallback((query: string) => {
    const generation = ++generationRecherche.current;
    setSearchQuery(query);

    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    if (!query.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    searchDebounceRef.current = setTimeout(async () => {
      if (!session?.accessToken || !organization) {
        setIsSearching(false);
        return;
      }
      const result = await getProducts(session.accessToken, organization.id, {
        ...filtresCatalogue(currentSession?.warehouse || undefined, 1),
        search: query,
      });
      if (generation !== generationRecherche.current) return;
      if (result.success && result.data) {
        setSearchResults(vendables(result.data.results));
        setSearchAilleurs(result.data.ailleurs ?? null);
        setSearchPage(1);
        setSearchHasMore(Boolean(result.data.next));
        setSearchTotal(result.data.count ?? 0);
      } else {
        setSearchResults([]);
        setSearchAilleurs(null);
        setSearchHasMore(false);
        toast.error(result.message || "Erreur lors de la recherche des produits");
      }
      setIsSearching(false);
    }, 300);
  }, [session?.accessToken, organization?.id, currentSession?.warehouse]);

  // Cleanup debounce on unmount
  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  /**
   * Un code lu (douchette, caméra, ou tapé puis Entrée) : on cherche l'article
   * qui le porte, et l'on ouvre sa saisie de quantité, qui propose 1 : Entrée
   * l'ajoute, une touche le remplace. Rien n'entre au panier sans ce geste.
   */
  const rechercherCode = useCallback(
    async (code: string, secours: string[] = []) => {
      if (!session?.accessToken || !organization) return;
      const r = await searchProductByBarcode(session.accessToken, organization.id, code, {
        warehouse: currentSession?.warehouse || undefined,
      });
      if (r.success && r.data) {
        setCodeIntrouvable(null);
        setArticleAilleurs(null);
        setArticleScanne(r.data);
      } else if (r.ailleurs) {
        // L'article existe, dans un autre entrepôt : ni saisie, ni création.
        setArticleScanne(null);
        setCodeIntrouvable(null);
        setArticleAilleurs({ code, nom: r.ailleurs.name });
      } else if (r.introuvable && secours.length > 0) {
        // Le code lu n'existe pas : on essaie le suivant (le champ entier,
        // quand la rafale a perdu sa tête) avant de proposer une création.
        const [suivant, ...reste] = secours;
        await rechercherCode(suivant, reste);
      } else if (r.introuvable) {
        setArticleScanne(null);
        setArticleAilleurs(null);
        setCodeIntrouvable(code);
      } else {
        toast.error(r.message || "La recherche du code a échoué");
      }
    },
    [session?.accessToken, organization, currentSession?.warehouse]
  );

  useDouchette({
    // Aucune lecture pendant qu'une boîte est ouverte : un code s'écrirait
    // dans un montant, ou validerait un encaissement.
    actif:
      !articleScanne &&
      !cameraOuverte &&
      !showPaymentDialog &&
      !showCustomerDialog &&
      !showCloseSessionDialog &&
      !showLeaveDialog,
    champRecherche: searchInputRef,
    onCode: (code, valeurDuChamp) => {
      // La douchette a tapé le code DANS la recherche : on l'en retire, et la
      // recherche texte qu'il avait déclenchée est abandonnée.
      if (valeurDuChamp !== null) handleProductSearch("");
      const [premier, ...secours] = candidatsDuScan(code, valeurDuChamp);
      void rechercherCode(premier, secours);
    },
  });

  /**
   * Revenir sur l'onglet après avoir créé un article (dans un autre onglet) :
   * on relance ce qu'on cherchait, pour que l'article apparaisse sans rien
   * retaper - y compris le code scanné qu'aucun article ne portait.
   */
  useEffect(() => {
    const auRetour = () => {
      if (document.visibilityState !== "visible") return;
      if (codeIntrouvable) void rechercherCode(codeIntrouvable);
      else if (searchQuery.trim()) handleProductSearch(searchQuery);
    };
    document.addEventListener("visibilitychange", auRetour);
    return () => document.removeEventListener("visibilitychange", auRetour);
  }, [codeIntrouvable, rechercherCode, searchQuery, handleProductSearch]);

  // Produits affichés : résultats de recherche backend ou produits initiaux
  const displayedProducts = searchQuery.trim() ? searchResults : products;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  // Ce que le client doit, cagnotte déduite. Hors modale d'encaissement,
  // `useLoyalty` est faux et cette valeur vaut le total brut.
  const total = calculateNetTotal();
  const change = getAmountInPrimary() - total;

  return (
    <div className="h-[calc(100vh-80px)] flex flex-col lg:flex-row gap-4 -m-4 lg:-m-6 p-4 lg:p-6 bg-gray-100 relative">
      {/* Products Section */}
      <div className="flex-1 flex flex-col min-h-0 pb-20 lg:pb-0">
        {/* Search Bar */}
        {/* La rangée se REPLIE : sans cela, le champ de recherche - l'outil
            principal du comptoir - était écrasé à quelques pixels dès que la
            colonne rétrécit, par les boutons qui l'entourent. */}
        <div className="mb-4 flex flex-wrap gap-2 items-center justify-between lg:gap-4">
          {/* Sortie de caisse : premier élément de la ligne, donc premier au clavier */}
          <Button
            variant="outline"
            className="h-12 shrink-0 bg-white px-3 text-gray-700 transition-transform hover:bg-gray-50 active:scale-[0.96] sm:px-4"
            onClick={leavePos}
            aria-label="Revenir à la liste des caisses"
          >
            <ArrowLeft className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Retour</span>
          </Button>
          <div className="relative min-w-[16rem] flex-1 basis-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
            <Input
              ref={searchInputRef}
              // Court : le champ ne fait que ~16 rem à 1280 px, et la phrase
              // longue s'y coupait en « Rechercher ou scanner un ».
              placeholder="Nom, SKU ou code-barres…"
              aria-label="Rechercher ou scanner un article (nom, SKU, code-barres)"
              value={searchQuery}
              onChange={e => handleProductSearch(e.target.value)}
              onKeyDown={e => {
                // Un code tapé à la main puis Entrée vaut un scan : il ouvre
                // la saisie de quantité de SON article, sans passer par la
                // grille où d'autres articles le contiendraient en partie.
                if (e.key !== "Enter") return;
                const pre = preRemplissageDeCreation(searchQuery);
                if (pre?.champ !== "code_barres") return;
                e.preventDefault();
                handleProductSearch("");
                void rechercherCode(pre.valeur);
              }}
              className="pl-10 pr-12 h-12 text-lg bg-white"
            />
            {/* La caméra DANS le champ : elle cherche la même chose, et un
                bouton de plus sur la rangée prenait sa largeur au champ. */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 h-10 w-10 -translate-y-1/2 text-gray-500"
              onClick={() => setCameraOuverte(true)}
              aria-label="Scanner un code avec la caméra"
              title="Scanner avec la caméra"
            >
              <ScanBarcode className="h-5 w-5" />
            </Button>
          </div>
          {/* Close Session Button - Desktop only */}
          <div className="hidden lg:block">
            <Button
              variant="outline"
              className="w-full sm:max-w-max h-12 bg-white text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
              onClick={() => setShowCloseSessionDialog(true)}
            >
              <LogOut className="h-4 w-4 mr-2" />
              <span>Fermer la caisse</span>
            </Button>
          </div>
        </div>

        {codeIntrouvable && (
          <div
            role="status"
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
          >
            <span>
              Aucun article ne porte le code <strong className="font-mono">{codeIntrouvable}</strong>.
            </span>
            <span className="flex items-center gap-2">
              <CreateProductSuggestion
                terme={codeIntrouvable}
                scanne
                origine="pos"
                entrepot={currentSession?.warehouse || undefined}
                ailleurs={0}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCodeIntrouvable(null)}
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </Button>
            </span>
          </div>
        )}

        {articleAilleurs && (
          <div
            role="status"
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
          >
            <span>
              <strong>{articleAilleurs.nom}</strong>{" "}
              <span className="font-mono text-muted-foreground">({articleAilleurs.code})</span> :{" "}
              {PAS_DISPONIBLE_ICI}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setArticleAilleurs(null)}
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Products Grid */}
        <div className="flex-1 overflow-y-auto">
          {isSearching ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-6 w-6 animate-spin text-orange-500 mr-2" />
              <p className="text-gray-500">Recherche...</p>
            </div>
          ) : searchQuery.trim() && displayedProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
              {(searchAilleurs ?? 0) > 0 ? (
                // L'article existe ailleurs : jamais de création (ce serait un
                // doublon), et jamais de bouton : le comptoir ne gère pas
                // l'assortiment.
                <p className="text-gray-500">{PAS_DISPONIBLE_ICI}</p>
              ) : (
                <>
                  <p className="text-gray-500">Aucun produit trouvé</p>
                  {/* La création s'ouvre dans un nouvel onglet : le panier reste là. */}
                  <CreateProductSuggestion
                    terme={searchQuery}
                    origine="pos"
                    entrepot={currentSession?.warehouse || undefined}
                    ailleurs={searchAilleurs}
                  />
                </>
              )}
            </div>
          ) : !searchQuery.trim() && products.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 px-6 text-center">
              <Package className="h-10 w-10 text-gray-300" />
              <p className="font-medium text-gray-600">Aucun article vendable dans cet entrepôt</p>
              <p className="max-w-md text-sm text-gray-500">
                Rendez des articles disponibles dans cet entrepôt depuis leur fiche.
              </p>
            </div>
          ) : (
            // ┌──────────────────────────────────────────────────────────────┐
            // │ LA GRILLE SUIT SA PROPRE LARGEUR, PAS CELLE DE LA FENÊTRE.   │
            // │                                                              │
            // │ Elle prenait `xl:grid-cols-3` à 1280 px, alors que le menu et │
            // │ le panier ne lui laissent que ~576 px : le nom d'un article   │
            // │ disposait de 19 px (0 à 1024, 73 à 1440), et le caissier ne  │
            // │ lisait plus que « AAC 3… ». Mesuré au navigateur. D'où les    │
            // │ requêtes de CONTENEUR (`@container`), le piège déjà payé ici │
            // │ avec `sm:`, et le prix passé SOUS le nom : chaque carte garde│
            // │ au moins ~150 px de texte, à toute largeur.                  │
            // └──────────────────────────────────────────────────────────────┘
            <div className="@container flex flex-col gap-2">
              <div className="grid grid-cols-1 items-stretch gap-2 @lg:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-4">
              {displayedProducts.map(product => {
                const lockReference = verrous.get(product.id);
                const isLocked = lockReference !== undefined;
                const inCartQty =
                  cart.find(item => item.product.id === product.id)?.quantity ?? 0;
                // ┌──────────────────────────────────────────────────────────┐
                // │ LA CARTE LIT LES RÈGLES DU NOYAU, COMME LE TERMINAL.     │
                // │                                                          │
                // │ État et bandeau (`@vente-facile/core/pos`) : « Aucun     │
                // │ stock » sans ligne dans le dépôt, jamais « Épuisé » ; le │
                // │ partage scellé / détail est LU, et un symbole qui ne     │
                // │ fait que recopier le nom (« BOITE ») cède la place au    │
                // │ nom accordé.                                             │
                // └──────────────────────────────────────────────────────────┘
                const carte = versArticleDeCarte(
                  product,
                  lockReference ?? null,
                  Boolean(currentSession?.warehouse_name)
                );
                const etatCarte = etatDeLaCarte(carte, inCartQty);
                const stockDepleted = etatCarte === "epuise" || etatCarte === "aucun";
                const stockOverlayLabel = libelleDuBandeau(carte, true);
                const locationLabel = lieuDeLArticle(carte, product.warehouse_name);
                const nomAffiche = casseDeTitre(product.name);
                // Compris dans le stock du bandeau, mais il ne se vend pas.
                const perime = quantitePerimee(product);

                // Prix par canal. Un produit vendu en gros seul n'a pas de prix
                // de détail : afficher le sien donnerait « 0 FC ». « par » et
                // non « le » : le GENRE d'un nom de contenant n'est pas
                // dérivable, et ce nom vient du marchand.
                const conditionnement = getPackaging(product);
                const wholesalePrice = parseFloat(product.wholesale_price || "0");
                const isPackageOnlyProduct =
                  product.selling_mode === "wholesale_only" && Boolean(conditionnement);
                const prixDeBase = isPackageOnlyProduct
                  ? wholesalePrice
                  : parseFloat(product.selling_price || "0");
                // ⚠ L'ÉQUIVALENT SUIT LE PRIX FACTURÉ, il ne le remplace pas :
                // la facture reste libellée en devise principale.
                const { facture, equivalent } = prixAvecEquivalent(prixDeBase, aidesMonnaie);
                const mainPriceLabel = isPackageOnlyProduct
                  ? `${facture} par ${conditionnement?.packageWord}`
                  : facture;
                const secondaryPriceLabel =
                  !isPackageOnlyProduct && conditionnement && wholesalePrice > 0
                    ? `${aidesMonnaie.money(wholesalePrice, aidesMonnaie.primaryCode)} par ${conditionnement.packageWord}`
                    : null;

                const cardVisual = (
                  <CardContent className="flex h-full min-h-[88px] gap-2.5 p-2.5">
                    {/* Vignette sur toute la hauteur de la carte, stock superposé.
                        92 px et non 76 : « 152,5 FLACONS » et « Aucun stock »
                        y étaient coupés, et un stock coupé ne se lit plus
                        (largeur du terminal, LARGEUR_VIGNETTE_COTE). */}
                    <div className="relative min-h-[76px] w-[92px] shrink-0 self-stretch overflow-hidden rounded-lg bg-slate-100 ring-1 ring-black/[0.06]">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt=""
                          className={cn(
                            "absolute inset-0 h-full w-full object-cover",
                            isLocked && "grayscale"
                          )}
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center pb-4">
                          <Package className="h-8 w-8 text-slate-300" />
                        </div>
                      )}

                      {/* Bandeau de stock, superposé sur l'image */}
                      <div
                        className={cn(
                          "absolute inset-x-0 bottom-0 flex items-center justify-center gap-0.5 px-1 py-0.5 text-[10px] font-bold leading-tight tabular-nums shadow-sm backdrop-blur-[2px]",
                          etatCarte === "verrouille"
                            ? "bg-red-700/90 text-white"
                            : etatCarte === "non_suivi"
                              ? "bg-slate-800/75 text-white"
                              : stockDepleted
                                ? "bg-red-600/95 text-white"
                                : etatCarte === "bas"
                                  ? "bg-amber-500/95 text-white"
                                  : "bg-emerald-600/95 text-white"
                        )}
                        title={libelleDuBandeau(carte, false)}
                      >
                        <Package className="h-2.5 w-2.5 shrink-0 opacity-90" />
                        {/* Jamais tronqué : un libellé long passe à la ligne. */}
                        <span className="min-w-0 text-center [overflow-wrap:anywhere]">
                          {stockOverlayLabel}
                        </span>
                      </div>

                      {isLocked ? (
                        <div className="absolute inset-0 flex items-center justify-center bg-red-500/30">
                          <Lock className="h-5 w-5 text-red-700 drop-shadow-sm" />
                        </div>
                      ) : null}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-0.5">
                      <div className="min-w-0">
                        <div className="flex items-start gap-1">
                          <h3
                            className={cn(
                              "line-clamp-2 min-w-0 flex-1 text-[12px] font-semibold leading-tight",
                              isLocked ? "text-red-800" : "text-slate-900"
                            )}
                            title={product.name}
                          >
                            {nomAffiche}
                          </h3>
                          {inCartQty > 0 && (
                            <span
                              className="shrink-0 rounded-full bg-orange-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums"
                              aria-label={`${formatQuantity(inCartQty)} au panier`}
                            >
                              {formatQuantity(inCartQty)}
                            </span>
                          )}
                        </div>
                        {/* Le prix et son équivalent, et aucun des deux n'est
                            tronqué : l'équivalent passe à la ligne s'il le faut. */}
                        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 leading-tight tabular-nums">
                          <span
                            className={cn(
                              "text-[12px] font-bold",
                              isLocked ? "text-red-600" : "text-orange-600"
                            )}
                          >
                            {mainPriceLabel}
                          </span>
                          {equivalent && (
                            <span className="text-[10px] text-slate-500">({equivalent})</span>
                          )}
                        </p>
                        {secondaryPriceLabel && (
                          <p className="truncate text-[10px] text-slate-500 tabular-nums">
                            {secondaryPriceLabel}
                          </p>
                        )}
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        {/* La RÉFÉRENCE, pas « indisponible » : le caissier doit
                            pouvoir dire au client ce qu'on attend. */}
                        {isLocked && (
                          <p className="truncate text-[10px] font-medium text-red-700">
                            <Lock className="mr-0.5 inline h-2.5 w-2.5 -translate-y-px" />
                            Inventaire {lockReference}
                          </p>
                        )}
                        {perime > 0 && (
                          <p className="truncate text-[10px] font-medium text-red-700 tabular-nums">
                            <CalendarX className="mr-0.5 inline h-2.5 w-2.5 -translate-y-px" />
                            {formatQuantity(perime)} {perime < 2 ? "périmé" : "périmés"}
                          </p>
                        )}
                        <p
                          className="truncate text-[10px] text-slate-600"
                          title={product.category_name || undefined}
                        >
                          <Tag className="mr-0.5 inline h-3 w-3 -translate-y-px text-orange-500" />
                          {product.category_name?.trim() || "Sans catégorie"}
                        </p>
                        <p
                          className="truncate text-[10px] text-slate-500"
                          title={product.brand_name || undefined}
                        >
                          {product.brand_name?.trim() || "Sans marque"}
                        </p>
                        <p
                          className="truncate text-[10px] text-slate-400"
                          title={locationLabel}
                        >
                          <MapPin className="mr-0.5 inline h-2.5 w-2.5 -translate-y-px" />
                          {locationLabel}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                );

                const isQtyOpen = qtyPickerProductId === product.id;
                const justAdded = justAddedProductId === product.id;

                return (
                  <Card
                    key={product.id}
                    className={cn(
                      "relative flex h-full flex-col overflow-hidden py-0 transition-[box-shadow,transform] duration-150",
                      isQtyOpen && "z-10",
                      justAdded && "ring-2 ring-emerald-500",
                      // Un article bloqué ou épuisé reste lisible et cliquable :
                      // il s'ajoute, c'est l'encaissement qui le refusera.
                      isLocked
                        ? "border-red-300 bg-red-50"
                        : stockDepleted
                          ? "opacity-75"
                          : ""
                    )}
                  >
                    <QuantityPicker
                        product={product}
                        open={isQtyOpen}
                        onOpenChange={(next) =>
                          setQtyPickerProductId(next ? product.id : null)
                        }
                        maxBase={addableBase(product)}
                        looseAvailable={addableLoose(product)}
                        sealedAvailable={addableSealed(product)}
                        lockReference={lockReference ?? null}
                        onUnpack={unpackHandlerFor(product)}
                        currencyCodes={currencyCodes}
                        invoiceCurrency={invoiceCurrency}
                        onConfirm={(selection) => addToCart(product, selection)}
                      >
                        <button
                          type="button"
                          data-qty-anchor
                          onClick={() =>
                            setQtyPickerProductId(isQtyOpen ? null : product.id)
                          }
                          aria-haspopup="dialog"
                          aria-expanded={isQtyOpen}
                          className={cn(
                            "block w-full cursor-pointer rounded-lg text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 hover:bg-gray-50/80",
                            isQtyOpen && "bg-orange-50/60"
                          )}
                        >
                          {cardVisual}
                        </button>
                      </QuantityPicker>
                  </Card>
                );
              })}
              </div>
              {!searchQuery.trim() && productsHasMore ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mx-auto mt-1 h-10"
                  disabled={isLoadingMoreProducts}
                  onClick={loadMoreProducts}
                >
                  {isLoadingMoreProducts ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  Afficher {CATALOGUE_PAR_PAGE} articles de plus
                </Button>
              ) : null}
              {searchQuery.trim() && searchHasMore ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mx-auto mt-1 h-10 tabular-nums"
                  disabled={isLoadingMoreProducts}
                  onClick={loadMoreSearch}
                >
                  {isLoadingMoreProducts ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  Voir plus ({searchResults.length} sur {searchTotal})
                </Button>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Bottom Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white border-t shadow-[0_-4px_12px_rgba(0,0,0,0.1)] px-4 py-3">
        {cart.length > 0 ? (
          <div
            className="cursor-pointer"
            onClick={() => setShowMobileCart(true)}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <ShoppingCart className="h-6 w-6 text-orange-500" />
                  <span className="absolute -top-2 -right-2 bg-orange-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">
                    {formatQuantity(cart.reduce((sum, item) => sum + item.quantity, 0))}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">{cart.length} article{cart.length > 1 ? "s" : ""}</p>
                  {selectedCustomer && (
                    <p className="text-xs text-gray-500">{selectedCustomer.name}</p>
                  )}
                </div>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-orange-600">{formatPrice(total)}</p>
                <p className="text-xs text-gray-500">Voir le panier</p>
              </div>
            </div>
          </div>
        ) : (
          <Button
            variant="outline"
            className="w-full h-12 bg-white text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
            onClick={() => {
              setShowCloseSessionDialog(true);
            }}
          >
            <LogOut className="h-4 w-4 mr-2" />
            <span>Fermer la caisse</span>
          </Button>
        )}
      </div>

      {/* Mobile Cart Overlay */}
      {showMobileCart && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowMobileCart(false)} />
          <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl max-h-[85vh] flex min-h-0 flex-col animate-in slide-in-from-bottom duration-300">
            {/* Mobile Cart Handle */}
            <div className="flex items-center justify-center pt-3 pb-1">
              <div className="w-10 h-1 bg-gray-300 rounded-full" />
            </div>
            {/* Mobile Cart Header */}
            <div className="px-4 pb-3 border-b">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-bold text-gray-900">Panier</h2>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{pluriel(cart.length, "article", "articles")}</Badge>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setShowMobileCart(false)}>
                    <X className="h-5 w-5" />
                  </Button>
                </div>
              </div>
              {/* Customer Selection */}
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  className="flex-1 justify-start"
                  onClick={() => setShowCustomerDialog(true)}
                >
                  <User className="h-4 w-4 mr-2" />
                  <span className="truncate">
                    {selectedCustomer ? `${selectedCustomer.name} (${selectedCustomer.code})` : "Sélectionner un client"}
                  </span>
                </Button>
                {selectedCustomer && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 shrink-0 text-gray-400 hover:text-red-500"
                    onClick={() => setSelectedCustomer(null)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
            {/* Mobile Cart Items */}
            <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3">
              {cart.map((item, index) => {
                const rupture = ruptureDeLaLigne.get(index);
                const overStock = rupture !== undefined;
                return (
                  <div key={item.product.id} className={`rounded-lg p-3 ${overStock ? 'bg-red-50 border border-red-200' : 'bg-gray-50'}`}>
                    <div className="flex items-start justify-between mb-2 gap-2">
                      <ProductThumb
                        src={item.product.image}
                        alt={item.product.name}
                        size="sm"
                      />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-medium text-sm text-gray-900 truncate">{item.product.name}</h4>
                        <p className="flex items-center gap-1.5 text-xs text-gray-500">
                          <span className="truncate">{describeCartLine(item)}</span>
                          {item.discount_percentage > 0 ? (
                            <span className="shrink-0 rounded bg-orange-100 px-1 py-px text-[10px] font-bold tabular-nums text-orange-700">
                              -{item.discount_percentage} %
                            </span>
                          ) : null}
                        </p>
                        {rupture && (
                          <p className="mt-1 flex items-start gap-1 text-xs font-medium text-red-600">
                            <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
                            {rupture.raison}
                          </p>
                        )}
                      </div>
                      <Button variant="ghost" size="icon" className="h-6 w-6 text-red-500" onClick={() => removeFromCart(index)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="flex items-center justify-between">
                      <CartLineQuantityEditor
                        item={item}
                        surface="m"
                        openKey={editingLineProductId}
                        onOpenKeyChange={setEditingLineProductId}
                        maxBase={
                          item.product.track_inventory ? getAvailableStock(item.product) : null
                        }
                        lockReference={verrous.get(item.product.id) ?? null}
                        looseAvailable={addableLoose(item.product, true)}
                        sealedAvailable={addableSealed(item.product, true)}
                        onUnpack={unpackHandlerFor(item.product)}
                        maxDiscountPercent={maxSaleDiscountPercent}
                        currencyCodes={currencyCodes}
                        invoiceCurrency={invoiceCurrency}
                        onConfirm={(selection) => setCartLineSelection(index, selection)}
                        onRemove={() => removeFromCart(index)}
                        onStep={(delta) => updateQuantity(index, delta)}
                      />
                      <p className="font-bold text-gray-900">
                        {formatPrice(lineGross(item) * (1 - item.discount_percentage / 100))}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Mobile Cart Footer - compact pour laisser max. de place aux lignes */}
            <div className="shrink-0 border-t px-3 py-2.5 space-y-2">
              <div className="flex items-center gap-2">
                <Banknote className="h-4 w-4 shrink-0 text-gray-400" />
                <Input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Remise (montant)"
                  value={globalDiscountAmount || ""}
                  onChange={e => {
                    const raw = parseFloat(e.target.value) || 0;
                    setGlobalDiscountAmount(r2(Math.min(Math.max(0, raw), getMaxGlobalDiscountAmount())));
                  }}
                  className="h-8 tabular-nums"
                />
              </div>
              {/* Le même bloc que le panier des grands écrans : sur une vente
                  mixte, le caissier relit ce qu'il a annoncé au client. */}
              {ventilationDuPanier.length > 1 && (
                <div className="rounded-md bg-slate-50 px-2 py-1.5">
                  <p className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    Annoncé au client
                  </p>
                  {ventilationDuPanier.map(v => (
                    <div key={v.currency} className="flex justify-between text-xs text-slate-700">
                      <span>{v.currency}</span>
                      <span className="tabular-nums">{currencies.money(v.total, v.currency)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex justify-between text-base font-bold">
                <span>Total</span>
                <span className="text-orange-600">{formatPrice(total)}</span>
              </div>
              {blocEncaissementFerme}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  type="button"
                  title={
                    cart.length === 0
                      ? "Ajoutez d'abord un produit au panier."
                      : total < 0
                        ? "Le total est négatif - réduisez les remises."
                        : "Générer une facture proforma (sans vente ni stock)"
                  }
                  className="h-10 min-w-0 px-2 text-sm font-medium"
                  disabled={cart.length === 0 || total < 0 || isGeneratingProforma || isProcessing}
                  onClick={handleGenerateProforma}
                >
                  {isGeneratingProforma ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0" />
                  )}
                  <span className="ml-1.5 truncate">Proforma</span>
                </Button>
                <Button
                  type="button"
                  title={
                    cart.length === 0
                      ? "Ajoutez d'abord un produit au panier."
                      : total < 0
                        ? "Le total est négatif - réduisez les remises."
                        : motifEncaissementFerme ?? `Encaisser ${formatPrice(total)}`
                  }
                  className="h-10 min-w-0 bg-orange-500 px-2 text-sm font-medium hover:bg-orange-600"
                  disabled={cart.length === 0 || total < 0 || isProcessing || isGeneratingProforma || encaissementFerme}
                  onClick={() => {
                    setShowMobileCart(false);
                    openPaymentDialog();
                  }}
                >
                  <CreditCard className="h-4 w-4 shrink-0" />
                  <span className="ml-1.5 truncate">Payer</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cart Section - Desktop - min-h-0 pour que la liste scroll et prenne tout l’espace vertical */}
      <div className="hidden min-h-0 w-96 shrink-0 flex-col rounded-lg bg-white shadow-lg lg:flex">
        {/* Cart Header */}
        <div className="shrink-0 border-b px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">Panier</h2>
            <Badge variant="secondary">{pluriel(cart.length, "article", "articles")}</Badge>
          </div>

          {/* Customer Selection */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              className="flex-1 justify-start"
              onClick={() => setShowCustomerDialog(true)}
            >
              <User className="h-4 w-4 mr-2" />
              <span className="truncate">
                {selectedCustomer ? `${selectedCustomer.name} (${selectedCustomer.code})` : "Sélectionner un client"}
              </span>
            </Button>
            {selectedCustomer && (
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 text-gray-400 hover:text-red-500"
                onClick={() => setSelectedCustomer(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Cart Items */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <ShoppingCart className="h-12 w-12 mb-2" />
              <p>Panier vide</p>
            </div>
          ) : (
            cart.map((item, index) => {
              const rupture = ruptureDeLaLigne.get(index);
              const overStock = rupture !== undefined;
              return (
                <div key={item.product.id} className={`rounded-lg p-3 ${overStock ? 'bg-red-50 border border-red-200' : 'bg-gray-50'}`}>
                  <div className="flex items-start justify-between mb-2 gap-2">
                    <ProductThumb
                      src={item.product.image}
                      alt={item.product.name}
                      size="sm"
                    />
                    <div className="flex-1 min-w-0">
                      <h4 className="font-medium text-sm text-gray-900 truncate">
                        {item.product.name}
                      </h4>
                      <p className="flex items-center gap-1.5 text-xs text-gray-500">
                        <span className="truncate">{describeCartLine(item)}</span>
                        {item.discount_percentage > 0 ? (
                          <span className="shrink-0 rounded bg-orange-100 px-1 py-px text-[10px] font-bold tabular-nums text-orange-700">
                            -{item.discount_percentage} %
                          </span>
                        ) : null}
                      </p>
                      {rupture && (
                        <p className="mt-1 flex items-start gap-1 text-xs font-medium text-red-600">
                          <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
                          {rupture.raison}
                        </p>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-red-500"
                      onClick={() => removeFromCart(index)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="flex items-center justify-between">
                    <CartLineQuantityEditor
                      item={item}
                      surface="d"
                      openKey={editingLineProductId}
                      onOpenKeyChange={setEditingLineProductId}
                      maxBase={
                        item.product.track_inventory ? getAvailableStock(item.product) : null
                      }
                      lockReference={verrous.get(item.product.id) ?? null}
                      looseAvailable={addableLoose(item.product, true)}
                      sealedAvailable={addableSealed(item.product, true)}
                      onUnpack={unpackHandlerFor(item.product)}
                      maxDiscountPercent={maxSaleDiscountPercent}
                      currencyCodes={currencyCodes}
                      invoiceCurrency={invoiceCurrency}
                      onConfirm={(selection) => setCartLineSelection(index, selection)}
                      onRemove={() => removeFromCart(index)}
                      onStep={(delta) => updateQuantity(index, delta)}
                    />
                    <p className="font-bold text-gray-900">
                      {formatPrice(lineGross(item) * (1 - item.discount_percentage / 100))}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Cart Footer - compact : une rangée d’actions + totaux resserrés */}
        <div className="shrink-0 space-y-2 border-t px-3 py-2.5">
          {/* Global Discount */}
          <div className="flex items-center gap-2">
            <Banknote className="h-4 w-4 shrink-0 text-gray-400" />
            <Input
              type="number"
              step="any"
              min="0"
              placeholder="Remise (montant)"
              value={globalDiscountAmount || ""}
              onChange={e => {
                const raw = parseFloat(e.target.value) || 0;
                setGlobalDiscountAmount(r2(Math.min(Math.max(0, raw), getMaxGlobalDiscountAmount())));
              }}
              className="h-8 tabular-nums"
            />
          </div>

          {/* ┌──────────────────────────────────────────────────────────┐
              │ CE QUI A ÉTÉ ANNONCÉ, DEVISE PAR DEVISE.                 │
              │                                                          │
              │ Ces chiffres sont ceux que le caissier a dits au client, │
              │ et ceux qui sortiront sur le ticket. Leur SOMME n'existe │
              │ dans aucune monnaie : c'est « Total » plus bas qui donne │
              │ la facture, en convertissant chaque ligne au taux de sa  │
              │ devise.                                                   │
              │                                                          │
              │ Le bloc ne paraît QUE sur une vente réellement mixte.    │
              └──────────────────────────────────────────────────────────┘ */}
          {ventilationDuPanier.length > 1 && (
            <div className="mb-1 rounded-md bg-slate-50 px-2 py-1.5">
              <p className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                Annoncé au client
              </p>
              {ventilationDuPanier.map(v => (
                <div key={v.currency} className="flex justify-between text-xs text-slate-700">
                  <span>{v.currency}</span>
                  <span className="tabular-nums">
                    {currencies.money(v.total, v.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Totals */}
          <div className="space-y-0.5 text-xs leading-tight">
            <div className="flex justify-between text-gray-600">
              <span>Sous-total</span>
              <span className="tabular-nums">{formatPrice(calculateSubtotal())}</span>
            </div>
            {calculateItemDiscount() > 0 && (
              <div className="flex justify-between text-orange-600">
                <span>Rem. articles</span>
                <span className="tabular-nums">-{formatPrice(calculateItemDiscount())}</span>
              </div>
            )}
            {calculateGlobalDiscountAmount() > 0 && (
              <div className="flex justify-between text-orange-600">
                <span>Remise</span>
                <span className="tabular-nums">-{formatPrice(calculateGlobalDiscountAmount())}</span>
              </div>
            )}
            {calculateTax() > 0 && (
              <div className="flex justify-between text-green-700">
                <span>TVA</span>
                <span className="tabular-nums">+{formatPrice(calculateTax())}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-gray-200 pt-1 text-sm font-bold text-gray-900">
              <span>Total</span>
              <span className="text-orange-600 tabular-nums">{formatPrice(total)}</span>
            </div>
          </div>

          {blocEncaissementFerme}
          {/* Paiement / proforma - une ligne, hauteur réduite */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              type="button"
              title={
                cart.length === 0
                  ? "Ajoutez d'abord un produit au panier."
                  : total < 0
                    ? "Le total est négatif - réduisez les remises."
                    : "Générer une facture proforma (sans vente ni stock)"
              }
              className="h-10 min-w-0 px-2 text-sm font-medium"
              disabled={cart.length === 0 || total < 0 || isGeneratingProforma || isProcessing}
              onClick={handleGenerateProforma}
            >
              {isGeneratingProforma ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <FileText className="h-4 w-4 shrink-0" />
              )}
              <span className="ml-1.5 truncate">Proforma</span>
            </Button>
            <Button
              type="button"
              title={
                cart.length === 0
                  ? "Ajoutez d'abord un produit au panier."
                  : total < 0
                    ? "Le total est négatif - réduisez les remises."
                    : motifEncaissementFerme ?? `Encaisser ${formatPrice(total)}`
              }
              className="h-10 min-w-0 bg-orange-500 px-2 text-sm font-medium hover:bg-orange-600"
              disabled={cart.length === 0 || total < 0 || isProcessing || isGeneratingProforma || encaissementFerme}
              onClick={openPaymentDialog}
            >
              <CreditCard className="h-4 w-4 shrink-0" />
              <span className="ml-1.5 truncate">Payer</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Payment Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={(open) => {
        if (isProcessing) {
          // L'utilisateur tente de fermer le dialog pendant un submit en
          // cours (Esc, clic backdrop, ou fermeture forcée). On bloque la
          // fermeture et on l'informe explicitement : sinon il pense que
          // la vente n'a pas été créée et risque de doubler.
          if (!open) {
            toast.info(
              "Traitement en cours, merci de patienter avant de fermer."
            );
          }
          return;
        }
        setShowPaymentDialog(open);
        if (!open && venteTerminee) {
          terminerLaVente();
          return;
        }
        if (!open) {
          setIsCreditSale(false);
          // Fermer sans encaisser abandonne la déduction : sinon elle survivait
          // à l'annulation et grevait le panier hors de toute modale (proforma,
          // total du panier) sans plus rien pour l'annoncer.
          setShowLoyaltyPicker(false);
          setUseLoyalty(false);
          setLoyaltyToUse(0);
        }
      }}>
        <DialogContent defilement="propre" className="sm:max-w-lg max-h-[90vh] flex flex-col">
          {venteTerminee ? (
            <VenteEnregistree
              vente={venteTerminee}
              imprimant={reimpression}
              onImprimer={reimprimerLaVente}
              onNouvelleVente={terminerLaVente}
            />
          ) : (
          <>
          <DialogHeader className="flex-shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-orange-500" />
              Encaissement
            </DialogTitle>
            <DialogDescription className="text-start">
              Sélectionnez le mode de paiement et confirmez le montant
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 overflow-y-auto flex-1 pr-2">
            {isProcessing ? (
              <EnregistrementEnCours
                monnaie={
                  !isCreditSale && changeInChangeCurrency() > MONEY_EPS
                    ? money(changeInChangeCurrency(), changeCurrency || saleCurrency())
                    : null
                }
              />
            ) : (
            <>

            {/* Cagnotte de fidélité : visible dès qu'un client est rattaché et
                qu'un programme tourne, même à zéro - le vendeur doit pouvoir
                dire au client où il en est. */}
            {selectedCustomer && loyaltyProgram?.is_active && (
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Cagnotte de fidélité ({principalEnActive(loyaltyBalance)})
                </Label>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  {/* La case à cocher EST l'ancre du popover : cocher demande
                      combien, décocher annule sans rien demander. La case ne
                      passe à l'état coché qu'une fois la saisie validée. */}
                  <LoyaltyCreditPicker
                    open={showLoyaltyPicker}
                    onOpenChange={setShowLoyaltyPicker}
                    // Saisie dans la devise ACTIVE, ramenée en principale (où
                    // la cagnotte est tenue) et rebornée au plafond à la
                    // validation : on n'utilise jamais un centime de plus que
                    // ce que le client possède.
                    balance={versActive(loyaltyBalance, primaryCode(), enActive())}
                    maxAmount={versActiveSansDepasser(
                      Math.max(0, maxUsableLoyalty()),
                      primaryCode(),
                      enActive()
                    )}
                    formatAmount={(m) => money(m, deviseActive())}
                    decimals={decimalsOf(deviseActive())}
                    initial={loyaltyToUse > 0 ? versActive(loyaltyToUse, primaryCode(), enActive()) : 0}
                    onConfirm={(saisie) => {
                      const credit = cagnotteVersPrincipale({
                        saisie,
                        deviseActive: deviseActive(),
                        principale: primaryCode(),
                        plafond: Math.max(0, maxUsableLoyalty()),
                        convertirBrut: convertAmount,
                        arrondir: roundMoney,
                      });
                      setUseLoyalty(credit > 0);
                      setLoyaltyToUse(credit);
                      syncTenderToTotal(credit, credit > 0);
                    }}
                  >
                    <button
                      type="button"
                      disabled={!canUseLoyalty}
                      // Bouton bascule et non `input[type=checkbox]` : il porte
                      // aussi l'ouverture du popover. `aria-pressed` annonce
                      // l'état que la coche ne dit qu'à l'oeil.
                      aria-pressed={useLoyalty}
                      onClick={(e) => {
                        if (useLoyalty) {
                          // Décocher est une annulation : immédiate, sans
                          // popover. `preventDefault` neutralise le handler du
                          // trigger, que Radix compose après celui de l'enfant.
                          e.preventDefault();
                          setShowLoyaltyPicker(false);
                          setUseLoyalty(false);
                          setLoyaltyToUse(0);
                          syncTenderToTotal(0, false);
                        }
                      }}
                      className={`flex w-full items-center gap-2.5 text-left ${canUseLoyalty ? "cursor-pointer" : "cursor-not-allowed opacity-60"
                        }`}
                    >
                      <span
                        aria-hidden
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${useLoyalty
                          ? "border-amber-600 bg-amber-600 text-white"
                          : "border-amber-300 bg-white"
                          }`}
                      >
                        {useLoyalty && <Check className="h-3 w-3" />}
                      </span>
                      <span className="text-sm font-medium text-amber-800">
                        Régler une part avec la cagnotte
                      </span>
                    </button>
                  </LoyaltyCreditPicker>

                  {!canUseLoyalty && (
                    <p className="mt-2 border-t border-amber-200 pt-2 text-xs text-amber-600">
                      Cagnotte vide : elle se remplit de {loyaltyProgram.earn_percent} %
                      de chaque facture réglée.
                    </p>
                  )}

                  {canUseLoyalty && useLoyalty && calculateLoyaltyDiscount() > 0 && (
                    <div className="mt-2 flex items-center justify-between border-t border-amber-200 pt-2">
                      <span className="text-xs text-amber-700">
                        Cagnotte appliquée ·{" "}
                        <span className="font-semibold">
                          -{principalEnActive(calculateLoyaltyDiscount())}
                        </span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowLoyaltyPicker(true)}
                        className="h-7 px-2 text-xs text-amber-700 hover:bg-amber-100 hover:text-amber-800"
                      >
                        Modifier
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* La facture reste TOUJOURS dans la devise principale ; seul le
                montant reçu peut être encaissé dans une autre devise. */}

            {/* Credit sale warning and info */}
            {isCreditSale && (
              <div className="space-y-2">
                <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <p className="text-sm text-amber-800 font-medium flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Vente à crédit - un client est obligatoire
                  </p>
                  {!selectedCustomer && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-2 border-amber-300 text-amber-700 hover:bg-amber-100"
                      onClick={() => setShowCustomerDialog(true)}
                    >
                      <User className="h-3.5 w-3.5 mr-1.5" />
                      Sélectionner un client
                    </Button>
                  )}
                  {selectedCustomer && (
                    <div className="mt-2 flex items-center justify-between p-2 bg-white rounded border border-amber-200">
                      <div className="flex items-center gap-2">
                        <User className="h-3.5 w-3.5 text-amber-600" />
                        <p className="text-xs text-amber-800 font-medium">{selectedCustomer.name}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowCustomerDialog(true)}
                          className="h-7 px-2 text-xs text-amber-600 hover:text-amber-700 hover:bg-amber-100"
                        >
                          Changer
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedCustomer(null);
                            setCustomerLoyalty(null);
                            setUseLoyalty(false);
                            setLoyaltyToUse(0);
                            setIsCreditSale(false);
                            // Retirer le client annule sa remise fidélité : le
                            // montant à encaisser remonte au total brut.
                            syncTenderToTotal(0, false, false);
                          }}
                          className="h-7 px-2 text-red-600 hover:text-red-700 hover:bg-red-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Pré-avertissement AVANT submit, avec la même règle que la
                    validation et que le bouton Confirmer. */}
                {(() => {
                  const credit = evaluateCredit();
                  if (!credit?.blocked) return null;

                  if (credit.notAllowed) {
                    return (
                      <div className="p-3 bg-red-50 rounded-lg border border-red-200">
                        <p className="text-sm font-semibold text-red-700 flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          Crédit non autorisé pour ce client
                        </p>
                        <p className="mt-1.5 text-xs text-red-700">
                          Cette vente doit être réglée intégralement. L&apos;autorisation
                          se modifie sur la fiche du client.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div className="p-3 bg-red-50 rounded-lg border border-red-200">
                      <p className="text-sm font-semibold text-red-700 flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Limite de crédit dépassée
                      </p>
                      <ul className="mt-1.5 text-xs text-red-700 space-y-0.5">
                        <li>Dette actuelle : {principalEnActive(credit.currentBalance)}</li>
                        <li>+ crédit de cette vente : {principalEnActive(credit.creditInPrimary)}</li>
                        <li>= total projeté : <strong>{principalEnActive(credit.projectedBalance)}</strong></li>
                        <li>Limite autorisée : {principalEnActive(credit.creditLimit)}</li>
                      </ul>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 2. La devise d'encaissement, AVANT le récapitulatif : c'est elle
                qui dit dans quelle monnaie tout ce qui suit se lit. Devises
                ACTIVES seulement : en proposer une retirée de la caisse
                promettrait un règlement qu'on refusera. */}
            {devisesActives.length > 1 && tenders[0] && (
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Devise d&apos;encaissement
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {devisesActives.map(code => (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={deviseActive() === code}
                      onClick={() => {
                        const t = tenders[0];
                        if (!t || t.currency === code) return;
                        // Une bascule ne rend JAMAIS insuffisant un règlement
                        // qui soldait : 26 681 FC deviennent 11,61 $, pas 11,60.
                        const montant = montantApresBasculeDevise({
                          mode: isCreditSale ? "credit" : "comptant",
                          saisie: t.amount,
                          deviseAvant: t.currency,
                          totalFacture: totalInSale(),
                          deviseFacture: saleCurrency(),
                          deviseReglement: code,
                          convertirBrut: convertAmount,
                          convertirArrondi: convMoney,
                          decimalesDe: decimalsOf,
                        });
                        patchPayment({ currency: code, amount: montant });
                        // La monnaie se rend d'abord dans la devise reçue.
                        setChangeCurrency(code);
                      }}
                      className={`min-w-14 rounded-lg border px-3 py-1.5 text-sm font-semibold ${deviseActive() === code
                        ? "border-orange-500 bg-orange-50 text-orange-700"
                        : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                        }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Récapitulatif, dans la devise ACTIVE */}
            {(() => {
              const recap = recapitulatifAffiche({
                ...enActive(),
                facture: saleCurrencyTotals({
                  ...basket,
                  currencies,
                  invoiceCurrency: saleCurrency(),
                  loyaltyDiscount: calculateLoyaltyDiscount(),
                }),
                totalFacture: totalInSale(),
                devisesActives,
              });
              const m = (v: number) => money(v, recap.devise);
              return (
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Récapitulatif</Label>
              <div className="p-3 bg-gray-50 rounded-xl space-y-1.5 text-sm tabular-nums">
                <div className="flex justify-between">
                  <span className="text-gray-600">
                    {/* Des ARTICLES, comme le panier : additionner les quantités
                        de lignes d'unités différentes (2 boîtes + 0,5 kg) écrivait
                        « 2,5 articles », et 0,5 kg seul « 0,5 article ». */}
                    Sous-total ({pluriel(cart.length, "article", "articles")})
                  </span>
                  <span className="font-medium">{m(recap.sousTotal)}</span>
                </div>
                {recap.remisesArticles > 0 && (
                  <div className="flex justify-between text-orange-600">
                    <span>Remises articles</span>
                    <span>-{m(recap.remisesArticles)}</span>
                  </div>
                )}
                {recap.remise > 0 && (
                  <div className="flex justify-between text-orange-600">
                    <span>Remise</span>
                    <span>-{m(recap.remise)}</span>
                  </div>
                )}
                {/* Isolée des remises commerciales, comme sur le reçu
                    (`splitDiscount`) : sinon le total baisse sans que le
                    caissier puisse dire d'où vient l'écart. */}
                {recap.cagnotte > 0 && (
                  <div className="flex justify-between text-amber-600">
                    <span>Remise fidélité</span>
                    <span>-{m(recap.cagnotte)}</span>
                  </div>
                )}
                {recap.taxe > 0 && (
                  <div className="flex justify-between text-blue-600">
                    <span>Taxes (TVA)</span>
                    <span>+{m(recap.taxe)}</span>
                  </div>
                )}
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-base font-bold pt-2 border-t border-gray-300">
                  <span>Total à payer</span>
                  <span className="text-orange-600">
                    {m(recap.total)}
                    {recap.equivalent && (
                      <span className="ml-1.5 text-xs font-medium text-gray-500">
                        ({money(recap.equivalent.montant, recap.equivalent.devise)})
                      </span>
                    )}
                  </span>
                </div>
                {/* Les lignes sont des conversions arrondies, qui peuvent
                    différer d'une unité du total : la légende dit pourquoi, et
                    ce que portera le ticket. */}
                {recap.convertie && (
                  <p className="text-xs text-gray-500">
                    Facture établie en {saleCurrency()} · {libelleDuTaux(recap.devise, saleCurrency())}
                  </p>
                )}
              </div>
            </div>
              );
            })()}

            {/* 4. Moyen de paiement (sélecteur) + montant */}
            {(() => {
              const t = tenders[0];
              if (!t) return null;
              const amt = parseFloat(t.amount) || 0;
              const method = getMethodById(t.method);
              // Devise réellement encaissée (celle du montant reçu).
              const payCur = t.currency;
              // Montants exprimés dans la devise reçue (« montant converti »).
              // ⚠ Chaque règlement converti DIRECTEMENT vers la devise reçue.
              // Passer par la devise de vente arrondie au centime renvoyait
              // « 1 699 999 FC » à qui venait de taper 1 700 000 : un centime
              // de dollar vaut 23 FC, et l'aller-retour en perdait un.
              const paidInPay = tendersIn(tenders, currencies, payCur);
              const resteFacture = Math.max(0, totalInSale() - paidInSale());
              // « Il manque » : ce qu'il faut ENCORE remettre, au plafond (11,60 $
              // ne soldent pas 26 681 FC). Le reste à crédit, lui, est une dette :
              // il se lit au plus proche.
              const missingInPay = manqueAffiche(resteFacture, enActive());
              const creditInPay = versActive(resteFacture, saleCurrency(), enActive());
              return (
            <div className="space-y-3">
              <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Moyen de paiement
              </Label>

              {/* Liste déroulante : moyens de paiement + Crédit. Les icônes
                  restent, la grille de tuiles prenait un tiers de la modale
                  pour trois choix. Le crédit partage le même sélecteur : c'est
                  bien « comment le client règle », pas un réglage à part. */}
              <Select
                value={isCreditSale ? CREDIT_OPTION : t.method}
                onValueChange={(value) => {
                  if (value === CREDIT_OPTION) {
                    if (!selectedCustomer) {
                      toast.error("Sélectionnez un client avant de passer en vente à crédit");
                      return;
                    }
                    if (selectedCustomer.allow_credit === false) {
                      toast.error(
                        `${selectedCustomer.name} n'est pas autorisé à acheter à crédit.`,
                        { description: "L'autorisation se modifie sur la fiche du client." }
                      );
                      return;
                    }
                    setIsCreditSale(true);
                    // Acompte remis à zéro. La modale pré-remplit le règlement
                    // au total ; en basculant en crédit ce montant restait, si
                    // bien que la « vente à crédit » était en fait soldée
                    // (`amount_due = 0`) et n'inscrivait aucune dette. Le
                    // vendeur saisit lui-même l'acompte s'il y en a un.
                    patchPayment({ amount: "" });
                    return;
                  }
                  setIsCreditSale(false);
                  patchPayment({ method: value });
                  // Retour au comptant : le montant reçu redevient le total dû.
                  // `syncTenderToTotal` lit `isCreditSale`, dont la mise à jour
                  // n'est pas encore visible ici : on lui passe `false`.
                  syncTenderToTotal(loyaltyToUse, useLoyalty, false);
                }}
              >
                <SelectTrigger
                  className={`h-11 w-full ${isCreditSale
                    ? "border-amber-400 bg-amber-50 text-amber-800"
                    : "border-orange-300 bg-orange-50/60 text-orange-800"
                    }`}
                >
                  <SelectValue placeholder="Choisir un moyen de paiement" />
                </SelectTrigger>
                <SelectContent>
                  {paymentMethods.map(m => (
                    <SelectItem key={m.id} value={m.id}>
                      <span className="flex items-center gap-2">
                        {methodIcon(m.method_type)}
                        {m.name}
                      </span>
                    </SelectItem>
                  ))}
                  {(() => {
                    // Deux motifs distincts de grisage, et le caissier doit
                    // pouvoir lire lequel s'applique : pas de client rattaché,
                    // ou client à qui le crédit est refusé sur sa fiche.
                    const creditDenied = selectedCustomer?.allow_credit === false;
                    const disabled = !selectedCustomer || creditDenied;
                    const reason = !selectedCustomer
                      ? "Sélectionnez d'abord un client"
                      : creditDenied
                        ? `${selectedCustomer.name} n'est pas autorisé à acheter à crédit`
                        : undefined;
                    return (
                      <SelectItem value={CREDIT_OPTION} disabled={disabled} title={reason}>
                        <span className="flex items-center gap-2">
                          <HandCoins className="h-5 w-5" />
                          Crédit
                          {!selectedCustomer && " (client requis)"}
                          {creditDenied && " (non autorisé)"}
                        </span>
                      </SelectItem>
                    );
                  })()}
                </SelectContent>
              </Select>

              {/* Montant reçu (ou acompte en mode crédit) + devise du règlement */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    {isCreditSale ? "Acompte (optionnel)" : "Montant reçu"}
                  </Label>
                </div>
                <div className="relative">
                  <CircleDollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                  <Input
                    type="number" step="any" min="0"
                    value={t.amount}
                    onChange={e => patchPayment({ amount: e.target.value })}
                    className="h-11 text-xl text-center font-bold pl-10 pr-16 ring-0"
                    placeholder="0"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-400">
                    {symbolOf(t.currency)}
                  </span>
                </div>
                {t.currency !== saleCurrency() && amt > 0 && (
                  <p className="text-xs text-blue-600">
                    = {money(convMoney(amt, t.currency, saleCurrency()))}
                    {"  "}({libelleDuTaux(t.currency, saleCurrency())})
                  </p>
                )}
                {method?.requires_reference && !isCreditSale && (
                  <Input
                    value={t.reference}
                    onChange={e => patchPayment({ reference: e.target.value })}
                    placeholder="N° transaction, référence..."
                    className="h-9"
                  />
                )}
              </div>

              {/* Total payé + monnaie/crédit - exprimés dans la devise ENCAISSÉE */}
              <div className="p-3 bg-gray-50 rounded-xl space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Total payé</span>
                  <span className="font-semibold">{money(paidInPay, payCur)}</span>
                </div>

                {/* Vente à crédit : montant restant à crédit (devise encaissée) */}
                {isCreditSale && totalInSale() - paidInSale() > MONEY_EPS && (
                  <div className="flex justify-between text-orange-700 font-medium">
                    <span>Montant à crédit</span>
                    <span className="text-lg font-bold">{money(creditInPay, payCur)}</span>
                  </div>
                )}

                {/* Échéance de la vente à crédit. `due_date` existait dans le
                    modèle et dans l'API depuis l'origine sans qu'aucune surface
                    ne le renseigne : il n'y avait aucune notion de retard dans
                    l'application. Facultatif : tous les marchands ne fixent pas
                    de terme. */}
                {isCreditSale && totalInSale() - paidInSale() > MONEY_EPS && (
                  <div className="flex items-center justify-between gap-3 pt-2">
                    <Label htmlFor="credit-due-date" className="text-sm text-gray-600">
                      Échéance (facultative)
                    </Label>
                    <Input
                      id="credit-due-date"
                      type="date"
                      value={creditDueDate}
                      // Le jour LOCAL : celui de l'UTC rend la veille entre
                      // 23 h et minuit à Kinshasa.
                      min={jourISO()}
                      onChange={(e) => setCreditDueDate(e.target.value)}
                      className="h-9 w-44"
                    />
                  </div>
                )}

                {/* Insuffisant (comptant) */}
                {!isCreditSale && paidInSale() + MONEY_EPS < totalInSale() && (
                  <div className="flex justify-between text-red-600 font-medium">
                    <span className="flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> Il manque</span>
                    <span>{money(missingInPay, payCur)}</span>
                  </div>
                )}

                {/* Monnaie à rendre + devise de la monnaie (choix caissier) */}
                {/* La monnaie, pas le surplus arrondi : 1 322 510 FC sur 575 $
                    soldent la facture au centime près ET rendent 10 FC. */}
                {!isCreditSale && changeInChangeCurrency() > 0 && (
                  <div className="pt-2 border-t border-gray-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-green-700 font-medium">Monnaie à rendre</span>
                      {devisesActives.length > 1 && (
                        <div className="flex gap-1">
                          {devisesActives.map(code => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => setChangeCurrency(code)}
                              className={`px-2 py-1 rounded-md border text-xs font-semibold ${(changeCurrency || saleCurrency()) === code
                                ? "border-green-500 bg-green-50 text-green-700"
                                : "border-gray-200 bg-white text-gray-500"
                                }`}
                            >
                              {code}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex justify-end">
                      <span className="text-2xl font-bold text-green-700">
                        {money(changeInChangeCurrency(), changeCurrency || saleCurrency())}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
              );
            })()}
            </>
            )}
          </div>

          {/* Footer with confirm button */}
          <DialogFooter className="flex-col sm:flex-row gap-2 pt-2 flex-shrink-0 border-t mt-2">
            <Button
              variant="outline"
              onClick={() => setShowPaymentDialog(false)}
              disabled={isProcessing}
              className="sm:flex-1"
            >
              Annuler
            </Button>
            <Button
              className="sm:flex-[2] bg-green-600 hover:bg-green-700 gap-2"
              onClick={handlePayment}
              disabled={(() => {
                if (isProcessing) return true;
                if (total < 0) return true;
                // Comptant : comparer le payé au total EN DEVISE DE VENTE avec la
                // même tolérance que l'affichage (sinon bouton bloqué alors que
                // l'UI indique « payé en totalité »).
                if (!isCreditSale && paidInSale() + MONEY_EPS < totalInSale()) return true;
                if (isCreditSale && !selectedCustomer) return true;
                if (isCreditSale && evaluateCredit()?.blocked) return true;
                return false;
              })()}
            >
              {isProcessing ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Printer className="h-5 w-5" />
              )}
              {isProcessing
                ? "Traitement..."
                : isCreditSale
                  ? "Confirmer la vente à crédit"
                  : `Encaisser ${money(exigibleEn(totalInSale(), deviseActive()), deviseActive())}`
              }
            </Button>
          </DialogFooter>
          </>
          )}
        </DialogContent>
      </Dialog>

      {/* L'article scanné : sa saisie de quantité, dans une boîte. Mêmes
          garde-fous que la carte de la grille (verrou, stock, conditionnement). */}
      {articleScanne && (
        <QuantityPicker
          product={articleScanne}
          open
          presentation="dialog"
          onOpenChange={(ouvert) => {
            if (!ouvert) {
              setArticleScanne(null);
              searchInputRef.current?.focus();
            }
          }}
          maxBase={addableBase(articleScanne)}
          looseAvailable={addableLoose(articleScanne)}
          sealedAvailable={addableSealed(articleScanne)}
          lockReference={verrous.get(articleScanne.id) ?? null}
          onUnpack={unpackHandlerFor(articleScanne)}
          currencyCodes={currencyCodes}
          invoiceCurrency={invoiceCurrency}
          onConfirm={(selection) => {
            addToCart(articleScanne, selection);
            setArticleScanne(null);
            // Le scan suivant : la recherche reprend la main.
            searchInputRef.current?.focus();
          }}
        >
          {null}
        </QuantityPicker>
      )}

      {cameraOuverte && (
        <ScanCameraDialog
          onClose={() => setCameraOuverte(false)}
          onCode={(code) => {
            setCameraOuverte(false);
            void rechercherCode(code);
          }}
        />
      )}

      {/* Close Session Dialog */}
      <Dialog open={showCloseSessionDialog} onOpenChange={setShowCloseSessionDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Fermer la session de caisse</DialogTitle>
            <DialogDescription>
              Caisse: {currentSession?.register_name} - Ouverte par {currentSession?.opened_by_name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="p-3 bg-gray-50 rounded-lg space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Ventes effectuées</span>
                <span className="font-medium">{currentSession?.sales_count || 0} ventes</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Total des ventes</span>
                <span className="text-orange-600">{formatPrice(parseFloat(currentSession?.sales_total || "0"))}</span>
              </div>
            </div>

            <p className="text-sm text-gray-600">
              Le solde de fermeture est calculé automatiquement à partir des paiements en espèces enregistrés.
            </p>

            {cart.length > 0 && (
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                <p className="text-sm text-amber-700 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  Vous avez {pluriel(cart.length, "article", "articles")} dans le panier. {accord(cart.length, "Il sera perdu", "Ils seront perdus")} si vous fermez la session.
                </p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCloseSessionDialog(false)}>
              Annuler
            </Button>
            <Button
              variant="destructive"
              onClick={handleCloseSession}
              disabled={isClosingSession}
            >
              {isClosingSession ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4 mr-2" />
              )}
              Fermer la session
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sortie de caisse avec un panier en cours */}
      <Dialog open={showLeaveDialog} onOpenChange={setShowLeaveDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Quitter la caisse ?</DialogTitle>
            <DialogDescription>
              La session de caisse reste ouverte : vous pourrez y revenir depuis la
              liste des caisses.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <AlertTriangle className="mt-px h-4 w-4 shrink-0 text-amber-600" />
            <p className="text-sm leading-snug text-amber-800">
              Le panier en cours ({cart.length} article{cart.length > 1 ? "s" : ""}
              {" "}pour {formatPrice(total)}) sera perdu.
            </p>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowLeaveDialog(false)}>
              Rester à la caisse
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setShowLeaveDialog(false);
                router.push("/dashboard/sales/registers");
              }}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Quitter sans encaisser
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Customer Dialog */}
      <Dialog open={showCustomerDialog} onOpenChange={(open) => {
        setShowCustomerDialog(open);
        if (!open) {
          setCustomerDialogMode("search");
          setCustomerSearch("");
        }
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {customerDialogMode === "search" ? "Sélectionner un client" : "Nouveau client"}
            </DialogTitle>
            <DialogDescription>
              {customerDialogMode === "search"
                ? "Recherchez un client existant ou créez-en un nouveau"
                : "Créez rapidement un client pour cette vente"}
            </DialogDescription>
          </DialogHeader>

          {customerDialogMode === "search" ? (
            <div className="space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Nom, téléphone, code ou e-mail"
                  value={customerSearch}
                  onChange={e => setCustomerSearch(e.target.value)}
                  className="pl-9"
                />
                {clientsEnAttente && clientsAffiches.length > 0 && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" aria-hidden />
                )}
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2" aria-busy={clientsEnAttente}>
                {clientsTrouves.isError ? (
                  <p className="py-4 text-center text-sm text-destructive">La liste des clients n&apos;a pas pu être lue. Réessayez.</p>
                ) : clientsAffiches.length === 0 && clientsEnAttente ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  </div>
                ) : clientsAffiches.length === 0 ? (
                  <div className="text-center py-4">
                    <p className="text-gray-500 mb-3">{customerSearch.trim() ? "Aucun client ne correspond" : "Aucun client pour l'instant"}</p>
                    {customerSearch.trim() && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setNewCustomerData({
                            name: customerSearch,
                            phone: "",
                            customer_type: "individual",
                          });
                          setCustomerDialogMode("create");
                        }}
                      >
                        <UserPlus className="h-4 w-4 mr-2" />
                        Créer &quot;{customerSearch}&quot;
                      </Button>
                    )}
                  </div>
                ) : (
                  clientsAffiches.map(customer => (
                    <Button
                      key={customer.id}
                      variant="ghost"
                      className="w-full justify-start h-auto py-3"
                      onClick={() => {
                        selectCustomer(customer);
                        setShowCustomerDialog(false);
                        setCustomerSearch("");
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-gray-100 rounded-full">
                          <User className="h-4 w-4" />
                        </div>
                        <div className="text-left">
                          <p className="font-medium">{customer.name} <span className="text-xs text-gray-400 font-normal">{customer.code}</span></p>
                          <p className="text-xs text-gray-500">
                            {customer.phone || "Pas de téléphone"}
                          </p>
                        </div>
                      </div>
                    </Button>
                  ))
                )}
              </div>
              {clientsTotal > clientsAffiches.length && (
                <p className="text-xs text-muted-foreground">
                  {compte(clientsAffiches.length, "client affiché", "clients affichés")} sur {clientsTotal} : précisez la recherche pour trouver les autres.
                </p>
              )}

              <DialogFooter className="flex-row justify-between sm:justify-between">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setNewCustomerData({ name: "", phone: "", customer_type: "individual" });
                    setCustomerDialogMode("create");
                  }}
                >
                  <UserPlus className="h-4 w-4 mr-2" />
                  Nouveau client
                </Button>
                <Button variant="outline" onClick={() => setShowCustomerDialog(false)}>
                  Fermer
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Type */}
              <div className="space-y-2">
                <Label>Type de client</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={newCustomerData.customer_type === "individual" ? "default" : "outline"}
                    className={newCustomerData.customer_type === "individual" ? "bg-orange-500 hover:bg-orange-600" : ""}
                    onClick={() => setNewCustomerData({ ...newCustomerData, customer_type: "individual", company_name: "", tax_id: "" })}
                  >
                    <User className="h-4 w-4 mr-2" />
                    Particulier
                  </Button>
                  <Button
                    type="button"
                    variant={newCustomerData.customer_type === "business" ? "default" : "outline"}
                    className={newCustomerData.customer_type === "business" ? "bg-orange-500 hover:bg-orange-600" : ""}
                    onClick={() => setNewCustomerData({ ...newCustomerData, customer_type: "business" })}
                  >
                    <Building2 className="h-4 w-4 mr-2" />
                    Entreprise
                  </Button>
                </div>
              </div>

              {/* Nom */}
              <div className="space-y-2">
                <Label htmlFor="pos-customer-name">
                  {newCustomerData.customer_type === "business" ? "Nom de l'entreprise" : "Nom complet"} *
                </Label>
                <Input
                  id="pos-customer-name"
                  value={newCustomerData.name}
                  onChange={e => setNewCustomerData({ ...newCustomerData, name: e.target.value })}
                  placeholder={newCustomerData.customer_type === "business" ? "Ex: Congo Tech SARL" : "Ex: Jean Mukendi"}
                  autoFocus
                />
              </div>

              {/* Raison sociale (entreprise) */}
              {newCustomerData.customer_type === "business" && (
                <div className="space-y-2">
                  <Label htmlFor="pos-customer-company">Raison sociale</Label>
                  <Input
                    id="pos-customer-company"
                    value={newCustomerData.company_name || ""}
                    onChange={e => setNewCustomerData({ ...newCustomerData, company_name: e.target.value })}
                    placeholder="Raison sociale complète"
                  />
                </div>
              )}

              {/* Téléphone */}
              <div className="space-y-2">
                <Label htmlFor="pos-customer-phone">Téléphone *</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    id="pos-customer-phone"
                    value={newCustomerData.phone}
                    onChange={e => setNewCustomerData({ ...newCustomerData, phone: e.target.value })}
                    placeholder="+243 XXX XXX XXX"
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              {/* Email */}
              <div className="space-y-2">
                <Label htmlFor="pos-customer-email">Email</Label>
                <Input
                  id="pos-customer-email"
                  type="email"
                  value={newCustomerData.email || ""}
                  onChange={e => setNewCustomerData({ ...newCustomerData, email: e.target.value })}
                  placeholder="client@exemple.com"
                />
              </div>

              {/* Adresse */}
              <div className="space-y-2">
                <Label htmlFor="pos-customer-address">Adresse</Label>
                <Input
                  id="pos-customer-address"
                  value={newCustomerData.address || ""}
                  onChange={e => setNewCustomerData({ ...newCustomerData, address: e.target.value })}
                  placeholder="Avenue, numéro, quartier..."
                />
              </div>

              {/* NIF/RCCM (entreprise) */}
              {newCustomerData.customer_type === "business" && (
                <div className="space-y-2">
                  <Label htmlFor="pos-customer-tax">N° Impôt / RCCM</Label>
                  <Input
                    id="pos-customer-tax"
                    value={newCustomerData.tax_id || ""}
                    onChange={e => setNewCustomerData({ ...newCustomerData, tax_id: e.target.value })}
                    placeholder="NIF ou RCCM"
                  />
                </div>
              )}

              <DialogFooter className="flex-row justify-between sm:justify-between">
                <Button
                  variant="outline"
                  onClick={() => setCustomerDialogMode("search")}
                >
                  Retour
                </Button>
                <Button
                  className="bg-orange-500 hover:bg-orange-600"
                  onClick={handleCreateCustomer}
                  disabled={isCreatingCustomer || !newCustomerData.name.trim() || !newCustomerData.phone?.trim()}
                >
                  {isCreatingCustomer ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4 mr-2" />
                  )}
                  Créer et sélectionner
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
