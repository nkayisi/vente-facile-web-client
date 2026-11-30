"use client";

/**
 * Les champs de choix du parrainage : fermés, ils montrent ce qui est choisi ;
 * ouverts (clic, Entrée, flèche du bas), une recherche et la liste.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │ CHAQUE FRAPPE REPART AU SERVEUR (`?q=`), JAMAIS UN FILTRE LOCAL.      │
 * │                                                                      │
 * │ Charger une page (`page_size: 100`) puis filtrer dans le navigateur   │
 * │ cachait tout ce qui était au-delà de la première page, sans un mot :  │
 * │ un appareil, une boutique ou un agent existait, et ne se trouvait     │
 * │ pas. Le serveur cherche dans TOUTE la liste ; quand il trouve plus    │
 * │ qu'on n'affiche, la liste le DIT, et on précise la recherche.         │
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ LA LISTE NE SE CHARGE QU'À L'OUVERTURE : un champ fermé ne coûte rien.
 *
 * ⚠ `modal` : dans une boîte de dialogue, la liste est rendue hors de la boîte
 * (un portail) ; sans son propre verrou de défilement, la molette y serait
 * bloquée par celui de la boîte, et une longue liste ne défilerait pas.
 */
import { Check, ChevronsUpDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { PlusQueLaListe } from "@/components/shared/plus-que-la-liste";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { Page } from "@/lib/parrainage/types";
import { useLecture, type Params } from "@/lib/parrainage/use-parrainage";
import { cn } from "@/lib/utils";

const ATTENTE_MS = 300;

/** « 8 résultats affichés sur 42 : précisez la recherche. » La phrase de tout le back-office. */
export function ResultatsTronques({ montres, total }: { montres: number; total: number | undefined }) {
  return <PlusQueLaListe montres={montres} total={total} className="px-3 py-2" />;
}

/**
 * Le champ lui-même : un déclencheur qui ressemble à un `Select`, et une
 * recherche dans un menu. Contrôlé, pour que celui qui lit les données sache
 * quand la liste est ouverte (et seulement alors, la demande au serveur).
 */
export function ChampCombobox({
  id,
  libelleAccessible,
  valeur,
  placeholder,
  placeholderRecherche = "Rechercher…",
  recherche,
  onRecherche,
  chargement = false,
  ouvert,
  onOuvert,
  disabled = false,
  invalide = false,
  className,
  children,
}: {
  id?: string;
  libelleAccessible?: string;
  /** Ce qui est choisi, tel qu'on le montre champ fermé ; `null` : le texte indicatif. */
  valeur: ReactNode | null;
  placeholder: string;
  placeholderRecherche?: string;
  recherche: string;
  onRecherche: (terme: string) => void;
  chargement?: boolean;
  ouvert: boolean;
  onOuvert: (ouvert: boolean) => void;
  disabled?: boolean;
  invalide?: boolean;
  className?: string;
  /** Le contenu de la liste : des `CommandGroup`, `CommandItem`… */
  children: ReactNode;
}) {
  const idListe = useId();
  const basculer = (o: boolean) => {
    onOuvert(o);
    // Une recherche ne survit pas à la fermeture : la liste rouvre sur tout.
    if (!o) onRecherche("");
  };

  return (
    <Popover open={ouvert} onOpenChange={basculer} modal>
      <PopoverTrigger asChild>
        {/* L'allure exacte d'un `SelectTrigger` : un champ, pas un bouton. */}
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={ouvert}
          aria-controls={idListe}
          aria-label={libelleAccessible}
          aria-invalid={invalide || undefined}
          disabled={disabled}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && !ouvert) {
              e.preventDefault();
              basculer(true);
            }
          }}
          className={cn(
            "flex min-h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-card px-3 py-2 text-left text-sm shadow-xs transition-[color,box-shadow] outline-none",
            "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            "aria-invalid:border-destructive aria-invalid:ring-destructive/20 disabled:cursor-not-allowed disabled:opacity-50",
            valeur === null && "text-muted-foreground",
            className,
          )}
        >
          <span className="min-w-0 flex-1 truncate">{valeur ?? placeholder}</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent id={idListe} className="w-(--radix-popover-trigger-width) min-w-72 p-0" align="start">
        <Command shouldFilter={false}>
          <div className="relative">
            <CommandInput placeholder={placeholderRecherche} value={recherche} onValueChange={onRecherche} />
            {chargement && <Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />}
          </div>
          <CommandList className="max-h-72">{children}</CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Un champ qui choisit dans une liste du SERVEUR : `chemin` reçoit `q` et
 * `page_size`, et rend une page (`{count, results}`) ou un tableau.
 */
