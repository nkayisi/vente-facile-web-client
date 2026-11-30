"use client";

/**
 * Le catalogue du matériel : les articles que le réseau vend, et leur prix
 * dans chaque devise.
 *
 * ⚠ LE PRIX EST CELUI DU CATALOGUE, JAMAIS UNE SAISIE : un vendeur choisit un
 * article et un nombre d'appareils, le prix vient d'ici et se fige sur la ligne
 * de vente. Une devise sans prix : l'article ne s'y vend pas.
 *
 * ⚠ Un article ne se supprime pas : il se RETIRE (plus proposé à la vente ni à
 * la remise), et les ventes passées le gardent.
 */
import { Package, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { MenuLigne } from "@/components/parrainage/tableau/menu-ligne";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { montant } from "@/lib/admin/format";
import { GENRES_ARTICLE } from "@/lib/parrainage/libelles";
import { phraseAppareils, prixDans } from "@/lib/parrainage/materiel";
import type { ArticleMateriel, GenreArticle, Page } from "@/lib/parrainage/types";
import { RefusParrainage, messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";

const ETATS = [
  { valeur: "true", libelle: "En vente" },
  { valeur: "false", libelle: "Retirés" },
  { valeur: "tous", libelle: "Tous" },
];

/** Les devises où un article peut avoir un prix, dans l'ordre du formulaire. */
const DEVISES = ["USD", "CDF"] as const;

function Prix({ article }: { article: ArticleMateriel }) {
  if (!article.prices.length) return <span className="text-muted-foreground">Aucun prix : ne se vend pas</span>;
  return (
    <span className="flex flex-col tabular-nums">
      {article.prices.map((p) => (
        <span key={p.currency}>{montant(p.amount, p.currency)}</span>
      ))}
    </span>
  );
}

export function OngletCatalogue() {
  const { hasPlatformPermission } = useAdminPermissions();
  const gerer = hasPlatformPermission("equipment.manage");
  const liste = useListe({ filtres: { is_active: "true" } });
  const lecture = useLecture<Page<ArticleMateriel>>("/partners/admin/materiel/articles/", liste.params, true, { garderPrecedent: true });
  const [ouvert, setOuvert] = useState<ArticleMateriel | "nouveau" | null>(null);

  const colonnes: Colonne<ArticleMateriel>[] = [
    {
      cle: "nom",
      entete: "Article",
      tri: "nom",
      rendu: (a) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{a.name}</p>
          <p className="truncate text-xs text-muted-foreground">{[a.kind_label, a.description].filter(Boolean).join(" · ")}</p>
        </div>
      ),
    },
    { cle: "prix", entete: "Prix", rendu: (a) => <Prix article={a} /> },
    {
      cle: "confie",
      entete: "Confiés au réseau",
      className: "text-right tabular-nums",
      rendu: (a) => phraseAppareils(a.held_units ?? 0),
    },
    { cle: "etat", entete: "État", rendu: (a) => (a.is_active ? <Pastille ton="succes" point>En vente</Pastille> : <Pastille>Retiré</Pastille>) },
    {
      cle: "actions",
      entete: <span className="sr-only">Actions</span>,
      className: "w-10 text-right",
      rendu: (a) =>
        gerer && <MenuLigne libelle={`Actions pour ${a.name}`} actions={[{ libelle: "Modifier", icone: Pencil, onSelect: () => setOuvert(a) }]} />,
    },
  ];

  return (
    <div className="space-y-4">
      <BarreOutils
        recherche={liste.recherche}
        onRecherche={liste.chercher}
        placeholder="Nom de l'article"
        total={lecture.data?.count}
        unite={["article", "articles"]}
        actions={
          gerer && (
            <Button onClick={() => setOuvert("nouveau")}>
              <Plus className="h-4 w-4" aria-hidden /> Nouvel article
            </Button>
          )
        }
        filtres={<PucesFiltres libelle="État de l'article" valeur={liste.filtres.is_active} onChange={(v) => liste.filtrer("is_active", v)} options={ETATS} />}
      />
      {lecture.isError ? (
        <EtatVide titre="Le catalogue n'a pas pu être lu" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Catalogue du matériel"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(a) => a.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={Package}
              titre="Aucun article"
              description="Un article et son prix par devise : c'est ce qu'un vendeur choisit, sans jamais saisir de prix."
              filtre={Boolean(liste.recherche.trim()) || liste.filtres.is_active !== "true"}
              onEffacer={liste.effacer}
            />
          }
          carte={(a) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{a.name}</p>
                  <p className="text-xs text-muted-foreground">{a.kind_label}</p>
                </div>
                {a.is_active ? <Pastille ton="succes" point>En vente</Pastille> : <Pastille>Retiré</Pastille>}
              </div>
              <div className="flex items-end justify-between gap-2 text-sm">
                <Prix article={a} />
                <span className="text-muted-foreground">{phraseAppareils(a.held_units ?? 0)} confiés</span>
              </div>
              {gerer && (
                <Button variant="outline" size="sm" onClick={() => setOuvert(a)}>
                  <Pencil className="h-4 w-4" aria-hidden /> Modifier
                </Button>
              )}
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}
      {ouvert && <DialogueArticle article={ouvert === "nouveau" ? null : ouvert} onFermer={() => setOuvert(null)} />}
    </div>
  );
}

/** Un prix saisi, « » pour aucun prix. La virgule française est acceptée. */
function lirePrix(saisie: string): string | null {
  const t = saisie.replace(/\s/g, "").replace(",", ".");
  return t === "" ? null : t;
}

function DialogueArticle({ article, onFermer }: { article: ArticleMateriel | null; onFermer: () => void }) {
  const ecrire = useEcriture<ArticleMateriel>();
  const [nom, setNom] = useState(article?.name ?? "");
  const [genre, setGenre] = useState<GenreArticle>(article?.kind ?? "terminal");
  const [description, setDescription] = useState(article?.description ?? "");
  const [actif, setActif] = useState(article?.is_active ?? true);
  const [prix, setPrix] = useState<Record<string, string>>(() =>
    Object.fromEntries(DEVISES.map((d) => [d, article ? (prixDans(article, d) ?? "") : ""])),
  );
  const champs = ecrire.error instanceof RefusParrainage ? ecrire.error.champs : undefined;

  const appeler = (methode: "POST" | "PATCH", chemin: string, corps: unknown) =>
    new Promise<boolean>((resolve) =>
      ecrire.mutate(
        { methode, chemin, corps },
        {
          onSuccess: () => resolve(true),
          onError: (e) => {
            toast.error(messageDe(e));
            resolve(false);
          },
        },
      ),
    );

  const enregistrer = async () => {
    if (!article) {
      const ok = await appeler("POST", "/partners/admin/materiel/articles/", {
        name: nom.trim(), kind: genre, description: description.trim(),
        price_usd: lirePrix(prix.USD), price_cdf: lirePrix(prix.CDF),
      });
      if (ok) {
        toast.success("Article créé.");
        onFermer();
      }
      return;
    }
    // Une modification : la fiche, puis chaque prix qui a changé (un prix vidé est retiré).
    const base = `/partners/admin/materiel/articles/${article.id}/`;
    if (!(await appeler("PATCH", base, { name: nom.trim(), kind: genre, description: description.trim(), is_active: actif }))) return;
    for (const devise of DEVISES) {
      const avant = prixDans(article, devise);
      const apres = lirePrix(prix[devise]);
      const meme = avant !== null && apres !== null ? Number(avant) === Number(apres) : avant === apres;
      if (!meme && !(await appeler("POST", `${base}prix/`, { currency: devise, amount: apres }))) return;
    }
    toast.success("Article enregistré.");
    onFermer();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !ecrire.isPending && onFermer()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{article ? "Modifier l'article" : "Nouvel article"}</DialogTitle>
          <DialogDescription>
            Le prix d&apos;une vente vient d&apos;ici et se fige sur sa ligne : changer un prix ne touche pas aux ventes passées.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void enregistrer();
          }}
        >
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="art-nom">Nom *</Label>
            <Input id="art-nom" required value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. : Terminal POS NB55" />
            {champs?.name && <p className="text-xs text-destructive">{champs.name}</p>}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Genre</Label>
            <Select value={genre} onValueChange={(v) => setGenre(v as GenreArticle)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(GENRES_ARTICLE).map(([v, l]) => (
                  <SelectItem key={v} value={v}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {DEVISES.map((devise) => (
            <div key={devise} className="space-y-1.5">
              <Label htmlFor={`art-prix-${devise}`}>Prix en {devise}</Label>
              <Input
                id={`art-prix-${devise}`}
                inputMode="decimal"
                placeholder="Vide : ne se vend pas en cette devise"
                value={prix[devise]}
                onChange={(e) => setPrix((p) => ({ ...p, [devise]: e.target.value }))}
              />
            </div>
          ))}
          {champs?.amount && <p className="text-xs text-destructive sm:col-span-2">{champs.amount}</p>}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="art-desc">Description</Label>
            <Textarea id="art-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          {article && (
            <div className="flex items-start justify-between gap-4 rounded-lg border p-3 sm:col-span-2">
              <div>
                <Label htmlFor="art-actif">En vente</Label>
                <p className="text-xs text-muted-foreground">Retiré, il ne se remet plus à personne ; les appareils déjà confiés se vendent et se reprennent encore.</p>
              </div>
              <Switch id="art-actif" checked={actif} onCheckedChange={setActif} />
            </div>
          )}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onFermer} disabled={ecrire.isPending}>
              Annuler
            </Button>
            <Button type="submit" disabled={ecrire.isPending || !nom.trim()}>
              {ecrire.isPending && <Spinner />}
              {article ? "Enregistrer" : "Créer l'article"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
