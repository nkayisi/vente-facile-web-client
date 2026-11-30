"use client";

/**
 * La fiche d'un agent. Un agent DIRECT se règle ici (conditions, code) ; celui
 * d'un partenaire se lit, et ne peut que se désactiver (fraude).
 *
 * Onglets dans l'adresse (`?onglet=`) : la vue d'ensemble (le tableau de bord
 * borné à l'agent), ses boutiques, ses finances, sa fiche, son journal.
 */
import { Activity, Ban, FileSignature, History, KeyRound, LayoutDashboard, Store, Target, Wallet } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";

import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { DialogueCode, DialogueConditions } from "@/components/parrainage/admin/dialogues";
import { BoutiquesDe, EnTeteFiche, useOnglet } from "@/components/parrainage/admin/fiche";
import { ListeJournal } from "@/components/parrainage/admin/journal";
import { ObjectifsDe } from "@/components/parrainage/admin/objectifs-de";
import { EtatContrat } from "@/components/parrainage/commun/etat-contrat";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { TableauDeBordAdmin } from "@/components/parrainage/pilotage/tableau-admin";
import { Soldes } from "@/components/parrainage/soldes";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { compte, dateHeure } from "@/lib/admin/format";
import { phrasesDesTaux, resumeDesTaux } from "@/lib/parrainage/commissions";
import { periodeDuContrat } from "@/lib/parrainage/dates";
import type { AgentDetail, SoldeAdmin } from "@/lib/parrainage/types";
import { RefusParrainage, messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";

const ONGLETS = ["apercu", "boutiques", "finance", "objectifs", "fiche", "journal"] as const;

export default function PageFicheAgent() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
      <FicheAgent />
    </Suspense>
  );
}

function EtatAgent({ a }: { a: AgentDetail }) {
  if (a.deactivated_at) return <Pastille>Désactivé</Pastille>;
  if (a.suspended_with_partner) return <Pastille ton="attention" point>Partenaire fermé</Pastille>;
  if (a.is_direct) return <EtatContrat debut={a.terms[0]?.contract_start} fin={a.terms[0]?.contract_end} />;
  return <Pastille ton="succes" point>Actif</Pastille>;
}

