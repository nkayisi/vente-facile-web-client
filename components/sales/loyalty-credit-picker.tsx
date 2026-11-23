"use client";

import { useEffect, useRef, useState } from "react";
import { Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { lireNombre } from "@/lib/stock/nombres";

/**
 * Saisie du montant de cagnotte à déduire d'une facture, en popover.
 *
 * Le POS gardait un champ déplié dans la modale d'encaissement, qui coûtait
 * trois lignes en permanence pour un geste ponctuel. Le popover rend la place
 * au récapitulatif et au montant reçu.
 *
 * Le composant ne connaît aucune règle métier : tous les plafonds lui sont
 * passés, calculés par l'appelant, qui reste le miroir du serveur.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ IL SE SAISISSAIT EN POINTS, ET IL N'Y A PLUS DE POINTS.                 │
 * │                                                                          │
 * │ Le caissier tapait un nombre de points et lisait la déduction en argent  │
 * │ dessous : deux unités pour un seul geste, dont une qu'il ne pouvait pas  │
 * │ convertir de tête. Il tape désormais le MONTANT, et `pointValue` comme   │
 * │ `minPoints` ont disparu avec les points.                                 │
 * └──────────────────────────────────────────────────────────────────────────┘
 */

interface LoyaltyCreditPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** L'ancre du popover. Reçoit le `onClick` de bascule via `asChild`. */
  children: React.ReactNode;
  /** Cagnotte du client, affichée pour situer la saisie. */
  balance: number;
  /**
   * Plus grand montant employable sur cette facture, DANS LA DEVISE SAISIE
   * (la devise active de l'encaissement). C'est l'appelant qui le ramène en
   * devise principale à la validation (`cagnotteVersPrincipale`).
   */
  maxAmount: number;
  /** Formatage monétaire fourni par l'appelant, dans la devise saisie. */
  formatAmount: (amount: number) => string;
  /**
   * Décimales de la devise saisie : 0 pour le franc, 2 pour le dollar. La
   * saisie est tronquée à ces décimales, jamais arrondie au-dessus du solde.
   */
  decimals?: number;
  /** Valeur courante à l'ouverture, pour permettre la reprise. */
  initial?: number;
  onConfirm: (amount: number) => void;
}

