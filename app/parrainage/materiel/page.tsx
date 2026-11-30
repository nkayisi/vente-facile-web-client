"use client";

/**
 * Mon matériel : mes ventes de terminaux et d'imprimantes, et les appareils
 * qu'on m'a confiés.
 *
 * ⚠ Ouvert aux deux rôles, même sans appareil : un agent sans stock lit
 * « Aucun appareil ne vous est confié » plutôt qu'une entrée de menu qui
 * disparaît et reparaît.
 */
import { Plus, ShoppingBag } from "lucide-react";
import { Suspense, useState } from "react";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { useMoi } from "@/components/parrainage/espace/moi";
import { DialogueDeclarer } from "@/components/parrainage/espace/materiel/declarer";
import { OngletStockEspace } from "@/components/parrainage/espace/materiel/stock";
import { EtatVente } from "@/components/parrainage/commun/etat-vente";
import { useOnglet } from "@/components/parrainage/commun/use-onglet";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { dateHeure, montant } from "@/lib/admin/format";
import { nomDeLAcheteur, phraseAppareils } from "@/lib/parrainage/materiel";
import type { Page, VenteMateriel } from "@/lib/parrainage/types";
import { messageDe, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";

const ONGLETS = ["ventes", "stock"] as const;

const STATUTS = [
  { valeur: "tous", libelle: "Toutes" },
  { valeur: "awaiting_payment", libelle: "À régler" },
  { valeur: "confirmed", libelle: "Réglées" },
  { valeur: "cancelled", libelle: "Annulées" },
];

const VENDEURS = [
  { valeur: "tous", libelle: "Moi et mon équipe" },
  { valeur: "moi", libelle: "Moi" },
  { valeur: "agents", libelle: "Mes agents" },
];

export default function PageMateriel() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
      <Materiel />
    </Suspense>
  );
}

function Materiel() {
  const moi = useMoi();
  const partenaire = moi.role === "partenaire";
  const [onglet, setOnglet] = useOnglet(ONGLETS, "ventes");
  const [declarer, setDeclarer] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Mon matériel</h1>
          <p className="text-sm text-muted-foreground">
            Je vends les appareils qu&apos;on me confie, au prix de Vente Facile. Ma commission est comptée une fois la vente réglée.
          </p>
        </div>
        <Button onClick={() => setDeclarer(true)} className="sm:shrink-0">
          <Plus className="h-4 w-4" aria-hidden /> Déclarer une vente
        </Button>
      </div>

      <Tabs value={onglet} onValueChange={setOnglet} className="space-y-4">
        <TabsList>
          <TabsTrigger value="ventes">{partenaire ? "Ventes" : "Mes ventes"}</TabsTrigger>
          <TabsTrigger value="stock">{partenaire ? "Stock" : "Mon stock"}</TabsTrigger>
        </TabsList>
        <TabsContent value="ventes">
          <ListeVentes partenaire={partenaire} />
        </TabsContent>
        <TabsContent value="stock">
          <OngletStockEspace partenaire={partenaire} />
        </TabsContent>
      </Tabs>

      {declarer && <DialogueDeclarer onFermer={() => setDeclarer(false)} />}
    </div>
  );
}

function ListeVentes({ partenaire }: { partenaire: boolean }) {
  const liste = useListe({ filtres: { status: "tous", vendeur: "tous" } });
  const lecture = useLecture<Page<VenteMateriel>>("/partners/espace/materiel/ventes/", liste.params, true, { garderPrecedent: true });

  const colonnes: Colonne<VenteMateriel>[] = [
    {
      cle: "numero",
      entete: "Vente",
      tri: "numero",
      rendu: (v) => (
        <span>
          <span className="font-medium tabular-nums">{v.number}</span>
          <span className="block text-xs text-muted-foreground">{dateHeure(v.sold_at)}</span>
        </span>
      ),
    },
    ...(partenaire ? [{ cle: "vendeur", entete: "Vendeur", rendu: (v: VenteMateriel) => (v.seller.type === "partner" ? "Moi" : v.seller.name) }] : []),
    { cle: "acheteur", entete: "Acheteur", rendu: (v) => nomDeLAcheteur(v.buyer) },
    { cle: "appareils", entete: "Appareils", className: "text-right tabular-nums", rendu: (v) => phraseAppareils(v.units) },
    { cle: "total", entete: "Total", className: "text-right tabular-nums", rendu: (v) => montant(v.total, v.currency) },
    { cle: "etat", entete: "État", rendu: (v) => <EtatVente vente={v} /> },
  ];

  return (
    <div className="space-y-3">
      <BarreOutils
        total={lecture.data?.count}
        unite={["vente", "ventes"]}
        filtres={
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <PucesFiltres libelle="État de la vente" valeur={liste.filtres.status} onChange={(v) => liste.filtrer("status", v)} options={STATUTS} />
            {partenaire && <PucesFiltres libelle="Vendeur" valeur={liste.filtres.vendeur} onChange={(v) => liste.filtrer("vendeur", v)} options={VENDEURS} />}
          </div>
        }
      />
      {lecture.isError ? (
        <EtatVide titre="Vos ventes n'ont pas pu être lues" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Ventes de matériel"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(v) => v.id}
          hrefDe={(v) => `/parrainage/materiel/ventes/${v.id}`}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={ShoppingBag}
              titre="Aucune vente de matériel"
              description="Déclarez une vente dès qu'un client repart avec un terminal ou une imprimante."
              filtre={liste.filtre}
              onEffacer={liste.effacer}
            />
          }
          carte={(v) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium tabular-nums">{v.number}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {nomDeLAcheteur(v.buyer)}
                    {partenaire && v.seller.type === "agent" ? ` · vendu par ${v.seller.name}` : ""}
                  </p>
                </div>
                <EtatVente vente={v} />
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{phraseAppareils(v.units)}</span>
                <span className="font-semibold tabular-nums">{montant(v.total, v.currency)}</span>
              </div>
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}
    </div>
  );
}
