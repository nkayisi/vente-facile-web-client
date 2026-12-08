import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { NATURES_DEPENSE } from "@vente-facile/core";
import { describe, expect, it } from "vitest";

/**
 * Les natures du noyau et celles du serveur, lues À LA SOURCE.
 *
 * Une valeur qui diverge ne lève rien : le sélecteur enverrait une nature que
 * le serveur refuse, ou une catégorie s'afficherait « Charge » alors qu'elle
 * n'en est pas une. On lit `apps/cashbook/natures.py` plutôt qu'une liste
 * recopiée, qui dériverait en silence.
 */
describe("les natures de dépense, noyau contre serveur", () => {
  const source = readFileSync(
    resolve(__dirname, "../../../backend/apps/cashbook/natures.py"),
    "utf8",
  );

  const constantes = new Map(
    [...source.matchAll(/^([A-Z_]+) = '([a-z_]+)'$/gm)].map((m) => [m[1], m[2]]),
  );
  const choix = [...source.matchAll(/^\s+\(([A-Z_]+), '([^']+)'\),$/gm)].map((m) => ({
    valeur: constantes.get(m[1]),
    libelle: m[2],
  }));

  it("lit bien les quatre natures du serveur", () => {
    expect(choix).toHaveLength(4);
  });

  it("porte les mêmes valeurs et les mêmes libellés, dans le même ordre", () => {
    expect(NATURES_DEPENSE.map((n) => ({ valeur: n.valeur, libelle: n.libelle }))).toEqual(choix);
  });
});
