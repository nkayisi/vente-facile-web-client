"use client";

/**
 * Rubriques de caisse : types d'entrée et catégories de dépense.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ CETTE PAGE N'EXISTAIT PAS, ET SES ACTIONS DORMAIENT DEPUIS TOUJOURS.    │
 * │                                                                          │
 * │ `updateIncomeCategory` et `updateExpenseCategory` étaient écrites, sans  │
 * │ le moindre appelant : une rubrique mal orthographiée restait fausse pour │
 * │ toujours, sur tous les écrans et dans tous les rapports. Et il n'y avait │
 * │ AUCUNE gestion des types d'entrée - seulement le mini-champ en ligne du  │
 * │ dialogue « Nouvelle entrée », qui ne sait que créer, et qu'un nom.       │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ ON DÉSACTIVE, ON NE SUPPRIME PAS.                                       │
 * │                                                                          │
 * │ `ExpenseCategory` est `PROTECT`-référencée par `Expense` : supprimer une │
 * │ rubrique employée lève `ProtectedError`, donc un 500 - et toute rubrique │
 * │ qui vaut la peine d'être gérée est employée. `IncomeCategory` est        │
 * │ `SET_NULL` et orphelinerait l'historique EN SILENCE. Enfin, aucune des   │
 * │ deux tables n'émet de pierre tombale au tirage : une suppression ici     │
 * │ n'atteindrait jamais un terminal, où la rubrique resterait proposée à la │
 * │ saisie, pour toujours. `is_active` fait ce qu'on attend sans les dégâts. │
 * └──────────────────────────────────────────────────────────────────────────┘
 */

import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { ArrowLeft, Lightbulb, Loader2, Pencil, Plus, Search, Tag } from "lucide-react";
import { toast } from "sonner";
import {
  NATURE_CHARGE,
  NATURES_DEPENSE,
  estUneCharge,
  libelleNature,
  natureAEnvoyer,
  type NatureDepense,
} from "@vente-facile/core";

import {
  getIncomeCategories,
  createIncomeCategory,
  updateIncomeCategory,
  getExpenseCategories,
  createExpenseCategory,
  updateExpenseCategory,
  IncomeCategory,
  ExpenseCategory,
} from "@/actions/cashbook.actions";
import { useOrganization } from "@/components/auth/organization-checker";
import { usePermissions } from "@/components/auth/permissions-provider";
import { PlusQueLaListe } from "@/components/shared/plus-que-la-liste";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Les deux familles se gèrent pareil : une seule page, deux onglets. */
type Genre = "expense" | "income";

/** Ce qu'un formulaire porte, quelle que soit la famille. */
interface Formulaire {
  name: string;
  description: string;
  color: string;
  is_active: boolean;
  budget_monthly: string;
  /** Catégories de dépense seulement : ce qu'elle fait au bénéfice. */
  nature: NatureDepense;
}

/** Le plafond du serveur (`max_page_size`) : au-delà, la page demande de préciser. */
const TAILLE_PAGE = 200;

/** Les trois listes de la page : une écriture les invalide ensemble. */
const CLE_RUBRIQUES = "rubriques-caisse";

const COULEUR_DEFAUT: Record<Genre, string> = {
  income: "#10B981",
  expense: "#6B7280",
};

function vide(genre: Genre): Formulaire {
  return {
    name: "",
    description: "",
    color: COULEUR_DEFAUT[genre],
    is_active: true,
    budget_monthly: "",
    nature: NATURE_CHARGE,
  };
}

/** Une rubrique, quelle que soit sa famille. */
type Rubrique = (IncomeCategory | ExpenseCategory) & {
  budget_monthly?: string;
  movement_count?: number;
  expense_count?: number;
};

