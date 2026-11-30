"use client";

/**
 * Le stock confié : ce que détient chaque partenaire et chaque agent, et les
 * gestes qui le changent.
 *
 * ⚠ ON NE VEND QUE CE QU'ON DÉTIENT : une vente sort le stock du vendeur dès sa
 * déclaration, et jamais sous zéro. C'est ce qui empêche de déclarer un appareil
 * qu'on n'a pas.
 *
 * ⚠ DEUX NIVEAUX : l'administration remet et reprend aux partenaires et aux
 * agents directs ; le partenaire redistribue à ses agents depuis son espace.
 * L'agent d'un partenaire ne se reprend ici que si son compte est fermé.
 */
import { ArrowDownToLine, ArrowUpFromLine, Boxes, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { ChoixTitulaire, type Titulaire } from "@/components/parrainage/admin/choix-titulaire";
import { ChampRecherche } from "@/components/parrainage/commun/champ-recherche";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { Personne } from "@/components/parrainage/commun/personne";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { MenuLigne } from "@/components/parrainage/tableau/menu-ligne";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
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
import { CommandItem } from "@/components/ui/command";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { dateHeure, montant } from "@/lib/admin/format";
import { MOUVEMENTS_STOCK } from "@/lib/parrainage/libelles";
import { lireAppareils, phraseAppareils, roleDuDetenteur } from "@/lib/parrainage/materiel";
import type { ArticleMateriel, Detenteur, Detention, MouvementStock, Page } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";

const COMPTES = [
  { valeur: "tous", libelle: "Tous les comptes" },
  { valeur: "true", libelle: "Comptes fermés" },
];

type Geste = "remettre" | "reprendre" | "ajuster";

/** Le lien vers la fiche d'un détenteur. */
function lienDe(d: Pick<Detenteur, "type" | "id">): string {
  return d.type === "partner" ? `/admin/parrainage/partenaires/${d.id}` : `/admin/parrainage/agents/${d.id}`;
}

function NomDetenteur({ d }: { d: Detenteur }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Link href={lienDe(d)} className="min-w-0 hover:underline">
        <Personne nom={d.name} detail={roleDuDetenteur(d)} />
      </Link>
      {!d.is_active && <Pastille ton="attention">Fermé</Pastille>}
    </div>
  );
}

