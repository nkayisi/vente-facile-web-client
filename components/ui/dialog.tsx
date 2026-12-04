"use client"

import * as React from "react"
import { XIcon } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { FEUILLE_DU_BAS, PoigneeDeFeuille } from "@/components/ui/feuille-du-bas"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  defilement = "contenu",
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  /**
   * `contenu` (par défaut) : la boîte défile en ENTIER, et sur un téléphone
   * son pied (`DialogFooter`) reste collé en bas pendant le défilement.
   *
   * `propre` : la boîte porte sa propre mise en page (marges nulles, colonne,
   * corps qui défile seul). Son pied est déjà fixe : lui ajouter le pied
   * collant et ses marges négatives le ferait déborder sur un téléphone.
   *
   * ⚠ C'était DEVINÉ d'après les classes (`p-0`, `flex`, `overflow-hidden`) :
   * une boîte qui prenait `flex` pour une autre raison perdait son pied
   * collant en silence. Le choix est écrit, et `lib/feuille-du-bas.test.ts`
   * nomme toute boîte qui porte ces classes sans l'avoir fait.
   */
  defilement?: "contenu" | "propre"
}) {
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        // Sur un téléphone, une boîte qui défile en entier devient une
        // colonne : c'est ce qui permet à son pied de rester collé en bas
        // (un élément collant ne quitte pas sa case de grille). Ses enfants
        // directs ne rétrécissent pas, sans quoi une liste à défilement
        // propre fondrait à zéro pour faire tenir le reste.
        data-defilement={defilement === "contenu" ? "contenu" : undefined}
        className={cn(
          "group/dialog bg-card text-card-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto overscroll-contain rounded-lg border p-6 shadow-lg duration-200 outline-none sm:max-w-lg",
          "max-sm:data-[defilement=contenu]:flex max-sm:data-[defilement=contenu]:flex-col max-sm:data-[defilement=contenu]:*:shrink-0",
          FEUILLE_DU_BAS,
          className
        )}
        {...props}
      >
        <PoigneeDeFeuille />
        {children}
        {showCloseButton && <CroixDeFermeture />}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

/**
 * La croix : l'icône reste où elle était (son centre à 24 px des bords), mais
 * sa cible passe de l'icône seule (16 px) à 32 px, prolongée à 40 px par un
 * pseudo-élément. À 16 px, on la manquait au pouce une fois sur deux.
 */
function CroixDeFermeture() {
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-md transition-[color,background-color] outline-none after:absolute after:-inset-1 focus-visible:ring-2 disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
    >
      <XIcon />
      <span className="sr-only">Fermer</span>
    </DialogPrimitive.Close>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        // Téléphone, boîte qui défile en entier : le pied reste collé en bas,
        // d'un bord à l'autre, au-dessus de ce qui défile. Les boutons qui
        // décident restent sous le pouce, même au milieu d'un long formulaire.
        // ⚠ `-bottom-6` et non `bottom-0` : un élément collant se règle sur
        // le bord INTÉRIEUR de la marge de la boîte, et restait 24 px au-dessus
        // du bas de l'écran, avec le contenu visible dessous.
        "max-sm:group-data-[defilement=contenu]/dialog:sticky max-sm:group-data-[defilement=contenu]/dialog:-bottom-6 max-sm:group-data-[defilement=contenu]/dialog:z-10 max-sm:group-data-[defilement=contenu]/dialog:-mx-6 max-sm:group-data-[defilement=contenu]/dialog:border-t max-sm:group-data-[defilement=contenu]/dialog:bg-card max-sm:group-data-[defilement=contenu]/dialog:px-6 max-sm:group-data-[defilement=contenu]/dialog:pt-3",
        // Dernier de la boîte (ou du formulaire qui la remplit) : il descend
        // jusqu'au bord, et porte lui-même la marge basse.
        "max-sm:group-data-[defilement=contenu]/dialog:last-of-type:-mb-6 max-sm:group-data-[defilement=contenu]/dialog:last-of-type:pb-6",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Fermer</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-tight font-semibold text-balance", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-muted-foreground text-sm text-pretty", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
