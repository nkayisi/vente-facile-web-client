/**
 * Le matériel vendu par le réseau : lire un nombre d'appareils, le prix d'un
 * article dans une devise, et le total qu'une vente annoncera.
 *
 * ⚠ UN NOMBRE D'APPAREILS EST UN ENTIER : on ne vend pas une demi-imprimante.
 * La règle est celle du serveur (`apps/partners/stock.py::entier`) : chiffres
 * ASCII seulement, ni virgule ni point. « 1,5 » est refusé, jamais arrondi.
 *
 * ⚠ LE PRIX N'EST JAMAIS SAISI : il vient du catalogue, et le total affiché
 * n'est qu'un aperçu. Celui qui fait foi est celui du serveur.
 */
import { produitDecimal, sommeDecimale } from "./montants";

/** Au-delà, une faute de frappe (« 1000 » pour « 10 ») plus qu'une vente. */
const MAXIMUM = 100000;

export type LectureAppareils = { nombre: number; erreur?: undefined } | { nombre?: undefined; erreur: string };

export function lireAppareils(saisie: string, { signe = false }: { signe?: boolean } = {}): LectureAppareils {
  const t = saisie.trim();
  if (!t) return { erreur: "Indiquez un nombre d'appareils." };
  const negatif = signe && t.startsWith("-");
  const corps = negatif ? t.slice(1) : t;
  if (!/^[0-9]+$/.test(corps)) return { erreur: "Un nombre d'appareils est un entier, sans virgule." };
  const nombre = Number(corps);
  if (nombre > MAXIMUM) return { erreur: "Ce nombre paraît trop grand : vérifiez la saisie." };
  if (nombre === 0) return { erreur: signe ? "Un ajustement change le stock d'au moins un appareil." : "Au moins un appareil." };
  return { nombre: negatif ? -nombre : nombre };
}

/** « 1 appareil », « 3 appareils » : l'accord, jamais « appareil(s) ». */
export function phraseAppareils(nombre: number): string {
  return `${nombre} ${Math.abs(nombre) > 1 ? "appareils" : "appareil"}`;
}

/** Le prix d'un article dans une devise, ou `null` : il ne s'y vend pas. */
export function prixDans(article: { prices: Array<{ currency: string; amount: string }> }, devise: string): string | null {
  return article.prices.find((p) => p.currency === devise)?.amount ?? null;
}

export type Prix = { currency: string; amount: string };

/** Un appareil qu'un vendeur détient : ce que le champ « Appareils vendus » propose. */
export type AppareilDetenu = { id: string; name: string; prices: Prix[]; units: number };

/** Les devises où TOUS les appareils ont un prix, dans un ordre stable. */
export function devisesCommunes(appareils: Array<{ prices: Prix[] }>): string[] {
  if (!appareils.length) return [];
  const [premier, ...reste] = appareils;
  return premier.prices
    .map((p) => p.currency)
    .filter((d) => reste.every((a) => a.prices.some((p) => p.currency === d)))
    .sort();
}

/**
 * La devise d'une vente, d'après ses appareils et le choix du vendeur.
 *
 * ⚠ UNE VENTE SE RÈGLE DANS UNE SEULE DEVISE (`ventes_materiel.py`) : chaque
 * appareil doit y avoir un prix. Quand plusieurs devises le permettent, ON NE
 * CHOISIT PAS À LA PLACE de celui qui enregistre : le prix annoncé à
 * l'acheteur n'est pas le même, et deviner ferait encaisser un autre montant
 * que celui qu'il a payé. `devise` reste alors nulle tant qu'il n'a pas choisi.
 */
export type DeviseDeLaVente =
  | { etat: "aucun_appareil" }
  | { etat: "conflit" }
  | { etat: "imposee"; devise: string }
  | { etat: "a_choisir"; choix: string[]; devise: string | null };

export function deviseDeLaVente(appareils: Array<{ prices: Prix[] }>, choisie: string): DeviseDeLaVente {
  if (!appareils.length) return { etat: "aucun_appareil" };
  const communes = devisesCommunes(appareils);
  if (!communes.length) return { etat: "conflit" };
  if (communes.length === 1) return { etat: "imposee", devise: communes[0] };
  return { etat: "a_choisir", choix: communes, devise: communes.includes(choisie) ? choisie : null };
}

/** La devise retenue, ou "" tant qu'elle n'est pas connue. */
export function deviseRetenue(d: DeviseDeLaVente): string {
  if (d.etat === "imposee") return d.devise;
  if (d.etat === "a_choisir") return d.devise ?? "";
  return "";
}

/**
 * Pourquoi un appareil ne peut pas rejoindre la vente, ou `null`.
 *
 * Il doit avoir un prix dans la devise déjà retenue, ou (tant qu'elle ne l'est
 * pas) dans l'une des devises encore possibles : sinon la vente n'aurait plus
 * aucune devise commune.
 */
