"use client";

/**
 * Exporter une liste du parrainage, aux trois formats du socle serveur.
 * ⚠ Le document porte le PÉRIMÈTRE FILTRÉ, jamais la page affichée.
 */
import { Download } from "lucide-react";
import { toast } from "sonner";

import { fichierParrainage } from "@/actions/parrainage.actions";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { downloadExportFile } from "@/lib/export/download";
import { useJeton } from "@/lib/parrainage/use-parrainage";

const FORMATS: Array<["pdf" | "xlsx" | "csv", string]> = [
  ["pdf", "PDF"],
  ["xlsx", "Excel"],
  ["csv", "CSV"],
];

export function MenuExport({
  chemin,
  filtres,
  taille = "default",
  libelle = "Exporter",
}: {
  chemin: string;
  filtres: Record<string, string | undefined>;
  taille?: "sm" | "default";
  libelle?: string;
}) {
  const jeton = useJeton();
  const exporter = async (format: string) => {
    if (!jeton) return;
    const r = await fichierParrainage(jeton, chemin, { ...filtres, export_format: format });
    if (r.ok) downloadExportFile(r.data);
    else toast.error(r.message);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size={taille}>
          <Download className="h-4 w-4" aria-hidden /> {libelle}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {FORMATS.map(([f, l]) => (
          <DropdownMenuItem key={f} onSelect={() => exporter(f)}>
            {l}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
