"use client"

/**
 * La FEUILLE DU BAS : la forme que prend toute boîte de dialogue du back-office
 * sur un téléphone (sous 640 px), `Dialog` comme `AlertDialog`.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ UNE SEULE BOÎTE, DEUX FORMES, PAR LES CLASSES `max-sm:`.                 │
 * │                                                                          │
 * │ Centrée sur un grand écran ; pleine largeur, collée en bas, coins hauts  │
 * │ arrondis et montée depuis le bas sur un téléphone, là où le pouce        │
 * │ l'atteint. Aucun hook de largeur : la forme ne saute pas au premier      │
 * │ rendu, et le rendu serveur est le bon. Les 80 fichiers qui ouvrent une   │
 * │ boîte en profitent sans une ligne changée.                               │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ LA POIGNÉE FERME PAR « ÉCHAP », JAMAIS PAR UN BOUTON CACHÉ. Une boîte qui
 * refuse Échap (une étape qu'on ne doit pas quitter : un mot de passe pas
 * encore dicté) refuse donc aussi le geste, et la feuille revient en place.
 * Un bouton « Fermer » cliqué en douce passerait outre cette règle.
 */
import * as React from "react"

import {
  decalageDuGeste,
  doitFermer,
  REQUETE_TELEPHONE,
} from "@/lib/feuille-du-bas"

/** La courbe d'une feuille iOS : un départ franc, une arrivée très douce. */
const COURBE = "cubic-bezier(0.32, 0.72, 0, 1)"

/**
 * Les classes d'une feuille du bas, posées APRÈS la forme centrée : sur un
 * téléphone, elles l'emportent sur la largeur, la hauteur, la position et
 * l'animation d'origine, y compris celles qu'un appelant a passées sans
 * variante (`max-w-2xl`, `max-h-[90vh]`).
 *
 * ⚠ La feuille ne s'efface pas en montant (`fade-in-100`) : un panneau opaque
 * qui glisse se lit comme un objet, un panneau qui apparaît en fondu comme un
 * fantôme.
 */
export const FEUILLE_DU_BAS = [
  "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:w-full max-sm:max-w-none max-sm:max-h-[92dvh]",
  "max-sm:translate-x-0 max-sm:translate-y-0",
  "max-sm:rounded-t-2xl max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0",
  "max-sm:duration-300 max-sm:ease-[cubic-bezier(0.32,0.72,0,1)] max-sm:data-[state=closed]:duration-200",
  "max-sm:data-[state=open]:fade-in-100 max-sm:data-[state=closed]:fade-out-100",
  "max-sm:data-[state=open]:zoom-in-100 max-sm:data-[state=closed]:zoom-out-100",
  "max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=closed]:slide-out-to-bottom",
].join(" ")

type Geste = {
  depart: number
  dernierY: number
  dernierT: number
  vitesse: number
  decalage: number
}

function revenir(feuille: HTMLElement) {
  // Un simple appui n'a rien déplacé : aucune transition n'aurait de fin, et
  // l'écouteur resterait accroché pour rien.
  if (!feuille.style.transform) {
    feuille.style.transition = ""
    return
  }
  feuille.style.transition = `transform 300ms ${COURBE}`
  feuille.style.transform = ""
  // ⚠ `transitionend` REMONTE depuis les enfants : la fin de la transition
  // d'un bouton de la feuille aurait retiré la nôtre en cours de route, et la
  // feuille aurait sauté à sa place au lieu d'y glisser. On n'écoute que la
  // sienne.
  const fin = (e: TransitionEvent) => {
    if (e.target !== feuille || e.propertyName !== "transform") return
    feuille.style.transition = ""
    feuille.removeEventListener("transitionend", fin)
  }
  feuille.addEventListener("transitionend", fin)
}

/**
 * La poignée : une barre de 40 px au centre du haut de la feuille, et une zone
 * de prise plus large qu'elle (128 × 24 px), logée dans la marge haute de la
 * boîte pour ne couvrir ni le titre ni la croix de fermeture.
 *
 * Elle doit être le PREMIER enfant du contenu : c'est son parent qu'elle
 * déplace.
 */
export function PoigneeDeFeuille() {
  const geste = React.useRef<Geste | null>(null)

  const feuilleDe = (e: React.PointerEvent<HTMLElement>) =>
    e.currentTarget.parentElement

  function commencer(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return
    if (!window.matchMedia(REQUETE_TELEPHONE).matches) return
    const feuille = feuilleDe(e)
    if (!feuille) return
    e.currentTarget.setPointerCapture(e.pointerId)
    feuille.style.transition = "none"
    geste.current = {
      depart: e.clientY,
      dernierY: e.clientY,
      dernierT: e.timeStamp,
      vitesse: 0,
      decalage: 0,
    }
  }

  function suivre(e: React.PointerEvent<HTMLDivElement>) {
    const g = geste.current
    const feuille = feuilleDe(e)
    if (!g || !feuille) return
    const duree = e.timeStamp - g.dernierT
    if (duree > 0) g.vitesse = (e.clientY - g.dernierY) / duree
    g.dernierY = e.clientY
    g.dernierT = e.timeStamp
    g.decalage = decalageDuGeste(e.clientY - g.depart)
    feuille.style.transform = `translate3d(0, ${g.decalage}px, 0)`
  }

  function finir(e: React.PointerEvent<HTMLDivElement>, annule: boolean) {
    const g = geste.current
    geste.current = null
    const feuille = feuilleDe(e)
    if (!g || !feuille) return
    if (
      !annule &&
      doitFermer({
        decalage: g.decalage,
        vitesse: g.vitesse,
        hauteur: feuille.offsetHeight,
      })
    ) {
      // La feuille repart du point où le doigt l'a laissée : l'animation de
      // sortie part de la transformation en ligne, sans saut.
      feuille.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
      )
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (feuille.dataset.state === "open") revenir(feuille)
        })
      )
      return
    }
    revenir(feuille)
  }

  return (
    <div
      aria-hidden
      data-slot="feuille-poignee"
      className="absolute top-0 left-1/2 z-10 flex h-6 w-32 -translate-x-1/2 cursor-grab touch-none justify-center pt-2 select-none active:cursor-grabbing sm:hidden"
      onPointerDown={commencer}
      onPointerMove={suivre}
      onPointerUp={(e) => finir(e, false)}
      onPointerCancel={(e) => finir(e, true)}
      onLostPointerCapture={(e) => {
        if (geste.current) finir(e, true)
      }}
    >
      <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
    </div>
  )
}
