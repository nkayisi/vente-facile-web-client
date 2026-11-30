"use client";

/**
 * Lire et écrire `/api/v1/partners/…` depuis un écran, avec React Query.
 *
 * ⚠ La clé porte le chemin ET les paramètres : deux filtres différents ne
 * partagent pas leur cache. Une écriture réussie invalide tout le module
 * (`["parrainage"]`) : un versement change un solde, un relevé et une liste.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";

import { appelParrainage, type Methode, type Resultat } from "@/actions/parrainage.actions";

export type Params = Record<string, string | number | boolean | undefined | null>;

export class RefusParrainage extends Error {
  code?: string;
  champs?: Record<string, string>;
  statut?: number;
  constructor(r: Extract<Resultat, { ok: false }>) {
    super(r.message);
    this.code = r.code;
    this.champs = r.champs;
    this.statut = r.statut;
  }
}

export function useJeton(): string | undefined {
  const { data } = useSession();
  return data?.accessToken;
}

export function useLecture<T>(
  chemin: string | null,
  params?: Params,
  actif = true,
  options: { garderPrecedent?: boolean } = {},
) {
  const jeton = useJeton();
  return useQuery({
    queryKey: ["parrainage", chemin, params ?? {}],
    enabled: Boolean(jeton && chemin && actif),
    // Changer de page, de tri ou de période garde l'écran précédent à l'écran
    // le temps de la réponse, au lieu de le remplacer par des squelettes.
    placeholderData: options.garderPrecedent ? keepPreviousData : undefined,
    queryFn: async () => {
      const r = await appelParrainage<T>(jeton as string, "GET", chemin as string, undefined, params);
      if (!r.ok) throw new RefusParrainage(r);
      return r.data;
    },
  });
}

export function useEcriture<T = unknown>() {
  const jeton = useJeton();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ methode, chemin, corps }: { methode: Exclude<Methode, "GET">; chemin: string; corps?: unknown }) => {
      const r = await appelParrainage<T>(jeton as string, methode, chemin, corps);
      if (!r.ok) throw new RefusParrainage(r);
      return r.data;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["parrainage"] }),
  });
}

/** Le message d'un refus, sans le nom technique d'un champ. */
export function messageDe(erreur: unknown): string {
  return erreur instanceof Error ? erreur.message : "L'opération n'a pas abouti.";
}
