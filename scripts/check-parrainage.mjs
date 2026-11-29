/**
 * Garde-fou : le parrainage reste un module isolé, et son code s'écrit comme
 * le serveur l'écrit.
 *
 * 1. ISOLATION. Seuls les fichiers du module importent le module : ses pages
 *    (`app/parrainage/**`, `app/admin/parrainage/**`), ses composants, ses
 *    modules et ses actions. Ailleurs, une LISTE NOMMÉE d'exceptions (le champ
 *    du code sur l'inscription). Un import de plus dans une page du marchand
 *    attacherait le reste de l'application au parrainage, ce que la décision du
 *    2026-11-26 interdit : il doit pouvoir évoluer, ou disparaître, sans casser
 *    le reste.
 *
 * 2. PARITÉ. L'alphabet, les bornes et les correspondances de
 *    `lib/parrainage/code.ts` sont ceux de `backend/apps/partners/codes.py`.
 *    Une divergence ne lève rien : l'écran afficherait un code que le serveur
 *    ramène à une autre clé.
 *
 * 3. SAISIE. Dans le module, un code se tape par `<ChampCode>` (majuscules à
 *    chaque frappe), jamais par un `<Input>` dont l'id, le nom ou l'étiquette
 *    parle de code.
 *
 * 4. AFFICHAGE. Un code s'affiche par `<CodeParrainage>`, jamais à la main.
 *
 * 5. VOCABULAIRE. Aucun texte visible du module ne dit « argent » ni
 *    « nouvelles » : c'est « Finance » et « Notifications » depuis le
 *    2026-11-29. Le balayage lit l'AST TypeScript (chaînes, gabarits, texte
 *    JSX), donc ni un commentaire ni un nom de variable ne le font crier, et un
 *    mot posé seul sur sa ligne de JSX ne lui échappe pas.
 *
 * Sortie : 0 conforme, 1 refus nommé, 2 impossible de vérifier (« un contrôle
 * muet est pire qu'aucun contrôle »).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import ts from "typescript";

const RACINE = new URL("..", import.meta.url).pathname;
const DOSSIERS = ["actions", "lib", "app", "components", "hooks", "providers", "types"];
const IGNORE = new Set(["node_modules", ".next", ".pnpm-store", ".git"]);
const PLANCHER = 150;

/** Les fichiers DU module : ils s'importent entre eux librement. */
const DU_MODULE = [
  /^app\/parrainage\//,
  /^app\/admin\/parrainage\//,
  /^components\/parrainage\//,
  /^lib\/parrainage\//,
  /^actions\/parrainage[^/]*\.actions\.ts$/,
];

/** Les seules portes du reste de l'application vers le module, et pourquoi. */
const EXCEPTIONS = new Map([
  ["app/auth/register/page.tsx", "le champ du code de parrainage à l'inscription d'un marchand"],
]);

const IMPORT_DU_MODULE = /from\s+["']@\/(?:actions\/parrainage|lib\/parrainage|components\/parrainage)[^"']*["']/g;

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
    else if (/\.(ts|tsx|mjs)$/.test(nom)) trouves.push(chemin);
  }
  return trouves;
}

const tous = DOSSIERS.flatMap((d) => fichiers(join(RACINE, d)));
if (tous.length < PLANCHER) {
  console.error(`check:parrainage : ${tous.length} fichiers balayés, moins de ${PLANCHER}. Le balayage ne balaie rien.`);
  process.exit(2);
}

const fautes = [];
const vus = new Set();
for (const chemin of tous) {
  const rel = relative(RACINE, chemin);
  if (DU_MODULE.some((motif) => motif.test(rel))) continue;
  const source = readFileSync(chemin, "utf8");
  const imports = source.match(IMPORT_DU_MODULE);
  if (!imports) continue;
  if (EXCEPTIONS.has(rel)) {
    vus.add(rel);
    continue;
  }
  fautes.push(`${rel} importe le parrainage (${imports[0]}) : seul le module, et les exceptions nommées, le peuvent.`);
}
for (const [rel, raison] of EXCEPTIONS) {
  if (!vus.has(rel)) {
    fautes.push(`Exception sans objet : ${rel} (${raison}) n'importe plus le module. Retirez-la de la liste.`);
  }
}

