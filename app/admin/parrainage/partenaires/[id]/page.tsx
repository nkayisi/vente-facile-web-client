"use client";

/**
 * La fiche d'un partenaire : son contrat, son code, sa pièce, ses agents et ce
 * qui lui reste dû.
 *
 * ⚠ FERMER UN PARTENAIRE FERME AUSSI SES AGENTS (comptes, codes, commissions),
 * et ce qui lui était dû reste dû. Le rouvrir rouvre les agents fermés AVEC lui ;
 * rien n'est dû pour la période fermée. Les deux boîtes le disent.
 */
import { Activity, FileSignature, FileText, History, KeyRound, LayoutDashboard, Lock, LockOpen, Store, Target, Upload, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";

import { deposerPiecePartenaire, fichierParrainage } from "@/actions/parrainage.actions";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { DialogueCode, DialogueConditions } from "@/components/parrainage/admin/dialogues";
import { BoutiquesDe, EnTeteFiche, useOnglet } from "@/components/parrainage/admin/fiche";
import { ListeJournal } from "@/components/parrainage/admin/journal";
import { ObjectifsDe } from "@/components/parrainage/admin/objectifs-de";
import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { EtatContrat } from "@/components/parrainage/commun/etat-contrat";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { Personne } from "@/components/parrainage/commun/personne";
import { TableauDeBordAdmin } from "@/components/parrainage/pilotage/tableau-admin";
import { Soldes } from "@/components/parrainage/soldes";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { MenuLigne } from "@/components/parrainage/tableau/menu-ligne";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { compte, dateHeure } from "@/lib/admin/format";
import { phrasesDesTaux, resumeDesTaux } from "@/lib/parrainage/commissions";
import { periodeDuContrat } from "@/lib/parrainage/dates";
import { downloadExportFile } from "@/lib/export/download";
import type { Agent, PartenaireDetail, SoldeAdmin } from "@/lib/parrainage/types";
import { RefusParrainage, messageDe, useEcriture, useJeton, useLecture } from "@/lib/parrainage/use-parrainage";
import { useQueryClient } from "@tanstack/react-query";

const ONGLETS = ["apercu", "boutiques", "agents", "finance", "objectifs", "fiche", "journal"] as const;

export default function PageFichePartenaire() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
      <FichePartenaire />
    </Suspense>
  );
}

