/**
 * Une pastille d'état à TON nommé : la couleur dit le sens, jamais la donnée.
 *
 * Les tons s'appuient sur les jetons du thème (`--success`, `--warning`,
 * `--destructive`), donc suivent le mode sombre sans couleur en dur.
 */
import type { ReactNode } from "react";

import type { Ton } from "@/lib/parrainage/libelles";
import { cn } from "@/lib/utils";

export type { Ton };

const TONS: Record<Ton, string> = {
  neutre: "bg-muted text-muted-foreground border-border",
  succes: "bg-success/10 text-success border-success/25",
  attention: "bg-warning/10 text-warning border-warning/25",
  danger: "bg-destructive/10 text-destructive border-destructive/25",
  info: "bg-primary/10 text-primary border-primary/25",
};

export function Pastille({ ton = "neutre", children, point = false, className }: { ton?: Ton; children: ReactNode; point?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium",
        TONS[ton],
        className,
      )}
    >
      {point && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}
