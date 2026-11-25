"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useOrganization } from "@/components/auth/organization-checker";
import { usePermissions } from "@/components/auth/permissions-provider";
import { pageOuverte } from "@/lib/navigation/regles-de-route";
import { estPageAuRail } from "@/lib/navigation/rail";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingCart,
  ShoppingBag,
  Boxes,
  ClipboardList,
  BarChart3,
  UserCog,
  Wallet,
  ChevronRight,
  X,
  Store,
  Settings,
  Crown,
  CalendarCheck,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

const menuItems = [
  {
    label: "Tableau de bord",
    icon: LayoutDashboard,
    href: "/dashboard",
    badge: null,
  },
  {
    // Ce que J'AI fait aujourd'hui : ouverte aux quatre rôles (`dashboard.view`),
    // le caissier compris. Sur le terminal, c'est une entrée ANNEXE du tiroir
    // (`ENTREE_MA_JOURNEE`) : le test de parité du menu le sait.
    label: "Ma journée",
    icon: CalendarCheck,
    href: "/dashboard/ma-journee",
    badge: null,
  },
  {
    label: "Ventes",
    icon: ShoppingCart,
    href: "/dashboard/sales",
    badge: null,
  },
  {
    label: "Produits",
    icon: Package,
    href: "/dashboard/products",
    badge: null,
  },
  {
    label: "Stock",
    icon: Boxes,
    href: "/dashboard/stock",
    badge: null,
  },
  {
    label: "Inventaire",
    icon: ClipboardList,
    href: "/dashboard/inventory",
    badge: null,
  },
  {
    // Lot 13. Le droit de LECTURE, et non `purchases.create` : un magasinier
    // réceptionne sans pouvoir commander, et une entrée de menu absente
    // enseigne que la fonction n'existe pas.
    label: "Achats",
    icon: ShoppingBag,
    href: "/dashboard/purchases",
    badge: null,
  },
  {
    label: "Livre de caisse",
    icon: Wallet,
    href: "/dashboard/cashbook",
    badge: null,
  },
  {
    label: "Rapports & statistiques",
    icon: BarChart3,
    href: "/dashboard/reports",
    badge: null,
  },
  {
    label: "Clients & fournisseurs",
    icon: Users,
    href: "/dashboard/contacts",
    badge: null,
  },
  {
    label: "Utilisateurs",
    icon: UserCog,
    href: "/dashboard/users",
    badge: null,
  },
  {
    label: "Abonnement",
    icon: Crown,
    href: "/dashboard/subscription",
    badge: null,
  },
  {
    label: "Paramètres",
    icon: Settings,
    href: "/dashboard/settings",
    badge: null,
  }
];

interface SidebarProps {
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
}

/**
 * Durée et courbe des deux largeurs (barre dans le flux, panneau) : les mêmes,
 * sinon l'une devance l'autre et le bord du panneau se décolle de la page.
 */
const MOUVEMENT =
  "lg:duration-[250ms] lg:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