export default function CashbookCategoriesPage() {
  const { data: session } = useSession();
  const { organization } = useOrganization();
  const { hasPermission } = usePermissions();
  // ⚠ Le jeton est extrait AVANT les rappels : lire `session?.accessToken`
  // dans un corps mémoïsé y fait entrer `session` entier.
  const jeton = session?.accessToken;
  const orgId = organization?.id;
  const peutGerer = hasPermission("cashbook.manage_categories");

  const [genre, setGenre] = useState<Genre>("expense");
  const [recherche, setRecherche] = useState("");
  // ┌────────────────────────────────────────────────────────────────────┐
  // │ LA RECHERCHE SE FAIT AU SERVEUR, SUR TOUTES LES RUBRIQUES.          │
  // │                                                                    │
  // │ La page lisait la première page (20) de chaque famille puis filtrait│
  // │ dans le navigateur : la vingt et unième rubrique n'apparaissait     │
  // │ nulle part, donc ne se renommait ni ne se désactivait.             │
  // └────────────────────────────────────────────────────────────────────┘
  const rechercheServeur = useDebouncedValue(recherche.trim(), 350);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [dialogue, setDialogue] = useState<{ cible: Rubrique | null } | null>(null);
  const [tranche, setTranche] = useState<string | null>(null);
  const [form, setForm] = useState<Formulaire>(vide("expense"));

  // ┌────────────────────────────────────────────────────────────────────┐
  // │ TROIS REQUÊTES, ET LA LISTE RESTE PENDANT LA RECHERCHE.            │
  // │                                                                    │
  // │ `keepPreviousData` garde la liste d'avant tant que la nouvelle      │
  // │ arrive : un état de chargement remis à vrai à chaque frappe         │
  // │ remplacerait la carte par un squelette, le champ se démonterait et  │
  // │ PERDRAIT LE FOCUS. `isPending` ne vaut donc que pour le premier     │
  // │ chargement, `isFetching` pour les suivants.                         │
  // │                                                                    │
  // │ Les PROPOSITIONS du serveur se lisent à part, sans recherche ni     │
  // │ pagination de la liste : une proposition cachée par un filtre ne    │
  // │ serait jamais vue. Elles ne repartent plus à chaque frappe.         │
  // └────────────────────────────────────────────────────────────────────┘
  const queryClient = useQueryClient();
  const pret = Boolean(jeton && orgId);
  const filtres = { search: rechercheServeur || undefined, page_size: TAILLE_PAGE };
  const requeteDepenses = useQuery({
    queryKey: [CLE_RUBRIQUES, orgId, "expense", rechercheServeur],
    enabled: pret,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const r = await getExpenseCategories(jeton as string, orgId as string, filtres);
      if (!r.success || !r.data) throw new Error(r.error || "Les catégories n'ont pas pu être chargées.");
      return r.data;
    },
  });
  const requeteEntrees = useQuery({
    queryKey: [CLE_RUBRIQUES, orgId, "income", rechercheServeur],
    enabled: pret,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const r = await getIncomeCategories(jeton as string, orgId as string, filtres);
      if (!r.success || !r.data) throw new Error(r.error || "Les types d'entrée n'ont pas pu être chargés.");
      return r.data;
    },
  });
  const requetePropositions = useQuery({
    queryKey: [CLE_RUBRIQUES, orgId, "a-confirmer"],
    enabled: pret,
    queryFn: async () => {
      const r = await getExpenseCategories(jeton as string, orgId as string, {
        a_confirmer: true,
        page_size: TAILLE_PAGE,
      });
      if (!r.success || !r.data) throw new Error(r.error || "Les propositions n'ont pas pu être chargées.");
      return r.data.results ?? [];
    },
  });

  /** Relit les trois listes, après une écriture. */
  const recharger = () => queryClient.invalidateQueries({ queryKey: [CLE_RUBRIQUES, orgId] });

  const requete = genre === "expense" ? requeteDepenses : requeteEntrees;
  const rubriques: Rubrique[] = requete.data?.results ?? [];
  const propositions: ExpenseCategory[] = requetePropositions.data ?? [];
  const isLoading = requete.isPending;
  const isFetching = requete.isFetching;
  const totalServeur = requete.data?.count ?? null;
  const totalDuGenre = totalServeur ?? rubriques.length;

  const ouvrir = (cible: Rubrique | null) => {
    setForm(
      cible
        ? {
            name: cible.name,
            description: cible.description ?? "",
            color: cible.color || COULEUR_DEFAUT[genre],
            is_active: cible.is_active,
            budget_monthly: (cible as ExpenseCategory).budget_monthly ?? "",
            nature: (cible as ExpenseCategory).nature ?? NATURE_CHARGE,
          }
        : vide(genre)
    );
    setDialogue({ cible });
  };

  /** Crée ou modifie la rubrique du dialogue, dans sa famille. */
  function ecrire(jeton: string, orgId: string, cible: Rubrique | null) {
    const commun = {
      name: form.name.trim(),
      description: form.description.trim(),
      color: form.color,
      is_active: form.is_active,
    };
    if (genre === "income") {
      return cible
        ? updateIncomeCategory(jeton, orgId, cible.id, commun)
        : createIncomeCategory(jeton, orgId, commun);
    }
    const budget = form.budget_monthly ? { budget_monthly: form.budget_monthly } : {};
    if (!cible) {
      return createExpenseCategory(jeton, orgId, { ...commun, ...budget, nature: form.nature });
    }
    // ⚠ En modification, la nature ne part que si elle a CHANGÉ : la renvoyer
    // à chaque renommage trancherait une proposition que personne n'a vue.
    const nature = natureAEnvoyer((cible as ExpenseCategory).nature, form.nature);
    return updateExpenseCategory(jeton, orgId, cible.id, {
      ...commun,
      ...budget,
      ...(nature ? { nature } : {}),
    });
  }

  const enregistrer = async () => {
    if (!jeton || !orgId || !dialogue) return;
    if (!form.name.trim()) {
      toast.error("Le nom est requis");
      return;
    }
    setIsSubmitting(true);
    try {
      const cible = dialogue.cible;
      const res = await ecrire(jeton, orgId, cible);
      if (!res.success) {
        // Le serveur oppose l'unicité du nom en `__iexact` : son message est
        // plus précis que tout ce qu'on pourrait deviner ici.
        toast.error(res.error || "Enregistrement impossible");
        return;
      }
      toast.success(cible ? "Rubrique mise à jour" : "Rubrique créée");
      setDialogue(null);
      await recharger();
    } finally {
      setIsSubmitting(false);
    }
  };

  /** Trancher une proposition : la nature part TOUJOURS, c'est la réponse. */
  const trancher = async (categorie: ExpenseCategory, nature: NatureDepense) => {
    if (!jeton || !orgId) return;
    setTranche(categorie.id);
    try {
      const res = await updateExpenseCategory(jeton, orgId, categorie.id, { nature });
      if (!res.success) {
        toast.error(res.error || "Enregistrement impossible");
        return;
      }
      toast.success(`${categorie.name} : ${libelleNature(nature)}`);
      await recharger();
    } finally {
      setTranche(null);
    }
  };

  const singulier = genre === "expense" ? "catégorie de dépense" : "type d'entrée";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/cashbook/expenses">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold">Rubriques de caisse</h1>
            <p className="text-muted-foreground text-sm mt-1">
              Types d&apos;entrée et catégories de dépense
            </p>
          </div>
        </div>
        {peutGerer ? (
          <Button
            size="sm"
            className="w-full md:w-auto"
            onClick={() => ouvrir(null)}
          >
            <Plus className="h-4 w-4 mr-2" />
            Nouvelle rubrique
          </Button>
        ) : null}
      </div>

      <Tabs
        value={genre}
        onValueChange={(v) => {
          setGenre(v as Genre);
          setRecherche("");
        }}
      >
        <TabsList>
          <TabsTrigger value="expense">Catégories de dépense</TabsTrigger>
          <TabsTrigger value="income">Types d&apos;entrée</TabsTrigger>
        </TabsList>

        <TabsContent value={genre} className="mt-4 space-y-4">
          {genre === "expense" && peutGerer && propositions.length > 0 ? (
            <Card className="border-warning/40 bg-warning/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lightbulb className="h-4 w-4 text-warning" />
                  {propositions.length >= 2
                    ? `${propositions.length} catégories à vérifier`
                    : "1 catégorie à vérifier"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {propositions.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col gap-2 rounded-lg border bg-background p-3 md:flex-row md:items-center md:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{c.name}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 md:shrink-0">
                      <Button
                        size="sm"
                        disabled={tranche !== null}
                        onClick={() => c.nature_proposee && trancher(c, c.nature_proposee)}
                      >
                        {tranche === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                        Confirmer : {libelleNature(c.nature_proposee)}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={tranche !== null}
                        onClick={() => trancher(c, NATURE_CHARGE)}
                      >
                        Garder : Charge
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="gap-4">
              <CardTitle className="flex items-center gap-2">
                <Tag className="h-4 w-4" />
                {`${totalDuGenre} ${totalDuGenre > 1 ? "rubriques" : "rubrique"}`}
                {isFetching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                ) : null}
              </CardTitle>
              <div className="relative w-full sm:w-[280px]">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Rechercher..."
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                />
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : rubriques.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  {recherche.trim()
                    ? `Aucun ${singulier} ne correspond à « ${recherche.trim()} ».`
                    : `Aucun ${singulier} pour l'instant.`}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nom</TableHead>
                      {genre === "expense" ? <TableHead>Nature</TableHead> : null}
                      <TableHead className="hidden md:table-cell">Description</TableHead>
                      <TableHead className="text-right">
                        {genre === "expense" ? "Dépenses" : "Mouvements"}
                      </TableHead>
                      <TableHead>État</TableHead>
                      <TableHead className="w-[1%]" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rubriques.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">
                          <span className="flex items-center gap-2">
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: r.color || COULEUR_DEFAUT[genre] }}
                            />
                            {r.name}
                          </span>
                        </TableCell>
                        {genre === "expense" ? (
                          <TableCell>
                            <Badge
                              variant={estUneCharge((r as ExpenseCategory).nature) ? "outline" : "secondary"}
                            >
                              {libelleNature((r as ExpenseCategory).nature)}
                            </Badge>
                            {(r as ExpenseCategory).nature_proposee ? (
                              <span className="ml-2 text-xs text-warning">à vérifier</span>
                            ) : null}
                          </TableCell>
                        ) : null}
                        <TableCell className="hidden md:table-cell text-muted-foreground">
                          {r.description || "-"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {/* Ce nombre dit si la rubrique SERT : c'est lui qui
                              explique pourquoi on la désactive au lieu de la
                              supprimer. */}
                          {genre === "expense"
                            ? (r.expense_count ?? 0)
                            : (r.movement_count ?? 0)}
                        </TableCell>
                        <TableCell>
                          {r.is_active ? (
                            <Badge variant="outline">Active</Badge>
                          ) : (
                            <Badge variant="secondary">Inactive</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {peutGerer ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Modifier ${r.name}`}
                              onClick={() => ouvrir(r)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              {!isLoading && (
                <PlusQueLaListe montres={rubriques.length} total={totalServeur} className="mt-3" />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={dialogue !== null} onOpenChange={(o) => !o && setDialogue(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialogue?.cible ? `Modifier ${dialogue.cible.name}` : `Nouveau ${singulier}`}
            </DialogTitle>
            <DialogDescription>
              {genre === "expense"
                ? "Elle classe les dépenses dans les listes et les rapports."
                : "Il classe les entrées de caisse dans les listes et les rapports."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="rubrique-nom">Nom *</Label>
              <Input
                id="rubrique-nom"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={
                  genre === "expense" ? "Ex: Loyer, Transport…" : "Ex: Apport, Subvention…"
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rubrique-description">Description</Label>
              <Input
                id="rubrique-description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Description optionnelle"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rubrique-couleur">Couleur</Label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  id="rubrique-couleur"
                  type="color"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  className="h-10 w-10 cursor-pointer rounded border"
                />
                <span className="text-sm text-muted-foreground">{form.color}</span>
              </div>
            </div>
            {genre === "expense" ? (
              <div className="space-y-2">
                <Label htmlFor="rubrique-nature">Nature</Label>
                <Select
                  value={form.nature}
                  onValueChange={(v) => setForm({ ...form, nature: v as NatureDepense })}
                >
                  <SelectTrigger id="rubrique-nature" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {NATURES_DEPENSE.map((n) => (
                      <SelectItem key={n.valeur} value={n.valeur}>
                        {n.libelle}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {genre === "expense" ? (
              <div className="space-y-2">
                <Label htmlFor="rubrique-budget">Budget mensuel</Label>
                <Input
                  id="rubrique-budget"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.budget_monthly}
                  onChange={(e) => setForm({ ...form, budget_monthly: e.target.value })}
                  placeholder="0"
                />
                {/* Le serveur le porte depuis toujours et aucun écran ne
                    l'exposait. Il est en devise PRINCIPALE, comme
                    `total_spent` auquel il se compare. */}
                <p className="text-xs text-muted-foreground">
                  Optionnel, en devise principale.
                </p>
              </div>
            ) : null}
            {/* L'interrupteur n'apparaît QU'EN MODIFICATION : une rubrique
                qu'on vient de créer n'a pas à naître désactivée. */}
            {dialogue?.cible ? (
              <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
                <div className="space-y-1">
                  <Label htmlFor="rubrique-active">Active</Label>
                  <p className="text-xs text-muted-foreground">
                    {form.is_active
                      ? "Elle est proposée à la saisie."
                      : "Elle disparaît des formulaires. L'historique la garde, et les rapports aussi."}
                  </p>
                </div>
                <Switch
                  id="rubrique-active"
                  checked={form.is_active}
                  onCheckedChange={(v) => setForm({ ...form, is_active: v })}
                />
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogue(null)}>
              Annuler
            </Button>
            <Button onClick={enregistrer} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              {dialogue?.cible ? "Enregistrer" : "Créer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
