/**
 * L'évolution d'un relevé : une flèche, un texte, une couleur, et une phrase
 * pour le lecteur d'écran (la flèche ne se lit pas).
 *
 * ⚠ La couleur dit le SENS, jamais un jugement automatique : moins de
 * commissions n'est pas « une erreur ». Hausse en vert, baisse en ambre (pas en
 * rouge, qui reste aux refus et aux anomalies), stable en gris.
 */
import { ArrowDownRight, ArrowRight, ArrowUpRight, Sparkles } from "lucide-react";

import type { Evolution as Lecture } from "@/lib/parrainage/periodes";
import { cn } from "@/lib/utils";

export function Evolution({ lecture, className }: { lecture: Lecture | null; className?: string }) {
  if (!lecture) return null;
  const Icone = lecture.sens === "hausse" ? ArrowUpRight : lecture.sens === "baisse" ? ArrowDownRight : lecture.sens === "stable" ? ArrowRight : Sparkles;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums",
        lecture.sens === "hausse" && "bg-success/10 text-success",
        lecture.sens === "baisse" && "bg-warning/10 text-warning",
        (lecture.sens === "stable" || lecture.sens === null) && "bg-muted text-muted-foreground",
        className,
      )}
    >
      <Icone className="h-3 w-3" aria-hidden />
      <span aria-hidden>{lecture.texte}</span>
      <span className="sr-only">{lecture.lecteur}</span>
    </span>
  );
}
