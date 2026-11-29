"use client";

/**
 * Inscrire un vendeur et sa boutique, dans une MODALE : boîte centrée sur un
 * grand écran, feuille du bas sur un téléphone. La boutique est rattachée à MON
 * code.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ ⚠ LE MOT DE PASSE PROVISOIRE NE S'AFFICHE QU'UNE FOIS, ET DANS LA MÊME   │
 * │ MODALE.                                                                  │
 * │                                                                          │
 * │ On le dicte au vendeur sur place ; il le change à sa première connexion. │
 * │ Tant qu'il n'est pas acquitté (« C'est noté »), ni un clic dehors, ni    │
 * │ Échap, ni la croix ne ferment : la boîte ferait perdre un mot de passe   │
 * │ pas encore dicté. Jamais une seconde boîte par-dessus la première.       │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ Montée à l'ouverture (la coquille la rend sous condition) : chaque
 * ouverture repart d'un formulaire vierge, ou de la fiche du prospect.
 * L'agent ne garde aucun accès à la boutique.
 */
import { CircleCheck, ClipboardList, Lock, Store, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DEFAULT_COUNTRY, SUPPORTED_COUNTRIES } from "@vente-facile/core";

import { ContenuAdaptatif, CorpsAdaptatif, PiedAdaptatif } from "@/components/parrainage/commun/boite-adaptative";
import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { EnTeteSection } from "@/components/parrainage/espace/en-tete-section";
import { useMoi } from "@/components/parrainage/espace/moi";
import { BlocMotDePasse } from "@/components/parrainage/mot-de-passe-provisoire";
import { EtatVide } from "@/components/parrainage/tableau/etat-vide";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  AUCUNE_DEVISE,
  DEVISE_A_CHOISIR,
  deviseApresChangementDePays,
  devisesDuPays,
} from "@/lib/inscription/pays-et-devises";
import { prefill } from "@/lib/parrainage/prospects";
import type { Prospect } from "@/lib/parrainage/types";
import { RefusParrainage, messageDe, useEcriture, useLecture } from "@/lib/parrainage/use-parrainage";

const TYPES = [
  ["boutique", "Boutique"],
  ["supermarket", "Supermarché"],
  ["pharmacy", "Pharmacie"],
  ["depot", "Dépôt"],
  ["restaurant", "Restaurant"],
  ["other", "Autre"],
] as const;

/**
 * Les champs de la page publique d'inscription : un seul téléphone, celui du
 * VENDEUR (obligatoire, il sert aussi de téléphone de départ à la boutique), pas
 * de ville (elle se règle dans les paramètres), et le pays AVANT la devise, qui
 * se choisit parmi celles du pays.
 */
interface Saisie {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  organization_name: string;
  business_type: string;
  country: string;
  currency: string;
}

const VIDE: Saisie = {
  first_name: "", last_name: "", email: "", phone: "", organization_name: "",
  // ⚠ Aucune devise présélectionnée : elle ne se change plus après la création.
  business_type: "boutique", country: DEFAULT_COUNTRY, currency: AUCUNE_DEVISE,
};

interface Inscription {
  organization: { id: string; name: string };
  vendor: { email: string; name: string };
  temporary_password: string;
  attached: boolean;
}

const ID_FORMULAIRE = "formulaire-inscription";

/** Un champ vide de la fiche ne doit pas effacer la valeur par défaut du formulaire. */
function retirerVides<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "")) as Partial<T>;
}

export function ModaleInscription({ prospect: idProspect, onFermer }: { prospect: string | null; onFermer: () => void }) {
  const moi = useMoi();
  const lecture = useLecture<Prospect>(`/partners/espace/prospects/${idProspect}/`, {}, Boolean(idProspect));
  const [verrouillee, setVerrouillee] = useState(false);
  const fermee = moi.read_only || !moi.referrals_open || !moi.code;

  return (
    <Dialog open onOpenChange={(o) => !o && !verrouillee && onFermer()}>
      <ContenuAdaptatif
        showCloseButton={!verrouillee}
        onInteractOutside={(e) => verrouillee && e.preventDefault()}
        onEscapeKeyDown={(e) => verrouillee && e.preventDefault()}
        className={fermee ? "sm:max-w-md" : undefined}
      >
        {fermee ? (
          <Fermee onFermer={onFermer} />
        ) : idProspect && lecture.isLoading ? (
          <>
            <DialogHeader className="px-5 pt-5 text-left sm:px-6 sm:pt-6">
              <DialogTitle>Inscrire une boutique</DialogTitle>
              <DialogDescription>Lecture de la fiche du prospect…</DialogDescription>
            </DialogHeader>
            <CorpsAdaptatif className="pt-4">
              <Skeleton className="h-72 w-full rounded-xl" />
            </CorpsAdaptatif>
          </>
        ) : idProspect && (lecture.isError || !lecture.data) ? (
          <>
            <DialogHeader className="sr-only">
              <DialogTitle>Inscrire une boutique</DialogTitle>
            </DialogHeader>
            <EtatVide titre="Ce prospect n'a pas pu être lu" description={messageDe(lecture.error)} />
            <PiedAdaptatif>
              <Button variant="outline" onClick={onFermer}>Fermer</Button>
            </PiedAdaptatif>
          </>
        ) : (
          <Formulaire prospect={lecture.data ?? undefined} onVerrou={setVerrouillee} onFermer={onFermer} />
        )}
      </ContenuAdaptatif>
    </Dialog>
  );
}

