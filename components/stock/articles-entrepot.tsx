"use client";

/**
 * L'onglet « Articles » d'une fiche entrepôt : ce qu'il vend, avec ou sans
 * stock, page par page, et les trois gestes de son assortiment (ajouter,
 * retirer, copier depuis un autre entrepôt).
 *
 * Les règles (droit, blocages d'un retrait, restauration d'une ligne retirée)
 * vivent au serveur, dans `apps/inventory/assortiment.py`. Un retrait refusé
 * revient NOMMÉ, et c'est ce message qui est montré.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Loader2, Package, Search } from "lucide-react";

import { getProducts, makeProductAvailable, withdrawProduct, type Product } from "@/actions/products.actions";
import { copyWarehouseAssortment } from "@/actions/stock.actions";
import { useOrganization } from "@/components/auth/organization-checker";
import { DataPagination } from "@/components/shared/DataPagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SearchableSelectAsync } from "@/components/ui/searchable-select-async";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEntrepots } from "@/hooks/use-entrepots";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { pluriel } from "@/lib/accord";
import { formatDecimal } from "@/lib/format";
import { createProductSearchHandler } from "@/lib/product-search";
import { libelleEntrepot } from "@/lib/stock/entrepots";

const PAR_PAGE = 20;

export function ArticlesEntrepot({
  warehouseId,
  peutGerer,
}: {
  warehouseId: string;
  /** Le droit de gérer l'assortiment ET cet entrepôt parmi ceux où l'on agit. */
  peutGerer: boolean;
}) {
  const { data: session } = useSession();
  const { organization } = useOrganization();
  const queryClient = useQueryClient();
  const jeton = session?.accessToken ?? "";
  const orgId = organization?.id ?? "";

  const [page, setPage] = useState(1);
  const [recherche, setRecherche] = useState("");
  const terme = useDebouncedValue(recherche.trim(), 350);
  const [retrait, setRetrait] = useState<string | null>(null);
  const [copieOuverte, setCopieOuverte] = useState(false);
  // Chaque geste change ce qui reste à AJOUTER : la liste du sélecteur est
  // relue à sa prochaine ouverture, sans quoi l'article qu'on vient d'ajouter
  // y restait proposé, et celui qu'on vient de retirer n'y revenait pas.
  const [versionAAjouter, setVersionAAjouter] = useState(0);

  const cle = ["articles-entrepot", orgId, warehouseId] as const;
  const liste = useQuery({
    queryKey: [...cle, page, terme],
    queryFn: async () => {
      const r = await getProducts(jeton, orgId, {
        warehouse: warehouseId,
        page,
        page_size: PAR_PAGE,
        ...(terme ? { search: terme } : {}),
      });
      if (!r.success || !r.data) throw new Error(r.message);
      return r.data;
    },
    enabled: Boolean(jeton && orgId),
    placeholderData: keepPreviousData,
  });

  const relire = () => {
    setVersionAAjouter((v) => v + 1);
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: cle }),
      queryClient.invalidateQueries({ queryKey: ["assortiment-resume"] }),
      queryClient.invalidateQueries({ queryKey: ["disponibilite-article"] }),
    ]);
  };

  // Les articles que cet entrepôt ne vend PAS encore, page par page.
  const chercherAAjouter = useMemo(
    () =>
      jeton && orgId
        ? createProductSearchHandler(jeton, orgId, {
            perimetre: { horsAssortiment: warehouseId },
            formatLabel: (p) => (p.sku ? `${p.name} (${p.sku})` : p.name),
          })
        : async () => [],
    [jeton, orgId, warehouseId],
  );

  const ajouter = async (productId: string, nom: string) => {
    const r = await makeProductAvailable(jeton, orgId, productId, [warehouseId]);
    if (!r.success) {
      toast.error(r.message || "Le geste n'a pas pu être enregistré");
      return;
    }
    toast.success(`${nom} est disponible ici`);
    await relire();
  };

  const retirer = async (p: Product) => {
    setRetrait(p.id);
    try {
      const r = await withdrawProduct(jeton, orgId, p.id, [warehouseId]);
      const refus = r.data?.refus ?? r.refus ?? [];
      if (refus.length > 0) toast.error(refus.map((x) => x.message).join(" "));
      else if (!r.success) toast.error(r.message || "Le retrait n'a pas pu être enregistré");
      else toast.success(`${p.name} est retiré`);
      await relire();
    } finally {
      setRetrait(null);
    }
  };

  const d = liste.data;
  const totalPages = d ? Math.max(1, Math.ceil(d.count / PAR_PAGE)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={recherche}
            onChange={(e) => {
              setRecherche(e.target.value);
              setPage(1);
            }}
            placeholder="Chercher un article de cet entrepôt"
            aria-label="Chercher un article de cet entrepôt"
            className="pl-9"
          />
        </div>
        {peutGerer ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full md:w-72">
              <SearchableSelectAsync
                value={null}
                onValueChange={() => {}}
                onSelectOption={(o) => void ajouter(o.value, o.label)}
                onSearch={chercherAAjouter}
                resetKey={`${warehouseId}:${versionAAjouter}`}
                placeholder="Ajouter un article"
                searchPlaceholder="Nom, code ou code-barres"
                emptyMessage="Aucun article à ajouter"
              />
            </div>
            <Button type="button" variant="outline" onClick={() => setCopieOuverte(true)}>
              <Copy />
              Copier d&apos;un entrepôt
            </Button>
          </div>
        ) : null}
      </div>

      <Card className="overflow-hidden p-0">
        <CardContent className="p-0">
          {liste.isLoading ? (
            <p className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Chargement des articles…
            </p>
          ) : !d || d.results.length === 0 ? (
            <div className="p-8 text-center">
              <Package className="mx-auto mb-3 size-10 text-muted-foreground/40" />
              <p className="font-medium">
                {terme ? "Aucun article ne correspond" : "Aucun article disponible ici"}
              </p>
            </div>
          ) : (
            <ul className={liste.isFetching ? "divide-y opacity-60 transition-opacity" : "divide-y"}>
              {d.results.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/dashboard/products/${p.id}`} className="truncate font-medium hover:underline">
                      {p.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{p.sku}</p>
                  </div>
                  {p.track_inventory ? (
                    <span className="text-sm font-medium tabular-nums">
                      {p.stock_display?.trim() || formatDecimal(p.stock_quantity ?? 0)}
                    </span>
                  ) : null}
                  {peutGerer ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={retrait !== null}
                      onClick={() => void retirer(p)}
                    >
                      {retrait === p.id ? <Loader2 className="animate-spin" /> : null}
                      Retirer
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {d && totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground tabular-nums">
            {pluriel(d.count, "article", "articles")}
          </span>
          <DataPagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
            hasNext={Boolean(d.next)}
            hasPrevious={Boolean(d.previous)}
          />
        </div>
      ) : null}

      {copieOuverte ? (
        <CopieAssortiment
          warehouseId={warehouseId}
          onClose={() => setCopieOuverte(false)}
          onCopie={async (depuis) => {
            const r = await copyWarehouseAssortment(jeton, orgId, warehouseId, depuis);
            if (!r.success || !r.data) {
              toast.error(r.message || "L'assortiment n'a pas pu être copié");
              return false;
            }
            toast.success(`${pluriel(r.data.ajoutes, "article ajouté", "articles ajoutés")}`);
            await relire();
            return true;
          }}
        />
      ) : null}
    </div>
  );
}

function CopieAssortiment({
  warehouseId,
  onClose,
  onCopie,
}: {
  warehouseId: string;
  onClose: () => void;
  onCopie: (depuis: string) => Promise<boolean>;
}) {
  const { tous } = useEntrepots({ liste: true });
  const sources = tous.filter((w) => w.id !== warehouseId);
  const [depuis, setDepuis] = useState("");
  const [envoi, setEnvoi] = useState(false);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-1 sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Copier les articles d&apos;un entrepôt</DialogTitle>
        </DialogHeader>
        <Select value={depuis} onValueChange={setDepuis}>
          <SelectTrigger className="w-full" aria-label="Entrepôt à copier">
            <SelectValue placeholder="Choisir l'entrepôt à copier" />
          </SelectTrigger>
          <SelectContent>
            {sources.map((w) => (
              <SelectItem key={w.id} value={w.id}>
                {libelleEntrepot(w, "lecture")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={envoi}>
            Annuler
          </Button>
          <Button
            type="button"
            disabled={!depuis || envoi}
            onClick={async () => {
              setEnvoi(true);
              try {
                if (await onCopie(depuis)) onClose();
              } finally {
                setEnvoi(false);
              }
            }}
          >
            {envoi ? <Loader2 className="animate-spin" /> : <Copy />}
            Copier
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
