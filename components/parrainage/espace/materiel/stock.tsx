"use client";

/**
 * Le stock de l'espace : les appareils qu'on m'a confiés, et (partenaire) ceux
 * que j'ai confiés à mes agents.
 *
 * ⚠ ON NE VEND QUE CE QU'ON DÉTIENT. Le partenaire remet des appareils à un
 * agent pour qu'il les vende, et les reprend s'il ne les vend pas ; jamais
 * au-delà de ce que l'un ou l'autre détient.
 */
import { ArrowDownToLine, ArrowUpFromLine, Boxes } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { ChampRecherche } from "@/components/parrainage/commun/champ-recherche";
import { BoiteAdaptative } from "@/components/parrainage/espace/materiel/boite";
import { Personne } from "@/components/parrainage/commun/personne";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { dateHeure, montant } from "@/lib/admin/format";
import { MOUVEMENTS_STOCK } from "@/lib/parrainage/libelles";
import { detailDuMouvement, lireAppareils, phraseAppareils } from "@/lib/parrainage/materiel";
import type { AgentDuPartenaire, Detention, MouvementStock, Page } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";

/** La taille d'une page du serveur (`PAGE_SIZE`) : au-delà, la pagination paraît. */
const TAILLE_PAGE = 20;

function ListeDetentions({ lignes, chargement, avecDetenteur, action }: {
  lignes: Detention[] | undefined;
  chargement: boolean;
  avecDetenteur?: boolean;
  action?: (d: Detention) => React.ReactNode;
}) {
  if (chargement) return <Skeleton className="h-24 w-full rounded-xl" />;
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {(lignes ?? []).map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-3 p-3">
          <div className="min-w-0">
            {avecDetenteur ? <Personne nom={d.holder.name} detail={d.item.name} /> : <p className="truncate font-medium">{d.item.name}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="font-semibold tabular-nums">{phraseAppareils(d.units)}</span>
            {action?.(d)}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function OngletStockEspace({ partenaire }: { partenaire: boolean }) {
  // ⚠ Des PAGES, jamais une seule demande de cent lignes : au-delà, une
  // détention disparaissait de la liste sans un mot.
  const [pageMienne, setPageMienne] = useState(1);
  const [pageAgents, setPageAgents] = useState(1);
  const mien = useLecture<Page<Detention>>("/partners/espace/materiel/stock/", { page: pageMienne }, true, { garderPrecedent: true });
  const agents = useLecture<Page<Detention>>("/partners/espace/materiel/stock/", { detenteur: "agents", page: pageAgents }, partenaire, {
    garderPrecedent: true,
  });
  const mouvements = useLecture<Page<MouvementStock>>("/partners/espace/materiel/mouvements/", { page_size: 10 });
  const [transfert, setTransfert] = useState<{ sens: "to_agent" | "to_partner"; detention?: Detention } | null>(null);

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-base font-semibold">Mes appareils</h2>
        {mien.isError ? (
          <EtatVide titre="Votre stock n'a pas pu être lu" description={messageDe(mien.error)} />
        ) : mien.data && !mien.data.results.length ? (
          <EtatVide
            icone={Boxes}
            titre="Aucun appareil ne vous est confié"
            description={partenaire ? "Vente Facile vous remet des terminaux et des imprimantes à vendre." : "Vente Facile ou votre partenaire vous remet des appareils à vendre."}
          />
        ) : (
          <ListeDetentions
            lignes={mien.data?.results}
            chargement={mien.isLoading}
            action={(d) => (
              <span className="hidden text-xs text-muted-foreground sm:inline">
                {d.item.prices.map((p) => montant(p.amount, p.currency)).join(" · ")}
              </span>
            )}
          />
        )}
        {(mien.data?.count ?? 0) > TAILLE_PAGE && <AdminPagination page={pageMienne} total={mien.data!.count} onPage={setPageMienne} />}
      </section>

      {partenaire && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Chez mes agents</h2>
            <Button size="sm" onClick={() => setTransfert({ sens: "to_agent" })} disabled={!mien.data?.count}>
              <ArrowDownToLine className="h-4 w-4" aria-hidden /> Remettre à un agent
            </Button>
          </div>
          {agents.data && !agents.data.results.length ? (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
              Vos agents ne détiennent aucun appareil. Remettez-leur en pour qu&apos;ils puissent vendre.
            </p>
          ) : (
            <ListeDetentions
              lignes={agents.data?.results}
              chargement={agents.isLoading}
              avecDetenteur
              action={(d) => (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Reprendre des appareils à ${d.holder.name}`}
                  onClick={() => setTransfert({ sens: "to_partner", detention: d })}
                >
                  {/* Une icône seule sur un téléphone : le nom de l'agent garde la place. */}
                  <ArrowUpFromLine className="h-4 w-4" aria-hidden />
                  <span className="hidden sm:inline">Reprendre</span>
                </Button>
              )}
            />
          )}
          {(agents.data?.count ?? 0) > TAILLE_PAGE && <AdminPagination page={pageAgents} total={agents.data!.count} onPage={setPageAgents} />}
        </section>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Derniers mouvements</CardTitle>
        </CardHeader>
        <CardContent>
          {mouvements.isLoading && <Skeleton className="h-16 w-full" />}
          {mouvements.data && !mouvements.data.results.length && <p className="text-sm text-muted-foreground">Aucun mouvement.</p>}
          <ul className="divide-y">
            {(mouvements.data?.results ?? []).map((m, _, lignes) => (
              <li key={m.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="break-words">
                    <span className="font-medium">{MOUVEMENTS_STOCK[m.kind] ?? m.kind_label}</span> · {m.item.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[dateHeure(m.created_at), detailDuMouvement(m, lignes, { partenaire }), m.sale?.number].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className={m.units < 0 ? "shrink-0 tabular-nums text-destructive" : "shrink-0 tabular-nums text-success"}>
                  {m.units > 0 ? "+" : ""}
                  {m.units}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {transfert && (
        <DialogueTransfert sens={transfert.sens} detention={transfert.detention} onFermer={() => setTransfert(null)} />
      )}
    </div>
  );
}

function DialogueTransfert({
  sens,
  detention,
  onFermer,
}: {
  sens: "to_agent" | "to_partner";
  detention?: Detention;
  onFermer: () => void;
}) {
  const ecrire = useEcriture();
  const [agent, setAgent] = useState<{ id: string; name: string } | null>(detention ? { id: detention.holder.id, name: detention.holder.name } : null);
  // La ligne de MON stock choisie : elle porte combien j'en détiens.
  const [mienne, setMienne] = useState<Detention | null>(null);
  const [saisie, setSaisie] = useState("");
  const [tente, setTente] = useState(false);
  const lu = lireAppareils(saisie);
  const article = detention?.item.id ?? mienne?.item.id ?? "";
  // On ne remet que ce qu'on détient, et on ne reprend que ce que l'agent détient.
  const plafond = sens === "to_agent" ? (mienne?.units ?? 0) : (detention?.units ?? 0);
  const trop = lu.nombre !== undefined && lu.nombre > plafond;
  const versAgent = sens === "to_agent";

  const envoyer = () => {
    setTente(true);
    if (!agent || !article || lu.nombre === undefined || trop) return;
    ecrire.mutate(
      {
        methode: "POST",
        chemin: "/partners/espace/materiel/stock/transferer/",
        corps: { item: article, agent: agent.id, units: String(lu.nombre), direction: sens },
      },
      {
        onSuccess: () => {
          toast.success(versAgent ? "Appareils remis à votre agent." : "Appareils repris.");
          onFermer();
        },
        onError: (e) => toast.error(messageDe(e)),
      },
    );
  };

  return (
    <BoiteAdaptative
      titre={versAgent ? "Remettre à un agent" : "Reprendre des appareils"}
      description={
        versAgent
          ? "Les appareils passent de votre stock à celui de l'agent : c'est lui qui pourra les vendre."
          : `Les appareils reviennent de ${detention?.holder.name ?? "l'agent"} dans votre stock.`
      }
      onFermer={onFermer}
      verrouillee={ecrire.isPending}
      pied={
        <>
          <Button variant="outline" onClick={onFermer} disabled={ecrire.isPending}>
            Annuler
          </Button>
          <Button onClick={envoyer} disabled={ecrire.isPending}>
            {ecrire.isPending && <Spinner />}
            {versAgent ? "Remettre" : "Reprendre"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {detention ? (
          <div className="rounded-lg border p-3">
            <Personne nom={detention.holder.name} detail={`${detention.item.name} · détient ${phraseAppareils(detention.units)}`} />
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="tr-agent">Agent *</Label>
              <ChampRecherche<AgentDuPartenaire>
                id="tr-agent"
                chemin="/partners/espace/agents/"
                // ⚠ On ne confie plus rien à un agent désactivé.
                params={{ etat: "actif" }}
                valeur={agent?.name ?? null}
                placeholder="Choisir l'agent"
                placeholderRecherche="Nom, zone ou code"
                vide="Aucun de vos agents actifs ne correspond."
                videSansRecherche="Vous n'avez aucun agent actif."
                invalide={tente && !agent}
                cle={(a) => a.id}
                estChoisi={(a) => a.id === agent?.id}
                onChoisir={(a) => setAgent({ id: a.id, name: a.name })}
                rendu={(a) => (
                  <>
                    <p className="truncate font-medium">{a.name}</p>
                    {a.zone && <p className="truncate text-xs text-muted-foreground">{a.zone}</p>}
                  </>
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tr-appareil">Appareil *</Label>
              <ChampRecherche<Detention>
                id="tr-appareil"
                chemin="/partners/espace/materiel/stock/"
                valeur={mienne ? `${mienne.item.name} · ${phraseAppareils(mienne.units)}` : null}
                placeholder="Choisir l'appareil"
                placeholderRecherche="Nom de l'appareil"
                vide="Aucun de vos appareils ne correspond."
                videSansRecherche="Vous ne détenez aucun appareil."
                invalide={tente && !mienne}
                cle={(d) => d.id}
                estChoisi={(d) => d.id === mienne?.id}
                onChoisir={setMienne}
                rendu={(d) => (
                  <>
                    <p className="truncate font-medium">{d.item.name}</p>
                    <p className="text-xs text-muted-foreground">{phraseAppareils(d.units)} en stock</p>
                  </>
                )}
              />
            </div>
          </>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="tr-nombre">Nombre d&apos;appareils *</Label>
          <Input id="tr-nombre" inputMode="numeric" value={saisie} onChange={(e) => setSaisie(e.target.value)} aria-invalid={tente && (Boolean(lu.erreur) || trop)} />
          {tente && lu.erreur && <p className="text-xs text-destructive">{lu.erreur}</p>}
          {trop && <p className="text-xs text-destructive">Au plus {phraseAppareils(plafond)}.</p>}
        </div>
      </div>
    </BoiteAdaptative>
  );
}