// ── Parité avec le serveur ────────────────────────────────────────────────────
function lire(chemin) {
  try {
    return readFileSync(chemin, "utf8");
  } catch {
    console.error(`check:parrainage : ${chemin} est introuvable.`);
    process.exit(2);
  }
}
const serveur = lire(join(RACINE, "..", "backend", "apps", "partners", "codes.py"));
const client = lire(join(RACINE, "lib", "parrainage", "code.ts"));

function valeur(source, motif, nom, fichier) {
  const trouve = source.match(motif);
  if (!trouve) {
    console.error(`check:parrainage : ${nom} introuvable dans ${fichier}.`);
    process.exit(2);
  }
  return trouve[1];
}

const paires = [
  ["ALPHABET", /^ALPHABET\s*=\s*'([^']+)'/m, /export const ALPHABET\s*=\s*"([^"]+)"/],
  ["TAILLE_GENEREE", /^TAILLE_GENEREE\s*=\s*(\d+)/m, /export const TAILLE_GENEREE\s*=\s*(\d+)/],
  ["TAILLE_MIN", /^TAILLE_MIN\s*=\s*(\d+)/m, /export const TAILLE_MIN\s*=\s*(\d+)/],
  ["TAILLE_MAX", /^TAILLE_MAX\s*=\s*(\d+)/m, /export const TAILLE_MAX\s*=\s*(\d+)/],
];
for (const [nom, motifServeur, motifClient] of paires) {
  const a = valeur(serveur, motifServeur, nom, "codes.py");
  const b = valeur(client, motifClient, nom, "code.ts");
  if (a !== b) fautes.push(`${nom} : « ${a} » au serveur, « ${b} » au back-office.`);
}

function correspondances(source, motif, fichier) {
  const bloc = valeur(source, motif, "CORRESPONDANCES", fichier);
  const paires = [...bloc.matchAll(/["']?([A-Z])["']?\s*:\s*["']([0-9A-Z])["']/g)].map(([, a, b]) => `${a}>${b}`);
  return paires.sort().join(",");
}
const corrServeur = correspondances(serveur, /^CORRESPONDANCES\s*=\s*\{([^}]*)\}/m, "codes.py");
const corrClient = correspondances(client, /CORRESPONDANCES[^=]*=\s*\{([^}]*)\}/, "code.ts");
if (!corrServeur) {
  console.error("check:parrainage : aucune correspondance lue dans codes.py.");
  process.exit(2);
}
if (corrServeur !== corrClient) {
  fautes.push(`CORRESPONDANCES : « ${corrServeur} » au serveur, « ${corrClient} » au back-office.`);
}

// ── Saisie et affichage d'un code ─────────────────────────────────────────────
// 3. Un code se TAPE par `ChampCode`, qui le met en majuscules à chaque frappe :
//    un `<Input>` de code taperait des minuscules jusqu'à l'envoi.
// 4. Un code s'AFFICHE par `CodeParrainage` : une présentation par écran
//    finirait par en donner trois.
const PROPRES = new Set(["components/parrainage/champ-code.tsx", "components/parrainage/code-parrainage.tsx"]);

/** Les balises `<Input …>` d'une source, attributs compris (accolades et `=>` tolérés). */
function balisesInput(source) {
  const balises = [];
  for (const debut of source.matchAll(/<Input\b/g)) {
    let profondeur = 0;
    let i = debut.index;
    for (; i < source.length; i++) {
      const c = source[i];
      if (c === "{") profondeur++;
      else if (c === "}") profondeur--;
      else if (c === ">" && profondeur === 0) break;
    }
    balises.push({ texte: source.slice(debut.index, i + 1), ligne: source.slice(0, debut.index).split("\n").length });
  }
  return balises;
}

let champsCode = 0;
let affichagesCode = 0;
for (const chemin of tous) {
  const rel = relative(RACINE, chemin);
  if (!DU_MODULE.some((motif) => motif.test(rel)) || PROPRES.has(rel)) continue;
  const source = readFileSync(chemin, "utf8");
  champsCode += (source.match(/<ChampCode\b/g) ?? []).length;
  affichagesCode += (source.match(/<CodeParrainage\b/g) ?? []).length;
  for (const { texte, ligne } of balisesInput(source)) {
    if (/\b(?:id|name|htmlFor)=["'][^"']*code/i.test(texte)) {
      fautes.push(`${rel}:${ligne} tape un code dans un <Input> : employez <ChampCode>, qui le met en majuscules.`);
    }
  }
  for (const trouve of source.matchAll(/(?<![=-])>\s*\{[^}\n]*\.code\??\.code\b[^}\n]*\}/g)) {
    const ligne = source.slice(0, trouve.index).split("\n").length;
    fautes.push(`${rel}:${ligne} affiche un code à la main : employez <CodeParrainage>.`);
  }
}
if (champsCode < 3 || affichagesCode < 4) {
  console.error(
    `check:parrainage : ${champsCode} <ChampCode> et ${affichagesCode} <CodeParrainage> trouvés (au moins 3 et 4 attendus). Le balayage ne voit plus les champs.`,
  );
  process.exit(2);
}

