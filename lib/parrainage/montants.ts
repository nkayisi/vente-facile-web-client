/**
 * Additionner des montants reçus en chaînes, sans virgule flottante.
 *
 * ⚠ `Number("0.1") + Number("0.2")` vaut 0,30000000000000004 : un relevé qui
 * additionne commissions, rattrapages et contrepassations doit rendre le même
 * nombre que le serveur. On additionne en entiers, à la plus grande précision
 * des termes, et on rend une chaîne.
 */
export function sommeDecimale(...valeurs: Array<string | null | undefined>): string {
  const termes = valeurs.map((v) => (v ?? "0").trim() || "0");
  const decimales = Math.max(0, ...termes.map((t) => (t.split(".")[1] ?? "").length));
  const echelle = BigInt(10) ** BigInt(decimales);
  let total = BigInt(0);
  for (const t of termes) {
    const negatif = t.startsWith("-");
    const [entier, fraction = ""] = t.replace(/^[-+]/, "").split(".");
    const unites = BigInt(entier || "0") * echelle + BigInt((fraction + "0".repeat(decimales)).slice(0, decimales) || "0");
    total += negatif ? -unites : unites;
  }
  const signe = total < BigInt(0) ? "-" : "";
  const absolu = total < BigInt(0) ? -total : total;
  if (decimales === 0) return `${signe}${absolu}`;
  const brut = absolu.toString().padStart(decimales + 1, "0");
  return `${signe}${brut.slice(0, -decimales)}.${brut.slice(-decimales)}`;
}

/**
 * Des montants regroupés PAR DEVISE, jamais additionnés entre devises.
 *
 * Rend une ligne par devise présente, dans l'ordre alphabétique de la devise
 * (un ordre stable : deux lectures du même écran ne doivent pas permuter les
 * lignes). Une devise dont le total vaut zéro est gardée : « 0 FC dû » est une
 * information, son absence se lirait comme une donnée manquante.
 */
export function totauxParDevise(entrees: Array<{ currency: string; montant: string | null | undefined }>): Array<{ currency: string; total: string }> {
  const parDevise = new Map<string, string[]>();
  for (const e of entrees) {
    const liste = parDevise.get(e.currency) ?? [];
    liste.push(e.montant ?? "0");
    parDevise.set(e.currency, liste);
  }
  return [...parDevise.keys()].sort().map((currency) => ({ currency, total: sommeDecimale(...(parDevise.get(currency) ?? [])) }));
}

/** Un montant reçu en chaîne est-il strictement positif ? Sans `Number` pour un montant à sept chiffres. */
export function estPositif(valeur: string | null | undefined): boolean {
  const v = (valeur ?? "").trim();
  if (!v || v.startsWith("-")) return false;
  return /[1-9]/.test(v);
}

/**
 * Un prix multiplié par un nombre ENTIER d'appareils, en entiers : « 120.50 »
 * × 3 rend « 361.50 », aux décimales du prix.
 *
 * ⚠ Un APERÇU seulement : le total qui compte est celui du serveur, qui lit le
 * prix du catalogue au moment de la vente.
 */
export function produitDecimal(prix: string | null | undefined, nombre: number): string {
  const t = (prix ?? "0").trim() || "0";
  const negatif = t.startsWith("-");
  const [entier, fraction = ""] = t.replace(/^[-+]/, "").split(".");
  const decimales = fraction.length;
  const unites = BigInt(`${entier || "0"}${fraction}`) * BigInt(Math.max(0, Math.trunc(nombre)));
  const brut = unites.toString().padStart(decimales + 1, "0");
  const signe = negatif && unites !== BigInt(0) ? "-" : "";
  return decimales ? `${signe}${brut.slice(0, -decimales)}.${brut.slice(-decimales)}` : `${signe}${brut}`;
}
