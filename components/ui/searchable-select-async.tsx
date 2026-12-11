"use client"

import * as React from "react"
import { CheckIcon, ChevronDownIcon, Loader2 } from "lucide-react"

import { PlusQueLaListe } from "@/components/shared/plus-que-la-liste"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

export interface AsyncSelectOption {
  value: string
  label: string
  /** Une pastille de couleur devant le libellé (une rubrique de caisse, par exemple). */
  color?: string
}

/** La pastille d'une option : rien sans couleur. */
function Pastille({ color }: { color?: string }) {
  if (!color) return null
  return <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
}

/**
 * Ce qu'une recherche rend : les options, et (facultatif) combien le SERVEUR
 * en a trouvé. Avec le total, la liste DIT quand elle n'affiche qu'une partie
 * des résultats : sans lui, une recherche trop large se lisait comme complète,
 * et l'article au-delà de la page restait introuvable sans un mot.
 */
export type AsyncSearchResult =
  | AsyncSelectOption[]
  | {
      options: AsyncSelectOption[]
      total?: number
      /** Une page de plus existe : la liste propose « Voir plus ». */
      suivante?: boolean
      /**
       * Une recherche DANS un entrepôt : combien d'articles correspondent
       * ailleurs. Lu par `emptyAction` (« Créer cet article » seulement à zéro).
       */
      ailleurs?: number
    }

export interface ResultatLu {
  options: AsyncSelectOption[]
  total?: number
  suivante?: boolean
  ailleurs?: number
}

/** Une recherche rend des options seules, ou des options avec leur total : on lit l'une ou l'autre. */
export function lireResultat(r: AsyncSearchResult): ResultatLu {
  return Array.isArray(r) ? { options: r } : r
}

/** La page demandée par une recherche : 1 pour la première, puis « Voir plus ». */
export interface ContexteDeRecherche {
  page: number
}

interface SearchableSelectAsyncProps {
  value: string | null | undefined
  onValueChange: (value: string) => void
  /**
   * Variante optionnelle de ``onValueChange`` qui fournit l'option complète
   * (value + label). Utile pour afficher un badge "Filtre actif" sans
   * devoir maintenir un cache parallèle d'options côté caller.
   */
  onSelectOption?: (option: AsyncSelectOption) => void
  /**
   * La recherche, page par page. Une recherche qui rend `suivante: true` fait
   * paraître « Voir plus », qui demande la page suivante du MÊME terme : aucune
   * recherche ne s'arrête à la première page.
   */
  onSearch: (query: string, contexte: ContexteDeRecherche) => Promise<AsyncSearchResult>
  initialOptions?: AsyncSelectOption[]
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  className?: string
  disabled?: boolean
  debounceMs?: number
  /**
   * Ce dont la liste DÉPEND, hors de la requête de recherche.
   *
   * ┌──────────────────────────────────────────────────────────────────┐
   * │ SANS LUI, LA LISTE ACCUMULE L'UNION DE TOUT CE QU'ON A VISITÉ.   │
   * │                                                                  │
   * │ `hasLoadedInitial` empêche de retirer les options quand le        │
   * │ `onSearch` change - une nouvelle closure à chaque rendu, sans     │
   * │ quoi le composant boucherait -, et le chargement initial FUSIONNE │
   * │ au lieu de remplacer. Résultat : après avoir changé d'entrepôt,   │
   * │ le sélecteur d'utilisateur proposait encore les membres du        │
   * │ précédent, et en choisir un rendait 400.                          │
   * │                                                                  │
   * │ La clé est donc EXPLICITE : l'appelant nomme ce qui invalide sa   │
   * │ liste. Une dépendance devinée ferait recharger à chaque rendu.    │
   * └──────────────────────────────────────────────────────────────────┘
   */
  resetKey?: string
  /**
   * Ce que la liste propose quand une recherche ne trouve rien : typiquement
   * « Créer cet article ». Reçoit le terme tapé et le dernier résultat lu
   * (`ailleurs` compris) ; rien n'est rendu sans terme.
   */
  emptyAction?: (terme: string, resultat: ResultatLu) => React.ReactNode
}

