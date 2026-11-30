"use client";

/**
 * Les onglets de l'administration du parrainage.
 *
 * Un compteur sur l'onglet dit ce qui attend un geste (anomalies, demandes de
 * versement) : on le voit depuis n'importe quelle page du module, sans devoir
 * aller le chercher.
 */
import type { LucideIcon } from "lucide-react";
import { Activity, Handshake, LayoutDashboard, Package, Store, UserCheck, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import type { Page } from "@/lib/parrainage/types";
import { useLecture } from "@/lib/parrainage/use-parrainage";
import { cn } from "@/lib/utils";

interface Onglet {
  href: string;
  titre: string;
  icone: LucideIcon;
  compteur?: "anomalies" | "demandes";
}

const ONGLETS: Onglet[] = [
  { href: "/admin/parrainage", titre: "Vue d'ensemble", icone: LayoutDashboard },
  { href: "/admin/parrainage/partenaires", titre: "Partenaires", icone: Handshake },
  { href: "/admin/parrainage/agents", titre: "Agents", icone: UserCheck },
  { href: "/admin/parrainage/etablissements", titre: "Établissements", icone: Store },
  { href: "/admin/parrainage/materiel", titre: "Matériel", icone: Package },
  { href: "/admin/parrainage/finance", titre: "Finance", icone: Wallet, compteur: "demandes" },
  { href: "/admin/parrainage/suivi", titre: "Suivi", icone: Activity, compteur: "anomalies" },
];

function Compteur({ n, ton }: { n: number | undefined; ton: "danger" | "info" }) {
  if (!n) return null;
  return (
    <span
      className={cn(
        "ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
        ton === "danger" ? "bg-destructive text-white" : "bg-primary text-primary-foreground",
      )}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function NavParrainage() {
  const chemin = usePathname() ?? "";
  const anomalies = useLecture<Page<unknown>>("/partners/admin/anomalies/", { page_size: 1 });
  const demandes = useLecture<Page<unknown>>("/partners/admin/demandes-versement/", { page_size: 1, statut: "pending" });
  const comptes = { anomalies: anomalies.data?.count, demandes: demandes.data?.count };

  return (
    <ScrollArea className="-mx-1 w-[calc(100%+0.5rem)] whitespace-nowrap">
      <nav aria-label="Parrainage" className="flex w-max gap-1 border-b px-1">
        {ONGLETS.map((o) => {
          const actif = o.href === "/admin/parrainage" ? chemin === o.href : chemin.startsWith(o.href);
          const Icone = o.icone;
          return (
            <Link
              key={o.href}
              href={o.href}
              aria-current={actif ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                actif
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
              )}
            >
              <Icone className={cn("h-4 w-4", actif ? "text-primary" : "")} aria-hidden />
              {o.titre}
              {o.compteur && <Compteur n={comptes[o.compteur]} ton={o.compteur === "anomalies" ? "danger" : "info"} />}
            </Link>
          );
        })}
      </nav>
      <ScrollBar orientation="horizontal" className="h-1.5" />
    </ScrollArea>
  );
}
