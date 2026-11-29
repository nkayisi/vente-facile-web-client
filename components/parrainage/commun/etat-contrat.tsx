/**
 * L'état d'un contrat de partenaire (ou d'agent direct), en une pastille.
 *
 * Fermé, échu, bientôt fini, en cours : la fin s'annonce trente jours avant,
 * parce que c'est le temps qu'il faut pour la prolonger avant qu'une
 * commission ne tombe hors contrat.
 *
 * ⚠ Un début sans fin est un contrat à DURÉE INDÉTERMINÉE, pas « sans contrat » :
 * l'appelant passe `debut` pour que la pastille les distingue.
 */
import { estSansFin, jourCourt, joursAvant } from "@/lib/parrainage/dates";

import { Pastille } from "./pastille";

export function EtatContrat({
  debut,
  fin,
  ferme = false,
  echu,
}: {
  debut: string | null | undefined;
  fin: string | null | undefined;
  ferme?: boolean;
  echu?: boolean;
}) {
  if (ferme) return <Pastille ton="danger" point>Fermé</Pastille>;
  if (estSansFin(debut, fin)) return <Pastille ton="succes" point>Durée indéterminée</Pastille>;
  const reste = joursAvant(fin);
  if (reste === null) return <Pastille>Sans contrat</Pastille>;
  if (echu || reste < 0) return <Pastille ton="neutre">Échu le {jourCourt(fin)}</Pastille>;
  if (reste <= 30) {
    return (
      <Pastille ton="attention" point>
        {reste === 0 ? "Finit aujourd'hui" : `Finit dans ${reste} j`}
      </Pastille>
    );
  }
  return <Pastille ton="succes" point>Jusqu&apos;au {jourCourt(fin)}</Pastille>;
}