export function SearchableSelectAsync({
  value,
  onValueChange,
  onSelectOption,
  onSearch,
  initialOptions = [],
  placeholder = "Sélectionner...",
  searchPlaceholder = "Rechercher...",
  emptyMessage = "Aucun résultat.",
  className,
  disabled = false,
  debounceMs = 300,
  resetKey,
  emptyAction,
}: SearchableSelectAsyncProps) {
  const [open, setOpen] = React.useState(false)
  const [options, setOptions] = React.useState<AsyncSelectOption[]>(initialOptions)
  const [isSearching, setIsSearching] = React.useState(false)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [total, setTotal] = React.useState<number | undefined>(undefined)
  const [page, setPage] = React.useState(1)
  const [suivante, setSuivante] = React.useState(false)
  const [ailleurs, setAilleurs] = React.useState<number | undefined>(undefined)
  const [chargeLaSuite, setChargeLaSuite] = React.useState(false)
  const debounceRef = React.useRef<NodeJS.Timeout | null>(null)
  const hasLoadedInitial = React.useRef(false)
  // ⚠ LA DERNIÈRE DEMANDE GAGNE, PAS LA DERNIÈRE RÉPONSE. Taper « co » puis
  // « coca » envoie deux recherches au serveur ; si la première revient après
  // la seconde, elle remplaçait les bons résultats par ceux de « co ».
  const derniereDemande = React.useRef(0)
  // Le terme dont la PREMIÈRE page est à l'écran : « Voir plus » demande la
  // suite de CE terme, jamais d'un terme tapé dont la recherche attend encore
  // son délai (la page 2 de « coca » s'ajouterait sous les résultats de « co »).
  const termeAffiche = React.useRef("")

  // Mettre à jour les options initiales quand elles changent
  React.useEffect(() => {
    if (initialOptions.length > 0) {
      setOptions(prev => {
        // Fusionner : garder les options initiales + les résultats de recherche déjà chargés
        const existingValues = new Set(prev.map(o => o.value))
        const newOptions = initialOptions.filter(o => !existingValues.has(o.value))
        return newOptions.length > 0 ? [...prev, ...newOptions] : prev
      })
    }
  }, [initialOptions])

  // La clé a changé : ce qui est affiché ne décrit plus le bon périmètre.
  // On vide et on ré-arme, plutôt que de laisser l'ancienne liste survivre.
  const derniereCle = React.useRef(resetKey)
  React.useEffect(() => {
    if (derniereCle.current === resetKey) return
    derniereCle.current = resetKey
    hasLoadedInitial.current = false
    // Une demande partie sous l'ancienne clé ne doit plus rien écrire.
    derniereDemande.current++
    termeAffiche.current = ""
    setIsSearching(false)
    setChargeLaSuite(false)
    setOptions(initialOptions)
    setTotal(undefined)
    setPage(1)
    setSuivante(false)
    setAilleurs(undefined)
    setSearchQuery("")
  }, [resetKey, initialOptions])

  /** Retient ce qu'une première page dit d'elle-même. */
  const retenirPage = React.useCallback((terme: string, lu: ResultatLu) => {
    termeAffiche.current = terme
    setTotal(lu.total)
    setPage(1)
    setSuivante(Boolean(lu.suivante))
    setAilleurs(lu.ailleurs)
  }, [])

  // Charger les options initiales quand le popover s'ouvre pour la première fois
  React.useEffect(() => {
    if (open && !hasLoadedInitial.current) {
      hasLoadedInitial.current = true
      setIsSearching(true)
      const demande = ++derniereDemande.current
      onSearch("", { page: 1 }).then(brut => {
        if (demande !== derniereDemande.current) return
        const lu = lireResultat(brut)
        const results = lu.options
        retenirPage("", lu)
        setOptions(prev => {
          const existingValues = new Set(prev.map(o => o.value))
          const newResults = results.filter(o => !existingValues.has(o.value))
          return newResults.length > 0 ? [...prev, ...newResults] : prev.length > 0 ? prev : results
        })
      }).finally(() => {
        if (demande === derniereDemande.current) setIsSearching(false)
      })
    }
  }, [open, onSearch, retenirPage])

  const selectedOption = options.find((option) => option.value === value)

  const handleSearch = React.useCallback((query: string) => {
    setSearchQuery(query)

    if (debounceRef.current) {
      clearTimeout(debounceRef.current)
    }

    debounceRef.current = setTimeout(async () => {
      setIsSearching(true)
      const demande = ++derniereDemande.current
      try {
        const brut = await onSearch(query, { page: 1 })
        if (demande !== derniereDemande.current) return
        const lu = lireResultat(brut)
        const results = lu.options
        retenirPage(query, lu)
        setOptions(prev => {
          // Garder l'option actuellement sélectionnée + les nouveaux résultats
          const selected = prev.find(o => o.value === value)
          const resultsMap = new Map(results.map(o => [o.value, o]))
          if (selected && !resultsMap.has(selected.value)) {
            return [selected, ...results]
          }
          return results
        })
      } finally {
        if (demande === derniereDemande.current) setIsSearching(false)
      }
    }, debounceMs)
  }, [onSearch, debounceMs, value, retenirPage])

  // « Voir plus » : la page suivante du terme AFFICHÉ, ajoutée sous les autres.
  // Elle prolonge la demande en cours sans en ouvrir une nouvelle : une frappe
  // entre-temps l'invalide (la dernière demande gagne), et elle-même n'invalide
  // pas une recherche partie, dont le tourniquet resterait sinon allumé.
  const voirPlus = React.useCallback(async () => {
    const demande = derniereDemande.current
    setChargeLaSuite(true)
    try {
      const lu = lireResultat(await onSearch(termeAffiche.current, { page: page + 1 }))
      if (demande !== derniereDemande.current) return
      setPage(p => p + 1)
      setSuivante(Boolean(lu.suivante))
      if (lu.total !== undefined) setTotal(lu.total)
      setOptions(prev => {
        const deja = new Set(prev.map(o => o.value))
        return [...prev, ...lu.options.filter(o => !deja.has(o.value))]
      })
    } finally {
      // Toujours : une recherche partie pendant la suite la rend caduque, et
      // un bouton resté en chargement ne se rouvrirait plus.
      setChargeLaSuite(false)
    }
  }, [onSearch, page])

  // Cleanup debounce on unmount
  React.useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
      }
    }
  }, [])

  return (
    // ⚠ `modal` : dans une boîte de dialogue, la liste est rendue hors de la
    // boîte (un portail), et sans son propre verrou de défilement la molette y
    // était bloquée par celui de la boîte : une longue liste ne défilait pas.
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          // Un CHAMP, pas un bouton : même fond blanc et même chevron qu'un
          // `Select`. Côte à côte dans une barre de filtres, le fond gris de
          // la variante « outline » et la double flèche faisaient croire à
          // deux sortes de contrôles.
          className={cn(
            "w-full justify-between bg-card font-normal",
            !selectedOption && "text-muted-foreground",
            className
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {selectedOption && <Pastille color={selectedOption.color} />}
            <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
          </span>
          <ChevronDownIcon className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={searchPlaceholder}
            onValueChange={handleSearch}
          />
          <CommandList>
            {isSearching ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                <span className="ml-2 text-sm text-muted-foreground">Recherche...</span>
              </div>
            ) : (
              <>
                <CommandEmpty>
                  {emptyMessage}
                  {emptyAction && searchQuery.trim() ? (
                    <div className="mt-3 flex justify-center">
                      {emptyAction(searchQuery, { options, total, suivante, ailleurs })}
                    </div>
                  ) : null}
                </CommandEmpty>
                <CommandGroup>
                  {options.map((option) => (
                    <CommandItem
                      key={option.value}
                      value={option.value}
                      onSelect={() => {
                        onValueChange(option.value)
                        onSelectOption?.(option)
                        setOpen(false)
                      }}
                    >
                      <CheckIcon
                        className={cn(
                          "mr-2 h-4 w-4",
                          value === option.value ? "opacity-100" : "opacity-0"
                        )}
                      />
                      <Pastille color={option.color} />
                      <span className={cn(option.color && "ml-2")}>{option.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
                {suivante ? (
                  <div className="px-2 pb-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="w-full"
                      disabled={chargeLaSuite}
                      // La liste garde le focus : un clic ne doit pas fermer le choix.
                      onMouseDown={e => e.preventDefault()}
                      onClick={voirPlus}
                    >
                      {chargeLaSuite ? <Loader2 className="size-4 animate-spin" /> : null}
                      Voir plus
                    </Button>
                  </div>
                ) : null}
                <PlusQueLaListe montres={options.length} total={total} className="px-3 py-2" />
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
