"use client";

/**
 * Mon carnet de prospects : les boutiques à convaincre, quand les revoir, et
 * de quoi les joindre. Une fois convaincue, la boutique s'inscrit d'un geste,
 * sa fiche préremplie.
 *
 * Le partenaire voit aussi les prospects de ses agents, en lecture : la note
 * d'un agent reste la sienne.
 */
import { CalendarClock, ClipboardList, MessageCircle, Pencil, Phone, Plus, UserPlus } from "lucide-react";
import { Suspense, useState } from "react";

import { Pastille } from "@/components/parrainage/commun/pastille";
import { useInscription } from "@/components/parrainage/espace/inscription/contexte";
import { useMoi } from "@/components/parrainage/espace/moi";
import { FeuilleProspect } from "@/components/parrainage/espace/feuille-prospect";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { aujourdhui, jourCourt } from "@/lib/parrainage/dates";
import type { Ton } from "@/lib/parrainage/libelles";
import { relanceEchue, STATUTS_PROSPECT } from "@/lib/parrainage/prospects";
import { lienAppel, lienWhatsApp } from "@/lib/parrainage/telephone";
import type { Page, Prospect, StatutProspect } from "@/lib/parrainage/types";
import { messageDe, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";
import { cn } from "@/lib/utils";

const PUCES = [
  { valeur: "a_revoir", libelle: "À revoir" },
  { valeur: "tous", libelle: "Tous" },
  { valeur: "interested", libelle: "Intéressés" },
  { valeur: "lost", libelle: "Perdus" },
  { valeur: "converted", libelle: "Inscrits" },
];

const TON: Record<StatutProspect, Ton> = {
  new: "neutre",
  interested: "info",
  follow_up: "attention",
  converted: "succes",
  lost: "danger",
};

export default function PageProspects() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
      <Prospects />
    </Suspense>
  );
}

function CarteProspect({
  p,
  avecTitulaire,
  onModifier,
  onInscrire,
}: {
  p: Prospect;
  avecTitulaire: boolean;
  onModifier: () => void;
  onInscrire: () => void;
}) {
  const echue = relanceEchue(p, aujourdhui());
  const appel = lienAppel(p.phone);
  const whatsapp = lienWhatsApp(p.phone, `Bonjour ${p.contact_name || p.shop_name}, c'est au sujet de Vente Facile, la caisse pour votre boutique.`);
  const ouvert = p.status !== "converted" && p.status !== "lost";
  return (
    <Card className={cn("gap-3 p-4", p.status === "lost" && "opacity-70")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{p.shop_name}</p>
          <p className="truncate text-sm text-muted-foreground">
            {[p.contact_name, p.area, p.city].filter(Boolean).join(" · ") || "Sans détail"}
          </p>
          {avecTitulaire && !p.is_mine && <p className="mt-0.5 text-xs text-muted-foreground">Carnet de {p.owner.name}</p>}
        </div>
        <Pastille ton={TON[p.status]} point>
          {STATUTS_PROSPECT[p.status]}
        </Pastille>
      </div>
      {p.status === "converted" && p.converted_organization ? (
        <p className="text-sm">Inscrite : <span className="font-medium">{p.converted_organization.name}</span></p>
      ) : (
        p.follow_up_on && (
          <p className={cn("flex items-center gap-1.5 text-sm", echue ? "font-medium text-warning" : "text-muted-foreground")}>
            <CalendarClock className="h-4 w-4" aria-hidden />
            {p.follow_up_on === aujourdhui()
              ? "À revoir aujourd'hui"
              : `${echue ? "À revoir depuis le" : "À revoir le"} ${jourCourt(p.follow_up_on)}`}
          </p>
        )
      )}
      {p.note && <p className="line-clamp-2 text-sm text-muted-foreground">{p.note}</p>}
      <div className="flex flex-wrap gap-2">
        {appel && ouvert && (
          <Button asChild variant="outline" size="sm" className="min-h-9">
            <a href={appel} aria-label={`Appeler ${p.shop_name}`}>
              <Phone className="h-4 w-4" aria-hidden /> Appeler
            </a>
          </Button>
        )}
        {whatsapp && ouvert && (
          <Button asChild variant="outline" size="sm" className="min-h-9 text-success hover:text-success">
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`Écrire à ${p.shop_name} sur WhatsApp`}>
              <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
            </a>
          </Button>
        )}
        {p.is_mine && ouvert && (
          <>
            <Button variant="outline" size="sm" className="min-h-9" onClick={onModifier}>
              <Pencil className="h-4 w-4" aria-hidden /> Modifier
            </Button>
            <Button size="sm" className="min-h-9" onClick={onInscrire}>
              <UserPlus className="h-4 w-4" aria-hidden /> Inscrire
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}

function Prospects() {
  const moi = useMoi();
  const { ouvrir } = useInscription();
  const partenaire = moi.role === "partenaire";
  const liste = useListe({ filtres: { puce: "a_revoir" } });
  const [feuille, setFeuille] = useState<{ prospect: Prospect | null } | null>(null);
  const puce = liste.filtres.puce;
  const params = {
    q: liste.params.q,
    page: liste.params.page,
    statut: ["interested", "lost", "converted"].includes(puce) ? puce : undefined,
    a_revoir: puce === "a_revoir" ? "1" : undefined,
  };
  const lecture = useLecture<Page<Prospect>>("/partners/espace/prospects/", params, true, { garderPrecedent: true });
  const lignes = lecture.data?.results ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Mes prospects</h1>
          <p className="text-sm text-muted-foreground">Les boutiques à convaincre, et quand les revoir.</p>
        </div>
        {!moi.read_only && (
          <Button onClick={() => setFeuille({ prospect: null })} className="self-start sm:self-auto">
            <Plus className="h-4 w-4" aria-hidden /> Noter une boutique
          </Button>
        )}
      </div>

      <BarreOutils
        recherche={liste.recherche}
        onRecherche={liste.chercher}
        placeholder="Boutique, contact, quartier…"
        total={lecture.data?.count}
        unite={["prospect", "prospects"]}
        filtres={<PucesFiltres libelle="Prospects" valeur={puce} onChange={(v) => liste.filtrer("puce", v)} options={PUCES} />}
      />

      {lecture.isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36 w-full rounded-xl" />)}
        </div>
      ) : lecture.isError ? (
        <Card><EtatVide titre="Le carnet n'a pas pu être lu" description={messageDe(lecture.error)} /></Card>
      ) : lignes.length === 0 ? (
        <Card>
          <EtatVide
            icone={ClipboardList}
            titre={puce === "a_revoir" ? "Personne à revoir aujourd'hui" : "Aucun prospect ici"}
            description={
              puce === "a_revoir"
                ? "Les boutiques dont la date de relance est arrivée apparaissent ici."
                : "Notez une boutique que vous démarchez : vous la retrouverez ici."
            }
          />
        </Card>
      ) : (
        <div className={cn("grid grid-cols-1 gap-3 md:grid-cols-2", lecture.isPlaceholderData && "opacity-70 transition-opacity")}>
          {lignes.map((p) => (
            <CarteProspect
              key={p.id}
              p={p}
              avecTitulaire={partenaire}
              onModifier={() => setFeuille({ prospect: p })}
              onInscrire={() => ouvrir({ prospect: p.id })}
            />
          ))}
        </div>
      )}

      <AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />

      {feuille && <FeuilleProspect prospect={feuille.prospect} onFermer={() => setFeuille(null)} />}
    </div>
  );
}