export function Sidebar({ isMobileOpen = false, onMobileClose }: SidebarProps) {
  const pathname = usePathname();
  const { organization } = useOrganization();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();

  /**
   * ┌──────────────────────────────────────────────────────────────────────────┐
   * │ AU POINT DE VENTE, LA BARRE EST UN RAIL ; DÉPLIÉE, ELLE PASSE PAR-DESSUS │
   * │ LA PAGE, JAMAIS DANS LE FLUX.                                            │
   * │                                                                          │
   * │ La grille d'articles prend ses colonnes de la largeur de son conteneur   │
   * │ (`@container`). Une barre qui pousserait la page la ferait passer de 4 à │
   * │ 3 colonnes au milieu de l'animation : un saut, sous les yeux du          │
   * │ caissier. Dépliée, la barre recouvre donc la page sans la toucher - le   │
   * │ choix du terminal au comptoir.                                           │
   * │                                                                          │
   * │ ⚠ UN SEUL DOM POUR LES DEUX ÉTATS : seule la largeur du panneau change, │
   * │ et les icônes ne bougent jamais (nav `px-3` + lien `px-4` les posent à   │
   * │ 36 px, le centre du rail). Les libellés sont rognés par le panneau et    │
   * │ s'effacent en opacité.                                                   │
   * └──────────────────────────────────────────────────────────────────────────┘
   *
   * Le dépliage retient la ROUTE où il a été demandé : changer de page le
   * referme sans effet ni `setState` à la navigation.
   */
  const rail = estPageAuRail(pathname);
  const [depliSur, setDepliSur] = useState<string | null>(null);
  const deplie = rail && depliSur === pathname;
  /** Le rail replié : libellés effacés, infobulles actives (grand écran). */
  const replie = rail && !deplie;

  const replier = useCallback(() => setDepliSur(null), []);
  const basculer = useCallback(
    () => setDepliSur((courant) => (courant === pathname ? null : pathname)),
    [pathname]
  );

  useEffect(() => {
    if (!deplie) return;
    const surTouche = (evenement: KeyboardEvent) => {
      if (evenement.key === "Escape") setDepliSur(null);
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [deplie]);

  const quitter = () => {
    replier();
    onMobileClose?.();
  };

  /** Ce qui s'efface au repli. Apparaît un peu après le panneau, s'efface aussitôt. */
  const libelle = cn(
    "whitespace-nowrap transition-opacity motion-reduce:transition-none",
    replie ? "lg:opacity-0 lg:duration-100" : "opacity-100 duration-200 lg:delay-[60ms]"
  );

  const Bascule = deplie ? PanelLeftClose : PanelLeftOpen;
  const libelleBascule = deplie ? "Replier le menu" : "Déplier le menu";

  return (
    <TooltipProvider delayDuration={200}>
      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onMobileClose}
        />
      )}

      {/* Voile du rail déplié : toujours monté au point de vente, pour s'effacer
          en fondu plutôt que de disparaître d'un coup. */}
      {rail && (
        <div
          aria-hidden
          onClick={replier}
          className={cn(
            "fixed inset-0 z-40 hidden bg-gray-900/20 transition-opacity duration-200 lg:block motion-reduce:transition-none",
            deplie ? "opacity-100" : "pointer-events-none opacity-0"
          )}
        />
      )}

      {/* La place dans la page : 256 px, ou 72 au point de vente. */}
      <aside
        className={cn(
          "fixed lg:relative inset-y-0 left-0 z-50 w-64 lg:shrink-0 min-h-screen transition-transform duration-300 ease-in-out lg:translate-x-0 lg:transition-[width]",
          MOUVEMENT,
          rail ? "lg:w-[4.5rem]" : "lg:w-64",
          isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Le panneau : il garde la largeur de la barre, ou la dépasse,
            par-dessus la page, quand le rail est déplié. */}
        <div
          id="vf-menu-lateral"
          className={cn(
            "flex h-full w-full flex-col overflow-hidden border-r border-gray-200 bg-white",
            "lg:absolute lg:inset-y-0 lg:left-0 lg:transition-[width,box-shadow]",
            MOUVEMENT,
            replie ? "lg:w-[4.5rem]" : "lg:w-64",
            deplie && "lg:shadow-xl"
          )}
        >
          {/* Logo */}
          <div className="flex shrink-0 items-center justify-between border-b border-gray-200">
            <Link href="/dashboard" onClick={quitter} className="flex items-center">
              <Image src="/logo.png" alt="Vente Facile" width={68} height={68} className="shrink-0 object-contain" />
              <span className={cn("text-xl font-bold", libelle)}>
                Vente<span className="text-orange-500">Facile</span>
              </span>
            </Link>
            {/* Close button for mobile */}
            <button
              onClick={onMobileClose}
              className="lg:hidden p-2 rounded-lg hover:bg-gray-100"
            >
              <X className="h-5 w-5 text-gray-600" />
            </button>
          </div>

          {/* Organization Info */}
          {organization && (
            <div className="shrink-0 px-4 py-4 border-b border-gray-200">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Store className="h-5 w-5 text-orange-600" />
                </div>
                <div className={cn("flex-1 min-w-0", libelle)}>
                  <p className="text-sm font-semibold text-gray-900 truncate">
                    {organization.name}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {organization.business_type_display}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Déplier / replier : au point de vente, sur grand écran. */}
          {rail && (
            <div className="hidden shrink-0 px-3 pt-3 lg:block">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={basculer}
                    aria-expanded={deplie}
                    aria-controls="vf-menu-lateral"
                    aria-label={libelleBascule}
                    className="flex w-full items-center gap-3 rounded-lg px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-orange-500"
                  >
                    <Bascule className="h-4 w-4 shrink-0" />
                    <span className={libelle}>{libelleBascule}</span>
                  </button>
                </TooltipTrigger>
                {replie && (
                  <TooltipContent side="right" className="max-lg:hidden">
                    Déplier le menu
                  </TooltipContent>
                )}
              </Tooltip>
            </div>
          )}

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto overflow-x-hidden">
            {menuItems.map((item) => {
              // Ce que la PAGE exige, jamais une permission recopiée ici.
              if (!permissionsLoading && !pageOuverte(item.href, hasPermission)) {
                return null;
              }
              const Icon = item.icon;
              // Un menu est actif uniquement s'il correspond au chemin le plus long
              // Exemple: /dashboard/products active "Produits", pas "Dashboard"
              const matchingItems = menuItems.filter(m =>
                pathname === m.href || pathname?.startsWith(`${m.href}/`)
              );
              const longestMatch = matchingItems.reduce((longest, current) =>
                current.href.length > longest.href.length ? current : longest
                , matchingItems[0] || { href: '' });
              const isActive = longestMatch?.href === item.href;

              return (
                <Tooltip key={item.href}>
                  <TooltipTrigger asChild>
                    <Link
                      href={item.href}
                      onClick={quitter}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between px-4 py-2 rounded-lg text-sm font-medium transition-colors group",
                        isActive
                          ? "bg-orange-500 text-white"
                          : "text-gray-700 hover:bg-gray-100"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className={cn("text-sm", libelle)}>{item.label}</span>
                      </div>
                      <div className={cn("flex items-center space-x-2", libelle)}>
                        {item.badge && (
                          <span
                            className={cn(
                              "text-xs px-1.5 py-0.5 rounded",
                              isActive
                                ? "bg-orange-600 text-white"
                                : "bg-gray-200 text-gray-600"
                            )}
                          >
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight
                          className={cn(
                            "h-4 w-4 transition-opacity",
                            isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                          )}
                        />
                      </div>
                    </Link>
                  </TooltipTrigger>
                  {replie && (
                    <TooltipContent side="right" className="max-lg:hidden">
                      {item.label}
                    </TooltipContent>
                  )}
                </Tooltip>
              );
            })}
          </nav>
        </div>
      </aside>
    </TooltipProvider>
  );
}