/** Lecture seule, parrainages fermés, ou pas encore de code : la modale le dit. */
function Fermee({ onFermer }: { onFermer: () => void }) {
  const moi = useMoi();
  const [titre, description] = moi.read_only
    ? ["Votre espace est en lecture seule", "Votre contrat est arrivé à son terme : vous ne pouvez plus inscrire de boutique."]
    : !moi.referrals_open
      ? ["Les inscriptions sont fermées", "Vente Facile a fermé les nouveaux parrainages pour le moment. Ce que vous avez gagné reste dû."]
      : ["Vous n'avez pas encore de code", "Prenez-en un dans « Mon compte » : c'est lui qui fait compter une boutique parmi les vôtres."];
  const sansCode = !moi.code && !moi.read_only && moi.referrals_open;
  return (
    <>
      <DialogHeader className="sr-only">
        <DialogTitle>{titre}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <EtatVide icone={Lock} titre={titre} description={description} />
      <PiedAdaptatif>
        <Button variant="outline" onClick={onFermer}>Fermer</Button>
        {sansCode && (
          <Button asChild onClick={onFermer}>
            <Link href="/parrainage/compte">Prendre un code</Link>
          </Button>
        )}
      </PiedAdaptatif>
    </>
  );
}

function Formulaire({
  prospect,
  onVerrou,
  onFermer,
}: {
  prospect?: Prospect;
  onVerrou: (v: boolean) => void;
  onFermer: () => void;
}) {
  const moi = useMoi();
  const ecrire = useEcriture<Inscription>();
  const [d, setD] = useState<Saisie>(() => (prospect ? { ...VIDE, ...retirerVides(prefill(prospect)) } : VIDE));
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [fait, setFait] = useState<Inscription | null>(null);
  const [note, setNote] = useState(false);
  const [avecProspect, setAvecProspect] = useState(Boolean(prospect));
  const poser = (champ: keyof Saisie, v: string) => setD((p) => ({ ...p, [champ]: v }));
  /** Retire le refus de ces champs : on vient de les corriger. */
  const effacer = (...champs: string[]) =>
    setErreurs((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !champs.includes(k))));
  const erreur = (champ: string) => (erreurs[champ] ? <p className="text-xs text-destructive">{erreurs[champ]}</p> : null);

  const envoyer = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    // La devise est un sélecteur, que `required` ne garde pas : on le dit ici
    // plutôt que de laisser le serveur le refuser après le voyage.
    if (!d.currency) {
      setErreurs({ currency: DEVISE_A_CHOISIR });
      return;
    }
    setErreurs({});
    const corps: Record<string, string> = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim()]));
    if (prospect && avecProspect) corps.prospect = prospect.id;
    onVerrou(true);
    ecrire.mutate(
      { methode: "POST", chemin: "/partners/espace/inscriptions/", corps },
      {
        onSuccess: (r) => {
          setFait(r);
          setNote(false);
          setD(VIDE);
          // Le prospect est devenu « Inscrit » : une seconde inscription ne le vise plus.
          setAvecProspect(false);
        },
        onError: (err) => {
          onVerrou(false);
          if (err instanceof RefusParrainage && err.champs) setErreurs(err.champs);
          setMessage(err.message);
        },
      },
    );
  };

  if (fait) {
    return (
      <>
        <DialogHeader className="px-5 pt-5 text-left sm:px-6 sm:pt-6">
          <DialogTitle className="flex items-center gap-2">
            <CircleCheck className="h-5 w-5 text-success" aria-hidden /> {fait.organization.name} est inscrite
          </DialogTitle>
          <DialogDescription>
            Le vendeur se connecte avec <span className="font-medium text-foreground">{fait.vendor.email}</span> et ce mot de
            passe provisoire.
          </DialogDescription>
        </DialogHeader>
        <CorpsAdaptatif className="space-y-3 pt-4">
          {!note ? (
            <>
              <p className="text-sm">
                Donnez-le à {fait.vendor.name}. <span className="font-medium">Il ne s&apos;affichera plus</span> : notez-le ou
                dictez-le maintenant. Il devra être changé à la première connexion.
              </p>
              <BlocMotDePasse motDePasse={fait.temporary_password} />
            </>
          ) : (
            <p className="rounded-md bg-success/10 px-3 py-2 text-sm">Le mot de passe a été remis. La boutique apparaît dans vos boutiques.</p>
          )}
          {!fait.attached && (
            <p className="rounded-md bg-warning/15 px-3 py-2 text-sm text-foreground">
              La boutique n&apos;a pas encore été ajoutée à vos boutiques : l&apos;administration en est prévenue et s&apos;en occupe.
            </p>
          )}
        </CorpsAdaptatif>
        <PiedAdaptatif>
          {!note ? (
            <Button
              onClick={() => {
                setNote(true);
                onVerrou(false);
              }}
            >
              C&apos;est noté
            </Button>
          ) : (
            <>
              <Button variant="outline" asChild onClick={onFermer}>
                <Link href="/parrainage/boutiques">Voir mes boutiques</Link>
              </Button>
              <Button
                onClick={() => {
                  setFait(null);
                  setNote(false);
                  setErreurs({});
                  setMessage("");
                }}
              >
                Inscrire une autre boutique
              </Button>
            </>
          )}
        </PiedAdaptatif>
      </>
    );
  }

  return (
    <>
      <DialogHeader className="px-5 pt-5 text-left sm:px-6 sm:pt-6">
        <DialogTitle className="text-xl tracking-tight">Inscrire une boutique</DialogTitle>
        <DialogDescription>
          Elle comptera parmi vos boutiques, sous votre code <CodeParrainage code={moi.code?.code} />. Le vendeur reçoit un mot de passe
          provisoire, qu&apos;il change à sa première connexion.
        </DialogDescription>
      </DialogHeader>
      <CorpsAdaptatif className="pt-4">
        {prospect && avecProspect && (
          <p className="mb-4 flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
            <ClipboardList className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            <span>
              Inscription de <span className="font-medium">{prospect.shop_name}</span>, notée dans votre carnet : elle y passera
              «&nbsp;Inscrite&nbsp;».
            </span>
          </p>
        )}
        <form id={ID_FORMULAIRE} className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={envoyer}>
          <EnTeteSection
            icone={UserRound}
            titre="Le vendeur"
            detail="C'est lui qui se connectera à sa caisse. Son téléphone sert aussi à la boutique."
            className="border-b pb-2 sm:col-span-2"
          />
          <div className="space-y-1.5">
            <Label htmlFor="iv-prenom">Prénom *</Label>
            <Input id="iv-prenom" required autoComplete="off" value={d.first_name} onChange={(e) => poser("first_name", e.target.value)} />
            {erreur("first_name")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="iv-nom">Nom *</Label>
            <Input id="iv-nom" required autoComplete="off" value={d.last_name} onChange={(e) => poser("last_name", e.target.value)} />
            {erreur("last_name")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="iv-email">E-mail *</Label>
            <Input id="iv-email" type="email" required autoComplete="off" value={d.email} onChange={(e) => poser("email", e.target.value)} />
            {erreur("email")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="iv-tel">Téléphone *</Label>
            <Input
              id="iv-tel"
              type="tel"
              inputMode="tel"
              required
              autoComplete="off"
              value={d.phone}
              onChange={(e) => poser("phone", e.target.value)}
            />
            {erreur("phone")}
          </div>

          <EnTeteSection
            icone={Store}
            titre="La boutique"
            detail="Son nom apparaît sur ses tickets."
            className="border-b pb-2 pt-2 sm:col-span-2"
          />
          <div className="space-y-1.5">
            <Label htmlFor="iv-boutique">Nom de la boutique *</Label>
            <Input id="iv-boutique" required value={d.organization_name} onChange={(e) => poser("organization_name", e.target.value)} />
            {erreur("organization_name")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="iv-type">Type *</Label>
            <Select value={d.business_type} onValueChange={(v) => poser("business_type", v)}>
              <SelectTrigger id="iv-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPES.map(([valeur, libelle]) => (
                  <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="iv-pays">Pays *</Label>
            <Select
              value={d.country}
              onValueChange={(pays) => {
                setD((p) => ({ ...p, country: pays, currency: deviseApresChangementDePays(p.currency, pays) }));
                effacer("country", "currency");
              }}
            >
              <SelectTrigger id="iv-pays" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_COUNTRIES.map((p) => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {erreur("country")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="iv-devise">Devise *</Label>
            <Select
              value={d.currency}
              onValueChange={(code) => {
                poser("currency", code);
                effacer("currency");
              }}
            >
              <SelectTrigger id="iv-devise" className="w-full" aria-invalid={Boolean(erreurs.currency)}>
                <SelectValue placeholder="Choisissez la devise" />
              </SelectTrigger>
              <SelectContent>
                {devisesDuPays(d.country).map((c) => (
                  <SelectItem key={c.code} value={c.code}>{c.code} - {c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {erreur("currency")}
          </div>
          <p className="-mt-2 text-xs text-muted-foreground sm:col-span-2">
            Le pays décide des devises proposées. La devise ne pourra plus être changée après la création ; la ville et
            le téléphone de la boutique se règlent ensuite dans les paramètres.
          </p>
        </form>
        {message && (
          <p role="alert" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {message}
          </p>
        )}
      </CorpsAdaptatif>
      <PiedAdaptatif>
        <Button type="button" variant="outline" onClick={onFermer} disabled={ecrire.isPending}>
          Annuler
        </Button>
        <Button type="submit" form={ID_FORMULAIRE} size="lg" disabled={ecrire.isPending}>
          {ecrire.isPending && <Spinner />}
          Inscrire la boutique
        </Button>
      </PiedAdaptatif>
    </>
  );
}
