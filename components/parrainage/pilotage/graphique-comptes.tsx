"use client";

/**
 * Inscrites et qui ont payé, seau par seau : deux séries d'un même compte, donc un
 * seul axe et des barres groupées.
 *
 * Couleurs validées (bande de luminosité, séparation en vision des couleurs
 * altérée) : `--chart-2` pour les inscrites, `--chart-1` pour les payantes. La
 * légende reste affichée et les valeurs se lisent au survol.
 */
import { BarChart3 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { etiquetteAxe, etiquetteInfobulle, type Grain } from "@/lib/parrainage/periodes";
import { lignesDuGraphique, toutANul } from "@/lib/parrainage/series";

const CONFIG = {
  inscrites: { label: "Inscrites", color: "var(--chart-2)" },
  payantes: { label: "Ont payé", color: "var(--chart-1)" },
} satisfies ChartConfig;

const ENTIER = new Intl.NumberFormat("fr-FR");

export function GraphiqueComptes({
  seaux,
  grain,
  inscrites,
  payantes,
  chargement,
}: {
  seaux: string[] | undefined;
  grain: Grain;
  inscrites: number[] | undefined;
  payantes: number[] | undefined;
  chargement?: boolean;
}) {
  const vide = !chargement && toutANul(inscrites ?? [], payantes ?? []);
  const donnees = lignesDuGraphique(seaux ?? [], { inscrites: inscrites ?? [], payantes: payantes ?? [] });
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-base">Boutiques</CardTitle>
        <CardDescription>Inscrites, et qui ont payé un abonnement, {grain === "mois" ? "mois par mois" : grain === "semaine" ? "semaine par semaine" : "jour par jour"}.</CardDescription>
      </CardHeader>
      <CardContent>
        {chargement ? (
          <Skeleton className="h-60 w-full" />
        ) : vide ? (
          <div className="flex h-60 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center text-sm text-muted-foreground">
            <BarChart3 className="h-5 w-5" aria-hidden />
            Aucune inscription ni aucun paiement sur cette période.
          </div>
        ) : (
          <ChartContainer config={CONFIG} className="aspect-auto h-60 w-full">
            <BarChart data={donnees} barGap={2} margin={{ left: -16, right: 4, top: 4 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="seau"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={16}
                tickFormatter={(v: string) => etiquetteAxe(v, grain)}
              />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} tickFormatter={(v: number) => ENTIER.format(v)} />
              <ChartTooltip
                cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                content={<ChartTooltipContent labelFormatter={(_, p) => etiquetteInfobulle(String(p?.[0]?.payload?.seau ?? ""), grain)} />}
              />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="inscrites" fill="var(--color-inscrites)" radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="payantes" fill="var(--color-payantes)" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
