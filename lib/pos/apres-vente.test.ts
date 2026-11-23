import { describe, expect, it } from "vitest";

import {
  estUnDuplicata,
  libelleBoutonImpression,
  phraseDuRecu,
  titreDeLaVente,
} from "./apres-vente";

describe("ce que dit la boîte après la vente", () => {
  it("nomme une vente à crédit", () => {
    expect(titreDeLaVente(false)).toBe("Vente enregistrée");
    expect(titreDeLaVente(true)).toBe("Vente à crédit enregistrée");
  });

  it("un reçu ouvert n'est pas dit « imprimé »", () => {
    expect(phraseDuRecu("opened")).not.toMatch(/imprimé/i);
    expect(phraseDuRecu("downloaded")).toContain("téléchargé");
  });

  it("après un échec, on imprime l'ORIGINAL, pas un duplicata", () => {
    expect(libelleBoutonImpression("failed")).toBe("Imprimer le reçu");
    expect(estUnDuplicata("failed")).toBe(false);
    expect(libelleBoutonImpression("opened")).toBe("Réimprimer (duplicata)");
    expect(estUnDuplicata("downloaded")).toBe(true);
  });
});
