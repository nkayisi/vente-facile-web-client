"use client"

/**
 * Une icône qui CHANGE d'état (télécharger → roue de chargement → télécharger)
 * sans sauter : l'ancienne se réduit et se floute pendant que la nouvelle
 * grandit, au même endroit.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ LES DEUX ICÔNES PARTAGENT UNE SEULE CASE.                                │
 * │                                                                          │
 * │ Une grille d'une case les empile le temps du fondu : aucune position    │
 * │ absolue à calculer, et la largeur du bouton ne bouge pas d'un pixel.     │
 * │ `initial={false}` : au premier rendu, l'icône est déjà là, rien ne       │
 * │ s'anime. Seul un CHANGEMENT d'état anime.                                │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Valeurs fixées : échelle 0,25 → 1, opacité 0 → 1, flou 4 px → 0, ressort
 * sans rebond de 0,3 s. Sous « réduire les animations », l'échange est
 * immédiat.
 */
import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"

import { cn } from "@/lib/utils"

const CACHEE = { opacity: 0, scale: 0.25, filter: "blur(4px)" }
const VISIBLE = { opacity: 1, scale: 1, filter: "blur(0px)" }

export function IconeAnimee({
  cle,
  children,
  className,
}: {
  /** L'état que l'icône représente : changer la clé lance l'échange. */
  cle: string
  children: React.ReactNode
  className?: string
}) {
  const reduit = useReducedMotion()
  return (
    <span
      data-slot="icone"
      aria-hidden
      className={cn("inline-grid size-4 shrink-0 place-items-center", className)}
    >
      <AnimatePresence initial={false}>
        <motion.span
          key={cle}
          className="col-start-1 row-start-1 inline-flex"
          initial={CACHEE}
          animate={VISIBLE}
          exit={CACHEE}
          transition={reduit ? { duration: 0 } : { type: "spring", duration: 0.3, bounce: 0 }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}
