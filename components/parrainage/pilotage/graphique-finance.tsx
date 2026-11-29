"use client";

/**
 * Les commissions et les versements seau par seau, DANS UNE SEULE DEVISE : deux montants de même nature
 * (ce qui est gagné, ce qui est versé), donc un seul axe et deux lignes.
 *
 * ⚠ Jamais deux devises sur le même graphique : quand il y en a plusieurs, un
 * sélecteur choisit celle qu'on regarde, la première par défaut.
 */
import { LineChart as IconeCourbe } from "lucide-react";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { montant } from "@/lib/admin/format";
import { etiquetteAxe, etiquetteInfobulle, type Grain } from "@/lib/parrainage/periodes";
import { devisesDesSeries, lignesDuGraphique, serieDeLaDevise, toutANul } from "@/lib/parrainage/series";

export interface SerieFinance {
  cle: string;
  libelle: string;
  couleur: string;
  parDevise: Record<string, string[]> | undefined;
}

// ⚠ Deux décimales au plus : avec zéro, les graduations 0,5 et 1,5 s'écrivaient
// « 1 » et « 2 », deux fois le même nombre sur l'axe.
const GRADUATION = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

export function GraphiqueFinance({
  titre,
  description,
  seaux,
  grain,
  series,
  chargement,
}: {
  titre: string;
  description: string;
  seaux: string[] | undefined;
  grain: Grain;
  series: SerieFinance[];
  chargement?: boolean;
}) {
  const devises = devisesDesSeries(...series.map((s) => s.parDevise));
  const [choisie, setChoisie] = useState<string | null>(null);
  const devise = choisie && devises.includes(choisie) ? choisie : devises[0];
  const n = seaux?.length ?? 0;
  const colonnes = Object.fromEntries(series.map((s) => [s.cle, devise ? serieDeLaDevise(s.parDevise, devise, n) : []]));
  const config = Object.fromEntries(series.map((s) => [s.cle, { label: s.libelle, color: s.couleur }])) as ChartConfig;
  const vide = !chargement && (!devise || toutANul(...Object.values(colonnes)));

  return (
    <Card className="gap-4">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <CardTitle className="text-base">{titre}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        {devises.length > 1 && (
          <Select value={devise} onValueChange={setChoisie}>
            <SelectTrigger className="h-8 w-full sm:w-28" aria-label="Devise du graphique">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {devises.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </CardHeader>
      <CardContent>
        {chargement ? (
          <Skeleton className="h-60 w-full" />
        ) : vide ? (
          <div className="flex h-60 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center text-sm text-muted-foreground">
            <IconeCourbe className="h-5 w-5" aria-hidden />
            Aucune commission ni aucun versement sur cette période.
          </div>
        ) : (
          <ChartContainer config={config} className="aspect-auto h-60 w-full">
            <LineChart data={lignesDuGraphique(seaux ?? [], colonnes)} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="seau" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} tickFormatter={(v: string) => etiquetteAxe(v, grain)} />
              <YAxis tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => GRADUATION.format(v)} />
              <ChartTooltip
                cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
                content={
                  <ChartTooltipContent
                    indicator="line"
                    labelFormatter={(_, p) => etiquetteInfobulle(String(p?.[0]?.payload?.seau ?? ""), grain)}
                    formatter={(valeur, nom, item) => (
                      <div className="flex w-full items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <span className="h-2.5 w-1 rounded-sm" style={{ background: item.color }} aria-hidden />
                          {config[String(nom)]?.label ?? nom}
                        </span>
                        <span className="font-medium tabular-nums text-foreground">{montant(Number(valeur), devise)}</span>
                      </div>
                    )}
                  />
                }
              />
              <ChartLegend content={<ChartLegendContent />} />
              {series.map((s) => (
                // Droites entre les seaux : une courbe lissée ferait croire que l'argent
                // a commencé à monter le mois d'avant.
                <Line
                  key={s.cle}
                  dataKey={s.cle}
                  type="linear"
                  stroke={`var(--color-${s.cle})`}
                  strokeWidth={2}
                  dot={grain === "jour" ? false : { r: 3, strokeWidth: 0, fill: `var(--color-${s.cle})` }}
                  activeDot={{ r: 4 }}
                />
              ))}
            </LineChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
