"use client";

/**
 * L'état d'une liste : recherche différée, filtres, tri, page.
 *
 * ⚠ Tout changement de recherche, de filtre ou de tri ramène à la page 1 :
 * rester en page 4 d'une liste qui n'en a plus qu'une montrerait une page vide,
 * qui se lit « il n'y a rien ».
 */
import { useEffect, useMemo, useState } from "react";

import { basculerTri, paramsDeListe } from "./liste";

const ATTENTE_MS = 300;

export function useListe<F extends Record<string, string>>(initial: { filtres: F; tri?: string }) {
  const [recherche, setRecherche] = useState("");
  const [differee, setDifferee] = useState("");
  const [filtres, setFiltres] = useState<F>(initial.filtres);
  const [tri, setTri] = useState(initial.tri ?? "");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const minuteur = setTimeout(() => setDifferee(recherche), ATTENTE_MS);
    return () => clearTimeout(minuteur);
  }, [recherche]);

  const params = useMemo(
    () => paramsDeListe({ ...filtres, q: differee, tri, page }),
    [filtres, differee, tri, page],
  );

  return {
    recherche,
    chercher: (valeur: string) => {
      setRecherche(valeur);
      setPage(1);
    },
    filtres,
    filtrer: <K extends keyof F>(cle: K, valeur: F[K]) => {
      setFiltres((f) => ({ ...f, [cle]: valeur }));
      setPage(1);
    },
    tri,
    trier: (cle: string) => {
      setTri((t) => basculerTri(t, cle));
      setPage(1);
    },
    page,
    setPage,
    params,
    /** Une recherche ou un filtre posé : l'état vide doit offrir de les retirer. */
    filtre: Boolean(differee.trim()) || Object.values(filtres).some((v) => v && v !== "tous"),
    effacer: () => {
      setRecherche("");
      setFiltres(initial.filtres);
      setPage(1);
    },
  };
}
