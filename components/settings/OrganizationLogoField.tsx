"use client";

/**
 * Le logo de l'établissement, imprimé en tête de chaque ticket.
 *
 * Il n'existait AUCUN écran pour l'envoyer : seul l'admin Django le pouvait.
 * Le serveur réécrit l'image en PNG d'au plus 600 px (`apps/organizations/
 * logo.py`) : on ne contrôle ici que ce qui évite un aller-retour inutile, le
 * format et la taille, et c'est le message du serveur qui fait foi.
 *
 * ⚠ Sans logo, les tickets n'en portent AUCUN : il n'y a plus de logo de repli.
 */

import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImageUp, Loader2, Store, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  removeOrganizationLogo,
  uploadOrganizationLogo,
} from "@/actions/organization.actions";

const TYPES_ACCEPTES = ["image/png", "image/jpeg", "image/webp"];
const TAILLE_MAX = 5 * 1024 * 1024;

interface OrganizationLogoFieldProps {
  accessToken: string | undefined;
  organizationId: string | undefined;
  logoUrl: string | null | undefined;
  canEdit: boolean;
  /** Appelé après un envoi ou un retrait réussi : relire l'établissement. */
  onChanged: () => Promise<void> | void;
}

export function OrganizationLogoField({
  accessToken,
  organizationId,
  logoUrl,
  canEdit,
  onChanged,
}: OrganizationLogoFieldProps) {
  const champ = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState<"envoi" | "retrait" | null>(null);

  const choisir = async (fichier: File | undefined) => {
    if (champ.current) champ.current.value = "";
    if (!fichier || !accessToken || !organizationId) return;
    if (!TYPES_ACCEPTES.includes(fichier.type)) {
      toast.error("Le logo doit être une image PNG, JPEG ou WEBP.");
      return;
    }
    if (fichier.size > TAILLE_MAX) {
      toast.error("Le logo dépasse 5 Mo : choisissez une image plus légère.");
      return;
    }
    setEnvoi("envoi");
    try {
      const resultat = await uploadOrganizationLogo(accessToken, organizationId, fichier);
      if (resultat.success) {
        toast.success("Logo enregistré : il sortira sur les prochains tickets.");
        await onChanged();
      } else {
        toast.error(resultat.message || "Le logo n'a pas pu être enregistré.");
      }
    } finally {
      setEnvoi(null);
    }
  };

  const retirer = async () => {
    if (!accessToken || !organizationId) return;
    setEnvoi("retrait");
    try {
      const resultat = await removeOrganizationLogo(accessToken, organizationId);
      if (resultat.success) {
        toast.success("Logo retiré : les tickets sortiront sans logo.");
        await onChanged();
      } else {
        toast.error(resultat.message || "Le logo n'a pas pu être retiré.");
      }
    } finally {
      setEnvoi(null);
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-gray-200 p-4 sm:flex-row sm:items-center">
      <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-white">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="Logo de l'établissement" className="h-full w-full object-contain p-1" />
        ) : (
          <Store className="h-8 w-8 text-gray-300" aria-hidden />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-medium text-gray-900">Logo des tickets</p>
        <p className="text-sm text-gray-500">
          {logoUrl
            ? "Imprimé en tête de chaque ticket, sur le web comme au terminal."
            : "Aucun logo : les tickets sortent sans logo. PNG, JPEG ou WEBP, 5 Mo au plus."}
        </p>
        {!canEdit && (
          <p className="text-xs text-gray-500">Seul le propriétaire peut changer le logo.</p>
        )}
      </div>

      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <input
            ref={champ}
            type="file"
            accept={TYPES_ACCEPTES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => void choisir(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            disabled={envoi !== null}
            onClick={() => champ.current?.click()}
          >
            {envoi === "envoi" ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <ImageUp className="mr-2 h-4 w-4" />
            )}
            {logoUrl ? "Changer le logo" : "Choisir un logo"}
          </Button>
          {logoUrl && (
            <Button
              type="button"
              variant="ghost"
              disabled={envoi !== null}
              onClick={() => void retirer()}
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              {envoi === "retrait" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              Retirer
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
