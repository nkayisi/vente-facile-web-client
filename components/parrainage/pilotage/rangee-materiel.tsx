"use client";

/**
 * La rangée « matériel » d'un tableau de bord : ce qui a été vendu et réglé,
 * ce que ça a rapporté, ce qui attend son règlement, et les appareils confiés.
 *
 * Partagée par l'administration et l'espace : les mêmes quatre chiffres, sous
 * les mêmes mots (lus dans le lexique).
 *
 * ⚠ Aucun montant n'est additionné entre devises : une ligne par devise.
 */
import { Boxes, Clock, Coins, ShoppingBag } from "lucide-react";

import { compte, montant } from "@/lib/admin/format";
import { LEXIQUE } from "@/lib/parrainage/lexique";
import { phraseAppareils } from "@/lib/parrainage/materiel";
import { evolution } from "@/lib/parrainage/periodes";
import type { MaterielPilotage, MontantCompare } from "@/lib/parrainage/types";

import { Evolution } from "./evolution";
import { TuileKpi } from "./tuile-kpi";

function lignes(liste: MontantCompare[] | undefined, precedente: string) {
  return (liste ?? []).map((m) => ({
    cle: m.currency,
    valeur: montant(m.value, m.currency),
    evolution: <Evolution lecture={evolution(m.variation, m.value, precedente)} />,
  }));
}

export function RangeeMateriel({
  materiel,
  commissions,
  precedente,
  chargement,
  titreCommissions = "Commissions sur le matériel",
}: {
  materiel: MaterielPilotage | undefined;
  /** Les commissions de source « matériel », par devise. */
  commissions: MontantCompare[] | undefined;
  precedente: string;
  chargement: boolean;
  titreCommissions?: string;
}) {
  const m = materiel;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <TuileKpi
        titre={LEXIQUE.materiel_vendu.titre}
        icone={ShoppingBag}
        chargement={chargement}
        lignes={lignes(m?.sales_settled, precedente)}
        vide="Aucune vente réglée"
        aide={m ? compte(m.sales_settled_count, "vente réglée", "ventes réglées") : undefined}
      />
      <TuileKpi titre={titreCommissions} icone={Coins} chargement={chargement} lignes={lignes(commissions, precedente)} vide="Rien sur la période" />
      <TuileKpi
        titre={LEXIQUE.a_regler.titre}
        icone={Clock}
        chargement={chargement}
        valeur={m ? String(m.awaiting_payment) : undefined}
        aide={
          m && m.awaiting_over_7_days > 0 ? (
            <span className="text-warning">dont {m.awaiting_over_7_days} depuis plus de 7 jours</span>
          ) : (
            "Leur commission attend le règlement."
          )
        }
      />
      <TuileKpi
        titre={LEXIQUE.appareils_confies.titre}
        icone={Boxes}
        chargement={chargement}
        valeur={m ? phraseAppareils(m.units_held) : undefined}
        aide={m?.stock_value.length ? `Valeur au catalogue : ${m.stock_value.map((v) => montant(v.amount, v.currency)).join(" · ")}` : undefined}
      />
    </div>
  );
}
