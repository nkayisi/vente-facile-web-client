"use client";

/**
 * La coquille de l'espace : un en-tête, et sur un téléphone une barre de cinq
 * onglets en bas (Accueil · Boutiques · Inscrire · Finance · Plus).
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ PENSÉ POUR UN TÉLÉPHONE : on inscrit une boutique debout, au marché.     │
 * │                                                                          │
 * │ « Inscrire » est au centre et mis en avant ; il ouvre la MODALE          │
 * │ d'inscription, pas une page. « Plus » ouvre une feuille du bas avec le   │
 * │ reste ; sa pastille compte les notifications non lues.                   │
 * │                                                                          │
 * │ Sur un écran large, la barre du haut porte les rubriques ; à droite, la  │
 * │ cloche des notifications et le menu « Mon compte » (Mon compte, Mon      │
 * │ affiche, Se déconnecter).                                                │
 * │                                                                          │
 * │ Tout le chrome est `print:hidden` : l'affiche et les relevés s'impriment │
 * │ sans barre ni bandeau.                                                   │
 * │                                                                          │
 * │ La règle des entrées vit dans `lib/parrainage/navigation-espace.ts`.     │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useState } from "react";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Coins,
  Home,
  LayoutGrid,
  LogOut,
  type LucideIcon,
  Package,
  QrCode,
  Store,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";

import { SessionMonitor } from "@/components/auth/session-monitor";
import { FournisseurInscription, useInscription } from "@/components/parrainage/espace/inscription/contexte";
import { ContexteMoi } from "@/components/parrainage/espace/moi";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { pluriel } from "@/lib/accord";
import { useSessionFermee } from "@/lib/auth/use-session-fermee";
import {
  ENTREES,
  compteEstActif,
  entreesDePlus,
  entreesDuCompte,
  entreesDuHaut,
  estActive,
  ongletsDuBas,
  plusEstActif,
  type CleEntree,
} from "@/lib/parrainage/navigation-espace";
import { initiales } from "@/lib/parrainage/personnes";
import type { Moi } from "@/lib/parrainage/types";
import { messageDe, useLecture } from "@/lib/parrainage/use-parrainage";
import { cn } from "@/lib/utils";

const ICONES: Record<CleEntree | "inscrire", LucideIcon> = {
  accueil: Home,
  boutiques: Store,
  materiel: Package,
  inscrire: UserPlus,
  finance: Coins,
  agents: Users,
  prospects: ClipboardList,
  notifications: Bell,
  compte: UserRound,
  affiche: QrCode,
};

/** Un compte de notifications, jamais « 0 », plafonné pour tenir dans une pastille. */
function Pastille({ nombre, className }: { nombre: number; className?: string }) {
  if (nombre <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-semibold leading-5 text-white tabular-nums",
        className,
      )}
    >
      {nombre > 99 ? "99+" : nombre}
    </span>
  );
}

export function EspaceShell({ children, signalSessionFermee }: { children: React.ReactNode; signalSessionFermee: string | null }) {
  useSessionFermee(signalSessionFermee);
  const moi = useLecture<Moi>("/partners/espace/moi/");

  if (moi.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner className="size-6 text-primary" />
      </div>
    );
  }
  if (moi.isError || !moi.data) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="font-medium">Votre espace n&apos;est pas accessible.</p>
        <p className="text-sm text-muted-foreground">{messageDe(moi.error)}</p>
        <Button variant="outline" onClick={() => signOut({ callbackUrl: "/auth/login" })}>
          Se déconnecter
        </Button>
      </div>
    );
  }

  return (
    <ContexteMoi.Provider value={moi.data}>
      <FournisseurInscription>
        <SessionMonitor />
        <Coquille moi={moi.data}>{children}</Coquille>
      </FournisseurInscription>
    </ContexteMoi.Provider>
  );
}

