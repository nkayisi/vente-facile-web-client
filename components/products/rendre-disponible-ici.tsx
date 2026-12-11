"use client";

/**
 * Les articles d'une saisie qu'un entrepôt ne vend pas, nommés, et le geste
 * qui les y rend disponibles pour qui en a le droit.
 *
 * ⚠ Jamais au comptoir : le caissier ne gère pas l'assortiment (décision 12).
 * Le bouton n'est rendu que si le serveur dit que le membre peut gérer CET
 * entrepôt (`peut_gerer_ici`) : un bouton proposé puis refusé enverrait
 * chercher une panne là où il n'y a qu'un droit manquant.
 */
import { useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Loader2, Store } from "lucide-react";

import { bulkProductAvailability } from "@/actions/products.actions";
import { useOrganization } from "@/components/auth/organization-checker";
import { Button } from "@/components/ui/button";

export function RendreDisponibleIci({
  articles,
  entrepot,
  peutGerer,
  onFait,
}: {
  articles: ReadonlyArray<{ id: string; name: string }>;
  entrepot: { id: string; name: string };
  peutGerer: boolean;
  onFait: () => void;
}) {
  const { data: session } = useSession();
  const { organization } = useOrganization();
  const [envoi, setEnvoi] = useState(false);

  if (articles.length === 0) return null;

  const rendre = async () => {
    if (!session?.accessToken || !organization?.id) return;
    setEnvoi(true);
    try {
      const r = await bulkProductAvailability(session.accessToken, organization.id, {
        products: articles.map((a) => a.id),
        warehouses: [entrepot.id],
        action: "ajout",
      });
      if (!r.success) {
        toast.error(r.message || "Le geste n'a pas pu être enregistré");
        return;
      }
      toast.success(`Disponible dans ${entrepot.name}`);
      onFait();
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div
      role="status"
      className="space-y-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
    >
      <p>
        Pas disponible dans <strong>{entrepot.name}</strong> :{" "}
        {articles.map((a) => a.name).join(", ")}
      </p>
      {peutGerer ? (
        <Button type="button" size="sm" variant="outline" disabled={envoi} onClick={rendre}>
          {envoi ? <Loader2 className="animate-spin" /> : <Store />}
          Rendre disponible dans {entrepot.name}
        </Button>
      ) : null}
    </div>
  );
}
