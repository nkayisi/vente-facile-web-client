"use client";

/**
 * Qui ouvre la modale d'inscription : le bouton central de la barre du bas, le
 * bouton « Inscrire » de la page Boutiques, l'état vide de Boutiques, et un
 * prospect du carnet (la fiche préremplit le formulaire).
 *
 * ⚠ La modale est MONTÉE À L'OUVERTURE (une clé neuve à chaque fois) : un
 * formulaire vierge, sans remise à zéro à tenir en phase avec les champs.
 *
 * ⚠ `?inscrire=1[&prospect=…]` dans l'adresse ouvre la modale puis disparaît :
 * c'est ce qui garde vivant l'ancien lien `/parrainage/inscrire`, redirigé.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ ⚠ UNE OUVERTURE PAR LIEN N'A LIEU QU'UNE FOIS PAR ADRESSE.               │
 * │                                                                          │
 * │ Next poste les server actions vers l'adresse D'ORIGINE de la page        │
 * │ (`POST /parrainage/boutiques?inscrire=1`, relevé dans son journal, que   │
 * │ l'adresse ait été nettoyée ou non) : le paramètre revenait, l'effet      │
 * │ rouvrait la modale VIERGE juste après l'inscription, et le mot de passe  │
 * │ provisoire pas encore dicté disparaissait (la boutique, elle, était      │
 * │ créée). `servie` retient l'adresse déjà servie : elle ne rouvre plus     │
 * │ rien. C'est LUI qui protège ; `history.replaceState` (intégré au routeur │
 * │ de Next, sans navigation ni requête) ne fait que garder l'adresse        │
 * │ visible propre.                                                          │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { ModaleInscription } from "./modale-inscription";

interface Ouverture {
  prospect?: string | null;
}

const ContexteInscription = createContext<{ ouvrir: (o?: Ouverture) => void } | null>(null);

export function useInscription() {
  const valeur = useContext(ContexteInscription);
  if (!valeur) throw new Error("useInscription s'emploie sous FournisseurInscription.");
  return valeur;
}

export function FournisseurInscription({ children }: { children: React.ReactNode }) {
  const [demande, setDemande] = useState<{ prospect: string | null; n: number } | null>(null);
  const ouvrir = useCallback((o?: Ouverture) => setDemande({ prospect: o?.prospect ?? null, n: Date.now() }), []);
  const valeur = useMemo(() => ({ ouvrir }), [ouvrir]);
  return (
    <ContexteInscription.Provider value={valeur}>
      {children}
      <Suspense fallback={null}>
        <OuvertureParLien ouvrir={ouvrir} />
      </Suspense>
      {demande && <ModaleInscription key={demande.n} prospect={demande.prospect} onFermer={() => setDemande(null)} />}
    </ContexteInscription.Provider>
  );
}

/** `?inscrire=1` ouvre la modale, et l'adresse est rendue propre. */
function OuvertureParLien({ ouvrir }: { ouvrir: (o?: Ouverture) => void }) {
  const params = useSearchParams();
  const chemin = usePathname();
  const demandee = params.get("inscrire");
  const prospect = params.get("prospect");
  /** L'adresse dont la demande a déjà été servie : elle ne rouvre plus rien. */
  const servie = useRef<string | null>(null);
  useEffect(() => {
    if (!demandee) return;
    const cle = `${chemin}?${params.toString()}`;
    if (servie.current === cle) return;
    servie.current = cle;
    ouvrir({ prospect });
    const reste = new URLSearchParams(params.toString());
    reste.delete("inscrire");
    reste.delete("prospect");
    const requete = reste.toString();
    window.history.replaceState(window.history.state, "", requete ? `${chemin}?${requete}` : chemin);
  }, [demandee, prospect, params, chemin, ouvrir]);
  return null;
}
