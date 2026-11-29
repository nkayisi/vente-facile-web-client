"use client";

/**
 * Les boutiques à relancer : pourquoi (essai qui finit, retard, inactivité), et
 * de quoi les joindre tout de suite (appel, WhatsApp avec un message prêt).
 *
 * ⚠ Jamais un montant : la raison et l'usage disent quoi faire.
 */
import { BellRing, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";

import { Pastille } from "@/components/parrainage/commun/pastille";
import { Usage } from "@/components/parrainage/commun/usage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { compte } from "@/lib/admin/format";
import { jourCourt } from "@/lib/parrainage/dates";
import { lienAppel, lienWhatsApp, messageDeRelance } from "@/lib/parrainage/telephone";
import type { Relance, ResumeRelances } from "@/lib/parrainage/types";

export function RaisonsRelance({ r }: { r: Relance }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {r.reasons.includes("trial_ending") && (
        <Pastille ton="attention" point>
          Essai jusqu&apos;au {jourCourt(r.trial_end)}
        </Pastille>
      )}
      {r.reasons.includes("past_due") && (
        <Pastille ton="danger" point>
          Paiement en retard
        </Pastille>
      )}
      {r.reasons.includes("inactive") && (
        <Pastille point>
          {r.days_without_sale !== null ? `${compte(r.days_without_sale, "jour", "jours")} sans vente` : "Sans vente"}
        </Pastille>
      )}
    </div>
  );
}

export function BoutonsJoindre({ r, compact = false }: { r: Relance; compact?: boolean }) {
  const appel = lienAppel(r.organization.phone);
  const whatsapp = lienWhatsApp(r.organization.phone, messageDeRelance(r.reasons, r.organization.name));
  if (!appel) return <span className="text-xs text-muted-foreground">Pas de téléphone</span>;
  return (
    <div className="flex gap-2">
      <Button asChild variant="outline" size="sm" className="min-h-9">
        <a href={appel} aria-label={`Appeler ${r.organization.name}`}>
          <Phone className="h-4 w-4" aria-hidden />
          {!compact && "Appeler"}
        </a>
      </Button>
      {whatsapp && (
        <Button asChild variant="outline" size="sm" className="min-h-9 text-success hover:text-success">
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`Écrire à ${r.organization.name} sur WhatsApp`}>
            <MessageCircle className="h-4 w-4" aria-hidden />
            {!compact && "WhatsApp"}
          </a>
        </Button>
      )}
    </div>
  );
}

export function LigneRelance({ r, avecAgent = false, avecPartenaire = false }: { r: Relance; avecAgent?: boolean; avecPartenaire?: boolean }) {
  const qui = [
    avecPartenaire && r.partner ? r.partner.name : null,
    avecAgent ? (r.agent ? `par ${r.agent.name}` : avecPartenaire ? null : "par moi") : null,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{r.organization.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {[r.organization.city || null, ...qui].filter(Boolean).join(" · ") || "-"}
          </p>
        </div>
        <RaisonsRelance r={r} />
      </div>
      <div className="flex items-center justify-between gap-3 sm:w-72 sm:justify-end">
        <div className="w-28 sm:hidden lg:block">
          <Usage jours={r.usage.active_days_30} derniereVente={r.usage.last_sale} compact />
        </div>
        <BoutonsJoindre r={r} />
      </div>
    </div>
  );
}

/** La carte d'un tableau de bord : combien, et les plus urgentes. Absente quand il n'y a rien. */
export function CarteARelancer({
  resume,
  lienTout,
  avecAgent = false,
  avecPartenaire = false,
}: {
  resume: ResumeRelances | undefined;
  lienTout: string;
  avecAgent?: boolean;
  avecPartenaire?: boolean;
}) {
  if (!resume?.count) return null;
  return (
    <Card className="gap-0 overflow-hidden border-warning/40 py-0">
      <CardHeader className="flex flex-row items-start justify-between gap-3 border-b bg-warning/5 py-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning">
            <BellRing className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <CardTitle className="text-base">À relancer</CardTitle>
            <CardDescription>{compte(resume.count, "boutique attend", "boutiques attendent")} un appel ou un passage.</CardDescription>
          </div>
        </div>
        <Link href={lienTout} className="shrink-0 text-sm font-medium text-primary hover:underline">
          Tout voir
        </Link>
      </CardHeader>
      <CardContent className="divide-y p-0">
        {resume.top.map((r) => (
          <LigneRelance key={r.id} r={r} avecAgent={avecAgent} avecPartenaire={avecPartenaire} />
        ))}
      </CardContent>
    </Card>
  );
}