export function ChampRecherche<T>({
  chemin,
  params,
  actif = true,
  taille = 20,
  valeur,
  placeholder,
  placeholderRecherche,
  vide = "Aucun résultat ne correspond.",
  videSansRecherche,
  cle,
  rendu,
  estChoisi,
  raisonIndisponible,
  onChoisir,
  garderOuvert = false,
  avant,
  id,
  libelleAccessible,
  disabled,
  invalide,
  className,
}: {
  chemin: string;
  params?: Params;
  /** Faux : la liste ne se demande pas (un vendeur pas encore choisi). */
  actif?: boolean;
  taille?: number;
  valeur: ReactNode | null;
  placeholder: string;
  placeholderRecherche?: string;
  vide?: string;
  /** Ce que dit une liste vide quand rien n'est cherché : « Il ne détient rien ». */
  videSansRecherche?: string;
  cle: (t: T) => string;
  rendu: (t: T) => ReactNode;
  estChoisi?: (t: T) => boolean;
  /** Pourquoi on ne peut pas choisir cette ligne ; elle reste visible, grisée. */
  raisonIndisponible?: (t: T) => string | null;
  onChoisir: (t: T) => void;
  /** Vrai pour un choix multiple : la liste reste ouverte après un choix. */
  garderOuvert?: boolean;
  /** Des choix fixes avant les résultats (« Tous les articles ») ; reçoit de quoi fermer. */
  avant?: (fermer: () => void) => ReactNode;
  id?: string;
  libelleAccessible?: string;
  disabled?: boolean;
  invalide?: boolean;
  className?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [recherche, setRecherche] = useState("");
  const q = useDebouncedValue(recherche.trim(), ATTENTE_MS);
  const lecture = useLecture<Page<T> | T[]>(chemin, { ...params, q: q || undefined, page_size: taille }, actif && ouvert, {
    garderPrecedent: true,
  });
  const lignes = Array.isArray(lecture.data) ? lecture.data : (lecture.data?.results ?? []);
  const total = Array.isArray(lecture.data) ? lecture.data.length : lecture.data?.count;
  const enAttente = lecture.isFetching || recherche.trim() !== q;
  const fermer = () => {
    setOuvert(false);
    setRecherche("");
  };

  return (
    <ChampCombobox
      id={id}
      libelleAccessible={libelleAccessible}
      valeur={valeur}
      placeholder={placeholder}
      placeholderRecherche={placeholderRecherche}
      recherche={recherche}
      onRecherche={setRecherche}
      chargement={enAttente}
      ouvert={ouvert}
      onOuvert={setOuvert}
      disabled={disabled || !actif}
      invalide={invalide}
      className={className}
    >
      {avant && <CommandGroup>{avant(fermer)}</CommandGroup>}
      {lecture.isError ? (
        <p className="px-3 py-6 text-center text-sm text-destructive">La liste n&apos;a pas pu être lue. Réessayez.</p>
      ) : (
        !enAttente && !lignes.length && (
          // `CommandEmpty` ne paraît que sans aucun élément : avec des choix fixes, on écrit le vide nous-mêmes.
          avant ? (
            <p className="px-3 py-4 text-center text-sm text-muted-foreground">{q ? vide : (videSansRecherche ?? vide)}</p>
          ) : (
            <CommandEmpty>{q ? vide : (videSansRecherche ?? vide)}</CommandEmpty>
          )
        )
      )}
      {lignes.length > 0 && (
        <CommandGroup>
          {lignes.map((t) => {
            const choisi = estChoisi?.(t) ?? false;
            const raison = choisi ? null : (raisonIndisponible?.(t) ?? null);
            return (
              <CommandItem
                key={cle(t)}
                value={cle(t)}
                disabled={Boolean(raison)}
                onSelect={() => {
                  onChoisir(t);
                  if (!garderOuvert) fermer();
                }}
                className="items-start gap-3"
              >
                <div className="min-w-0 flex-1">
                  {rendu(t)}
                  {raison && <p className="mt-0.5 text-xs text-muted-foreground">{raison}</p>}
                </div>
                <Check className={cn("mt-0.5 h-4 w-4 shrink-0", choisi ? "opacity-100" : "opacity-0")} aria-hidden />
              </CommandItem>
            );
          })}
        </CommandGroup>
      )}
      <ResultatsTronques montres={lignes.length} total={total} />
    </ChampCombobox>
  );
}
