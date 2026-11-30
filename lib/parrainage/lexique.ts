/**
 * Les mots des chiffres du parrainage, en UN SEUL endroit.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UN MOT, UN SENS, PARTOUT.                                                │
 * │                                                                          │
 * │ Les tuiles de chiffres et la boîte « Que veulent dire ces chiffres ? »   │
 * │ lisent ce module : un titre ne peut plus changer de sens d'un écran à    │
 * │ l'autre. C'était le cas de « Payantes », qui voulait dire « a payé sur   │
 * │ la période » sur l'accueil et « abonnement en cours » sur les boutiques. │
 * │                                                                          │
 * │ ⚠ Pensé pour un agent de terrain : pas de « conversion », pas de         │
 * │ « rattachées », pas d'« argent » ni de « nouvelles » ; une phrase qu'on  │
 * │ dit à voix haute.                                                        │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Module pur, testé.
 */
import type { Role } from "./navigation-espace";

export interface Terme {
  /** Le titre d'une tuile, court : il tient sur deux lignes d'une demi-largeur de téléphone. */
  titre: string;
  /** Ce que le chiffre veut dire, en une ou deux phrases. */
  definition: string | ((role: Role) => string);
  /** Réservé au partenaire (ses agents). */
  partenaireSeul?: boolean;
}

export const LEXIQUE = {
  inscrites: {
    titre: "Boutiques inscrites",
    definition: (role: Role) =>
      role === "partenaire"
        ? "Les boutiques créées avec mon code ou par mon équipe, pendant la période choisie."
        : "Les boutiques créées avec mon code, pendant la période choisie.",
  },
  ont_paye: {
    titre: "Boutiques qui ont payé",
    definition: "Les boutiques qui ont payé au moins un abonnement pendant la période choisie.",
  },
  part_qui_paie: {
    titre: "Inscrites qui ont payé",
    definition: "Sur les boutiques inscrites pendant la période, la part qui a déjà payé son abonnement.",
  },
  qui_vendent: {
    titre: "Boutiques qui vendent",
    definition: "Les boutiques qui ont enregistré au moins une vente ces 30 derniers jours.",
  },
  commissions: {
    titre: "Commissions gagnées",
    definition:
      "Ma part sur les abonnements payés par mes boutiques, et sur le matériel vendu. Elle m'est due dès que le paiement est reçu.",
  },
  deja_recu: {
    titre: "Déjà reçu",
    definition: "Les versements qu'on m'a déjà remis.",
  },
  reste_a_recevoir: {
    titre: "Reste à recevoir",
    definition: "Mes commissions gagnées, moins ce que j'ai déjà reçu. Je peux en demander le versement.",
  },
  a_payer_agents: {
    titre: "À payer à mes agents",
    definition: "La part de mes agents sur les commissions de leurs boutiques, pas encore versée.",
    partenaireSeul: true,
  },
  prevision: {
    titre: "Prévision des 30 prochains jours",
    definition:
      "Ce que je pourrais gagner si mes boutiques renouvellent leur abonnement. Ce n'est pas encore dû.",
  },
  en_essai: {
    titre: "En essai",
    definition: "La boutique utilise Vente Facile gratuitement et n'a pas encore payé.",
  },
  abonnee: {
    titre: "Abonnée",
    definition: "La boutique a un abonnement payé et en cours.",
  },
  en_retard: {
    titre: "En retard",
    definition: "L'abonnement est arrivé à échéance et n'est pas encore renouvelé : c'est le moment de la relancer.",
  },
  materiel_vendu: {
    titre: "Matériel vendu",
    definition: (role: Role) =>
      role === "partenaire"
        ? "Les terminaux et imprimantes vendus par moi ou mon équipe, et réglés pendant la période choisie."
        : "Les terminaux et imprimantes que j'ai vendus, et réglés pendant la période choisie.",
  },
  a_regler: {
    titre: "Ventes à régler",
    definition:
      "Des ventes de matériel déclarées dont le paiement n'est pas encore reçu : réglez-les par Mobile Money, ou remettez les espèces à Vente Facile. Leur commission attend ce règlement.",
  },
  appareils_confies: {
    titre: "Appareils confiés",
    definition: (role: Role) =>
      role === "partenaire"
        ? "Les appareils que Vente Facile m'a confiés, ceux de mes agents compris. On ne vend que ce qu'on détient."
        : "Les appareils qu'on m'a confiés et que je peux vendre. On ne vend que ce qu'on détient.",
  },
  versement: {
    titre: "Versement",
    definition: "Le paiement de mes commissions, par Mobile Money ou par virement.",
  },
  releve: {
    titre: "Relevé",
    definition: "Le récapitulatif d'un mois terminé : commissions, versements et reste à recevoir.",
  },
} satisfies Record<string, Terme>;

export type CleTerme = keyof typeof LEXIQUE;

/** La définition d'un terme pour un rôle. */
export function definition(cle: CleTerme, role: Role): string {
  const d = (LEXIQUE[cle] as Terme).definition;
  return typeof d === "function" ? d(role) : d;
}

/** Les rubriques de la boîte d'explication, dans l'ordre où on lit l'accueil. */
export const RUBRIQUES: Array<{ titre: string; termes: CleTerme[] }> = [
  { titre: "Mes boutiques", termes: ["inscrites", "ont_paye", "part_qui_paie", "qui_vendent", "en_essai", "abonnee", "en_retard"] },
  { titre: "Mes finances", termes: ["commissions", "deja_recu", "reste_a_recevoir", "a_payer_agents", "prevision", "versement", "releve"] },
  { titre: "Mon matériel", termes: ["materiel_vendu", "a_regler", "appareils_confies"] },
];

/** Les termes qu'un rôle voit expliqués (l'agent n'a pas d'agents à payer). */
export function termesPour(role: Role, termes: CleTerme[]): CleTerme[] {
  return termes.filter((c) => !(LEXIQUE[c] as Terme).partenaireSeul || role === "partenaire");
}

/** Les mots que plus aucun titre ne doit porter : du jargon, ou un mot remplacé. */
export const MOTS_ECARTES = /conversion|rattach|argent|nouvelles|payantes/i;
