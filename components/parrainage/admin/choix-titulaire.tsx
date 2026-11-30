"use client";

/**
 * Choisir un partenaire ou un agent (direct ou d'un partenaire) : un champ qui
 * s'ouvre comme un `Select`, une recherche, deux groupes.
 *
 * ⚠ La recherche part au SERVEUR (nom, e-mail, zone ou code) : `shouldFilter`
 * est coupé, sinon le filtre local de la palette masquerait un titulaire trouvé
 * par son code, qui n'apparaît pas dans le libellé tel qu'on l'a tapé. Quand le
 * serveur trouve plus qu'on n'affiche, chaque groupe le dit.
 *
 * ⚠ Les deux listes ne se demandent qu'à l'ouverture du champ.
 */
import { Check, Handshake, UserCheck } from "lucide-react";
import { useState } from "react";

import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { ChampCombobox, ResultatsTronques } from "@/components/parrainage/commun/champ-recherche";
import { CommandEmpty, CommandGroup, CommandItem } from "@/components/ui/command";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { Agent, Page, Partenaire } from "@/lib/parrainage/types";
import { useLecture } from "@/lib/parrainage/use-parrainage";
import { cn } from "@/lib/utils";

export type Titulaire = { type: "partner" | "agent"; id: string; name: string };

const PAR_GROUPE = 8;

export function ChoixTitulaire({
  valeur,
  onChange,
  placeholder = "Choisir un partenaire ou un agent",
  id,
  libelleAccessible,
  invalide,
  disabled,
  className,
}: {
  valeur: Titulaire | null;
  onChange: (t: Titulaire | null) => void;
  placeholder?: string;
  id?: string;
  libelleAccessible?: string;
  invalide?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [recherche, setRecherche] = useState("");
  const q = useDebouncedValue(recherche.trim(), 300);
  const params = { q: q || undefined, page_size: PAR_GROUPE };
  const partenaires = useLecture<Page<Partenaire>>("/partners/admin/partenaires/", { ...params, etat: "ouvert" }, ouvert, { garderPrecedent: true });
  const agents = useLecture<Page<Agent>>("/partners/admin/agents/", { ...params, etat: "actif" }, ouvert, { garderPrecedent: true });
  const charge = partenaires.isFetching || agents.isFetching || recherche.trim() !== q;
  const choisi = (type: Titulaire["type"], id: string) => valeur?.type === type && valeur.id === id;
  const choisir = (t: Titulaire) => {
    onChange(choisi(t.type, t.id) ? null : t);
    setOuvert(false);
    setRecherche("");
  };

  return (
    <ChampCombobox
      id={id}
      libelleAccessible={libelleAccessible}
      valeur={
        valeur && (
          <span className="flex min-w-0 items-center gap-2">
            {valeur.type === "partner" ? (
              <Handshake className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            ) : (
              <UserCheck className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            )}
            <span className="truncate">{valeur.name}</span>
          </span>
        )
      }
      placeholder={placeholder}
      placeholderRecherche="Nom, e-mail, zone ou code"
      recherche={recherche}
      onRecherche={setRecherche}
      chargement={charge}
      ouvert={ouvert}
      onOuvert={setOuvert}
      invalide={invalide}
      disabled={disabled}
      className={className}
    >
      {!charge && <CommandEmpty>Aucun partenaire ni agent ne correspond.</CommandEmpty>}
      {(partenaires.data?.results.length ?? 0) > 0 && (
        <CommandGroup heading="Partenaires">
          {partenaires.data!.results.map((p) => (
            <CommandItem key={`p-${p.id}`} value={`p-${p.id}`} onSelect={() => choisir({ type: "partner", id: p.id, name: p.name })} className="gap-3">
              <Handshake className="h-4 w-4 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                {p.name}
                {p.zone && <span className="text-muted-foreground"> · {p.zone}</span>}
              </span>
              <CodeParrainage code={p.code?.code} />
              <Check className={cn("h-4 w-4", choisi("partner", p.id) ? "opacity-100" : "opacity-0")} aria-hidden />
            </CommandItem>
          ))}
          <ResultatsTronques montres={partenaires.data!.results.length} total={partenaires.data!.count} />
        </CommandGroup>
      )}
      {(agents.data?.results.length ?? 0) > 0 && (
        <CommandGroup heading="Agents">
          {agents.data!.results.map((a) => (
            <CommandItem key={`a-${a.id}`} value={`a-${a.id}`} onSelect={() => choisir({ type: "agent", id: a.id, name: a.name })} className="gap-3">
              <UserCheck className="h-4 w-4 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                {a.name}
                <span className="text-muted-foreground"> · {a.is_direct ? "agent direct" : `agent de ${a.partner_name}`}</span>
              </span>
              <CodeParrainage code={a.code?.code} />
              <Check className={cn("h-4 w-4", choisi("agent", a.id) ? "opacity-100" : "opacity-0")} aria-hidden />
            </CommandItem>
          ))}
          <ResultatsTronques montres={agents.data!.results.length} total={agents.data!.count} />
        </CommandGroup>
      )}
    </ChampCombobox>
  );
}
