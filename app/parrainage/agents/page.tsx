"use client";

/**
 * Mes agents (partenaire seulement) : les créer, leur donner une part et un
 * code, les modifier, les désactiver.
 *
 * ⚠ UNE DÉSACTIVATION EST DÉFINITIVE : sa part s'arrête et vous gardez toute
 * la commission ; ce qui lui était dû reste dû. Pour le reprendre, on crée une
 * nouvelle fiche.
 */
import { useState } from "react";
import { Ban, KeyRound, PencilLine, Percent, Phone, Plus, Store, Users } from "lucide-react";
import { toast } from "sonner";

import { AdminPagination } from "@/components/admin/admin-pagination";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { DialogueCode } from "@/components/parrainage/admin/dialogues";
import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { Personne } from "@/components/parrainage/commun/personne";
import { useMoi } from "@/components/parrainage/espace/moi";
import { corpsAgent, FormulaireAgent } from "@/components/parrainage/espace/formulaire-agent";
import { MotDePasseProvisoire } from "@/components/parrainage/mot-de-passe-provisoire";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { MenuLigne } from "@/components/parrainage/tableau/menu-ligne";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { dateCourte } from "@/lib/admin/format";
import { resumeDesTaux } from "@/lib/parrainage/commissions";
import { lireTaux } from "@/lib/parrainage/formulaires";
import { ChampsParts } from "@/components/parrainage/espace/champs-parts";
import type { AgentDuPartenaire, Page } from "@/lib/parrainage/types";
import { messageDe, RefusParrainage, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";
import { cn } from "@/lib/utils";

const ETATS = [
  { valeur: "actif", libelle: "Actifs" },
  { valeur: "inactif", libelle: "Désactivés" },
  { valeur: "tous", libelle: "Tous" },
];

const TRIS = [
  { valeur: "recents", libelle: "Les plus récents", tri: "" },
  { valeur: "nom", libelle: "Par nom", tri: "nom" },
  { valeur: "boutiques", libelle: "Le plus de boutiques", tri: "-boutiques" },
] as const;

type Geste =
  | { genre: "creer" }
  | { genre: "modifier"; agent: AgentDuPartenaire }
  | { genre: "part"; agent: AgentDuPartenaire }
  | { genre: "code"; agent: AgentDuPartenaire }
  | { genre: "desactiver"; agent: AgentDuPartenaire };

export default function Agents() {
  const moi = useMoi();
  const liste = useListe({ filtres: { etat: "actif", ordre: "recents" } });
  const tri = TRIS.find((t) => t.valeur === liste.filtres.ordre)?.tri ?? "";
  const lecture = useLecture<Page<AgentDuPartenaire>>(
    "/partners/espace/agents/",
    { q: liste.params.q, etat: liste.filtres.etat === "tous" ? undefined : liste.filtres.etat, tri: tri || undefined, page: liste.params.page },
    moi.role === "partenaire",
    { garderPrecedent: true },
  );
  const ecrire = useEcriture<AgentDuPartenaire & { temporary_password?: string }>();
  const [geste, setGeste] = useState<Geste | null>(null);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [provisoire, setProvisoire] = useState<{ mot: string; pour: string } | null>(null);

  if (moi.role !== "partenaire") {
    return (
      <Card>
        <EtatVide icone={Users} titre="Réservé aux partenaires" description="Cette page sert à un partenaire pour gérer son équipe." />
      </Card>
    );
  }

  const fermer = () => {
    setGeste(null);
    setErreurs({});
  };
  const echec = (e: Error) => {
    if (e instanceof RefusParrainage && e.champs) setErreurs(e.champs);
    toast.error(messageDe(e));
  };
  const envoyer = (chemin: string, methode: "POST" | "PATCH", corps: unknown, succes: string) =>
    ecrire.mutate(
      { methode, chemin, corps },
      {
        onSuccess: (r) => {
          toast.success(succes);
          if (r.temporary_password) setProvisoire({ mot: r.temporary_password, pour: r.name });
          fermer();
        },
        onError: echec,
      },
    );
  const filtrePose = Boolean(liste.params.q) || liste.filtres.etat !== "actif";
  const agents = lecture.data?.results ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Mes agents</h1>
          <p className="text-sm text-muted-foreground">
            Chacun a son code et une part de vos commissions, sur les abonnements et sur le matériel.
          </p>
        </div>
        {!moi.read_only && (
          <Button size="sm" onClick={() => setGeste({ genre: "creer" })}>
            <Plus className="h-4 w-4" aria-hidden /> Nouvel agent
          </Button>
        )}
      </div>

      <BarreOutils
        recherche={liste.recherche}
        onRecherche={liste.chercher}
        placeholder="Nom, zone ou code"
        total={lecture.data?.count}
        unite={["agent", "agents"]}
        actions={
          <Select value={liste.filtres.ordre} onValueChange={(v) => liste.filtrer("ordre", v)}>
            <SelectTrigger className="h-9 w-full sm:w-48" aria-label="Trier">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TRIS.map((t) => (
                <SelectItem key={t.valeur} value={t.valeur}>
                  {t.libelle}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
        filtres={<PucesFiltres libelle="État" valeur={liste.filtres.etat} onChange={(v) => liste.filtrer("etat", v)} options={ETATS} />}
      />

      {lecture.isLoading && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      )}
      {lecture.isError && <EtatVide titre="Vos agents n'ont pas pu être lus" description={messageDe(lecture.error)} />}
      {lecture.data && !agents.length && (
        <Card>
          <EtatVide
            icone={Users}
            titre="Aucun agent"
            description="Créez-en un : il aura son propre code, et une part de vos commissions sur les boutiques qu'il amène."
            action={
              !moi.read_only && (
                <Button size="sm" onClick={() => setGeste({ genre: "creer" })}>
                  <Plus className="h-4 w-4" aria-hidden /> Nouvel agent
                </Button>
              )
            }
            filtre={filtrePose}
            onEffacer={liste.effacer}
          />
        </Card>
      )}

      {agents.length > 0 && (
        <ul className={cn("grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3", lecture.isPlaceholderData && "opacity-60")}>
          {agents.map((a) => (
            <li key={a.id}>
              <Card className={cn("gap-3 p-4", !a.is_active && "opacity-75")}>
                <div className="flex items-start justify-between gap-2">
                  <Personne nom={a.name} detail={[a.zone, a.email].filter(Boolean).join(" · ")} />
                  {a.is_active && !moi.read_only ? (
                    <MenuLigne
                      libelle={`Actions pour ${a.name}`}
                      actions={[
                        { libelle: "Modifier la fiche", icone: PencilLine, onSelect: () => setGeste({ genre: "modifier", agent: a }) },
                        { libelle: "Changer sa part", icone: Percent, onSelect: () => setGeste({ genre: "part", agent: a }) },
                        a.code && !a.code.used && { libelle: "Changer son code", icone: KeyRound, onSelect: () => setGeste({ genre: "code", agent: a }) },
                        { libelle: "Désactiver", icone: Ban, destructif: true, separee: true, onSelect: () => setGeste({ genre: "desactiver", agent: a }) },
                      ]}
                    />
                  ) : (
                    !a.is_active && <Pastille>Désactivé le {dateCourte(a.deactivated_at)}</Pastille>
                  )}
                </div>
                <dl className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Ses parts</dt>
                    <dd className="font-semibold tabular-nums">{resumeDesTaux(a.share, a.equipment_share)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Boutiques</dt>
                    <dd className="flex items-center gap-1 font-semibold tabular-nums">
                      <Store className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      {a.shops_count}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <CodeParrainage code={a.code?.code} copiable vide="aucun code" />
                    {a.code && <span className="text-xs text-muted-foreground">{a.code.used ? "employé" : "pas encore employé"}</span>}
                  </div>
                  {a.phone && (
                    <Button asChild variant="outline" size="sm" className="min-h-9">
                      <a href={`tel:${a.phone}`} aria-label={`Appeler ${a.name}`}>
                        <Phone className="h-4 w-4" aria-hidden /> Appeler
                      </a>
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {lecture.data && lecture.data.count > 0 && (
        <AdminPagination page={liste.page} total={lecture.data.count} onPage={liste.setPage} />
      )}

      {geste?.genre === "creer" && (
        <FormulaireAgent
          tauxPartenaire={moi.contract?.rate ?? null}
          tauxMateriel={moi.contract?.equipment_rate ?? null}
          enCours={ecrire.isPending}
          erreurs={erreurs}
          onFermer={fermer}
          onValider={(d) => envoyer("/partners/espace/agents/", "POST", corpsAgent(d, true), "Agent créé.")}
        />
      )}
      {geste?.genre === "modifier" && (
        <FormulaireAgent
          agent={geste.agent}
          tauxPartenaire={moi.contract?.rate ?? null}
          enCours={ecrire.isPending}
          erreurs={erreurs}
          onFermer={fermer}
          onValider={(d) => envoyer(`/partners/espace/agents/${geste.agent.id}/`, "PATCH", corpsAgent(d, false), "Fiche enregistrée.")}
        />
      )}
      {geste?.genre === "part" && (
        <DialoguePart
          agent={geste.agent}
          tauxPartenaire={moi.contract?.rate ?? null}
          tauxMateriel={moi.contract?.equipment_rate ?? null}
          enCours={ecrire.isPending}
          erreurs={erreurs}
          onFermer={fermer}
          onValider={(parts) =>
            envoyer(`/partners/espace/agents/${geste.agent.id}/part/`, "POST", parts, "Parts enregistrées : elles valent pour les paiements suivants.")
          }
        />
      )}
      <DialogueCode
        ouvert={geste?.genre === "code"}
        enCours={ecrire.isPending}
        erreur={erreurs.code}
        onFermer={fermer}
        onValider={(code) =>
          geste?.genre === "code" && envoyer(`/partners/espace/agents/${geste.agent.id}/code/`, "POST", { code }, "Code changé.")
        }
      />
      <ConfirmDialog
        open={geste?.genre === "desactiver"}
        onOpenChange={(o) => !o && fermer()}
        title="Désactiver cet agent"
        entityName={geste?.genre === "desactiver" ? geste.agent.name : undefined}
        description="C'est définitif. Sa part s'arrête et vous gardez toute la commission des boutiques qu'il a amenées ; ce qui lui est déjà dû reste dû. Son code ne sera plus accepté."
        confirmLabel="Désactiver"
        destructive
        reason="required"
        onConfirm={(motif) =>
          new Promise<boolean>((resolve) => {
            if (geste?.genre !== "desactiver") return resolve(false);
            ecrire.mutate(
              { methode: "POST", chemin: `/partners/espace/agents/${geste.agent.id}/desactiver/`, corps: { reason: motif } },
              {
                onSuccess: () => {
                  toast.success("Agent désactivé.");
                  setGeste(null);
                  resolve(true);
                },
                onError: (e) => {
                  toast.error(messageDe(e));
                  resolve(false);
                },
              },
            );
          })
        }
      />
      <MotDePasseProvisoire motDePasse={provisoire?.mot ?? null} pour={provisoire?.pour ?? "l'agent"} onFermer={() => setProvisoire(null)} />
    </div>
  );
}

function DialoguePart({
  agent,
  tauxPartenaire,
  tauxMateriel,
  enCours,
  erreurs,
  onFermer,
  onValider,
}: {
  agent: AgentDuPartenaire;
  tauxPartenaire: string | null;
  tauxMateriel: string | null;
  enCours: boolean;
  erreurs?: Record<string, string>;
  onFermer: () => void;
  onValider: (parts: { share?: string | null; equipment_share?: string | null }) => void;
}) {
  const [part, setPart] = useState(agent.share ?? "");
  const [partMateriel, setPartMateriel] = useState(agent.equipment_share ?? "");
  return (
    <Dialog open onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Parts de {agent.name}</DialogTitle>
          <DialogDescription>
            La part de vos commissions que touche l&apos;agent. Elles valent pour les paiements suivants ; ce qui est déjà gagné ne change pas.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            // ⚠ Sans mon taux sur une source, sa part n'est pas envoyée : la clé absente garde la valeur en vigueur.
            onValider({
              ...(tauxPartenaire ? { share: lireTaux(part) } : {}),
              ...(tauxMateriel ? { equipment_share: lireTaux(partMateriel) } : {}),
            });
          }}
        >
          <ChampsParts
            id="dp-part"
            abonnement={part}
            materiel={partMateriel}
            onAbonnement={setPart}
            onMateriel={setPartMateriel}
            tauxAbonnement={tauxPartenaire}
            tauxMateriel={tauxMateriel}
            erreurs={erreurs}
          />
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onFermer} disabled={enCours}>Annuler</Button>
            <Button type="submit" disabled={enCours}>Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
