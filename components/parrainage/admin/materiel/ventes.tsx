"use client";

/**
 * Les ventes de matériel : celles déclarées par le réseau, et celles que
 * l'administration enregistre quand un vendeur remet l'argent.
 *
 * ⚠ UNE VENTE DÉCLARÉE N'EST PAS PAYÉE : sa commission n'est due qu'une fois
 * l'argent reçu, par Mobile Money ou en espèces remises ici. Celles qui restent
 * « À régler » plus de sept jours se relancent ou s'annulent.
 *
 * ⚠ AUCUN PRIX N'EST SAISI : l'administration choisit des articles dans le
 * stock du vendeur, le prix vient du catalogue, et le serveur dit le total et
 * la commission AVANT qu'on enregistre.
 */
import { Check, Plus, ShoppingBag } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { appelParrainage } from "@/actions/parrainage.actions";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { useAdminPermissions } from "@/components/admin/admin-permissions-provider";
import { ChoixTitulaire, type Titulaire } from "@/components/parrainage/admin/choix-titulaire";
import { AppareilsVendus } from "@/components/parrainage/commun/appareils-vendus";
import { ChampRecherche } from "@/components/parrainage/commun/champ-recherche";
import { EtatVente } from "@/components/parrainage/commun/etat-vente";
import { Personne } from "@/components/parrainage/commun/personne";
import { BarreOutils, PucesFiltres } from "@/components/parrainage/tableau/barre-outils";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { TableauAdaptatif, type Colonne } from "@/components/parrainage/tableau/tableau-adaptatif";
import { Button } from "@/components/ui/button";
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
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { dateHeure, montant, pourcentage } from "@/lib/admin/format";
import { aujourdhui } from "@/lib/parrainage/dates";
import { ISSUES } from "@/lib/parrainage/libelles";
import {
  lireSaisieAppareils,
  nomDeLAcheteur,
  phraseAppareils,
  roleDuDetenteur,
  SAISIE_APPAREILS_VIDE,
  type AppareilDetenu,
  type SaisieAppareils,
} from "@/lib/parrainage/materiel";
import type { Detention, Page, Rattachement, VenteMateriel, VenteMaterielDetail } from "@/lib/parrainage/types";
import { RefusParrainage, messageDe, useEcriture, useJeton, useLecture } from "@/lib/parrainage/use-parrainage";
import { useListe } from "@/lib/parrainage/use-liste";

const STATUTS = [
  { valeur: "tous", libelle: "Toutes" },
  { valeur: "awaiting_payment", libelle: "À régler" },
  { valeur: "confirmed", libelle: "Réglées" },
  { valeur: "cancelled", libelle: "Annulées" },
];

export const lienDeVente = (v: Pick<VenteMateriel, "id">) => `/admin/parrainage/materiel/ventes/${v.id}`;

