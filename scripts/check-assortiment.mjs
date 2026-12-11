/**
 * Garde-fou : un article n'est disponible que dans les entrepôts où on l'a
 * rendu disponible, et l'écran ne doit jamais l'oublier.
 *
 * Deux règles, chacune silencieuse quand on l'enfreint :
 *
 * 1. `full_catalog` n'existe plus. Le paramètre ouvrait tout le catalogue
 *    sous l'entrepôt d'une caisse ; le serveur l'ignore désormais, donc un
 *    écran qui l'enverrait encore croirait chercher partout et ne chercherait
 *    que dans le défaut du membre, sans un mot.
 *
 * 2. Toute proposition « Créer cet article » reçoit `ailleurs`. Sans lui, la
 *    proposition paraît dès que l'entrepôt ne trouve rien, y compris quand
 *    l'article existe dans un autre : le marchand crée alors un doublon.
 *
 * Sortie 0 conforme, 1 faute, 2 rien balayé (un contrôle muet est pire
 * qu'aucun contrôle).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const RACINE = new URL("..", import.meta.url).pathname;
const DOSSIERS = ["actions", "lib", "app", "components", "hooks"];
const IGNORE = new Set(["node_modules", ".next", ".pnpm-store", ".git"]);
/** Sous ces nombres, le balayage ne balaie rien : on refuse. */
const PLANCHER_FICHIERS = 200;
const PLANCHER_SUGGESTIONS = 8;

function fichiers(dossier) {
  const trouves = [];
  let entrees;
  try {
    entrees = readdirSync(dossier);
  } catch {
    return trouves;
  }
  for (const nom of entrees) {
    if (IGNORE.has(nom)) continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) trouves.push(...fichiers(chemin));
    else if (/\.(ts|tsx)$/.test(nom) && !/\.test\.tsx?$/.test(nom)) trouves.push(chemin);
  }
  return trouves;
}

/** Les commentaires effacés, positions préservées (les lignes restent justes). */
function sansCommentaires(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'`])\/\/[^\n]*/g, (m, avant) => avant + " ".repeat(m.length - avant.length));
}

/** Le texte d'une balise JSX ouvrante, de `<Nom` à son `>` de profondeur zéro. */
function balise(source, debut) {
  let profondeur = 0;
  for (let i = debut; i < source.length; i += 1) {
    const c = source[i];
    if (c === "{") profondeur += 1;
    else if (c === "}") profondeur -= 1;
    else if (c === ">" && profondeur === 0 && source[i - 1] !== "=") return source.slice(debut, i + 1);
  }
  return null;
}

function ligneDe(source, index) {
  return source.slice(0, index).split("\n").length;
}

const fautes = [];
let fichiersVus = 0;
let suggestionsVues = 0;

for (const dossier of DOSSIERS) {
  for (const fichier of fichiers(join(RACINE, dossier))) {
    fichiersVus += 1;
    const source = sansCommentaires(readFileSync(fichier, "utf8"));
    const nom = relative(RACINE, fichier);

    const catalogue = /full_catalog/g;
    let m;
    while ((m = catalogue.exec(source)) !== null) {
      fautes.push(`${nom}:${ligneDe(source, m.index)} : « full_catalog » n'existe plus, passez l'entrepôt (perimetre).`);
    }

    // La définition du composant n'est pas un appel.
    if (nom.endsWith("components/products/create-product-suggestion.tsx")) continue;
    const suggestion = /<CreateProductSuggestion\b/g;
    while ((m = suggestion.exec(source)) !== null) {
      suggestionsVues += 1;
      const texte = balise(source, m.index);
      if (texte === null) {
        fautes.push(`${nom}:${ligneDe(source, m.index)} : balise <CreateProductSuggestion> illisible.`);
        continue;
      }
      if (!/\bailleurs\s*=/.test(texte)) {
        fautes.push(
          `${nom}:${ligneDe(source, m.index)} : <CreateProductSuggestion> sans « ailleurs » proposerait de créer un article qui existe dans un autre entrepôt.`,
        );
      }
    }
  }
}

if (fichiersVus < PLANCHER_FICHIERS || suggestionsVues < PLANCHER_SUGGESTIONS) {
  console.error(
    `check:assortiment : ${fichiersVus} fichiers et ${suggestionsVues} propositions de création lus, sous le plancher (${PLANCHER_FICHIERS} / ${PLANCHER_SUGGESTIONS}). Le balayage ne balaie plus rien.`,
  );
  process.exit(2);
}

if (fautes.length > 0) {
  console.error("check:assortiment : l'assortiment est oublié.\n");
  for (const f of fautes) console.error(`  ${f}`);
  process.exit(1);
}

console.log(
  `check:assortiment : ${fichiersVus} fichiers, ${suggestionsVues} propositions de création, aucune sans « ailleurs », aucun « full_catalog ».`,
);