export function LoyaltyCreditPicker({
  open,
  onOpenChange,
  children,
  balance,
  maxAmount,
  formatAmount,
  decimals = 2,
  initial = 0,
  onConfirm,
}: LoyaltyCreditPickerProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={6}
        collisionPadding={12}
        className="w-[min(20rem,calc(100vw-2rem))] rounded-2xl border-amber-200 p-3 shadow-lg"
      >
        {/* Corps monté seulement à l'ouverture : la saisie repart de la valeur
            courante à chaque fois, sans état résiduel d'une session passée. */}
        {open && (
          <PickerBody
            balance={balance}
            maxAmount={maxAmount}
            formatAmount={formatAmount}
            decimals={decimals}
            initial={initial}
            onConfirm={(amount) => {
              onConfirm(amount);
              onOpenChange(false);
            }}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

type PickerBodyProps = Omit<
  LoyaltyCreditPickerProps,
  "open" | "onOpenChange" | "children"
> & { onCancel: () => void };

function PickerBody({
  balance,
  maxAmount,
  formatAmount,
  decimals = 2,
  initial = 0,
  onConfirm,
  onCancel,
}: PickerBodyProps) {
  const arrondi = (value: number) => tronquer(value, decimals);
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(initial > 0 ? String(initial) : "");
  // Vrai quand la dernière frappe a été ramenée au plafond : le vendeur doit
  // savoir que sa valeur a bougé sous ses doigts.
  const [clamped, setClamped] = useState(false);

  useEffect(() => {
    // `onOpenAutoFocus` du popover pose le focus sur le premier élément ; on le
    // veut sur le champ, sélectionné, pour que la frappe remplace la valeur.
    const timer = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 30);
    return () => clearTimeout(timer);
  }, []);

  // ⚠ `lireNombre` ET NON `parseFloat` : « 12 500 » tapé avec un séparateur de
  // milliers rend DOUZE à `parseFloat`, en silence.
  const lu = lireNombre(draft);
  const amount = lu.ok ? arrondi(lu.valeur ?? 0) : 0;
  const canSubmit = amount > 0;

  /**
   * Filtre la frappe et ramène au plafond.
   *
   * On garde une saisie libre (chiffres, espaces, un séparateur décimal) plutôt
   * qu'un `type="number"` : le clamp doit se voir dans le champ, pas seulement
   * au moment de valider.
   */
  const handleDraft = (raw: string) => {
    const cleaned = raw.replace(/[^\d\s.,]/g, "").replace(/[.,](?=.*[.,])/g, "");
    const essai = lireNombre(cleaned);
    if (essai.ok && arrondi(essai.valeur ?? 0) > maxAmount) {
      setDraft(String(maxAmount));
      setClamped(true);
      return;
    }
    setDraft(cleaned);
    setClamped(false);
  };

  const useMaximum = () => {
    setDraft(String(maxAmount));
    setClamped(false);
  };

  return (
    <div
      className="flex flex-col gap-2.5"
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (canSubmit) onConfirm(amount);
        }
      }}
    >
      <div className="flex items-center gap-2 text-amber-800">
        <Star className="h-4 w-4 shrink-0 text-amber-600" />
        <span className="text-sm font-semibold">
          Cagnotte : {formatAmount(balance)}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          value={draft}
          onChange={(e) => handleDraft(e.target.value)}
          placeholder="0"
          aria-label="Montant de cagnotte à déduire"
          className="h-11 w-full rounded-lg border border-amber-200 bg-white px-3 text-center text-lg font-bold tabular-nums text-amber-900 outline-none focus:border-amber-500"
        />
        <Button
          type="button"
          variant="outline"
          onClick={useMaximum}
          className="h-11 shrink-0 border-amber-300 px-3 text-xs font-semibold text-amber-700 hover:bg-amber-50"
        >
          Maximum
        </Button>
      </div>

      <div className="space-y-1 text-xs">
        <p className="text-amber-700">
          Déduction : <span className="font-semibold">{formatAmount(amount)}</span>
        </p>
        <p className="text-amber-500">
          Au plus {formatAmount(maxAmount)} sur cette facture.
        </p>
        {clamped && (
          <p className="font-sans-medium text-amber-700">
            Ramené à {formatAmount(maxAmount)} : c&apos;est le plafond de cette
            facture.
          </p>
        )}
        {draft.trim() !== "" && !lu.ok && (
          <p className="font-sans-medium text-red-600">
            {lu.motif === "negatif"
              ? "Un montant négatif ne se déduit pas."
              : "Montant illisible."}
          </p>
        )}
      </div>

      <div className="flex gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          className="h-10 flex-1 rounded-lg text-[13px] font-semibold"
        >
          Annuler
        </Button>
        <Button
          type="button"
          onClick={() => onConfirm(amount)}
          disabled={!canSubmit}
          className="h-10 flex-[2] rounded-lg bg-amber-600 text-[13px] font-bold text-white transition-transform hover:bg-amber-700 active:scale-[0.96] disabled:opacity-50"
        >
          Appliquer
        </Button>
      </div>
    </div>
  );
}

/**
 * Tronque aux décimales de la devise saisie : on ne propose jamais plus que le
 * solde réel. Le franc n'a pas de décimale, le dollar en a deux.
 */
function tronquer(montant: number, decimals: number): number {
  const echelle = Math.pow(10, Math.max(0, decimals));
  // Le millionième absorbe le bruit flottant (0,29 * 100 = 28,999…).
  return Math.floor(montant * echelle + 1e-6) / echelle;
}
