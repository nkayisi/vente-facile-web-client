"use client";

/**
 * Déclarer une vente de matériel, depuis l'espace : des articles que je
 * détiens et un nombre d'appareils, jamais un prix.
 *
 * ⚠ DÉCLARER N'EST PAS ÊTRE PAYÉ : les appareils quittent mon stock tout de
 * suite, mais la commission n'est comptée qu'une fois le montant reçu, par
 * Mobile Money (ici même) ou en espèces remises à Vente Facile. La boîte enchaîne
 * donc sur le règlement.
 *
 * ⚠ L'acheteur est l'une de MES boutiques, ou un client libre : je ne vois
 * jamais les autres établissements de la plateforme.
 */
import { CheckCircle2, Smartphone, Wallet } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppareilsVendus } from "@/components/parrainage/commun/appareils-vendus";
import { ChampRecherche } from "@/components/parrainage/commun/champ-recherche";
import { BoiteAdaptative } from "@/components/parrainage/espace/materiel/boite";
import { PanneauPaiement } from "@/components/parrainage/espace/materiel/paiement";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { montant } from "@/lib/admin/format";
import { lireSaisieAppareils, phraseAppareils, SAISIE_APPAREILS_VIDE, type AppareilDetenu, type SaisieAppareils } from "@/lib/parrainage/materiel";
import type { ArticleMateriel, EtablissementAmene, VenteMaterielDetail } from "@/lib/parrainage/types";
import { RefusParrainage, messageDe, useEcriture } from "@/lib/parrainage/use-parrainage";

const versAppareil = (a: ArticleMateriel): AppareilDetenu => ({ id: a.id, name: a.name, prices: a.prices, units: a.held_units ?? 0 });

type Boutique = { id: string; name: string };

