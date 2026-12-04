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
  | { options: AsyncSelectOption[]; total?: number }

/** Une recherche rend des options seules, ou des options avec leur total : on lit l'une ou l'autre. */
export function lireResultat(r: AsyncSearchResult): { options: AsyncSelectOption[]; total?: number } {
  return Array.isArray(r) ? { options: r } : r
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
  onSearch: (query: string) => Promise<AsyncSearchResult>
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
   * « Créer cet article ». Reçoit le terme tapé ; rien n'est rendu sans terme.
   */
  emptyAction?: (terme: string) => React.ReactNode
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
  const debounceRef = React.useRef<NodeJS.Timeout | null>(null)
  const hasLoadedInitial = React.useRef(false)
  // ⚠ LA DERNIÈRE DEMANDE GAGNE, PAS LA DERNIÈRE RÉPONSE. Taper « co » puis
  // « coca » envoie deux recherches au serveur ; si la première revient après
  // la seconde, elle remplaçait les bons résultats par ceux de « co ».
  const derniereDemande = React.useRef(0)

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
    setOptions(initialOptions)
    setTotal(undefined)
    setSearchQuery("")
  }, [resetKey, initialOptions])

  // Charger les options initiales quand le popover s'ouvre pour la première fois
  React.useEffect(() => {
    if (open && !hasLoadedInitial.current) {
      hasLoadedInitial.current = true
      setIsSearching(true)
      const demande = ++derniereDemande.current
      onSearch("").then(brut => {
        if (demande !== derniereDemande.current) return
        const { options: results, total: trouves } = lireResultat(brut)
        setTotal(trouves)
        setOptions(prev => {
          const existingValues = new Set(prev.map(o => o.value))
          const newResults = results.filter(o => !existingValues.has(o.value))
          return newResults.length > 0 ? [...prev, ...newResults] : prev.length > 0 ? prev : results
        })
      }).finally(() => {
        if (demande === derniereDemande.current) setIsSearching(false)
      })
    }
  }, [open, onSearch])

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
        const brut = await onSearch(query)
        if (demande !== derniereDemande.current) return
        const { options: results, total: trouves } = lireResultat(brut)
        setTotal(trouves)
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
  }, [onSearch, debounceMs, value])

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
                    <div className="mt-3 flex justify-center">{emptyAction(searchQuery)}</div>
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
                <PlusQueLaListe montres={options.length} total={total} className="px-3 py-2" />
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
