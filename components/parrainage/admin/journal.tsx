"use client";

/**
 * Le journal du parrainage : chaque geste, son acteur, sa cible, son motif, et
 * ce qu'il a changé (replié par défaut).
 *
 * Partagé par la page Suivi (tout le journal) et par les fiches (le journal
 * d'UNE cible, `cible=` : un partenaire, un agent).
 */
import { ChevronRight, History } from "lucide-react";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { BarreOutils } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { compte, dateHeure } from "@/lib/admin/format";
import { ACTES, ROLES_ACTEUR, TON_ACTE } from "@/lib/parrainage/libelles";
import type { EntreeJournal, Page } from "@/lib/parrainage/types";
import { messageDe, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";

/** Une valeur de l'avant / après, lisible : jamais `[object Object]`. */
function valeurLisible(v: unknown): string {
  if (v === null || v === undefined || v === "") return "vide";
  if (typeof v === "boolean") return v ? "oui" : "non";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/**
 * Ce qui a changé, champ par champ. Replié par défaut : le journal se parcourt
 * d'abord par acte, et l'écart s'ouvre quand on cherche une valeur précise.
 */
function Ecart({ entree }: { entree: EntreeJournal }) {
  const avant = entree.before ?? {};
  const apres = entree.after ?? {};
  const cles = [...new Set([...Object.keys(avant), ...Object.keys(apres)])];
  if (!cles.length) return null;
  return (
    <details className="group mt-1 text-xs">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" aria-hidden />
        {compte(cles.length, "champ modifié", "champs modifiés")}
      </summary>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-md border bg-muted/30 p-2">
        {cles.map((c) => (
          <div key={c} className="contents">
            <dt className="font-mono text-muted-foreground">{c}</dt>
            <dd className="min-w-0 break-words">
              {c in avant && <span className="text-muted-foreground line-through">{valeurLisible(avant[c])}</span>}
              {c in avant && c in apres && " → "}
              {c in apres && <span className="font-medium">{valeurLisible(apres[c])}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function Acte({ action }: { action: string }) {
  return (
    <Pastille ton={TON_ACTE[action] ?? "neutre"} point>
      {ACTES[action] ?? action}
    </Pastille>
  );
}

export function ListeJournal({ cible }: { cible?: string }) {
  const liste = useListe({ filtres: { action: "tous" } });
  const lecture = useLecture<Page<EntreeJournal>>(
    "/partners/admin/journal/",
    { ...liste.params, target_id: cible },
    true,
    { garderPrecedent: true },
  );

  const colonnes: Colonne<EntreeJournal>[] = [
    { cle: "quand", entete: "Quand", tri: "cree", className: "whitespace-nowrap", rendu: (j) => <span className="text-sm tabular-nums">{dateHeure(j.created_at)}</span> },
    {
      cle: "qui",
      entete: "Qui",
      rendu: (j) => (
        <div className="min-w-0 text-sm">
          <p className="truncate">{j.actor_email || "-"}</p>
          <p className="text-xs text-muted-foreground">{ROLES_ACTEUR[j.actor_role] ?? j.actor_role}</p>
        </div>
      ),
    },
    {
      cle: "quoi",
      entete: "Acte",
      rendu: (j) => (
        <div className="min-w-0 space-y-1">
          <Acte action={j.action} />
          {j.target_repr && !cible && <p className="truncate text-xs text-muted-foreground">{j.target_repr}</p>}
          <Ecart entree={j} />
        </div>
      ),
    },
    { cle: "motif", entete: "Motif", rendu: (j) => <span className="text-sm text-muted-foreground">{j.reason || "-"}</span> },
  ];

  return (
    <div className="space-y-3">
      <BarreOutils
        total={lecture.data?.count}
        unite={["entrée", "entrées"]}
        actions={
          <Select value={liste.filtres.action} onValueChange={(v) => liste.filtrer("action", v)}>
            <SelectTrigger className="h-9 w-full sm:w-64" aria-label="Acte">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="tous">Tous les actes</SelectItem>
              {Object.entries(ACTES).map(([code, libelle]) => (
                <SelectItem key={code} value={code}>
                  {libelle}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {lecture.isError ? (
        <EtatVide titre="Le journal n'a pas pu être lu" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Journal du parrainage"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(j) => j.id}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={<EtatVide icone={History} titre="Le journal est vide" description="Il s'écrit à chaque geste du module." filtre={liste.filtre} onEffacer={liste.effacer} />}
          carte={(j) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <Acte action={j.action} />
                <span className="text-xs tabular-nums text-muted-foreground">{dateHeure(j.created_at)}</span>
              </div>
              {j.target_repr && !cible && <p className="text-sm">{j.target_repr}</p>}
              <p className="text-xs text-muted-foreground">
                {j.actor_email || "-"} · {ROLES_ACTEUR[j.actor_role] ?? j.actor_role}
              </p>
              {j.reason && <p className="text-sm text-muted-foreground">« {j.reason} »</p>}
              <Ecart entree={j} />
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}
    </div>
  );
}
