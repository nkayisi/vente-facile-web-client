"use client";

/**
 * Péremptions : les lots périmés, ceux qui approchent de leur date, et la
 * marchandise périssable qui n'en a pas.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LE STOCK NE BOUGE JAMAIS TOUT SEUL (décision du 2026-12-09).            │
 * │                                                                          │
 * │ Un lot périmé reste dans le rayon et dans le stock tant que personne ne  │
 * │ le retire : il ne se VEND plus (le comptoir et le serveur le refusent),  │
 * │ mais le sortir est un geste du marchand, ici, lot par lot.               │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * `?lot=<id>` (le lien d'une alerte) ouvre l'onglet de ce lot, filtré sur son
 * article, et le met en évidence.
 */

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarClock, CalendarPlus, Loader2, PackageX, Pencil, Search } from "lucide-react";
import {
  dateFrDuJour, joursRestants, phraseJoursRestants,
  type EtatPeremption,
} from "@vente-facile/core";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataPagination } from "@/components/shared/DataPagination";
import { ExportMenu } from "@/components/shared/ExportMenu";
import { PerimeterFilters, type PerimeterValue } from "@/components/filters/perimeter-filters";
import { useOrganization } from "@/components/auth/organization-checker";
import { usePermissions } from "@/components/auth/permissions-provider";
import { usePerimeter } from "@/hooks/use-perimeter";
import {
  DialogueCorrection, DialogueDatation, DialogueRetrait,
} from "@/components/stock/peremptions/dialogues-lot";
import {
  exportLots, getLot, getLots, getPartsSansDate,
  type EtatLot, type FiltresLots, type PartSansDate, type StockBatch,
} from "@/actions/stock.actions";
import { jourISO } from "@/lib/stock/nombres";

type Onglet = EtatLot | "tous";

const ONGLETS: { valeur: Onglet; libelle: string }[] = [
  { valeur: "perime", libelle: "Périmés" },
  { valeur: "bientot", libelle: "Bientôt" },
  { valeur: "sans_date", libelle: "Sans date" },
  { valeur: "tous", libelle: "Tous les lots" },
];

const PAR_PAGE = 20;

const TON: Record<EtatPeremption, string> = {
  perime: "bg-destructive/10 text-destructive",
  bientot: "bg-warning/15 text-warning",
  ok: "bg-success/15 text-success",
  sans_date: "bg-muted text-muted-foreground",
};

export default function PeremptionsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-96 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <Peremptions />
    </Suspense>
  );
}

