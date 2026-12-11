/**
 * Réexport depuis `@vente-facile/core`.
 *
 * L'arithmétique du point de vente vivait en fermetures dans la page POS ; elle
 * vit désormais dans le paquet partagé, pour que le back-office et
 * l'application mobile ne puissent pas en tenir deux versions. C'est ce qui
 * décide de l'argent : un écart d'un centième entre les deux surfaces ne se
 * verrait qu'au moment où un client conteste sa monnaie.
 *
 * L'extraction est prouvée fidèle par `core/test/pos-parity.test.ts`, qui
 * rejoue le code d'origine contre le code extrait sur 2 000 paniers.
 *
 * Toute évolution de ces fonctions se fait dans le paquet, jamais ici.
 */

export {
  MONEY_EPS,
  r2,
  createCurrencyTable,
  basketTotals,
  maxGlobalDiscount,
  totalInSaleCurrency,
  tendersIn,
  // La monnaie depuis les billets remis, un seul arrondi : la règle du serveur.
  monnaieARendre,
  // Ce que le sélecteur de quantité affiche à l'ouverture.
  quantiteInitiale,
  basculerCanal,
  saisieDeQuantite,
  lineGross,
  packagingFactorOf,
  looseQuantityOf,
  maxLoyaltyAmount,
  maxUsableCredit,
  loyaltyDiscount,
  loyaltyEarned,
  evaluateCredit,
  buildSalePayload,
  // Ventilation par devise d'annonce : les sous-totaux que le client lit, et
  // qui ne s'additionnent JAMAIS - c'est `saleCurrencyTotals` qui donne le
  // total de la facture.
  totauxParDevise,
  addableBase,
  addableChannels,
  addableLoose,
  addableSealed,
  inCart,
  verifierAjout,
  // Ce qui ferme « Encaisser » : le verrou d'inventaire d'abord, puis le
  // stock, dans l'ordre du serveur. Rien ne ferme l'AJOUT.
  lignesEnRupture,
  quantitePerimee,
  stockVendable,
  motifsEncaissement,
  panierServable,
  // La douchette : qu'est-ce qu'un scan, et ce qu'un re-scan fait pendant la
  // saisie d'une quantité.
  ECART_MAX_MS,
  ECART_ENTREE_MAX_MS,
  LONGUEUR_MIN,
  DOUCHETTE_AU_REPOS,
  frapper,
  candidatsDuScan,
  rescanAuRepos,
  frapperDansLaSaisie,
  estLeMemeArticle,
  quantiteApresRescan,
  // La carte d'un article : son bandeau de stock et son prix avec équivalent.
  etatDeLaCarte,
  libelleDuBandeau,
  lieuDeLArticle,
  deviseEquivalente,
  prixAvecEquivalent,
  // La feuille d'encaissement dans la devise ENCAISSÉE.
  montantExigible,
  montantApresBasculeDevise,
  deviseNonActive,
  versActive,
  versActiveSansDepasser,
  recapitulatifAffiche,
  manqueAffiche,
  cagnotteVersPrincipale,
  libelleDuTaux,
  saleCurrencyTotals,
} from "@vente-facile/core/pos";

export type {
  OrganizationCurrencyLike,
  CurrencyFallback,
  CurrencyTable,
  BasketProduct,
  BasketLine,
  BasketTotals,
  BasketInput,
  SaleCurrencyInput,
  TenderLike,
  CanalQuantite,
  EtatQuantite,
  LoyaltyProgramLike,
  CreditCustomerLike,
  CreditVerdict,
  LigneStockee,
  Rupture,
  EtatDouchette,
  EtatRescan,
  ScanDansLaSaisie,
  ArticleDeCarte,
  EtatDeStock,
  PrixAvecEquivalent,
  AffichageEnDevise,
  RecapitulatifAffiche,
  ModeReglement,
} from "@vente-facile/core/pos";