export function raisonNonAjoutable(
  appareil: { prices: Prix[] },
  deja: Array<{ prices: Prix[] }>,
  choisie: string,
): string | null {
  if (!appareil.prices.length) return "Sans prix au catalogue : il ne se vend pas.";
  const d = deviseDeLaVente(deja, choisie);
  const possibles =
    d.etat === "imposee" ? [d.devise] : d.etat === "a_choisir" ? (d.devise ? [d.devise] : d.choix) : null;
  if (!possibles || appareil.prices.some((p) => possibles.includes(p.currency))) return null;
  return possibles.length === 1
    ? `Pas de prix en ${possibles[0]} : une vente se règle dans une seule devise.`
    : "Aucun prix dans la devise des appareils déjà choisis.";
}

/** Ce que l'on saisit : les appareils choisis, leur nombre, et la devise choisie. */
export interface SaisieAppareils {
  choisis: AppareilDetenu[];
  nombres: Record<string, string>;
  devise: string;
}

export const SAISIE_APPAREILS_VIDE: SaisieAppareils = { choisis: [], nombres: {}, devise: "" };

/** Ajouter un appareil (un appareil par défaut), ou le retirer s'il y est déjà. */
export function basculerAppareil(s: SaisieAppareils, appareil: AppareilDetenu): SaisieAppareils {
  if (s.choisis.some((a) => a.id === appareil.id)) return retirerAppareil(s, appareil.id);
  return { ...s, choisis: [...s.choisis, appareil], nombres: { ...s.nombres, [appareil.id]: "1" } };
}

export function retirerAppareil(s: SaisieAppareils, id: string): SaisieAppareils {
  const nombres = { ...s.nombres };
  delete nombres[id];
  return { ...s, choisis: s.choisis.filter((a) => a.id !== id), nombres };
}

/**
 * Lire la saisie : chaque ligne, son nombre, ce qu'elle a de faux, et le total
 * dans la devise retenue. Le total n'est qu'un aperçu : celui du serveur fait foi.
 */
export function lireSaisieAppareils(s: SaisieAppareils) {
  const devise = deviseDeLaVente(s.choisis, s.devise);
  const retenue = deviseRetenue(devise);
  const lignes = s.choisis.map((appareil) => {
    const saisie = s.nombres[appareil.id] ?? "";
    const lu = lireAppareils(saisie);
    const trop = lu.nombre !== undefined && lu.nombre > appareil.units;
    return { appareil, saisie, lu, trop, prix: retenue ? prixDans(appareil, retenue) : null };
  });
  const fautive = lignes.some((l) => l.lu.erreur || l.trop);
  const valides = lignes.flatMap((l) => (l.lu.nombre !== undefined && !l.trop ? [{ appareil: l.appareil, nombre: l.lu.nombre }] : []));
  const totalDans = (code: string) => totalDesLignes(valides.map((l) => ({ prix: prixDans(l.appareil, code), nombre: l.nombre })));
  return {
    devise,
    retenue,
    lignes,
    valides,
    fautive,
    totalDans,
    /** Tout est dit : des appareils, chacun avec un nombre juste, et une devise. */
    complete: Boolean(valides.length && !fautive && retenue),
  };
}

/** Le total d'un aperçu : prix du catalogue × nombre, sommés en entiers. */
export function totalDesLignes(lignes: Array<{ prix: string | null; nombre: number }>): string {
  return sommeDecimale(...lignes.map((l) => produitDecimal(l.prix, l.nombre)));
}

/** Qui a acheté : une boutique de la plateforme, ou un client libre. */
export function nomDeLAcheteur(acheteur: { organization: { name: string } | null; name: string }): string {
  return acheteur.organization?.name || acheteur.name || "-";
}

/** « Partenaire », « Agent de Jean M. », « Agent de Vente Facile ». */
export function roleDuDetenteur(d: { type: "partner" | "agent"; partner: { name: string } | null }): string {
  if (d.type === "partner") return "Partenaire";
  return d.partner ? `Agent de ${d.partner.name}` : "Agent de Vente Facile";
}

type LigneDeMouvement = {
  kind: string;
  units: number;
  group_id: string | null;
  holder: { type: "partner" | "agent"; name: string };
};

/**
 * Ce qu'une ligne du grand livre dit en plus de son genre, dans l'espace.
 *
 * ⚠ UN TRANSFERT S'ÉCRIT EN DEUX LIGNES (une par détenteur, liées par
 * `group_id`) : la ligne du partenaire seule dirait « -2 » sans dire à qui. On
 * nomme donc la contrepartie, lue sur l'autre ligne du même transfert quand
 * elle est dans la page. L'agent, lui, n'a qu'un seul partenaire.
 */
export function detailDuMouvement(
  m: LigneDeMouvement,
  lignes: LigneDeMouvement[],
  { partenaire }: { partenaire: boolean },
): string | null {
  if (m.kind === "transfer") {
    if (!partenaire) return m.units > 0 ? "reçu de mon partenaire" : "rendu à mon partenaire";
    const agent = m.holder.type === "agent" ? m.holder : lignes.find((l) => l !== m && l.group_id && l.group_id === m.group_id && l.holder.type === "agent")?.holder;
    if (!agent) return null;
    const versLAgent = m.holder.type === "agent" ? m.units > 0 : m.units < 0;
    return versLAgent ? `remis à ${agent.name}` : `repris de ${agent.name}`;
  }
  return partenaire && m.holder.type === "agent" ? m.holder.name : null;
}
