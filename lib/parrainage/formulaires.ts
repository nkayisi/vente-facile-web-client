/**
 * Ce qu'un formulaire du parrainage envoie : des chaînes (la fin d'un contrat
 * sans date de fin vaut `null`), et seulement les coordonnées de versement du
 * moyen choisi.
 */
import type { DonneesCompte } from "@/components/parrainage/admin/formulaire-compte";

/**
 * Un taux saisi : vide veut dire « rien sur cette source », donc `null`.
 *
 * ⚠ Les deux taux partent TOUJOURS ensemble : le serveur garde le taux en
 * vigueur pour une clé absente, et un formulaire qui montre les deux doit
 * pouvoir en retirer un.
 */
export function lireTaux(saisie: string): string | null {
  const t = saisie.replace(",", ".").trim();
  return t === "" ? null : t;
}

export function corpsDesTaux(abonnement: string, materiel: string): { rate: string | null; equipment_rate: string | null } {
  return { rate: lireTaux(abonnement), equipment_rate: lireTaux(materiel) };
}

/** Le serveur refuse un compte sans aucun taux (`aucun_taux`) : on le dit avant l'envoi. */
export function aucunTaux(abonnement: string, materiel: string): boolean {
  return lireTaux(abonnement) === null && lireTaux(materiel) === null;
}

export const PHRASE_AUCUN_TAUX = "Fixez au moins un taux : sur les abonnements, sur le matériel, ou les deux.";

export function corpsDuCompte(d: DonneesCompte, genre: "partenaire" | "agent") {
  const corps: Record<string, string | null> = {
    email: d.email.trim(), first_name: d.first_name.trim(), last_name: d.last_name.trim(),
    phone: d.phone.trim(), zone: d.zone.trim(), ...corpsDesTaux(d.rate, d.equipment_rate), code: d.code.trim(),
    contract_start: d.contract_start,
    // ⚠ Sans date de fin : `null`, jamais « » (un contrat à durée indéterminée).
    contract_end: d.sans_fin ? null : d.contract_end || null,
    payout_method: d.payout_method,
  };
  if (genre === "partenaire") corps.id_number = (d.id_number ?? "").trim();
  if (d.payout_method === "mobile_money") Object.assign(corps, { mm_number: d.mm_number, mm_operator: d.mm_operator });
  if (d.payout_method === "bank") {
    Object.assign(corps, { bank_name: d.bank_name, bank_account: d.bank_account, account_holder: d.account_holder });
  }
  return corps;
}
