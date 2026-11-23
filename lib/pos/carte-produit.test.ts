import { describe, expect, it } from "vitest";

import { etatDeLaCarte, libelleDuBandeau, lieuDeLArticle } from "@/lib/pos";

import { versArticleDeCarte, type ProduitDeCarte } from "./carte-produit";

function produit(p: Partial<ProduitDeCarte> = {}): ProduitDeCarte {
  return {
    track_inventory: true,
    stock_quantity: 20,
    stock_packages: null,
    stock_loose: null,
    warehouse_name: "Boutique Nord",
    stock_location: "Rayon 3",
    reorder_point: "3.000",
    selling_mode: "retail_only",
    units_per_package: null,
    unit_name: "PIECE",
    unit_symbol: "pce",
    ...p,
  };
}

describe("la carte d'un produit du catalogue", () => {
  it("un article sans ligne dans le dépôt se lit « Aucun stock », jamais « Épuisé »", () => {
    const a = versArticleDeCarte(produit({ stock_quantity: 0, warehouse_name: null }), null, true);
    expect(a.stock_quantity).toBeNull();
    expect(libelleDuBandeau(a, true)).toBe("Aucun stock");
    expect(lieuDeLArticle(a, "Boutique Nord")).toBe("-");
  });

  it("un zéro réellement enregistré reste « Épuisé »", () => {
    const a = versArticleDeCarte(produit({ stock_quantity: 0 }), null, true);
    expect(libelleDuBandeau(a, true)).toBe("Épuisé");
  });

  it("sans entrepôt sur la caisse, on ne devine aucune ligne manquante", () => {
    const a = versArticleDeCarte(produit({ warehouse_name: null }), null, false);
    expect(a.stock_quantity).toBe(20);
  });

  it("le partage scellé / détail est LU, et les chaînes sont des nombres", () => {
    const a = versArticleDeCarte(
      produit({
        selling_mode: "wholesale_and_retail",
        units_per_package: 24,
        unit_name: "BOUTEILLE",
        unit_symbol: "btl",
        packaging_unit_name: "CASIER",
        packaging_unit_symbol: "csr",
        stock_quantity: 79,
        stock_packages: 3,
        stock_loose: "7.000",
      }),
      null,
      true,
    );
    expect(libelleDuBandeau(a, true)).toBe("3 csr + 7 btl");
  });

  it("le verrou d'inventaire passe avant le stock", () => {
    const a = versArticleDeCarte(produit(), "INV-20261123-0001", true);
    expect(etatDeLaCarte(a, 0)).toBe("verrouille");
  });

  it("la couleur tient compte du panier", () => {
    const a = versArticleDeCarte(produit({ stock_quantity: 4 }), null, true);
    expect(etatDeLaCarte(a, 0)).toBe("ok");
    expect(etatDeLaCarte(a, 2)).toBe("bas");
    expect(etatDeLaCarte(a, 4)).toBe("epuise");
  });
});