function Peremptions() {
  const { data: session } = useSession();
  const router = useRouter();
  const parametres = useSearchParams();
  const { organization } = useOrganization();
  const { hasPermission } = usePermissions();
  const client = useQueryClient();
  const jeton = session?.accessToken;
  const organisation = organization?.id;

  const [onglet, setOnglet] = useState<Onglet>("perime");
  const [recherche, setRecherche] = useState("");
  const [rechercheDifferee, setRechercheDifferee] = useState("");
  const [article, setArticle] = useState<{ id: string; nom: string } | null>(null);
  const [enEvidence, setEnEvidence] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [perimetreChoisi, setPerimetreChoisi] = useState<PerimeterValue>({ warehouse: null, user: null });
  const perimetre = usePerimeter();
  const effectif = perimetre.effective({ warehouse: perimetreChoisi.warehouse ?? undefined });

  const [retrait, setRetrait] = useState<StockBatch | null>(null);
  const [correction, setCorrection] = useState<StockBatch | null>(null);
  const [datation, setDatation] = useState<PartSansDate | null>(null);

  const peutRetirer = hasPermission("stock_movements.create");
  const peutDater = hasPermission("stock_movements.create");
  const peutCorriger = hasPermission("stock.adjust");
  const aujourdhui = jourISO();

  useEffect(() => {
    const minuteur = setTimeout(() => setRechercheDifferee(recherche.trim()), 350);
    return () => clearTimeout(minuteur);
  }, [recherche]);

  // Le lien d'une alerte : on lit le lot, puis on ouvre SON onglet, filtré sur
  // son article, avec la ligne en évidence.
  const lotDemande = parametres.get("lot");
  useEffect(() => {
    if (!lotDemande || !jeton || !organisation) return;
    let annule = false;
    void getLot(jeton, organisation, lotDemande).then((r) => {
      if (annule || !r.success || !r.data) return;
      const lot = r.data;
      // Seuls « Périmés » et « Bientôt » sont des onglets de lot ; un lot en
      // date (`ok`) n'en a pas, et l'y poser laissait la page sans onglet actif.
      setOnglet(lot.etat === "perime" || lot.etat === "bientot" ? lot.etat : "tous");
      setArticle({ id: lot.product, nom: lot.product_name });
      setEnEvidence(lot.id);
      setPage(1);
    });
    return () => {
      annule = true;
    };
  }, [lotDemande, jeton, organisation]);

  const filtres: FiltresLots = {
    warehouse: effectif.warehouse ?? undefined,
    product: article?.id,
    search: rechercheDifferee || undefined,
  };

  const lots = useQuery({
    queryKey: ["lots", organisation, onglet, filtres, page],
    enabled: Boolean(jeton && organisation) && onglet !== "sans_date",
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const r = await getLots(jeton!, organisation!, {
        ...filtres,
        etat: onglet === "tous" ? undefined : onglet,
        page,
        page_size: PAR_PAGE,
      });
      if (!r.success || !r.data) throw new Error(r.message ?? "Impossible de lire les lots.");
      return r.data;
    },
  });

  const sansDate = useQuery({
    queryKey: ["parts-sans-date", organisation, filtres, page],
    enabled: Boolean(jeton && organisation) && onglet === "sans_date",
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const r = await getPartsSansDate(jeton!, organisation!, { ...filtres, page, page_size: PAR_PAGE });
      if (!r.success || !r.data) throw new Error(r.message ?? "Impossible de lire la marchandise sans date.");
      return r.data;
    },
  });

  // Les compteurs des onglets, au même périmètre : une seule ligne demandée.
  const compteurs = useQuery({
    queryKey: ["lots-compteurs", organisation, filtres],
    enabled: Boolean(jeton && organisation),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [perime, bientot, parts] = await Promise.all([
        getLots(jeton!, organisation!, { ...filtres, etat: "perime", page_size: 1 }),
        getLots(jeton!, organisation!, { ...filtres, etat: "bientot", page_size: 1 }),
        getPartsSansDate(jeton!, organisation!, { ...filtres, page_size: 1 }),
      ]);
      return {
        perime: perime.data?.count ?? null,
        bientot: bientot.data?.count ?? null,
        sans_date: parts.data?.count ?? null,
      } as Partial<Record<Onglet, number | null>>;
    },
  });

  const rafraichir = () => {
    void client.invalidateQueries({ queryKey: ["lots"] });
    void client.invalidateQueries({ queryKey: ["parts-sans-date"] });
    void client.invalidateQueries({ queryKey: ["lots-compteurs"] });
  };

  const filtrer = (geste: () => void) => {
    geste();
    setPage(1);
  };

  const enCours = onglet === "sans_date" ? sansDate : lots;
  const total = enCours.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAR_PAGE));

  const cibleExport = useMemo(
    () =>
      jeton && organisation
        ? [
            {
              key: `lots-${onglet}`,
              label: ONGLETS.find((o) => o.valeur === onglet)?.libelle ?? "Lots",
              run: (format: Parameters<typeof exportLots>[2]) =>
                exportLots(jeton, organisation, format, {
                  ...filtres,
                  etat: onglet === "tous" ? undefined : onglet,
                }),
            },
          ]
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [jeton, organisation, onglet, filtres.warehouse, filtres.product, filtres.search]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" aria-label="Revenir à la gestion de stock" onClick={() => router.push("/dashboard/stock")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Péremptions</h1>
            <p className="text-sm text-muted-foreground">Lots périmés, à surveiller, et marchandise sans date</p>
          </div>
        </div>
        <div className="self-start">
          <ExportMenu targets={cibleExport} disabled={total === 0} />
        </div>
      </div>

      <Tabs value={onglet} onValueChange={(v) => filtrer(() => setOnglet(v as Onglet))}>
        <div className="overflow-x-auto">
          <TabsList className="w-max">
            {ONGLETS.map((o) => {
              const n = compteurs.data?.[o.valeur];
              return (
                <TabsTrigger key={o.valeur} value={o.valeur}>
                  {o.libelle}
                  {typeof n === "number" && n > 0 && (
                    <span className="ml-1.5 tabular-nums text-muted-foreground">{n}</span>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>
      </Tabs>

      <Card>
        <CardContent className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative w-full lg:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Article, code ou numéro de lot..."
              value={recherche}
              onChange={(e) => filtrer(() => setRecherche(e.target.value))}
              className="pl-9"
            />
          </div>
          <PerimeterFilters
            value={perimetreChoisi}
            onChange={(v) => filtrer(() => setPerimetreChoisi(v))}
            withUser={false}
          />
          {article && (
            <Badge variant="secondary" className="gap-1 self-start lg:self-center">
              {article.nom}
              <button
                type="button"
                aria-label={`Retirer le filtre ${article.nom}`}
                className="ml-1 rounded-sm px-1 hover:bg-muted"
                onClick={() => filtrer(() => {
                  setArticle(null);
                  setEnEvidence(null);
                })}
              >
                ×
              </button>
            </Badge>
          )}
        </CardContent>
      </Card>

      {enCours.isError ? (
        <Card>
          <CardContent className="py-6">
            <p className="text-sm text-destructive">{(enCours.error as Error).message}</p>
          </CardContent>
        </Card>
      ) : enCours.isPending ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : onglet === "sans_date" ? (
        <TableSansDate
          parts={sansDate.data?.results ?? []}
          peutDater={peutDater}
          onDater={setDatation}
        />
      ) : (
        <TableLots
          lots={lots.data?.results ?? []}
          onglet={onglet}
          aujourdhui={aujourdhui}
          enEvidence={enEvidence}
          peutRetirer={peutRetirer}
          peutCorriger={peutCorriger}
          onRetirer={setRetrait}
          onCorriger={setCorrection}
        />
      )}

      {pages > 1 && (
        <DataPagination
          currentPage={page}
          totalPages={pages}
          onPageChange={setPage}
          hasNext={page < pages}
          hasPrevious={page > 1}
        />
      )}

      {jeton && organisation && retrait && (
        <DialogueRetrait lot={retrait} jeton={jeton} organisation={organisation}
          onFait={rafraichir} onFermer={() => setRetrait(null)} />
      )}
      {jeton && organisation && correction && (
        <DialogueCorrection lot={correction} jeton={jeton} organisation={organisation}
          onFait={rafraichir} onFermer={() => setCorrection(null)} />
      )}
      {jeton && organisation && datation && (
        <DialogueDatation part={datation} jeton={jeton} organisation={organisation}
          onFait={rafraichir} onFermer={() => setDatation(null)} />
      )}
    </div>
  );
}

const VIDE: Record<Onglet, string> = {
  perime: "Aucun lot périmé en rayon.",
  bientot: "Aucun lot n'approche de sa date.",
  sans_date: "Toute la marchandise périssable porte une date.",
  ok: "Aucun lot en date.",
  tous: "Aucun lot.",
};

function TableLots({
  lots, onglet, aujourdhui, enEvidence, peutRetirer, peutCorriger, onRetirer, onCorriger,
}: {
  lots: StockBatch[];
  onglet: Onglet;
  aujourdhui: string;
  enEvidence: string | null;
  peutRetirer: boolean;
  peutCorriger: boolean;
  onRetirer: (lot: StockBatch) => void;
  onCorriger: (lot: StockBatch) => void;
}) {
  if (lots.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <CalendarClock className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">{VIDE[onglet]}</p>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card className="py-0">
      <CardContent className="p-0">
        {/* Sur un téléphone, une carte par lot : un tableau y cacherait les gestes. */}
        <ul className="divide-y md:hidden">
          {lots.map((lot) => (
            <li key={lot.id} className={`space-y-2 p-4 ${enEvidence === lot.id ? "bg-warning/10" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{lot.product_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {lot.warehouse_name}
                    {lot.warehouse_is_active === false && " (inactif)"}
                    <span className="ml-2 font-mono">{lot.batch_number}</span>
                  </p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">{lot.quantity_display || lot.quantity}</p>
              </div>
              <Peremption lot={lot} aujourdhui={aujourdhui} />
              <GestesDuLot
                lot={lot}
                peutRetirer={peutRetirer}
                peutCorriger={peutCorriger}
                onRetirer={onRetirer}
                onCorriger={onCorriger}
                className="justify-start"
              />
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40">
              <tr className="text-left">
                <th className="px-4 py-3 font-medium">Article</th>
                <th className="px-4 py-3 font-medium">Entrepôt</th>
                <th className="px-4 py-3 font-medium">Lot</th>
                <th className="px-4 py-3 font-medium">Péremption</th>
                <th className="px-4 py-3 text-right font-medium">Quantité</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {lots.map((lot) => (
                <tr
                  key={lot.id}
                  className={`border-b last:border-0 ${enEvidence === lot.id ? "bg-warning/10" : ""}`}
                >
                  <td className="px-4 py-3">
                    <p className="font-medium">{lot.product_name}</p>
                    {lot.product_sku && <p className="text-xs text-muted-foreground">{lot.product_sku}</p>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {lot.warehouse_name}
                    {lot.warehouse_is_active === false && " (inactif)"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{lot.batch_number}</td>
                  <td className="px-4 py-3">
                    <Peremption lot={lot} aujourdhui={aujourdhui} colonne />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {lot.quantity_display || lot.quantity}
                  </td>
                  <td className="px-4 py-3">
                    <GestesDuLot
                      lot={lot}
                      peutRetirer={peutRetirer}
                      peutCorriger={peutCorriger}
                      onRetirer={onRetirer}
                      onCorriger={onCorriger}
                      className="justify-end"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function TableSansDate({
  parts, peutDater, onDater,
}: {
  parts: PartSansDate[];
  peutDater: boolean;
  onDater: (part: PartSansDate) => void;
}) {
  if (parts.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <CalendarClock className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">{VIDE.sans_date}</p>
        </CardContent>
      </Card>
    );
  }
  const bouton = (part: PartSansDate) =>
    peutDater ? (
      <Button
        size="sm"
        variant="outline"
        disabled={!part.warehouse_is_active}
        onClick={() => onDater(part)}
      >
        <CalendarPlus className="h-3.5 w-3.5" />
        Renseigner les dates
      </Button>
    ) : null;
  return (
    <Card className="py-0">
      <CardContent className="p-0">
        <ul className="divide-y md:hidden">
          {parts.map((part) => (
            <li key={`${part.product}-${part.variant ?? ""}-${part.warehouse}`} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">
                    {part.product_name}
                    {part.variant_name ? ` · ${part.variant_name}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {part.warehouse_name}
                    {!part.warehouse_is_active && " (inactif)"}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold tabular-nums">{part.quantity_display}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">sur {part.stock_display}</p>
                </div>
              </div>
              {bouton(part)}
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40">
              <tr className="text-left">
                <th className="px-4 py-3 font-medium">Article</th>
                <th className="px-4 py-3 font-medium">Entrepôt</th>
                <th className="px-4 py-3 text-right font-medium">Sans date</th>
                <th className="px-4 py-3 text-right font-medium">Stock</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((part) => (
                <tr key={`${part.product}-${part.variant ?? ""}-${part.warehouse}`} className="border-b last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-medium">
                      {part.product_name}
                      {part.variant_name ? ` · ${part.variant_name}` : ""}
                    </p>
                    {part.product_sku && <p className="text-xs text-muted-foreground">{part.product_sku}</p>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {part.warehouse_name}
                    {!part.warehouse_is_active && " (inactif)"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{part.quantity_display}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{part.stock_display}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end">{bouton(part)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

/** La date d'un lot, et ce qu'il lui reste. */
function Peremption({ lot, aujourdhui, colonne = false }: { lot: StockBatch; aujourdhui: string; colonne?: boolean }) {
  const etat: EtatPeremption = lot.etat ?? "sans_date";
  const reste = lot.expiry_date ? joursRestants(lot.expiry_date, aujourdhui) : null;
  return (
    <div className={colonne ? "flex flex-col gap-1" : "flex flex-wrap items-center gap-2"}>
      {lot.expiry_date && <span className="tabular-nums">{dateFrDuJour(lot.expiry_date)}</span>}
      {reste !== null ? (
        <Badge variant="secondary" className={`w-fit ${TON[etat]}`}>
          {phraseJoursRestants(reste)}
        </Badge>
      ) : (
        <Badge variant="secondary" className={`w-fit ${TON.sans_date}`}>Sans date</Badge>
      )}
    </div>
  );
}

/** Corriger et retirer : fermés sur un entrepôt désactivé. */
function GestesDuLot({
  lot, peutRetirer, peutCorriger, onRetirer, onCorriger, className = "",
}: {
  lot: StockBatch;
  peutRetirer: boolean;
  peutCorriger: boolean;
  onRetirer: (lot: StockBatch) => void;
  onCorriger: (lot: StockBatch) => void;
  className?: string;
}) {
  if (!peutRetirer && !peutCorriger) return null;
  const inactif = lot.warehouse_is_active === false;
  return (
    <div className={`flex gap-2 ${className}`}>
      {peutCorriger && (
        <Button size="sm" variant="outline" disabled={inactif} onClick={() => onCorriger(lot)}>
          <Pencil className="h-3.5 w-3.5" />
          Corriger
        </Button>
      )}
      {peutRetirer && (
        <Button
          size="sm"
          variant={lot.etat === "perime" ? "destructive" : "outline"}
          disabled={inactif}
          onClick={() => onRetirer(lot)}
        >
          <PackageX className="h-3.5 w-3.5" />
          Retirer
        </Button>
      )}
    </div>
  );
}