function FicheAgent() {
  const { id } = useParams<{ id: string }>();
  const { hasPlatformPermission } = useAdminPermissions();
  const peutGerer = hasPlatformPermission("partners.manage");
  const fiche = useLecture<AgentDetail>(`/partners/admin/agents/${id}/`);
  const soldes = useLecture<SoldeAdmin[]>("/partners/admin/soldes/", { agent: id });
  const ecrire = useEcriture();
  const [geste, setGeste] = useState<null | "conditions" | "code" | "desactiver">(null);
  const [onglet, setOnglet] = useOnglet(ONGLETS, "apercu");

  if (fiche.isLoading) return <Skeleton className="h-40 w-full rounded-xl" />;
  if (fiche.isError || !fiche.data) return <EtatVide titre="Cet agent n'a pas pu être lu" description={messageDe(fiche.error)} />;
  const a = fiche.data;
  const courant = a.terms[0];

  const faire = (chemin: string, corps: unknown, succes: string) =>
    new Promise<boolean>((resolve) =>
      ecrire.mutate(
        { methode: "POST", chemin, corps },
        {
          onSuccess: () => {
            toast.success(succes);
            setGeste(null);
            resolve(true);
          },
          onError: (e) => {
            toast.error(messageDe(e));
            resolve(false);
          },
        },
      ),
    );

  const rattachement = a.is_direct ? (
    "Agent de Vente Facile"
  ) : (
    <>
      Agent de{" "}
      <Link href={`/admin/parrainage/partenaires/${a.partner_id}`} className="text-primary hover:underline">
        {a.partner_name}
      </Link>
    </>
  );

  return (
    <div className="space-y-4">
      <EnTeteFiche
        section="Agents"
        sectionHref="/admin/parrainage/agents"
        nom={a.name}
        detail={
          <>
            {[a.email, a.phone, a.zone].filter(Boolean).join(" · ")}
            <span className="block">{rattachement}</span>
          </>
        }
        pastilles={<EtatAgent a={a} />}
        code={a.code?.code}
        codeEmploye={a.code?.used}
        actions={
          peutGerer &&
          a.is_active && (
            <>
              {a.is_direct && (
                <>
                  <Button variant="outline" size="sm" onClick={() => setGeste("conditions")}>
                    <FileSignature className="h-4 w-4" aria-hidden /> Conditions
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setGeste("code")} disabled={a.code?.used}>
                    <KeyRound className="h-4 w-4" aria-hidden /> Code
                  </Button>
                </>
              )}
              <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setGeste("desactiver")}>
                <Ban className="h-4 w-4" aria-hidden /> Désactiver
              </Button>
            </>
          )
        }
      />

      <Tabs value={onglet} onValueChange={setOnglet} className="space-y-4">
        <TabsList className="h-auto w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="apercu" className="gap-1.5">
            <LayoutDashboard className="h-4 w-4" aria-hidden /> Vue d&apos;ensemble
          </TabsTrigger>
          <TabsTrigger value="boutiques" className="gap-1.5">
            <Store className="h-4 w-4" aria-hidden /> Boutiques
          </TabsTrigger>
          <TabsTrigger value="finance" className="gap-1.5">
            <Wallet className="h-4 w-4" aria-hidden /> Finance
          </TabsTrigger>
          <TabsTrigger value="objectifs" className="gap-1.5">
            <Target className="h-4 w-4" aria-hidden /> Objectifs
          </TabsTrigger>
          <TabsTrigger value="fiche" className="gap-1.5">
            <Activity className="h-4 w-4" aria-hidden /> Fiche
          </TabsTrigger>
          <TabsTrigger value="journal" className="gap-1.5">
            <History className="h-4 w-4" aria-hidden /> Journal
          </TabsTrigger>
        </TabsList>

        <TabsContent value="apercu">
          <TableauDeBordAdmin agent={a.id} />
        </TabsContent>

        <TabsContent value="boutiques">
          <BoutiquesDe agent={a.id} />
        </TabsContent>

        <TabsContent value="objectifs">
          <ObjectifsDe
            type="agent"
            id={a.id}
            nom={a.name}
            peutFixer={peutGerer && a.is_active && !a.partner_id}
            pourquoiPas={a.partner_id ? "Son partenaire fixe son objectif depuis son espace." : undefined}
          />
        </TabsContent>

        <TabsContent value="finance">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Reste dû</CardTitle>
              <div className="flex flex-wrap gap-2 text-sm">
                <Link href={`/admin/parrainage/finance?onglet=commissions&agent=${a.id}`} className="text-primary hover:underline">
                  Commissions
                </Link>
                <Link href={`/admin/parrainage/finance?onglet=versements&agent=${a.id}`} className="text-primary hover:underline">
                  Versements
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {soldes.isLoading && <Skeleton className="h-12 w-full" />}
              {(soldes.data ?? []).map((s) => (
                <Soldes key={s.creditor.id} valeurs={s.balances} />
              ))}
              {soldes.data && !soldes.data.length && <p className="text-sm text-muted-foreground">Aucune commission encore.</p>}
              {!a.is_direct && <p className="mt-3 text-xs text-muted-foreground">Cet agent est payé par son partenaire, sauf si ce partenaire est fermé.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fiche">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Conditions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {phrasesDesTaux(a.rate, a.equipment_rate, a.is_direct ? "paiement" : "commission").map((phrase) => (
                <p key={phrase}>{phrase}</p>
              ))}
              {a.is_direct && courant && (
                <p>{periodeDuContrat(courant.contract_start, courant.contract_end, { debutDePhrase: true })}</p>
              )}
              {a.terms.length > 1 && (
                <details className="text-xs text-muted-foreground">
                  <summary className="cursor-pointer">{compte(a.terms.length - 1, "condition antérieure", "conditions antérieures")}</summary>
                  <ul className="mt-2 space-y-1">
                    {a.terms.slice(1).map((c) => (
                      <li key={c.valid_from}>
                        Depuis le {dateHeure(c.valid_from)} : {resumeDesTaux(c.rate, c.equipment_rate)}
                        {c.reason ? ` (${c.reason})` : ""}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {!a.is_active && a.deactivated_at && (
                <p className="text-muted-foreground">
                  Désactivé le {dateHeure(a.deactivated_at)} : {a.deactivation_reason || "-"}
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="journal">
          <ListeJournal cible={a.id} />
        </TabsContent>
      </Tabs>

      {geste === "conditions" && (
        <DialogueConditions
          ouvert
          avecDates
          initial={{ rate: courant?.rate ?? "", equipment_rate: courant?.equipment_rate ?? "", start: courant?.contract_start ?? "", end: courant?.contract_end ?? "" }}
          enCours={ecrire.isPending}
          onFermer={() => setGeste(null)}
          onValider={(c) => faire(`/partners/admin/agents/${id}/conditions/`, c, "Conditions enregistrées.")}
        />
      )}
      {geste === "code" && (
        <DialogueCode
          ouvert
          enCours={ecrire.isPending}
          erreur={ecrire.error instanceof RefusParrainage ? ecrire.error.message : undefined}
          onFermer={() => {
            setGeste(null);
            ecrire.reset();
          }}
          onValider={(code) => faire(`/partners/admin/agents/${id}/code/`, { code }, "Code posé.")}
        />
      )}
      <ConfirmDialog
        open={geste === "desactiver"}
        onOpenChange={(o) => !o && setGeste(null)}
        title="Désactiver cet agent"
        entityName={a.name}
        description={
          a.is_direct
            ? "Ses commissions s'arrêtent et son code est refusé. Ce qui lui est dû reste dû. Un agent désactivé ne se réactive pas."
            : "Sa part s'arrête et son partenaire garde toute la commission. Un agent désactivé ne se réactive pas."
        }
        confirmLabel="Désactiver"
        destructive
        reason="required"
        onConfirm={(motif) => faire(`/partners/admin/agents/${id}/desactiver/`, { reason: motif }, "Agent désactivé.")}
      />
    </div>
  );
}
