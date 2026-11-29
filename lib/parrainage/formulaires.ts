/**
 * Ce qu'un formulaire du parrainage envoie : des chaînes (la fin d'un contrat
 * sans date de fin vaut `null`), et seulement les coordonnées de versement du
 * moyen choisi.
 */
import type { DonneesCompte } from "@/components/parrainage/admin/formulaire-compte";

export function corpsDuCompte(d: DonneesCompte, genre: "partenaire" | "agent") {
  const corps: Record<string, string | null> = {
    email: d.email.trim(), first_name: d.first_name.trim(), last_name: d.last_name.trim(),
    phone: d.phone.trim(), zone: d.zone.trim(), rate: d.rate.replace(",", ".").trim(), code: d.code.trim(),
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
