import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { DISTANCE_MAX, decalageDuGeste, doitFermer } from "./feuille-du-bas";

describe("decalageDuGeste", () => {
  it("suit le doigt vers le bas", () => {
    expect(decalageDuGeste(42)).toBe(42);
  });

  it("résiste vers le haut, et ne cède jamais plus de 16 pixels", () => {
    expect(decalageDuGeste(-20)).toBe(-4);
    expect(decalageDuGeste(-500)).toBe(-16);
  });

  it("ne bouge pas sur une valeur illisible", () => {
    expect(decalageDuGeste(Number.NaN)).toBe(0);
    expect(decalageDuGeste(0)).toBe(0);
  });
});

describe("doitFermer", () => {
  it("ferme au-delà du quart de la hauteur", () => {
    expect(doitFermer({ decalage: 101, vitesse: 0, hauteur: 400 })).toBe(true);
    expect(doitFermer({ decalage: 99, vitesse: 0, hauteur: 400 })).toBe(false);
  });

  it("plafonne la distance pour une très grande feuille", () => {
    expect(doitFermer({ decalage: DISTANCE_MAX + 1, vitesse: 0, hauteur: 2000 })).toBe(true);
    expect(doitFermer({ decalage: DISTANCE_MAX - 1, vitesse: 0, hauteur: 2000 })).toBe(false);
  });

  it("ferme sur un geste vif qui a vraiment bougé", () => {
    expect(doitFermer({ decalage: 20, vitesse: 0.8, hauteur: 600 })).toBe(true);
  });

  it("ne prend pas un tremblement vif pour un renvoi", () => {
    expect(doitFermer({ decalage: 4, vitesse: 2, hauteur: 600 })).toBe(false);
  });

  it("ne ferme jamais une feuille repoussée vers le haut", () => {
    expect(doitFermer({ decalage: -16, vitesse: 3, hauteur: 600 })).toBe(false);
    expect(doitFermer({ decalage: 0, vitesse: 3, hauteur: 600 })).toBe(false);
  });
});

/*
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UNE BOÎTE À MISE EN PAGE PROPRE LE DIT : `defilement="propre"`.          │
 * │                                                                          │
 * │ `DialogContent` DEVINAIT jadis, à l'exécution, qu'une boîte gérait sa    │
 * │ propre mise en page d'après ses classes (`p-0`, `flex`,                  │
 * │ `overflow-hidden`). Une boîte qui prenait `flex` pour une autre raison   │
 * │ perdait son pied collant sans un mot, et l'inverse se voyait seulement   │
 * │ sur un téléphone, pied débordant. Le choix est désormais ÉCRIT ; ces     │
 * │ classes ne servent plus qu'ici, à nommer la boîte qui l'a oublié.        │
 * └──────────────────────────────────────────────────────────────────────────┘
 */

/** Les classes qui trahissent une mise en page propre (la classe NUE seulement). */
const CLASSE_DE_MISE_EN_PAGE = /(?:^|\s)(?:p-0|flex|overflow-hidden)(?:\s|$)/;

function trahitUneMiseEnPagePropre(classes: string): boolean {
  return CLASSE_DE_MISE_EN_PAGE.test(classes);
}

/** Les constantes de chaîne d'un fichier : `const FORME = "flex …"`. */
function constantesDe(source: ts.SourceFile): Map<string, string> {
  const sortie = new Map<string, string>();
  const visiter = (n: ts.Node) => {
    if (
      ts.isVariableDeclaration(n) &&
      ts.isIdentifier(n.name) &&
      n.initializer &&
      (ts.isStringLiteral(n.initializer) || ts.isNoSubstitutionTemplateLiteral(n.initializer))
    ) {
      sortie.set(n.name.text, n.initializer.text);
    }
    ts.forEachChild(n, visiter);
  };
  visiter(source);
  return sortie;
}

/**
 * Toutes les chaînes qu'une valeur de `className` peut produire : littéraux,
 * branches d'une ternaire, arguments de `cn(...)`, et les constantes du
 * fichier qu'elle nomme.
 */
function chainesDe(n: ts.Node, constantes: Map<string, string>): string[] {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return [n.text];
  if (ts.isIdentifier(n)) return constantes.has(n.text) ? [constantes.get(n.text)!] : [];
  const sortie: string[] = [];
  ts.forEachChild(n, (enfant) => {
    sortie.push(...chainesDe(enfant, constantes));
  });
  return sortie;
}

/** Les `<DialogContent>` d'un fichier, et ceux qui auraient dû choisir. */
export function boitesDe(code: string, nom = "x.tsx") {
  const source = ts.createSourceFile(nom, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const constantes = constantesDe(source);
  let nombre = 0;
  const fautives: number[] = [];
  const visiter = (n: ts.Node) => {
    if (
      (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) &&
      ts.isIdentifier(n.tagName) &&
      n.tagName.text === "DialogContent"
    ) {
      nombre += 1;
      let classes: string[] = [];
      let choisi = false;
      for (const attr of n.attributes.properties) {
        if (!ts.isJsxAttribute(attr) || !ts.isIdentifier(attr.name)) continue;
        if (attr.name.text === "defilement") choisi = true;
        if (attr.name.text === "className" && attr.initializer) {
          classes = chainesDe(attr.initializer, constantes);
        }
      }
      if (!choisi && classes.some(trahitUneMiseEnPagePropre)) {
        fautives.push(source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1);
      }
    }
    ts.forEachChild(n, visiter);
  };
  visiter(source);
  return { nombre, fautives };
}

const RACINE = resolve(__dirname, "..");

function fichiers(dir: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dir)) {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...fichiers(chemin));
    else if (/\.tsx$/.test(nom)) sortie.push(chemin);
  }
  return sortie;
}

describe("le choix de défilement d'une boîte", () => {
  it("le balayage mord sur les quatre formes", () => {
    expect(boitesDe(`<DialogContent className="flex flex-col p-0" />`).fautives).toEqual([1]);
    expect(boitesDe(`const FORME = "overflow-hidden p-0";\n<DialogContent className={cn(FORME, c)}>x</DialogContent>`).fautives).toEqual([2]);
    expect(boitesDe(`<DialogContent className={ok ? "sm:max-w-md" : "flex flex-col"} />`).fautives).toEqual([1]);
    expect(boitesDe(`<DialogContent defilement="propre" className="flex p-0" />`).fautives).toEqual([]);
  });

  it("ne confond pas une variante avec la classe nue", () => {
    expect(boitesDe(`<DialogContent className="sm:flex sm:p-0 flex-1 p-0.5" />`).fautives).toEqual([]);
    expect(boitesDe(`<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" />`).fautives).toEqual([]);
  });

  it("toute boîte à mise en page propre le dit", () => {
    let nombre = 0;
    const fautives: string[] = [];
    for (const dossier of ["app", "components"]) {
      for (const chemin of fichiers(join(RACINE, dossier))) {
        const boites = boitesDe(readFileSync(chemin, "utf8"), chemin);
        nombre += boites.nombre;
        for (const ligne of boites.fautives) fautives.push(`${relative(RACINE, chemin)}:${ligne}`);
      }
    }
    // Un balayage qui ne trouve aucune boîte passerait au vert sans rien prouver.
    expect(nombre).toBeGreaterThan(60);
    expect(fautives, 'ajoutez defilement="propre" (ou retirez p-0, flex, overflow-hidden)').toEqual([]);
  });
});