export function OngletStock() {
  const { hasPlatformPermission } = useAdminPermissions();
  const gerer = hasPlatformPermission("equipment.manage");
  const liste = useListe({ filtres: { ferme: "tous", item: "" } });
  const [titulaire, setTitulaire] = useState<Titulaire | null>(null);
  const [article, setArticle] = useState<{ id: string; name: string } | null>(null);
  const filtreTitulaire = titulaire ? { [titulaire.type]: titulaire.id } : {};
  const params = { ...liste.params, ...filtreTitulaire };
  const lecture = useLecture<Page<Detention>>("/partners/admin/materiel/stock/", params, true, { garderPrecedent: true });
  const mouvements = useLecture<Page<MouvementStock>>("/partners/admin/materiel/mouvements/", {
    page_size: 10, ...filtreTitulaire, ...(liste.filtres.item ? { item: liste.filtres.item } : {}),
  });
  const [geste, setGeste] = useState<{ type: Geste; detention?: Detention } | null>(null);

  const colonnes: Colonne<Detention>[] = [
    { cle: "detenteur", entete: "Détenteur", rendu: (d) => <NomDetenteur d={d.holder} /> },
    {
      cle: "article",
      entete: "Article",
      tri: "article",
      rendu: (d) => (
        <span>
          {d.item.name}
          {!d.item.is_active && <span className="block text-xs text-muted-foreground">Retiré du catalogue</span>}
        </span>
      ),
    },
    { cle: "nombre", entete: "Appareils", tri: "nombre", className: "text-right tabular-nums", rendu: (d) => phraseAppareils(d.units) },
    { cle: "maj", entete: "Dernier mouvement", tri: "maj", className: "text-muted-foreground", rendu: (d) => dateHeure(d.updated_at) },
    {
      cle: "actions",
      entete: <span className="sr-only">Actions</span>,
      className: "w-10 text-right",
      rendu: (d) =>
        gerer && (
          <MenuLigne
            libelle={`Actions pour ${d.item.name} chez ${d.holder.name}`}
            actions={[
              { libelle: "Reprendre", icone: ArrowUpFromLine, onSelect: () => setGeste({ type: "reprendre", detention: d }) },
              { libelle: "Ajuster", icone: SlidersHorizontal, onSelect: () => setGeste({ type: "ajuster", detention: d }) },
            ]}
          />
        ),
    },
  ];

  const filtre = Boolean(titulaire) || liste.filtres.ferme !== "tous" || Boolean(liste.filtres.item);

  return (
    <div className="space-y-4">
      <BarreOutils
        total={lecture.data?.count}
        unite={["détention", "détentions"]}
        actions={
          gerer && (
            <Button onClick={() => setGeste({ type: "remettre" })}>
              <ArrowDownToLine className="h-4 w-4" aria-hidden /> Remettre du matériel
            </Button>
          )
        }
        filtres={
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <PucesFiltres libelle="Comptes" valeur={liste.filtres.ferme} onChange={(v) => liste.filtrer("ferme", v)} options={COMPTES} />
            <ChampRecherche<ArticleMateriel>
              libelleAccessible="Article"
              className="lg:w-56"
              chemin="/partners/admin/materiel/articles/"
              valeur={article?.name ?? null}
              placeholder="Tous les articles"
              placeholderRecherche="Nom de l'article"
              vide="Aucun article ne correspond."
              cle={(a) => a.id}
              estChoisi={(a) => a.id === article?.id}
              onChoisir={(a) => {
                setArticle({ id: a.id, name: a.name });
                liste.filtrer("item", a.id);
              }}
              rendu={(a) => (
                <>
                  <p className="truncate">{a.name}</p>
                  {!a.is_active && <p className="text-xs text-muted-foreground">Retiré du catalogue</p>}
                </>
              )}
              avant={(fermer) => (
                <CommandItem
                  value="tous-les-articles"
                  onSelect={() => {
                    setArticle(null);
                    liste.filtrer("item", "");
                    fermer();
                  }}
                >
                  Tous les articles
                </CommandItem>
              )}
            />
            <ChoixTitulaire
              libelleAccessible="Détenteur"
              className="lg:w-56"
              placeholder="Tous les détenteurs"
              valeur={titulaire}
              onChange={(t) => {
                setTitulaire(t);
                liste.setPage(1);
              }}
            />
            {titulaire && (
              <Button variant="ghost" size="sm" onClick={() => setTitulaire(null)}>
                <X className="h-4 w-4" aria-hidden /> Retirer le détenteur
              </Button>
            )}
          </div>
        }
      />

      {lecture.isError ? (
        <EtatVide titre="Le stock n'a pas pu être lu" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Stock confié"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(d) => d.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={Boxes}
              titre="Aucun appareil confié"
              description="Remettez des appareils à un partenaire ou à un agent direct : il ne peut vendre que ce qu'il détient."
              filtre={filtre}
              onEffacer={() => {
                setTitulaire(null);
                setArticle(null);
                liste.effacer();
              }}
            />
          }
          carte={(d) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <NomDetenteur d={d.holder} />
                <span className="shrink-0 font-semibold tabular-nums">{phraseAppareils(d.units)}</span>
              </div>
              <p className="text-sm">{d.item.name}</p>
              {gerer && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setGeste({ type: "reprendre", detention: d })}>
                    <ArrowUpFromLine className="h-4 w-4" aria-hidden /> Reprendre
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setGeste({ type: "ajuster", detention: d })}>
                    <SlidersHorizontal className="h-4 w-4" aria-hidden /> Ajuster
                  </Button>
                </div>
              )}
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Derniers mouvements</CardTitle>
        </CardHeader>
        <CardContent>
          {mouvements.isLoading && <Spinner />}
          {mouvements.data && !mouvements.data.results.length && <p className="text-sm text-muted-foreground">Aucun mouvement.</p>}
          <ul className="divide-y">
            {(mouvements.data?.results ?? []).map((m) => (
              <li key={m.id} className="flex flex-col gap-1 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate">
                    <span className="font-medium">{MOUVEMENTS_STOCK[m.kind] ?? m.kind_label}</span> · {m.item.name} · {m.holder.name}
                    {m.sale && <span className="text-muted-foreground"> · {m.sale.number}</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {dateHeure(m.created_at)}
                    {m.reason ? ` · ${m.reason}` : ""}
                    {m.on_behalf ? " · pour le compte" : ""}
                  </p>
                </div>
                <span className={m.units < 0 ? "shrink-0 tabular-nums text-destructive" : "shrink-0 tabular-nums text-success"}>
                  {m.units > 0 ? "+" : ""}
                  {phraseAppareils(m.units)} · reste {m.balance_after}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {geste && (
        <DialogueStock geste={geste.type} detention={geste.detention} onFermer={() => setGeste(null)} />
      )}
    </div>
  );
}

const TITRES: Record<Geste, { titre: string; description: string; bouton: string; succes: string }> = {
  remettre: {
    titre: "Remettre du matériel",
    description: "Les appareils remis entrent dans le stock du partenaire ou de l'agent direct : il pourra les vendre ou, pour un partenaire, les confier à ses agents.",
    bouton: "Remettre",
    succes: "Matériel remis.",
  },
  reprendre: {
    titre: "Reprendre du matériel",
    description: "Les appareils repris sortent de son stock. Pour l'agent d'un partenaire, c'est le partenaire qui reprend, sauf si le compte est fermé.",
    bouton: "Reprendre",
    succes: "Matériel repris.",
  },
  ajuster: {
    titre: "Ajuster le stock",
    description: "Pour constater une perte, une casse ou une erreur de comptage. Un nombre négatif retire des appareils ; le motif est obligatoire.",
    bouton: "Ajuster",
    succes: "Stock ajusté.",
  },
};

function DialogueStock({ geste, detention, onFermer }: { geste: Geste; detention?: Detention; onFermer: () => void }) {
  const ecrire = useEcriture();
  const [titulaire, setTitulaire] = useState<Titulaire | null>(
    detention ? { type: detention.holder.type, id: detention.holder.id, name: detention.holder.name } : null,
  );
  const [article, setArticle] = useState<{ id: string; name: string } | null>(detention ? { id: detention.item.id, name: detention.item.name } : null);
  const [saisie, setSaisie] = useState("");
  const [motif, setMotif] = useState("");
  const [tente, setTente] = useState(false);
  const lu = lireAppareils(saisie, { signe: geste === "ajuster" });
  const motifManquant = geste === "ajuster" && motif.trim().length < 5;
  const pret = Boolean(titulaire && article && lu.nombre !== undefined && !motifManquant);
  const t = TITRES[geste];

  const envoyer = () => {
    setTente(true);
    if (!pret || !titulaire) return;
    ecrire.mutate(
      {
        methode: "POST",
        chemin: `/partners/admin/materiel/stock/${geste}/`,
        corps: { item: article?.id, [titulaire.type]: titulaire.id, units: String(lu.nombre), reason: motif.trim() },
      },
      {
        onSuccess: () => {
          toast.success(t.succes);
          onFermer();
        },
        onError: (e) => toast.error(messageDe(e)),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !ecrire.isPending && onFermer()}>
      <DialogContent className="max-h-[90vh] grid-cols-1 overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t.titre}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            envoyer();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="stock-detenteur">Détenteur *</Label>
            {detention ? (
              <div className="rounded-lg border p-3">
                <Personne nom={detention.holder.name} detail={`${roleDuDetenteur(detention.holder)} · détient ${phraseAppareils(detention.units)}`} />
              </div>
            ) : (
              <ChoixTitulaire id="stock-detenteur" valeur={titulaire} onChange={setTitulaire} invalide={tente && !titulaire} />
            )}
            {tente && !titulaire && <p className="text-xs text-destructive">Choisissez le partenaire ou l&apos;agent.</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="stock-article">Article *</Label>
            {detention ? (
              <p className="rounded-lg border p-3 text-sm">{detention.item.name}</p>
            ) : (
              <ChampRecherche<ArticleMateriel>
                id="stock-article"
                chemin="/partners/admin/materiel/articles/"
                // ⚠ Seule la REMISE est ouverte sans ligne de stock, et elle exige un
                // article au catalogue : un article retiré ne se remet plus (`catalogue.py`).
                params={{ is_active: "true" }}
                valeur={article?.name ?? null}
                placeholder="Choisir un article"
                placeholderRecherche="Nom de l'article"
                vide="Aucun article au catalogue ne correspond."
                invalide={tente && !article}
                cle={(a) => a.id}
                estChoisi={(a) => a.id === article?.id}
                onChoisir={(a) => setArticle({ id: a.id, name: a.name })}
                rendu={(a) => (
                  <>
                    <p className="truncate">{a.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.prices.map((p) => montant(p.amount, p.currency)).join(" · ") || "Sans prix"}
                    </p>
                  </>
                )}
              />
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="stock-nombre">Nombre d&apos;appareils *</Label>
            <Input
              id="stock-nombre"
              inputMode="numeric"
              value={saisie}
              aria-invalid={tente && Boolean(lu.erreur)}
              onChange={(e) => setSaisie(e.target.value)}
              placeholder={geste === "ajuster" ? "Ex. : -1 pour un appareil perdu" : "Ex. : 5"}
            />
            {tente && lu.erreur && <p className="text-xs text-destructive">{lu.erreur}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="stock-motif">Motif{geste === "ajuster" ? " *" : ""}</Label>
            <Textarea
              id="stock-motif"
              rows={2}
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder={geste === "remettre" ? "Ex. : bon de remise n° 12" : "Ex. : appareil cassé, constaté le 20 novembre"}
            />
            {tente && motifManquant && <p className="text-xs text-destructive">Expliquez l&apos;ajustement : il ne se devine pas.</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFermer} disabled={ecrire.isPending}>
              Annuler
            </Button>
            <Button type="submit" disabled={ecrire.isPending}>
              {ecrire.isPending && <Spinner />}
              {t.bouton}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
