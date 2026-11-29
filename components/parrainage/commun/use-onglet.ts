"use client";

/**
 * L'onglet ouvert d'une page, lu de l'adresse (`?onglet=`) : un lien partagé ou
 * un retour arrière rouvre le même onglet. Une valeur inconnue retombe sur le
 * défaut ; le défaut n'écrit rien dans l'adresse.
 *
 * ⚠ `useSearchParams` exige une limite `Suspense` autour de la page.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function useOnglet<T extends string>(valides: readonly T[], defaut: T): [T, (o: string) => void] {
  const recherche = useSearchParams();
  const router = useRouter();
  const chemin = usePathname();
  const brut = recherche.get("onglet");
  const onglet = (valides as readonly string[]).includes(brut ?? "") ? (brut as T) : defaut;
  const changer = (o: string) => {
    const p = new URLSearchParams(recherche.toString());
    if (o === defaut) p.delete("onglet");
    else p.set("onglet", o);
    router.replace(p.size ? `${chemin}?${p}` : chemin, { scroll: false });
  };
  return [onglet, changer];
}

