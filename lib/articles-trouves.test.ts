import { describe, expect, it } from "vitest";

import { retenirArticles } from "./articles-trouves";

type Article = { id: string; stock: number };

describe("retenirArticles", () => {
  it("ajoute les articles qu'on ne connaissait pas", () => {
    const avant: Article[] = [{ id: "a", stock: 1 }];
    expect(retenirArticles(avant, [{ id: "b", stock: 2 }])).toEqual([
      { id: "a", stock: 1 },
      { id: "b", stock: 2 },
    ]);
  });

  it("remplace la fiche d'un article déjà connu (le stock d'un autre entrepôt)", () => {
    const avant: Article[] = [{ id: "a", stock: 5 }];
    expect(retenirArticles(avant, [{ id: "a", stock: 0 }])).toEqual([{ id: "a", stock: 0 }]);
  });

  it("rend la même liste quand rien ne change", () => {
    const a = { id: "a", stock: 1 };
    const avant = [a];
    expect(retenirArticles(avant, [a])).toBe(avant);
    expect(retenirArticles(avant, [])).toBe(avant);
  });
});