export function DialogueDeclarer({ onFermer }: { onFermer: () => void }) {
  const ecrire = useEcriture<VenteMaterielDetail>();
  const [appareils, setAppareils] = useState<SaisieAppareils>(SAISIE_APPAREILS_VIDE);
  const [mode, setMode] = useState<"libre" | "boutique">("libre");
  const [boutique, setBoutique] = useState<Boutique | null>(null);
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [note, setNote] = useState("");
  const [tente, setTente] = useState(false);
  const [vente, setVente] = useState<VenteMaterielDetail | null>(null);
  const [reglement, setReglement] = useState<"choix" | "mobile" | "regle">("choix");

  const lu = lireSaisieAppareils(appareils);
  const acheteurComplet = mode === "boutique" ? Boolean(boutique) : Boolean(nom.trim()) && telephone.replace(/\D/g, "").length >= 8;

  const declarer = () => {
    setTente(true);
    if (!lu.complete || !acheteurComplet) return;
    ecrire.mutate(
      {
        methode: "POST",
        chemin: "/partners/espace/materiel/ventes/",
        corps: {
          currency: lu.retenue,
          lines: lu.valides.map((l) => ({ item: l.appareil.id, units: String(l.nombre) })),
          organization: mode === "boutique" ? (boutique?.id ?? null) : null,
          buyer_name: mode === "libre" ? nom.trim() : "",
          buyer_phone: mode === "libre" ? telephone.trim() : "",
          note: note.trim(),
        },
      },
      {
        onSuccess: (v) => setVente(v),
        onError: (e) => toast.error(e instanceof RefusParrainage ? e.message : messageDe(e)),
      },
    );
  };

  if (vente) {
    return (
      <BoiteAdaptative
        titre={reglement === "regle" ? "Vente réglée" : `Vente ${vente.number} déclarée`}
        description={`${phraseAppareils(vente.units)} pour ${montant(vente.total, vente.currency)}. Les appareils ont quitté votre stock.`}
        onFermer={onFermer}
        // Pendant un paiement Mobile Money, on ne ferme pas d'un geste : le suivi continue tant qu'on regarde.
        verrouillee={reglement === "mobile"}
        pied={
          reglement !== "mobile" && (
            <Button onClick={onFermer}>{reglement === "regle" ? "Terminé" : "Plus tard"}</Button>
          )
        }
      >
        {reglement === "choix" && (
          <div className="space-y-3">
            <p className="text-sm">Comment sera-t-elle réglée ? La commission n&apos;est comptée qu&apos;une fois le montant reçu.</p>
            <button
              type="button"
              onClick={() => setReglement("mobile")}
              className="flex w-full items-start gap-3 rounded-lg border p-4 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <span>
                <span className="block font-medium">Régler par Mobile Money</span>
                <span className="block text-sm text-muted-foreground">Maintenant, depuis un téléphone : la vente est réglée dès la confirmation.</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                toast.success("Vente à régler : remettez les espèces à Vente Facile.");
                onFermer();
              }}
              className="flex w-full items-start gap-3 rounded-lg border p-4 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <span>
                <span className="block font-medium">Je remettrai les espèces à Vente Facile</span>
                <span className="block text-sm text-muted-foreground">
                  La vente reste « à régler » jusqu&apos;à la remise. Vous pourrez aussi la régler plus tard par Mobile Money, depuis Mes ventes.
                </span>
              </span>
            </button>
          </div>
        )}
        {reglement === "mobile" && (
          <div className="space-y-3">
            <PanneauPaiement venteId={vente.id} total={vente.total} devise={vente.currency} onRegle={() => setReglement("regle")} />
            <Button variant="ghost" onClick={onFermer}>
              Fermer : le suivi continue sans moi
            </Button>
          </div>
        )}
        {reglement === "regle" && (
          <p className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="h-5 w-5 text-success" aria-hidden /> Le paiement est reçu : la vente est réglée.
          </p>
        )}
      </BoiteAdaptative>
    );
  }

  return (
    <BoiteAdaptative
      titre="Déclarer une vente"
      description="Choisissez les appareils vendus et leur nombre : le prix vient du catalogue de Vente Facile."
      onFermer={onFermer}
      verrouillee={ecrire.isPending}
      pied={
        <>
          <Button variant="outline" onClick={onFermer} disabled={ecrire.isPending}>
            Annuler
          </Button>
          <Button onClick={declarer} disabled={ecrire.isPending}>
            {ecrire.isPending && <Spinner />}
            Déclarer la vente
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <AppareilsVendus<ArticleMateriel>
          id="dv-appareils"
          // Le catalogue de l'espace : ce que JE détiens, avec ses prix et mon nombre d'appareils.
          chemin="/partners/espace/materiel/catalogue/"
          versAppareil={versAppareil}
          description="Ce que vous détenez"
          aucunStock="Aucun appareil ne vous est confié. Vente Facile, ou votre partenaire, vous en remet avant que vous puissiez vendre."
          valeur={appareils}
          onChange={setAppareils}
          tente={tente}
        />

        <section className="space-y-3">
          <p className="text-sm font-medium">Acheteur *</p>
          <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(v) => v && setMode(v as "libre" | "boutique")} className="w-full">
            <ToggleGroupItem value="libre" className="flex-1">Un client</ToggleGroupItem>
            <ToggleGroupItem value="boutique" className="flex-1">
              Une de mes boutiques
            </ToggleGroupItem>
          </ToggleGroup>
          {mode === "boutique" ? (
            <ChampRecherche<EtablissementAmene>
              libelleAccessible="Boutique qui achète"
              chemin="/partners/espace/etablissements/"
              // ⚠ Les seules boutiques qu'on tient en ce moment : le serveur refuse les autres.
              params={{ ouvert: "true" }}
              valeur={boutique?.name ?? null}
              placeholder="Choisir la boutique"
              placeholderRecherche="Nom ou ville de la boutique"
              vide="Aucune de vos boutiques ne correspond."
              videSansRecherche="Vous n'avez aucune boutique en ce moment : choisissez « Un client »."
              invalide={tente && !boutique}
              cle={(b) => b.organization.id}
              estChoisi={(b) => b.organization.id === boutique?.id}
              onChoisir={(b) => setBoutique({ id: b.organization.id, name: b.organization.name })}
              rendu={(b) => (
                <>
                  <p className="truncate font-medium">{b.organization.name}</p>
                  {b.organization.city && <p className="truncate text-xs text-muted-foreground">{b.organization.city}</p>}
                </>
              )}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="dv-nom">Nom</Label>
                <Input id="dv-nom" value={nom} onChange={(e) => setNom(e.target.value)} aria-invalid={tente && !nom.trim()} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dv-tel">Téléphone</Label>
                <Input
                  id="dv-tel"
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
              {mode === "boutique" ? "Choisissez la boutique qui achète." : "Indiquez le nom et le téléphone de l'acheteur."}
            </p>
          )}
        </section>

        <section className="space-y-1.5">
          <Label htmlFor="dv-note">Note</Label>
          <Textarea id="dv-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. : livré au marché de Matete" />
        </section>
      </div>
    </BoiteAdaptative>
  );
}