// ── Vocabulaire ───────────────────────────────────────────────────────────────
// 5. « Argent » est devenu « Finance », « Nouvelles » est devenu « Notifications ».
//    Les tests sont écartés : ils NOMMENT ces mots pour vérifier leur absence.
const MOTS_REMPLACES = /\b(?:argent|nouvelles)\b/i;

/** Les morceaux de texte visibles d'une source (chaînes, gabarits, texte JSX), hors chemins d'import. */
function textesDe(code, nom) {
  const source = ts.createSourceFile(nom, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const sortie = [];
  const visiter = (n) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier) return;
    if (
      ts.isStringLiteral(n) ||
      ts.isNoSubstitutionTemplateLiteral(n) ||
      ts.isTemplateHead(n) ||
      ts.isTemplateMiddle(n) ||
      ts.isTemplateTail(n) ||
      ts.isJsxText(n)
    ) {
      sortie.push({ texte: n.text, ligne: source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1 });
    }
    ts.forEachChild(n, visiter);
  };
  visiter(source);
  return sortie;
}

// Le balayage doit mordre : un texte fautif posé seul sur sa ligne de JSX, et
// rien sur un commentaire ni un identifiant.
{
  const fautif = "const t = `Voir l'argent`;\n<p>\n  Nouvelles\n</p>;";
  const sain = "// l'argent du marchand\nconst argent = 1;\nconst nouvelles = argent;";
  const mord = textesDe(fautif, "x.tsx").filter((t) => MOTS_REMPLACES.test(t.texte)).map((t) => t.ligne).join(",");
  if (mord !== "1,3" || textesDe(sain, "y.tsx").some((t) => MOTS_REMPLACES.test(t.texte))) {
    console.error(`check:parrainage : le contrôle du vocabulaire ne mord plus (lignes trouvées : « ${mord} »).`);
    process.exit(2);
  }
}

let textesLus = 0;
for (const chemin of tous) {
  const rel = relative(RACINE, chemin);
  if (!DU_MODULE.some((motif) => motif.test(rel)) || /\.test\.tsx?$/.test(rel)) continue;
  for (const { texte, ligne } of textesDe(readFileSync(chemin, "utf8"), rel)) {
    textesLus += 1;
    const mot = texte.match(MOTS_REMPLACES);
    if (mot) fautes.push(`${rel}:${ligne} dit « ${mot[0]} » : le module dit « Finance » et « Notifications ».`);
  }
}
if (textesLus < 500) {
  console.error(`check:parrainage : ${textesLus} textes lus dans le module, moins de 500. Le balayage du vocabulaire ne lit rien.`);
  process.exit(2);
}

if (fautes.length) {
  console.error("check:parrainage : refusé.\n" + fautes.map((f) => `  - ${f}`).join("\n"));
  process.exit(1);
}
console.log(`check:parrainage : ${tous.length} fichiers balayés, isolation et parité conformes.`);
