"use client";

import { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, FileText, Loader2, Sheet } from "lucide-react";
import { toast } from "sonner";

import { exportCashReport, getCashBilan } from "@/actions/cashbook.actions";
import type { OrganizationCurrency } from "@/actions/settings.actions";
import { useOrganization } from "@/components/auth/organization-checker";
import { useCurrency } from "@/components/providers/currency-provider";
import { Button } from "@/components/ui/button";
import { IconeAnimee } from "@/components/ui/icone-animee";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AIDE_DE_VUE,
  estTriDuBilan,
  TRI_PAR_DEFAUT,
  TRIS_BILAN,
  VUES_BILAN,
  type TriDuBilan,
  type VueBilan,
} from "@/lib/cashbook/rapport-caisse";
import { createMoneyHelpers } from "@/lib/currency";
import { downloadExportFile } from "@/lib/export/download";
import { cn } from "@/lib/utils";
import type { ExportFormat } from "@/lib/export/fetch-export";

import { TableauDuBilan } from "./tableau-du-bilan";

const FORMATS: { format: ExportFormat; label: string; libelle: string; Icone: typeof FileText }[] = [
  { format: "pdf", label: "PDF", libelle: "PDF", Icone: FileText },
  { format: "xlsx", label: "Excel", libelle: "fichier Excel", Icone: FileSpreadsheet },
  { format: "csv", label: "CSV", libelle: "fichier CSV", Icone: Sheet },
];

/**
 * La fenêtre « Bilan de caisse » : l'Actif, le Passif et la Synthèse de la
 * fenêtre de l'onglet (mois, année ou période), et leurs documents.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LE FICHIER SUIT CE QUE LA FENÊTRE MONTRE.                               │
 * │                                                                          │
 * │ Les trois boutons du pied téléchargent la vue affichée, DANS le tri      │
 * │ choisi : le serveur range les lignes et écrit le tri en tête du          │
 * │ document. Depuis le menu « Exporter » de l'onglet, sans cette fenêtre,   │
 * │ le bilan sort dans l'ordre alphabétique.                                 │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Montée À L'OUVERTURE par la page : chaque ouverture repart de l'Actif et du
 * tri alphabétique, sans effet de remise à zéro à tenir en phase.
 */
