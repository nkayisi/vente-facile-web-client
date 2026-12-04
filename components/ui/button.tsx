import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[color,background-color,border-color,box-shadow,opacity,scale] ease-out active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20",
        outline:
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-accent hover:text-accent-foreground",
        // Un lien ne s'enfonce pas : il n'a pas de surface à presser.
        link: "text-primary underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg:first-child,>[data-slot=icone]:first-child]:pl-3.5 has-[>svg:last-child:not(:first-child),>[data-slot=icone]:last-child:not(:first-child)]:pr-3.5",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg:first-child,>[data-slot=icone]:first-child]:pl-1.5 has-[>svg:last-child:not(:first-child),>[data-slot=icone]:last-child:not(:first-child)]:pr-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg:first-child,>[data-slot=icone]:first-child]:pl-2.5 has-[>svg:last-child:not(:first-child),>[data-slot=icone]:last-child:not(:first-child)]:pr-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg:first-child,>[data-slot=icone]:first-child]:pl-5.5 has-[>svg:last-child:not(:first-child),>[data-slot=icone]:last-child:not(:first-child)]:pr-5.5",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/**
 * Le bouton de l'application.
 *
 * - Il s'ENFONCE au clic (`scale(0.96)`, jamais moins de 0,95 : au-delà, le
 *   geste paraît exagéré). C'est une transition, pas une animation : relâché
 *   en cours de route, il revient d'où il est. `static` l'en dispense, là où
 *   le mouvement distrairait (un bouton qui ouvre un menu sous le pointeur).
 * - Le côté de l'ICÔNE a 2 px de marge de moins que le côté du texte : à
 *   marges égales, l'icône paraît poussée vers l'intérieur. Une icône animée
 *   (`IconeAnimee`, `data-slot="icone"`) compte comme une icône.
 *   ⚠ Le texte d'un bouton est un nœud texte, pas un élément : l'icône d'un
 *   « [icône] Exporter » est à la fois premier ET dernier enfant. La règle de
 *   fin exige donc un autre élément avant l'icône (`<span>Suite</span><svg/>`),
 *   sans quoi les deux côtés perdraient leurs 2 px et rien ne changerait.
 * - Aucune `transition-all` : seules les propriétés qui changent glissent.
 */
function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  static: immobile = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** Sans enfoncement au clic. */
    static?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size }), immobile && "active:scale-100", className)}
      {...props}
    />
  )
}

export { Button, buttonVariants }
