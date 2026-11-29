"use client";

/**
 * Choisir qui a amené un établissement : un partenaire, ou un agent (direct ou
 * d'un partenaire). Une recherche, deux groupes, un choix.
 *
 * ⚠ La recherche part au SERVEUR (nom, e-mail, zone ou code) : `shouldFilter`
 * est coupé, sinon le filtre local de la palette masquerait un titulaire trouvé
 * par son code, qui n'apparaît pas dans le libellé tel qu'on l'a tapé.
 */
import { Check, Handshake, UserCheck } from "lucide-react";
import { useState } from "react";

import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Spinner } from "@/components/ui/spinner";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { Agent, Page, Partenaire } from "@/lib/parrainage/types";
import { useLecture } from "@/lib/parrainage/use-parrainage";
import { cn } from "@/lib/utils";

export type Titulaire = { type: "partner" | "agent"; id: string; name: string };

export function ChoixTitulaire({ valeur, onChange }: { valeur: Titulaire | null; onChange: (t: Titulaire | null) => void }) {
  const [recherche, setRecherche] = useState("");
  const q = useDebouncedValue(recherche, 300);
  const partenaires = useLecture<Page<Partenaire>>("/partners/admin/partenaires/", { q, etat: "ouvert", page_size: 6 });
  const agents = useLecture<Page<Agent>>("/partners/admin/agents/", { q, etat: "actif", page_size: 6 });
  const charge = partenaires.isFetching || agents.isFetching;
  const choisi = (type: Titulaire["type"], id: string) => valeur?.type === type && valeur.id === id;

  return (
    <Command shouldFilter={false} className="rounded-lg border">
      <div className="relative">
        <CommandInput placeholder="Nom, e-mail, zone ou code" value={recherche} onValueChange={setRecherche} />
        {charge && <Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />}
      </div>
      <CommandList className="max-h-60">
        {!charge && <CommandEmpty>Aucun partenaire ni agent ne correspond.</CommandEmpty>}
        {(partenaires.data?.results.length ?? 0) > 0 && (
          <CommandGroup heading="Partenaires">
            {partenaires.data!.results.map((p) => (
              <CommandItem
                key={`p-${p.id}`}
                value={`p-${p.id}`}
                onSelect={() => onChange(choisi("partner", p.id) ? null : { type: "partner", id: p.id, name: p.name })}
                className="gap-3"
              >
                <Handshake className="h-4 w-4 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate">
                  {p.name}
                  {p.zone && <span className="text-muted-foreground"> · {p.zone}</span>}
                </span>
                <CodeParrainage code={p.code?.code} />
                <Check className={cn("h-4 w-4", choisi("partner", p.id) ? "opacity-100" : "opacity-0")} aria-hidden />
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {(agents.data?.results.length ?? 0) > 0 && (
          <CommandGroup heading="Agents">
            {agents.data!.results.map((a) => (
              <CommandItem
                key={`a-${a.id}`}
                value={`a-${a.id}`}
                onSelect={() => onChange(choisi("agent", a.id) ? null : { type: "agent", id: a.id, name: a.name })}
                className="gap-3"
              >
                <UserCheck className="h-4 w-4 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate">
                  {a.name}
                  <span className="text-muted-foreground"> · {a.is_direct ? "agent direct" : `agent de ${a.partner_name}`}</span>
                </span>
                <CodeParrainage code={a.code?.code} />
                <Check className={cn("h-4 w-4", choisi("agent", a.id) ? "opacity-100" : "opacity-0")} aria-hidden />
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );
}
