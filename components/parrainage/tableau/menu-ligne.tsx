"use client";

/** Les gestes d'une ligne, rangés derrière « … » : la ligne reste lisible. */
import type { LucideIcon } from "lucide-react";
import { MoreHorizontal } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface ActionLigne {
  libelle: string;
  icone?: LucideIcon;
  onSelect?: () => void;
  href?: string;
  destructif?: boolean;
  desactive?: boolean;
  /** Un trait avant cette action (les gestes lourds à part). */
  separee?: boolean;
}

export function MenuLigne({ actions, libelle = "Actions" }: { actions: (ActionLigne | false | null | undefined)[]; libelle?: string }) {
  const visibles = actions.filter(Boolean) as ActionLigne[];
  if (!visibles.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={libelle}>
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {visibles.map((a) => {
          const Icone = a.icone;
          const contenu = (
            <>
              {Icone && <Icone className="h-4 w-4" aria-hidden />}
              {a.libelle}
            </>
          );
          return [
            a.separee ? <DropdownMenuSeparator key={`${a.libelle}-sep`} /> : null,
            a.href ? (
              <DropdownMenuItem key={a.libelle} asChild disabled={a.desactive}>
                <Link href={a.href}>{contenu}</Link>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                key={a.libelle}
                disabled={a.desactive}
                variant={a.destructif ? "destructive" : "default"}
                onSelect={() => a.onSelect?.()}
              >
                {contenu}
              </DropdownMenuItem>
            ),
          ];
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