function FichePartenaire() {
  const { id } = useParams<{ id: string }>();
  const { hasPlatformPermission } = useAdminPermissions();
  const peutGerer = hasPlatformPermission("partners.manage");
  const jeton = useJeton();
  const client = useQueryClient();
  const fiche = useLecture<PartenaireDetail>(`/partners/admin/partenaires/${id}/`);
  const soldes = useLecture<SoldeAdmin[]>("/partners/admin/soldes/", { partner: id });
  const ecrire = useEcriture<PartenaireDetail>();
  const [geste, setGeste] = useState<null | "conditions" | "code" | "fermer" | "rouvrir">(null);
  const [agentADesactiver, setAgentADesactiver] = useState<Agent | null>(null);
  const [onglet, setOnglet] = useOnglet(ONGLETS, "apercu");

  if (fiche.isLoading) return <Skeleton className="h-40 w-full rounded-xl" />;
  if (fiche.isError || !fiche.data) return <EtatVide titre="Ce partenaire n'a pas pu être lu" description={messageDe(fiche.error)} />;
  const p = fiche.data;
  const courant = p.terms[0];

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

  const ouvrirPiece = async () => {
    if (!jeton) return;
    const r = await fichierParrainage(jeton, `/partners/admin/partenaires/${id}/piece/`);
    if (r.ok) downloadExportFile(r.data);
    else toast.error(r.message);
  };

  const deposer = async (fichier: File | undefined) => {
    if (!fichier || !jeton) return;
    const formulaire = new FormData();
    formulaire.append("document", fichier);
    const r = await deposerPiecePartenaire(jeton, id, formulaire);
    if (r.ok) {
      toast.success("Pièce déposée.");
      await client.invalidateQueries({ queryKey: ["parrainage"] });
    } else toast.error(r.message);
  };

  const colonnesAgents: Colonne<Agent>[] = [
    { cle: "nom", entete: "Agent", rendu: (a) => <Personne nom={a.name} detail={a.email} /> },
    { cle: "code", entete: "Code", rendu: (a) => <CodeParrainage code={a.code?.code} copiable /> },
    { cle: "part", entete: "Part de sa commission", className: "tabular-nums", rendu: (a) => resumeDesTaux(a.rate, a.equipment_rate) },
    { cle: "boutiques", entete: "Boutiques", className: "text-right tabular-nums", rendu: (a) => a.shops_count },
    {
      cle: "etat",
      entete: "État",
      rendu: (a) =>
        a.deactivated_at ? <Pastille>Désactivé</Pastille> : a.suspended_with_partner ? <Pastille ton="attention" point>Fermé avec lui</Pastille> : <Pastille ton="succes" point>Actif</Pastille>,
    },
    {
      cle: "actions",
      entete: <span className="sr-only">Actions</span>,
      className: "w-10 text-right",
      rendu: (a) => (
        <MenuLigne
          libelle={`Actions pour ${a.name}`}
          actions={[
            { libelle: "Ouvrir la fiche", href: `/admin/parrainage/agents/${a.id}` },
            peutGerer && a.is_active && { libelle: "Désactiver", destructif: true, separee: true, onSelect: () => setAgentADesactiver(a) },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <EnTeteFiche
        section="Partenaires"
        sectionHref="/admin/parrainage/partenaires"
        nom={p.name}
        detail={[p.email, p.phone, p.zone].filter(Boolean).join(" · ")}
        pastilles={<EtatContrat debut={p.contract_start} fin={p.contract_end} ferme={!p.is_open} echu={p.contract_ended} />}
        code={p.code?.code}
        codeEmploye={p.code?.used}
        actions={
          peutGerer && (
            <>
              <Button variant="outline" size="sm" onClick={() => setGeste("conditions")} disabled={!p.is_open}>
                <FileSignature className="h-4 w-4" aria-hidden /> Conditions
              </Button>
              <Button variant="outline" size="sm" onClick={() => setGeste("code")} disabled={!p.is_open || p.code?.used}>
                <KeyRound className="h-4 w-4" aria-hidden /> Code
              </Button>
              {p.is_open ? (
                <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setGeste("fermer")}>
                  <Lock className="h-4 w-4" aria-hidden /> Fermer
                </Button>
              ) : (
                <Button size="sm" onClick={() => setGeste("rouvrir")}>
                  <LockOpen className="h-4 w-4" aria-hidden /> Rouvrir
                </Button>
              )}
            </>
          )
        }
      />

      <Tabs value={onglet} onValueChange={setOnglet} className="space-y-4">
        <TabsList className="h-auto w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="apercu" className="gap-1.5"><LayoutDashboard className="h-4 w-4" aria-hidden /> Vue d&apos;ensemble</TabsTrigger>
          <TabsTrigger value="boutiques" className="gap-1.5"><Store className="h-4 w-4" aria-hidden /> Boutiques</TabsTrigger>
          <TabsTrigger value="agents" className="gap-1.5"><Users className="h-4 w-4" aria-hidden /> Agents <span className="tabular-nums text-muted-foreground">{p.agents.length}</span></TabsTrigger>
          <TabsTrigger value="finance" className="gap-1.5"><Wallet className="h-4 w-4" aria-hidden /> Finance</TabsTrigger>
          <TabsTrigger value="objectifs" className="gap-1.5"><Target className="h-4 w-4" aria-hidden /> Objectifs</TabsTrigger>
          <TabsTrigger value="fiche" className="gap-1.5"><Activity className="h-4 w-4" aria-hidden /> Fiche</TabsTrigger>
          <TabsTrigger value="journal" className="gap-1.5"><History className="h-4 w-4" aria-hidden /> Journal</TabsTrigger>
        </TabsList>

        <TabsContent value="apercu">
          <TableauDeBordAdmin partner={p.id} />
        </TabsContent>

        <TabsContent value="boutiques">
          <BoutiquesDe partner={p.id} />
        </TabsContent>

        <TabsContent value="agents">
          <TableauAdaptatif
            libelle="Agents du partenaire"
            colonnes={colonnesAgents}
            lignes={p.agents}
            cleDe={(a) => a.id}
            hrefDe={(a) => `/admin/parrainage/agents/${a.id}`}
            chargement={false}
            vide={<EtatVide icone={Users} titre="Aucun agent" description="Le partenaire crée ses agents depuis son espace." />}
            carte={(a) => (
              <div className="flex items-center justify-between gap-2">
                <Personne nom={a.name} detail={`${resumeDesTaux(a.rate, a.equipment_rate)} · ${compte(a.shops_count, "boutique", "boutiques")}`} />
                <CodeParrainage code={a.code?.code} />
              </div>
            )}
          />
        </TabsContent>

        <TabsContent value="finance" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Reste dû</CardTitle>
              <div className="flex flex-wrap gap-2 text-sm">
                <Link href={`/admin/parrainage/finance?onglet=commissions&partner=${p.id}`} className="text-primary hover:underline">Commissions</Link>
                <Link href={`/admin/parrainage/finance?onglet=versements&partner=${p.id}`} className="text-primary hover:underline">Versements</Link>
                <Link href={`/admin/parrainage/finance?onglet=releves&partner=${p.id}`} className="text-primary hover:underline">Relevés</Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {soldes.isLoading && <Skeleton className="h-16 w-full" />}
              {(soldes.data ?? []).map((s) => (
                <div key={s.creditor.id} className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    {s.creditor.type === "partner" ? "Par Vente Facile au partenaire" : `Par le partenaire à ${s.creditor.name}`}
                  </p>
                  <Soldes valeurs={s.balances} />
                </div>
              ))}
              {soldes.data && !soldes.data.length && <p className="text-sm text-muted-foreground">Aucune commission encore.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="objectifs">
          <ObjectifsDe
            type="partner"
            id={p.id}
            nom={p.name}
            peutFixer={peutGerer && p.is_open}
            pourquoiPas={!p.is_open ? "Ce partenaire est fermé : il n'a plus d'objectif à tenir." : undefined}
          />
        </TabsContent>

        <TabsContent value="fiche" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Contrat</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {phrasesDesTaux(p.rate, p.equipment_rate, "paiement").map((phrase) => (
                  <p key={phrase}>{phrase}</p>
                ))}
                <p>{periodeDuContrat(p.contract_start, p.contract_end, { debutDePhrase: true })}</p>
                {p.terms.length > 1 && (
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer">{compte(p.terms.length - 1, "condition antérieure", "conditions antérieures")}</summary>
                    <ul className="mt-2 space-y-1">
                      {p.terms.slice(1).map((c) => (
                        <li key={c.valid_from}>
                          Depuis le {dateHeure(c.valid_from)} : {resumeDesTaux(c.rate, c.equipment_rate)}, {periodeDuContrat(c.contract_start, c.contract_end)}
                          {c.reason ? ` (${c.reason})` : ""}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Identité et versements</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>Pièce : {p.id_number || "-"}</p>
                <div className="flex flex-wrap gap-2">
                  {p.has_document && (
                    <Button variant="outline" size="sm" onClick={ouvrirPiece}>
                      <FileText className="h-4 w-4" aria-hidden /> Voir le scan
                    </Button>
                  )}
                  {peutGerer && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
                      <Upload className="h-4 w-4" aria-hidden /> {p.has_document ? "Remplacer" : "Déposer le scan"}
                      <input type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" onChange={(e) => deposer(e.target.files?.[0])} />
                    </label>
                  )}
                </div>
                <p className="text-muted-foreground">
                  {p.payout.payout_method === "mobile_money"
                    ? `Mobile Money ${p.payout.mm_operator} : ${p.payout.mm_number}`
                    : p.payout.payout_method === "bank"
                      ? `${p.payout.bank_name} : ${p.payout.bank_account}`
                      : "Coordonnées de versement non renseignées"}
                </p>
              </CardContent>
            </Card>
          </div>
          {p.closures.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Fermetures</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {p.closures.map((f) => (
                  <p key={f.closed_at}>
                    Fermé le {dateHeure(f.closed_at)} : {f.close_reason}
                    {f.reopened_at ? ` · rouvert le ${dateHeure(f.reopened_at)} : ${f.reopen_reason}` : ""}
                  </p>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="journal">
          <ListeJournal cible={p.id} />
        </TabsContent>
      </Tabs>

      {geste === "conditions" && (
        <DialogueConditions
          ouvert
          avecDates
          initial={{ rate: courant?.rate ?? "", equipment_rate: courant?.equipment_rate ?? "", start: courant?.contract_start ?? "", end: courant?.contract_end ?? "" }}
          enCours={ecrire.isPending}
          onFermer={() => setGeste(null)}
          onValider={(c) => faire(`/partners/admin/partenaires/${id}/conditions/`, c, "Conditions enregistrées.")}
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
          onValider={(code) => faire(`/partners/admin/partenaires/${id}/code/`, { code }, "Code posé.")}
        />
      )}
      <ConfirmDialog
        open={geste === "fermer"}
        onOpenChange={(o) => !o && setGeste(null)}
        title="Fermer ce partenaire"
        entityName={p.name}
        description="Ses comptes et ceux de ses agents sont fermés, leurs codes refusés, et plus aucune commission n'est calculée. Ce qui lui était dû reste dû."
        confirmLabel="Fermer le partenaire"
        destructive
        reason="required"
        onConfirm={(motif) => faire(`/partners/admin/partenaires/${id}/fermer/`, { reason: motif }, "Partenaire fermé.")}
      />
      <ConfirmDialog
        open={geste === "rouvrir"}
        onOpenChange={(o) => !o && setGeste(null)}
        title="Rouvrir ce partenaire"
        entityName={p.name}
        description="Il retrouve son compte, son code et ses agents fermés avec lui. Les paiements faits pendant la fermeture ne donnent aucune commission."
        confirmLabel="Rouvrir"
        reason="required"
        onConfirm={(motif) => faire(`/partners/admin/partenaires/${id}/rouvrir/`, { reason: motif }, "Partenaire rouvert.")}
      />
      <ConfirmDialog
        open={Boolean(agentADesactiver)}
        onOpenChange={(o) => !o && setAgentADesactiver(null)}
        title="Désactiver cet agent"
        entityName={agentADesactiver?.name}
        description="Sa part s'arrête et son partenaire garde toute la commission. Un agent désactivé ne se réactive pas."
        confirmLabel="Désactiver"
        destructive
        reason="required"
        onConfirm={(motif) =>
          agentADesactiver
            ? faire(`/partners/admin/agents/${agentADesactiver.id}/desactiver/`, { reason: motif }, "Agent désactivé.").then((ok) => {
                if (ok) setAgentADesactiver(null);
                return ok;
              })
            : false
        }
      />
    </div>
  );
}
