"use client";

/**
 * Le matériel du réseau : le catalogue et ses prix, le stock confié à chaque
 * partenaire et agent, et les ventes (déclarées, réglées, annulées).
 */
import { Boxes, Package, ShoppingBag } from "lucide-react";
import { Suspense } from "react";

import { OngletCatalogue } from "@/components/parrainage/admin/materiel/catalogue";
import { OngletStock } from "@/components/parrainage/admin/materiel/stock";
import { OngletVentes } from "@/components/parrainage/admin/materiel/ventes";
import { useOnglet } from "@/components/parrainage/commun/use-onglet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const ONGLETS = ["ventes", "stock", "catalogue"] as const;

export default function PageMateriel() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
      <Materiel />
    </Suspense>
  );
}

function Materiel() {
  const [onglet, setOnglet] = useOnglet(ONGLETS, "ventes");
  return (
    <Tabs value={onglet} onValueChange={setOnglet} className="space-y-4">
      <TabsList className="h-auto w-full justify-start overflow-x-auto sm:w-auto">
        <TabsTrigger value="ventes" className="gap-1.5">
          <ShoppingBag className="h-4 w-4" aria-hidden /> Ventes
        </TabsTrigger>
        <TabsTrigger value="stock" className="gap-1.5">
          <Boxes className="h-4 w-4" aria-hidden /> Stock confié
        </TabsTrigger>
        <TabsTrigger value="catalogue" className="gap-1.5">
          <Package className="h-4 w-4" aria-hidden /> Catalogue
        </TabsTrigger>
      </TabsList>
      <TabsContent value="ventes">
        <OngletVentes />
      </TabsContent>
      <TabsContent value="stock">
        <OngletStock />
      </TabsContent>
      <TabsContent value="catalogue">
        <OngletCatalogue />
      </TabsContent>
    </Tabs>
  );
}
