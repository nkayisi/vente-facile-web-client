"use client";

/**
 * La période d'un tableau de bord vit dans l'adresse (`?periode=`) : un lien
 * partagé ou un rechargement rouvre la même période, et le retour du navigateur
 * ramène à la précédente.
 *
 * ⚠ Une valeur inconnue retombe sur 30 jours, sans lever : une adresse tapée à
 * la main ne doit pas rendre un écran d'erreur.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { lireClePeriode, type ClePeriode } from "@/lib/parrainage/periodes";

export function usePeriode(): [ClePeriode, (cle: ClePeriode) => void] {
  const recherche = useSearchParams();
  const router = useRouter();
  const chemin = usePathname();
  const cle = lireClePeriode(recherche.get("periode"));
  const changer = (suivante: ClePeriode) => {
    const p = new URLSearchParams(recherche.toString());
    if (suivante === "30j") p.delete("periode");
    else p.set("periode", suivante);
    router.replace(p.size ? `${chemin}?${p}` : chemin, { scroll: false });
  };
  return [cle, changer];
}