export function BilanDeCaisseDialog({
  onFermer,
  parametres,
  libelle,
  devises,
}: {
  onFermer: () => void;
  /** La fenêtre de l'onglet, telle que le serveur la lit (`scope` et ses bornes). */
  parametres: Record<string, string>;
  /** Le nom de la fenêtre, le temps que le serveur rende le sien. */
  libelle: string;
  /** Les devises de l'établissement : leurs décimales et leurs symboles. */
  devises: OrganizationCurrency[];
}) {
  const { data: session } = useSession();
  const { organization } = useOrganization();
  const { currency } = useCurrency();
  const jeton = session?.accessToken;
  const orgId = organization?.id;

  const [vue, setVue] = useState<VueBilan>("actif");
  const [tri, setTri] = useState<TriDuBilan>(TRI_PAR_DEFAUT);
  const [envoi, setEnvoi] = useState<ExportFormat | null>(null);

  const money = useMemo(() => createMoneyHelpers(devises, currency), [devises, currency]);

  const requete = useQuery({
    queryKey: ["bilan-caisse", orgId, parametres, tri],
    enabled: Boolean(jeton && orgId),
    // Changer de tri garde le tableau d'avant à l'écran le temps de la
    // réponse : un tableau qui disparaît se lit comme un bilan vide.
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const r = await getCashBilan(jeton as string, orgId as string, { ...parametres, tri });
      if (!r.success || !r.data) throw new Error(r.error || "Le bilan n'a pas pu être chargé.");
      return r.data;
    },
  });
  const bilan = requete.data;
  const titreDeVue = VUES_BILAN.find((v) => v.value === vue)?.titre ?? "Bilan de caisse";

  /** Le tableau, l'échec avec « Réessayer », ou le squelette du chargement. */
  function contenu() {
    if (bilan) {
      return (
        <TableauDuBilan
          vue={vue}
          lignes={bilan.vues[vue]}
          devises={bilan.currencies}
          converti={bilan.show_converted ? bilan.converted_currency : null}
          money={money}
        />
      );
    }
    if (requete.isError) {
      return (
        <div className="space-y-3 p-6 text-center text-sm text-muted-foreground">
          <p>{requete.error instanceof Error ? requete.error.message : "Le bilan n'a pas pu être chargé."}</p>
          <Button variant="outline" size="sm" onClick={() => void requete.refetch()}>
            Réessayer
          </Button>
        </div>
      );
    }
    return (
      <div className="space-y-2 p-4" aria-busy="true">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-7 w-full" />
        ))}
      </div>
    );
  }

  async function telecharger(format: ExportFormat, libelleFormat: string) {
    if (!jeton || !orgId) return;
    setEnvoi(format);
    try {
      const fichier = await exportCashReport(jeton, orgId, format, { ...parametres, vue, tri });
      downloadExportFile(fichier);
      toast.success(`${titreDeVue} : ${libelleFormat} téléchargé`);
    } catch (erreur: unknown) {
      toast.error(erreur instanceof Error ? erreur.message : "Le document n'a pas pu être produit.");
    } finally {
      setEnvoi(null);
    }
  }

  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && onFermer()}>
      <DialogContent defilement="propre" className="flex flex-col overflow-hidden sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Bilan de caisse</DialogTitle>
          <DialogDescription>
            {bilan?.label ?? libelle} · {AIDE_DE_VUE[vue]}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs value={vue} onValueChange={(v) => setVue(v as VueBilan)}>
            <TabsList>
              {VUES_BILAN.map((v) => (
                <TabsTrigger key={v.value} value={v.value}>
                  {v.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-2">
            <Label htmlFor="tri-du-bilan" className="shrink-0 text-sm text-muted-foreground">
              Trier par
            </Label>
            <Select
              value={tri}
              onValueChange={(v) => {
                if (estTriDuBilan(v)) setTri(v);
              }}
            >
              <SelectTrigger id="tri-du-bilan" className="w-full sm:w-[220px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRIS_BILAN.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Pendant qu'un autre tri arrive, le tableau d'avant reste, en
            sourdine : il ne disparaît pas (on lirait un bilan vide), et il ne
            se fait pas passer pour le tri qu'on vient de choisir. */}
        <div
          aria-busy={requete.isPlaceholderData}
          className={cn(
            "min-h-0 flex-1 overflow-auto rounded-md border transition-opacity duration-200",
            requete.isPlaceholderData && "opacity-60"
          )}
        >
          {contenu()}
        </div>

        {bilan?.show_converted && (
          <p className="text-xs text-pretty text-muted-foreground">
            Total converti en {bilan.converted_currency} : les entrées et les sorties au taux de
            chaque mouvement, les soldes au taux du jour.
            {vue === "synthese" && " L'écart entre les deux se lit sur sa ligne."}
          </p>
        )}

        <DialogFooter className="sm:items-center sm:justify-between">
          <p className="text-xs text-pretty text-muted-foreground">
            Le document reprend la vue et le tri affichés.
          </p>
          <div className="flex flex-wrap gap-2">
            {FORMATS.map(({ format, label, libelle: libelleFormat, Icone }) => (
              <Button
                key={format}
                variant={format === "pdf" ? "default" : "outline"}
                size="sm"
                // Pendant qu'un autre tri arrive, le tableau affiché est celui
                // d'AVANT : le document partirait dans le tri nouveau, et ne
                // reprendrait donc pas ce que la fenêtre montre.
                disabled={!bilan || requete.isPlaceholderData || envoi !== null}
                onClick={() => void telecharger(format, libelleFormat)}
              >
                <IconeAnimee cle={envoi === format ? "attente" : "repos"}>
                  {envoi === format ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Icone className="h-4 w-4" />
                  )}
                </IconeAnimee>
                {label}
              </Button>
            ))}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
