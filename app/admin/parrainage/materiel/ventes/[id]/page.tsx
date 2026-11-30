"use client";

/**
 * La fiche d'une vente de matériel : ce qui a été vendu, à qui, comment c'est
 * réglé, et la commission de chacun.
 *
 * ⚠ ENCAISSER, C'EST AFFIRMER AVOIR REÇU L'ARGENT. La boîte le dit, et le geste
 * est refusé tant qu'un paiement Mobile Money attend sa réponse : l'argent ne
 * doit pas entrer deux fois.
 *
 * ⚠ ANNULER UNE VENTE RÉGLÉE contrepasse ses commissions dans le mois courant
 * (les mois clos ne bougent pas) et rend les appareils au vendeur.
 */
import { Ban, Banknote, Link2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { ListeJournal } from "@/components/parrainage/admin/journal";
import { ResultatsTronques } from "@/components/parrainage/commun/champ-recherche";
import { EtatVente } from "@/components/parrainage/commun/etat-vente";
import { Pastille } from "@/components/parrainage/commun/pastille";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { dateHeure, montant, pourcentage } from "@/lib/admin/format";
import { GENRES_DE_LIGNE, ISSUES, STATUTS_PAIEMENT } from "@/lib/parrainage/libelles";
import { nomDeLAcheteur, phraseAppareils, roleDuDetenteur } from "@/lib/parrainage/materiel";
import type { Page, VenteMaterielDetail } from "@/lib/parrainage/types";
import { messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";

const TON_PAIEMENT = { pending: "attention", completed: "succes", failed: "danger" } as const;

function Ligne({ libelle, children }: { libelle: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <span className="text-muted-foreground">{libelle}</span>
      <span className="min-w-0 text-right">{children}</span>
    </div>
  );
}

export default function FicheVente() {
  const { id } = useParams<{ id: string }>();
  const { hasPlatformPermission } = useAdminPermissions();
  const peutEncaisser = hasPlatformPermission("equipment_sales.record");
  const fiche = useLecture<VenteMaterielDetail>(`/partners/admin/materiel/ventes/${id}/`);
  const ecrire = useEcriture<VenteMaterielDetail>();
  const [geste, setGeste] = useState<null | "encaisser" | "annuler" | "acheteur">(null);

  if (fiche.isLoading) return <Skeleton className="h-64 w-full rounded-xl" />;
  if (fiche.isError || !fiche.data) return <EtatVide titre="Cette vente n'a pas pu être lue" description={messageDe(fiche.error)} />;
  const v = fiche.data;
  const enAttente = v.payments.some((p) => p.status === "pending");
  const aVerifier = v.payments.some((p) => p.status === "pending" || p.status === "failed");
  const lienVendeur = v.seller.type === "partner" ? `/admin/parrainage/partenaires/${v.seller.id}` : `/admin/parrainage/agents/${v.seller.id}`;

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
  const base = `/partners/admin/materiel/ventes/${id}`;

  return (
    <div className="space-y-4">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/admin/parrainage">Parrainage</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/admin/parrainage/materiel">Matériel</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{v.number}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Card className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold tabular-nums">{v.number}</h1>
            <EtatVente vente={v} />
          </div>
          <p className="text-sm text-muted-foreground">
            {phraseAppareils(v.units)} {v.units > 1 ? "vendus" : "vendu"} le {dateHeure(v.sold_at)} par{" "}
            <Link href={lienVendeur} className="text-foreground hover:underline">
              {v.seller.name}
            </Link>
          </p>
        </div>
        <p className="text-2xl font-semibold tabular-nums">{montant(v.total, v.currency)}</p>
        {peutEncaisser && v.status !== "cancelled" && (
          <div className="flex flex-wrap gap-2 lg:border-l lg:pl-4">
            {v.status === "awaiting_payment" && (
              <Button size="sm" onClick={() => setGeste("encaisser")} disabled={enAttente}>
                <Banknote className="h-4 w-4" aria-hidden /> Encaisser
              </Button>
            )}
            {aVerifier && (
              <Button variant="outline" size="sm" onClick={() => faire(`${base}/verifier-paiement/`, {}, "Paiement vérifié auprès de l'opérateur.")} disabled={ecrire.isPending}>
                {ecrire.isPending ? <Spinner /> : <RefreshCw className="h-4 w-4" aria-hidden />} Vérifier le paiement
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setGeste("acheteur")}>
              <Link2 className="h-4 w-4" aria-hidden /> Lier l&apos;acheteur
            </Button>
            <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setGeste("annuler")} disabled={enAttente}>
              <Ban className="h-4 w-4" aria-hidden /> Annuler
            </Button>
          </div>
        )}
      </Card>
      {enAttente && (
        <p className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm">
          Un paiement Mobile Money attend la réponse de l&apos;opérateur : ni encaissement ni annulation tant qu&apos;il n&apos;est pas tranché.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Vente</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            <Ligne libelle="Vendeur">
              {v.seller.name}
              <span className="block text-xs text-muted-foreground">{roleDuDetenteur(v.seller)}</span>
            </Ligne>
            <Ligne libelle="Acheteur">
              {nomDeLAcheteur(v.buyer)}
              {!v.buyer.organization && v.buyer.phone && <span className="block text-xs text-muted-foreground">{v.buyer.phone}</span>}
            </Ligne>
            <Ligne libelle="Déclarée">
              {dateHeure(v.created_at)}
              {v.declared_by && <span className="block text-xs text-muted-foreground">{v.declared_by}</span>}
            </Ligne>
            {v.confirmed_at && <Ligne libelle="Réglée">{dateHeure(v.confirmed_at)}</Ligne>}
            {v.cash_reference && <Ligne libelle="Référence">{v.cash_reference}</Ligne>}
            {v.note && <Ligne libelle="Note">{v.note}</Ligne>}
            {v.cancelled_at && (
              <Ligne libelle="Annulée">
                {dateHeure(v.cancelled_at)}
                {v.cancel_reason && <span className="block text-xs text-muted-foreground">{v.cancel_reason}</span>}
              </Ligne>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Appareils</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            {v.lines.map((l) => (
              <div key={l.item.id} className="flex justify-between gap-4 py-2 text-sm">
                <span>
                  {l.item.name}
                  <span className="block text-xs text-muted-foreground">
                    {phraseAppareils(l.units)} × {montant(l.unit_price, v.currency)}
                  </span>
                </span>
                <span className="tabular-nums">{montant(l.line_total, v.currency)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Commissions</CardTitle>
          </CardHeader>
          <CardContent>
            {v.commissions.length ? (
              <ul className="divide-y text-sm">
                {v.commissions.map((c, i) => (
                  <li key={i} className="flex justify-between gap-4 py-2">
                    <span>
                      {c.creditor}
                      <span className="block text-xs text-muted-foreground">
                        {[
                          GENRES_DE_LIGNE[c.kind] ?? c.kind,
                          c.rate ? pourcentage(c.rate) : null,
                          c.debtor ? `dû par ${c.debtor}` : "dû par Vente Facile",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span className={c.amount.startsWith("-") ? "tabular-nums text-destructive" : "tabular-nums"}>{montant(c.amount, v.currency)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                {v.status === "awaiting_payment"
                  ? "Aucune commission tant que la vente n'est pas réglée."
                  : v.outcome
                    ? `Aucune commission : ${(ISSUES[v.outcome] ?? v.outcome).toLowerCase()}.`
                    : "Aucune commission."}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Paiements Mobile Money</CardTitle>
          </CardHeader>
          <CardContent>
            {v.payments.length ? (
              <ul className="divide-y text-sm">
                {v.payments.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-4 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-mono text-xs">{p.reference}</span>
                      <span className="block text-xs text-muted-foreground">
                        {dateHeure(p.created_at)} · {p.operator}
                        {p.failure_reason ? ` · ${p.failure_reason}` : ""}
                      </span>
                    </span>
                    <Pastille ton={TON_PAIEMENT[p.status]}>{STATUTS_PAIEMENT[p.status]}</Pastille>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Aucun paiement lancé depuis l&apos;espace.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Journal</CardTitle>
        </CardHeader>
        <CardContent>
          <ListeJournal cible={v.id} />
        </CardContent>
      </Card>

      {geste === "encaisser" && (
        <DialogueEncaisser
          vente={v}
          enCours={ecrire.isPending}
          onFermer={() => setGeste(null)}
          onValider={(corps) => faire(`${base}/encaisser/`, corps, "Vente encaissée.")}
        />
      )}
      {geste === "acheteur" && (
        <DialogueAcheteur
          enCours={ecrire.isPending}
          // Retirer le lien n'a de sens que si un client libre est nommé : il redevient l'acheteur.
          // ⚠ `buyer.name` vaut le nom de la boutique liée : c'est `free_name` qui dit s'il y a un client libre.
          peutRetirer={Boolean(v.buyer.organization && v.buyer.free_name)}
          onFermer={() => setGeste(null)}
          onValider={(organisation) => faire(`${base}/lier-acheteur/`, { organization: organisation }, "Acheteur enregistré.")}
        />
      )}
      <ConfirmDialog
        open={geste === "annuler"}
        onOpenChange={(o) => !o && setGeste(null)}
        title="Annuler cette vente"
        entityName={v.number}
        description={
          v.status === "confirmed"
            ? "Les appareils reviennent au vendeur, et ses commissions sont contrepassées dans le mois courant. Le paiement déjà reçu se rembourse à part."
            : "Les appareils reviennent au vendeur. Aucune commission n'avait été comptée."
        }
        confirmLabel="Annuler la vente"
        destructive
        reason="required"
        onConfirm={(motif) => faire(`${base}/annuler/`, { reason: motif }, "Vente annulée.")}
      />
    </div>
  );
}

function DialogueEncaisser({
  vente,
  enCours,
  onFermer,
  onValider,
}: {
  vente: VenteMaterielDetail;
  enCours: boolean;
  onFermer: () => void;
  onValider: (corps: { reference: string; note: string }) => void;
}) {
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  return (
    <Dialog open onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Encaisser {vente.number}</DialogTitle>
          <DialogDescription>
            Vous confirmez avoir reçu {montant(vente.total, vente.currency)} en espèces de {vente.seller.name}. Sa commission, s&apos;il y en a
            une, est comptée aussitôt.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            onValider({ reference: reference.trim(), note: note.trim() });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="enc-ref">Référence du reçu</Label>
            <Input id="enc-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Ex. : reçu n° 42" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="enc-note">Note</Label>
            <Textarea id="enc-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFermer} disabled={enCours}>
              Annuler
            </Button>
            <Button type="submit" disabled={enCours}>
              {enCours && <Spinner />}
              J&apos;ai reçu le paiement
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Etablissement = { id: string; name: string; city: string; phone: string };

function DialogueAcheteur({
  enCours,
  peutRetirer,
  onFermer,
  onValider,
}: {
  enCours: boolean;
  peutRetirer: boolean;
  onFermer: () => void;
  onValider: (organisation: string | null) => void;
}) {
  const [recherche, setRecherche] = useState("");
  const q = useDebouncedValue(recherche, 300);
  const liste = useLecture<Page<Etablissement>>("/partners/admin/etablissements-libres/", { q, inclure_rattaches: true, page_size: 8 });
  return (
    <Dialog open onOpenChange={(o) => !o && !enCours && onFermer()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Lier l&apos;acheteur</DialogTitle>
          <DialogDescription>
            L&apos;établissement de la plateforme qui a acheté. Cela ne change aucune commission : c&apos;est le vendeur qui touche.
          </DialogDescription>
        </DialogHeader>
        <Command shouldFilter={false} className="rounded-lg border">
          <div className="relative">
            <CommandInput placeholder="Nom, téléphone ou e-mail" value={recherche} onValueChange={setRecherche} />
            {liste.isFetching && <Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />}
          </div>
          <CommandList className="max-h-64">
            {!liste.isFetching && <CommandEmpty>Aucun établissement ne correspond.</CommandEmpty>}
            {(liste.data?.results ?? []).map((o) => (
              <CommandItem key={o.id} value={o.id} disabled={enCours} onSelect={() => onValider(o.id)} className="flex-col items-start gap-0">
                <span className="font-medium">{o.name}</span>
                <span className="text-xs text-muted-foreground">{[o.city, o.phone].filter(Boolean).join(" · ") || "-"}</span>
              </CommandItem>
            ))}
            <ResultatsTronques montres={liste.data?.results.length ?? 0} total={liste.data?.count} />
          </CommandList>
        </Command>
        <DialogFooter>
          {peutRetirer && (
            <Button type="button" variant="outline" onClick={() => onValider(null)} disabled={enCours}>
              Retirer le lien
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onFermer} disabled={enCours}>
            Fermer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