function Coquille({ moi, children }: { moi: Moi; children: React.ReactNode }) {
  const chemin = usePathname() ?? "";
  const [plusOuvert, setPlusOuvert] = useState(false);
  const role = moi.role;
  const nonLues = moi.unread_events;
  const haut = entreesDuHaut(role);
  const plus = entreesDePlus(role);
  const plusActif = plusEstActif(role, chemin);
  const notifications = ENTREES.notifications;
  const notificationsActives = estActive(notifications.href, chemin);
  const libelleCloche = nonLues ? `Notifications, ${pluriel(nonLues, "non lue", "non lues")}` : "Notifications";

  return (
    <div className="min-h-screen bg-muted/30 pb-24 md:pb-0 print:bg-white print:pb-0">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/parrainage" className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              VF
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{moi.name}</span>
              <span className="block text-xs text-muted-foreground">
                {role === "partenaire" ? "Partenaire Vente Facile" : "Agent Vente Facile"}
              </span>
            </span>
          </Link>
          <nav aria-label="Espace" className="hidden items-center gap-0.5 md:flex">
            {haut.map((o) => {
              const Icone = ICONES[o.cle];
              const actif = estActive(o.href, chemin);
              return (
                <Link
                  key={o.href}
                  href={o.href}
                  aria-current={actif ? "page" : undefined}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                    actif ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icone className="h-4 w-4" aria-hidden />
                  <span className="hidden lg:inline">{o.titre}</span>
                  <span className="sr-only lg:hidden">{o.titre}</span>
                </Link>
              );
            })}
          </nav>
          <div className="flex shrink-0 items-center gap-1">
            <Link
              href={notifications.href}
              aria-current={notificationsActives ? "page" : undefined}
              aria-label={libelleCloche}
              title="Notifications"
              className={cn(
                "relative inline-flex size-10 items-center justify-center rounded-full transition-colors hover:bg-muted",
                notificationsActives ? "bg-primary/10 text-primary" : "text-muted-foreground",
              )}
            >
              <Bell className="h-5 w-5" aria-hidden />
              <Pastille nombre={nonLues} className="absolute -right-0.5 -top-0.5" />
            </Link>
            <MenuDuCompte moi={moi} actif={compteEstActif(chemin)} />
          </div>
        </div>
      </header>
      {moi.read_only && (
        <div className="border-b bg-warning/15 px-4 py-2 text-center text-sm text-foreground print:hidden">
          Votre contrat est arrivé à son terme : votre espace est en lecture seule.
        </div>
      )}
      <main className="mx-auto max-w-6xl px-4 py-4 print:max-w-none print:p-0">{children}</main>

      <BarreDuBas role={role} chemin={chemin} nonLues={nonLues} plusActif={plusActif} plusOuvert={plusOuvert} onPlus={() => setPlusOuvert(true)} />

      <Sheet open={plusOuvert} onOpenChange={setPlusOuvert}>
        <SheetContent side="bottom" className="max-h-[85vh] gap-2 rounded-t-2xl pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <SheetHeader className="pb-0">
            <SheetTitle>Plus</SheetTitle>
            <SheetDescription>{moi.name}</SheetDescription>
          </SheetHeader>
          <ItemGroup className="gap-1 overflow-y-auto px-2">
            {plus.map((o) => {
              const Icone = ICONES[o.cle];
              return (
                <Item key={o.href} asChild size="sm" variant={estActive(o.href, chemin) ? "muted" : "default"}>
                  <Link href={o.href} onClick={() => setPlusOuvert(false)}>
                    <ItemMedia variant="icon">
                      <Icone aria-hidden />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{o.titre}</ItemTitle>
                      <ItemDescription>{o.description}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      {o.cle === "notifications" && <Pastille nombre={nonLues} />}
                      <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                    </ItemActions>
                  </Link>
                </Item>
              );
            })}
            <Item asChild size="sm">
              <button type="button" onClick={() => signOut({ callbackUrl: "/auth/login" })} className="w-full text-left">
                <ItemMedia variant="icon">
                  <LogOut aria-hidden />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>Se déconnecter</ItemTitle>
                </ItemContent>
              </button>
            </Item>
          </ItemGroup>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Le menu « Mon compte » d'un écran large : Mon compte, Mon affiche, Se déconnecter. */
function MenuDuCompte({ moi, actif }: { moi: Moi; actif: boolean }) {
  const entrees = entreesDuCompte(moi.role);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "hidden items-center gap-1 rounded-full p-0.5 pr-1.5 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring md:inline-flex",
          actif && "bg-primary/10",
        )}
        aria-label="Mon compte"
      >
        <Avatar className="size-8">
          <AvatarFallback className={cn("text-xs font-semibold", actif ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary")}>
            {initiales(moi.name)}
          </AvatarFallback>
        </Avatar>
        <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm font-semibold">{moi.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{moi.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {entrees.map((e) => {
          const Icone = ICONES[e.cle];
          return (
            <DropdownMenuItem key={e.href} asChild>
              <Link href={e.href} className="cursor-pointer">
                <Icone aria-hidden />
                <span className="min-w-0">
                  <span className="block">{e.titre}</span>
                  <span className="block text-xs text-muted-foreground">{e.description}</span>
                </span>
              </Link>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => signOut({ callbackUrl: "/auth/login" })} className="cursor-pointer">
          <LogOut aria-hidden /> Se déconnecter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BarreDuBas({
  role,
  chemin,
  nonLues,
  plusActif,
  plusOuvert,
  onPlus,
}: {
  role: Moi["role"];
  chemin: string;
  nonLues: number;
  plusActif: boolean;
  plusOuvert: boolean;
  onPlus: () => void;
}) {
  const { ouvrir } = useInscription();
  return (
    <nav
      aria-label="Espace"
      className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden"
    >
      {ongletsDuBas(role).map((o) => {
        const Icone = ICONES[o.cle];
        if (o.genre === "action") {
          return (
            <button
              key={o.cle}
              type="button"
              onClick={() => ouvrir()}
              aria-haspopup="dialog"
              className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-primary"
            >
              <span className="-mt-6 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform active:scale-95">
                <Icone className="h-6 w-6" aria-hidden />
              </span>
              {o.titre}
            </button>
          );
        }
        const actif = estActive(o.href, chemin);
        return (
          <Link
            key={o.href}
            href={o.href}
            aria-current={actif ? "page" : undefined}
            className={cn(
              "flex min-h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
              actif ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Icone className="h-5 w-5" aria-hidden />
            {o.titre}
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onPlus}
        aria-haspopup="dialog"
        aria-expanded={plusOuvert}
        aria-label={nonLues ? `Plus, ${pluriel(nonLues, "notification non lue", "notifications non lues")}` : "Plus"}
        className={cn(
          "relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
          plusActif ? "text-primary" : "text-muted-foreground",
        )}
      >
        <span className="relative">
          <LayoutGrid className="h-5 w-5" aria-hidden />
          <Pastille nombre={nonLues} className="absolute -right-3 -top-2" />
        </span>
        Plus
      </button>
    </nav>
  );
}