export function OngletVentes() {
  const { hasPlatformPermission } = useAdminPermissions();
  const enregistrer = hasPlatformPermission("equipment_sales.record");
  const liste = useListe({ filtres: { status: "tous" } });
  const lecture = useLecture<Page<VenteMateriel>>("/partners/admin/materiel/ventes/", liste.params, true, { garderPrecedent: true });
  const [ouvert, setOuvert] = useState(false);

  const colonnes: Colonne<VenteMateriel>[] = [
    {
      cle: "numero",
      entete: "Vente",
      tri: "numero",
      rendu: (v) => (
        <span>
          <span className="font-medium tabular-nums">{v.number}</span>
          <span className="block text-xs text-muted-foreground">{dateHeure(v.sold_at)}</span>
        </span>
      ),
    },
    { cle: "vendeur", entete: "Vendeur", rendu: (v) => <Personne nom={v.seller.name} detail={roleDuDetenteur(v.seller)} /> },
    { cle: "acheteur", entete: "Acheteur", rendu: (v) => <span className="truncate">{nomDeLAcheteur(v.buyer)}</span> },
    { cle: "appareils", entete: "Appareils", className: "text-right tabular-nums", rendu: (v) => phraseAppareils(v.units) },
    { cle: "total", entete: "Total", tri: "total", className: "text-right tabular-nums", rendu: (v) => montant(v.total, v.currency) },
    { cle: "etat", entete: "État", rendu: (v) => <EtatVente vente={v} /> },
  ];

  return (
    <div className="space-y-4">
      <BarreOutils
        recherche={liste.recherche}
        onRecherche={liste.chercher}
        placeholder="Numéro, acheteur ou téléphone"
        total={lecture.data?.count}
        unite={["vente", "ventes"]}
        actions={
          enregistrer && (
            <Button onClick={() => setOuvert(true)}>
              <Plus className="h-4 w-4" aria-hidden /> Enregistrer une vente
            </Button>
          )
        }
        filtres={<PucesFiltres libelle="État de la vente" valeur={liste.filtres.status} onChange={(v) => liste.filtrer("status", v)} options={STATUTS} />}
      />
      {lecture.isError ? (
        <EtatVide titre="Les ventes n'ont pas pu être lues" description={messageDe(lecture.error)} />
      ) : (
        <TableauAdaptatif
          libelle="Ventes de matériel"
          colonnes={colonnes}
          lignes={lecture.data?.results}
          cleDe={(v) => v.id}
          hrefDe={lienDeVente}
          chargement={lecture.isLoading}
          actualisation={lecture.isPlaceholderData}
          tri={liste.tri}
          onTri={liste.trier}
          vide={
            <EtatVide
              icone={ShoppingBag}
              titre="Aucune vente de matériel"
              description="Les ventes déclarées par les partenaires et les agents paraissent ici, avec celles que vous enregistrez."
              filtre={liste.filtre}
              onEffacer={liste.effacer}
            />
          }
          carte={(v) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium tabular-nums">{v.number}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {v.seller.name} · {nomDeLAcheteur(v.buyer)}
                  </p>
                </div>
                <EtatVente vente={v} />
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{phraseAppareils(v.units)}</span>
                <span className="font-semibold tabular-nums">{montant(v.total, v.currency)}</span>
              </div>
            </div>
          )}
          pied={<AdminPagination page={liste.page} total={lecture.data?.count ?? 0} onPage={liste.setPage} />}
        />
      )}
      {ouvert && <DialogueEnregistrerVente onFermer={() => setOuvert(false)} />}
    </div>
  );
}

interface Apercu {
  currency: string;
  total: string;
  outcome: string;
  lines: Array<{ creditor: "partner" | "agent"; creditor_id: string; creditor_name: string; rate: string; amount: string }>;
}

type Boutique = { id: string; name: string };

const versAppareil = (d: Detention): AppareilDetenu => ({ id: d.item.id, name: d.item.name, prices: d.item.prices, units: d.units });

