"use client";

/**
 * Le bénéfice de la période : brut et net séparés, et ce qui les fait.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UNE DÉPENSE NE TOUCHE JAMAIS LE BRUT.                                    │
 * │                                                                          │
 * │ Les marchands lisaient « Bénéfice net » baisser à chaque dépense, achat  │
 * │ de marchandises compris (compté deux fois, son coût étant déjà dans les  │
 * │ ventes), et aucun écran ne disait ce qui avait été retiré. Ici, le net   │
 * │ porte le DÉTAIL de ses charges, et ce qui n'en est pas se voit à part.   │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
import type { ProfitMargins } from "@/actions/reports.actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ValeurAjustee } from "@/components/shared/ValeurAjustee";
import { pluriel } from "@/lib/accord";
import { formatDecimal, formatPrice } from "@/lib/format";
import { etatDuNet, margeBrute } from "@/lib/reports/benefice";

function Releve({
  libelle,
  valeur,
  ton,
  detail,
  alerte = false,
  infobulle,
}: {
  libelle: string;
  valeur: string;
  ton?: "positif" | "negatif" | "neutre" | "sourdine";
  detail?: string;
  /** Le détail se lit en avertissement (une donnée qui fausse le chiffre). */
  alerte?: boolean;
  /** Le motif d'un chiffre non calculé, au survol, jamais en paragraphe. */
  infobulle?: string;
}) {
  const couleur =
    ton === "positif"
      ? "text-success"
      : ton === "negatif"
        ? "text-destructive"
        : ton === "sourdine"
          ? "text-muted-foreground"
          : "";
  return (
    <Card className="p-0" title={infobulle}>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{libelle}</p>
        <ValeurAjustee className={`mt-1 text-xl font-bold tabular-nums ${couleur}`}>
          {valeur}
        </ValeurAjustee>
        {detail ? (
          <p className={`mt-1 text-xs ${alerte ? "text-warning" : "text-muted-foreground"}`}>
            {detail}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function marge(valeur: number | null): string | undefined {
  return valeur === null ? undefined : `Marge : ${formatDecimal(valeur, 2)} %`;
}

export function ResumeDuBenefice({ pm }: { pm: ProfitMargins }) {
  const net = etatDuNet(pm);
  const brut = Number(pm.gross_profit);
  const retours = Number(pm.returns_revenue ?? 0);
  const sansCout = pm.lines_without_cost ?? 0;
  const charges = pm.charges_by_category ?? [];
  const hors = pm.hors_benefice ?? [];

  return (
    <div className="space-y-4">
      <div className="@container">
        <div className="grid grid-cols-2 gap-4 @3xl:grid-cols-5">
          <Releve
            libelle="Chiffre d'affaires HT"
            valeur={formatPrice(Number(pm.total_revenue))}
            detail={retours > 0 ? `Retours : -${formatPrice(retours)}` : undefined}
          />
          <Releve
            libelle="Coût des articles vendus"
            valeur={formatPrice(Number(pm.total_cost))}
            ton="sourdine"
            detail={
              sansCout > 0
                ? pluriel(sansCout, "ligne sans prix d'achat", "lignes sans prix d'achat")
                : undefined
            }
            alerte={sansCout > 0}
          />
          <Releve
            libelle="Bénéfice brut"
            valeur={formatPrice(brut)}
            ton={brut < 0 ? "negatif" : "positif"}
            detail={marge(margeBrute(pm))}
          />
          <Releve
            libelle="Charges payées"
            valeur={net.calcule ? formatPrice(net.charges) : "Non calculé"}
            ton={net.calcule ? "negatif" : "sourdine"}
            detail={
              net.calcule && pm.charges_count != null
                ? pluriel(pm.charges_count, "sortie de caisse", "sorties de caisse")
                : undefined
            }
          />
          <Releve
            libelle="Bénéfice net"
            valeur={net.calcule ? formatPrice(net.net) : "Non calculé"}
            ton={!net.calcule ? "sourdine" : net.net < 0 ? "negatif" : "positif"}
            detail={net.calcule ? marge(net.marge) : undefined}
            infobulle={net.calcule ? undefined : net.motif}
          />
        </div>
      </div>

      {net.calcule ? (
        <div className="@container">
          <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Charges payées, par catégorie</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Catégorie</TableHead>
                      <TableHead className="text-right">Sorties</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {charges.length > 0 ? (
                      <>
                        {charges.map((c) => (
                          <TableRow key={c.category_id}>
                            <TableCell>{c.name}</TableCell>
                            <TableCell className="text-right tabular-nums">{c.count}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatPrice(Number(c.amount))}
                            </TableCell>
                          </TableRow>
                        ))}
                        <TableRow className="font-semibold">
                          <TableCell>Total des charges</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {pm.charges_count ?? ""}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatPrice(net.charges)}
                          </TableCell>
                        </TableRow>
                      </>
                    ) : (
                      <TableRow>
                        <TableCell colSpan={3} className="py-6 text-center text-muted-foreground">
                          Aucune charge payée sur la période
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Sorties qui ne réduisent pas le bénéfice</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nature</TableHead>
                      <TableHead className="text-right">Sorties</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {hors.length > 0 ? (
                      hors.map((h) => (
                        <TableRow key={h.key}>
                          <TableCell>{h.label}</TableCell>
                          <TableCell className="text-right tabular-nums">{h.count}</TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {formatPrice(Number(h.amount))}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={3} className="py-6 text-center text-muted-foreground">
                          Aucune sortie de ce genre sur la période
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
