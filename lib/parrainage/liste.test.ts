import { describe, expect, it } from "vitest";

import { basculerTri, paramsDeListe, sensDe } from "./liste";

describe("tri d'une liste", () => {
  it("bascule croissant, décroissant, puis l'ordre par défaut", () => {
    expect(basculerTri("", "nom")).toBe("nom");
    expect(basculerTri("nom", "nom")).toBe("-nom");
    expect(basculerTri("-nom", "nom")).toBe("");
  });

  it("une autre colonne repart en croissant", () => {
    expect(basculerTri("-nom", "cree")).toBe("cree");
  });

  it("dit son sens pour les lecteurs d'écran", () => {
    expect(sensDe("nom", "nom")).toBe("ascending");
    expect(sensDe("-nom", "nom")).toBe("descending");
    expect(sensDe("cree", "nom")).toBe("none");
  });
});

describe("paramètres d'une liste", () => {
  it("n'envoie ni les valeurs vides, ni « tous », ni la première page", () => {
    expect(paramsDeListe({ q: "  ", etat: "tous", tri: "", page: 1, statut: undefined })).toEqual({});
  });

  it("envoie le reste, la recherche sans ses espaces", () => {
    expect(paramsDeListe({ q: " jean ", etat: "ouvert", page: 3, tri: "-nom" })).toEqual({
      q: "jean",
      etat: "ouvert",
      page: 3,
      tri: "-nom",
    });
  });
});