function DialogueEnregistrerVente({ onFermer }: { onFermer: () => void }) {
  const jeton = useJeton();
  const ecrire = useEcriture<VenteMaterielDetail>();
  const [etape, setEtape] = useState<0 | 1>(0);
  const [titulaire, setTitulaire] = useState<Titulaire | null>(null);
  const [appareils, setAppareils] = useState<SaisieAppareils>(SAISIE_APPAREILS_VIDE);
  const [mode, setMode] = useState<"boutique" | "libre">("libre");
  const [boutique, setBoutique] = useState<Boutique | null>(null);
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [jour, setJour] = useState(aujourdhui());
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [tente, setTente] = useState(false);
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [enApercu, setEnApercu] = useState(false);

  const filtreVendeur = titulaire ? { [titulaire.type]: titulaire.id } : {};
  const lu = lireSaisieAppareils(appareils);
  const acheteurComplet = mode === "boutique" ? Boolean(boutique) : Boolean(nom.trim()) && telephone.replace(/\D/g, "").length >= 8;
  const pret = Boolean(titulaire && lu.complete && acheteurComplet && jour);

  const corps = () => ({
    ...filtreVendeur,
    currency: lu.retenue,
    lines: lu.valides.map((l) => ({ item: l.appareil.id, units: String(l.nombre) })),
    organization: mode === "boutique" ? (boutique?.id ?? null) : null,
    buyer_name: mode === "libre" ? nom.trim() : "",
    buyer_phone: mode === "libre" ? telephone.trim() : "",
    sold_on: jour,
    reference: reference.trim(),
    note: note.trim(),
  });

  const verifier = async () => {
    setTente(true);
    if (!pret || !jeton) return;
    setEnApercu(true);
    const r = await appelParrainage<Apercu>(jeton, "POST", "/partners/admin/materiel/ventes/apercu/", corps());
    setEnApercu(false);
    if (r.ok) {
      setApercu(r.data);
      setEtape(1);
    } else toast.error(r.message);
  };

  const confirmer = () =>
    ecrire.mutate(
      { methode: "POST", chemin: "/partners/admin/materiel/ventes/", corps: corps() },
      {
        onSuccess: (v) => {
          toast.success(`Vente ${v.number} enregistrée et réglée.`);
          onFermer();
        },
        onError: (e) => {
          toast.error(messageDe(e));
          if (e instanceof RefusParrainage) setEtape(0);
        },
      },
    );

  const occupe = enApercu || ecrire.isPending;

  return (
    <Dialog open onOpenChange={(o) => !o && !occupe && onFermer()}>
      <DialogContent className="max-h-[90vh] grid-cols-1 overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Enregistrer une vente</DialogTitle>
          <DialogDescription>
            Une vente dont le vendeur vous remet le montant en espèces. Les appareils sortent de son stock, et sa commission
            est comptée aussitôt, aux conditions du jour de la vente.
          </DialogDescription>
        </DialogHeader>

        {etape === 0 ? (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              void verifier();
            }}
          >
            <section className="space-y-1.5">
              <Label htmlFor="vente-vendeur">Vendeur *</Label>
              <ChoixTitulaire
                id="vente-vendeur"
                valeur={titulaire}
                invalide={tente && !titulaire}
                onChange={(t) => {
                  setTitulaire(t);
                  // Le stock et les boutiques sont ceux du vendeur : ils changent avec lui.
                  setAppareils(SAISIE_APPAREILS_VIDE);
                  setBoutique(null);
                }}
              />
              {tente && !titulaire && <p className="text-xs text-destructive">Choisissez le partenaire ou l&apos;agent qui a vendu.</p>}
            </section>

            {titulaire && (
              <AppareilsVendus<Detention>
                id="vente-appareils"
                chemin="/partners/admin/materiel/stock/"
                // ⚠ `seul` : ce que détiennent SES agents ne se vend pas en son nom.
                params={{ ...filtreVendeur, seul: "true" }}
                versAppareil={versAppareil}
                description={`Ce que ${titulaire.name} détient`}
                aucunStock={`${titulaire.name} ne détient aucun appareil. Remettez-lui du matériel d'abord, depuis l'onglet Stock.`}
                valeur={appareils}
                onChange={setAppareils}
                tente={tente}
              />
            )}

            <section className="space-y-3">
              <p className="text-sm font-medium">Acheteur *</p>
              <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(v) => v && setMode(v as "boutique" | "libre")} className="w-full sm:w-auto">
                <ToggleGroupItem value="libre" className="flex-1">Client libre</ToggleGroupItem>
                <ToggleGroupItem value="boutique" className="flex-1">Une boutique du vendeur</ToggleGroupItem>
              </ToggleGroup>
              {mode === "boutique" ? (
                <ChampRecherche<Rattachement>
                  libelleAccessible="Boutique qui a acheté"
                  chemin="/partners/admin/rattachements/"
                  params={{ ...filtreVendeur, open: "true" }}
                  actif={Boolean(titulaire)}
                  valeur={boutique?.name ?? null}
                  placeholder={titulaire ? "Choisir une de ses boutiques" : "Choisissez d'abord le vendeur"}
                  placeholderRecherche="Nom de la boutique ou code"
                  vide="Aucune de ses boutiques ne correspond."
                  videSansRecherche={titulaire ? `${titulaire.name} n'a aucune boutique rattachée en ce moment.` : undefined}
                  invalide={tente && !boutique}
                  cle={(r) => r.organization.id}
                  estChoisi={(r) => r.organization.id === boutique?.id}
                  onChoisir={(r) => setBoutique({ id: r.organization.id, name: r.organization.name })}
                  rendu={(r) => (
                    <>
                      <p className="truncate font-medium">{r.organization.name}</p>
                      {(r.organization.city || r.organization.phone) && (
                        <p className="truncate text-xs text-muted-foreground">{[r.organization.city, r.organization.phone].filter(Boolean).join(" · ")}</p>
                      )}
                    </>
                  )}
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="vente-nom">Nom</Label>
                    <Input id="vente-nom" value={nom} onChange={(e) => setNom(e.target.value)} aria-invalid={tente && !nom.trim()} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="vente-tel">Téléphone</Label>
                    <Input
                      id="vente-tel"
                      inputMode="tel"
                      value={telephone}
                      onChange={(e) => setTelephone(e.target.value)}
                      aria-invalid={tente && telephone.replace(/\D/g, "").length < 8}
                    />
                  </div>
                </div>
              )}
              {tente && !acheteurComplet && (
                <p className="text-xs text-destructive">
                  {mode === "boutique" ? "Choisissez la boutique qui a acheté." : "Indiquez le nom et le téléphone de l'acheteur."}
                </p>
              )}
            </section>

            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="vente-jour">Date de la vente *</Label>
                <Input id="vente-jour" type="date" max={aujourdhui()} required value={jour} onChange={(e) => setJour(e.target.value)} />
                <p className="text-xs text-muted-foreground">Le taux et le contrat de ce jour-là s&apos;appliquent.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="vente-ref">Référence du reçu</Label>
                <Input id="vente-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Ex. : reçu n° 42" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="vente-note">Note</Label>
                <Textarea id="vente-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </section>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onFermer} disabled={occupe}>
                Annuler
              </Button>
              <Button type="submit" disabled={occupe}>
                {enApercu && <Spinner />}
                Vérifier
              </Button>
            </DialogFooter>
          </form>
        ) : (
          apercu && (
            <div className="space-y-4">
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Total de la vente, au prix du catalogue</p>
                <p className="text-2xl font-semibold tabular-nums">{montant(apercu.total, apercu.currency)}</p>
                <p className="text-sm text-muted-foreground">
                  {titulaire?.name} · {mode === "boutique" ? boutique?.name : nom}
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">Commission</p>
                {apercu.lines.length ? (
                  <ul className="divide-y rounded-lg border text-sm">
                    {apercu.lines.map((l) => (
                      <li key={`${l.creditor}-${l.creditor_id}`} className="flex items-center justify-between gap-2 p-3">
                        <span>
                          {l.creditor_name || (l.creditor === "partner" ? "Partenaire" : "Agent")}
                          <span className="block text-xs text-muted-foreground">
                            {l.creditor === "partner" ? "Partenaire" : "Agent"} · {pourcentage(l.rate)}
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums">{montant(l.amount, apercu.currency)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                    Aucune commission : {(ISSUES[apercu.outcome] ?? apercu.outcome).toLowerCase()}. La vente s&apos;enregistre quand même, et
                    le montant doit être remis.
                  </p>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEtape(0)} disabled={ecrire.isPending}>
                  Modifier
                </Button>
                <Button onClick={confirmer} disabled={ecrire.isPending}>
                  {ecrire.isPending ? <Spinner /> : <Check className="h-4 w-4" aria-hidden />}
                  Enregistrer la vente
                </Button>
              </DialogFooter>
            </div>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
