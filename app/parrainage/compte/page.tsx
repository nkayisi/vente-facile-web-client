"use client";

/**
 * Mon compte : qui je suis, mon contrat, mon code (le changer tant qu'il n'a
 * pas servi), mon affiche à imprimer, mon mot de passe, la déconnexion.
 *
 * Au gabarit des autres pages de l'espace : un en-tête, puis des cartes à
 * pastille d'icône, sur deux colonnes d'un écran large.
 *
 * ⚠ UN CODE QUI A SERVI EST FIGÉ : une boutique l'a déjà saisi, et le
 * changer ferait mentir le papier qu'on a laissé au vendeur.
 * ⚠ L'agent ne voit jamais un taux : sa réponse serveur n'en porte pas.
 */
import { useEffect, useState } from "react";
import { FileSignature, Hash, Lock, LogOut, Printer, QrCode as IconeQr, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { toast } from "sonner";

import { changePassword } from "@/actions/auth.actions";
import { ChampCode } from "@/components/parrainage/champ-code";
import { CodeParrainage } from "@/components/parrainage/code-parrainage";
import { EtatContrat } from "@/components/parrainage/commun/etat-contrat";
import { Personne } from "@/components/parrainage/commun/personne";
import { EnTeteSection } from "@/components/parrainage/espace/en-tete-section";
import { useMoi } from "@/components/parrainage/espace/moi";
import { QrCode } from "@/components/parrainage/qr";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { pourcentage } from "@/lib/admin/format";
import { affichage, TAILLE_MAX, TAILLE_MIN } from "@/lib/parrainage/code";
import { periodeDuContrat } from "@/lib/parrainage/dates";
import { lienInscription } from "@/lib/parrainage/lien";
import type { Moi } from "@/lib/parrainage/types";
import { messageDe, RefusParrainage, useEcriture, useJeton, useLecture } from "@/lib/parrainage/use-parrainage";

interface Disponibilite {
  disponible: boolean;
  code?: string;
  motif: string;
  message: string;
}

export default function Compte() {
  const moi = useMoi();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Mon compte</h1>
        <p className="text-sm text-muted-foreground">
          {moi.role === "partenaire"
            ? "Mon profil, mon contrat, mon code de parrainage et mon mot de passe."
            : "Mon profil, qui me paie, mon code de parrainage et mon mot de passe."}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MonProfil />
        <MonContrat />
        <MonCode />
        <MonAffiche />
        <MotDePasse />
        <Deconnexion />
      </div>
    </div>
  );
}

function Section({
  icone,
  titre,
  detail,
  action,
  children,
}: {
  icone: LucideIcon;
  titre: string;
  detail?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <EnTeteSection icone={icone} titre={titre} detail={detail} action={action} />
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

/** Une ligne « libellé : valeur » d'une fiche. */
function Ligne({ libelle, children }: { libelle: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b py-2 text-sm last:border-b-0">
      <dt className="shrink-0 text-muted-foreground">{libelle}</dt>
      <dd className="min-w-0 text-right font-medium">{children}</dd>
    </div>
  );
}

function MonProfil() {
  const moi = useMoi();
  return (
    <Section icone={UserRound} titre="Mon profil" detail="Ce que Vente Facile sait de moi.">
      <Personne nom={moi.name} taille="lg" detail={moi.role === "partenaire" ? "Partenaire Vente Facile" : "Agent Vente Facile"} />
      <dl>
        <Ligne libelle="E-mail">
          <span className="block truncate">{moi.email}</span>
        </Ligne>
        <Ligne libelle="Téléphone">{moi.phone || "Non renseigné"}</Ligne>
        {moi.zone && <Ligne libelle="Zone">{moi.zone}</Ligne>}
      </dl>
      <p className="text-xs text-muted-foreground">Pour changer ces informations, contactez Vente Facile.</p>
    </Section>
  );
}

function MonContrat() {
  const moi = useMoi();
  if (moi.role === "partenaire") {
    const c = moi.contract;
    return (
      <Section
        icone={FileSignature}
        titre="Mon contrat"
        detail="Ce que je gagne sur les boutiques que j'amène."
        action={c && <EtatContrat debut={c.start} fin={c.end} echu={moi.read_only} />}
      >
        {c ? (
          <dl>
            <Ligne libelle="Sur les abonnements">{c.rate ? `${pourcentage(c.rate)} de chaque abonnement payé` : "Rien"}</Ligne>
            <Ligne libelle="Sur le matériel">{c.equipment_rate ? `${pourcentage(c.equipment_rate)} de chaque vente` : "Rien"}</Ligne>
            <Ligne libelle="Période">{periodeDuContrat(c.start, c.end, { debutDePhrase: true })}</Ligne>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">Aucun contrat en cours : contactez Vente Facile.</p>
        )}
        <p className="text-xs text-muted-foreground">
          Une commission est due dès que le paiement de l&apos;abonnement d&apos;une boutique est confirmé par l&apos;opérateur.
        </p>
      </Section>
    );
  }
  return (
    <Section icone={FileSignature} titre="Qui me paie" detail="Celui qui me verse mes commissions.">
      <dl>
        <Ligne libelle="Agent de">{moi.partner ? moi.partner.name : "Vente Facile"}</Ligne>
      </dl>
      <p className="text-xs text-muted-foreground">
        {moi.partner
          ? `Vos commissions vous sont versées par ${moi.partner.name}. Demandez-lui un versement depuis Finance.`
          : "Vos commissions vous sont versées par Vente Facile. Demandez un versement depuis Finance."}
      </p>
    </Section>
  );
}

function MonCode() {
  const moi = useMoi();
  const ecrire = useEcriture<{ code: Moi["code"] }>();
  const [saisie, setSaisie] = useState("");
  const [differee, setDifferee] = useState("");
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    const minuteur = setTimeout(() => setDifferee(saisie.trim()), 450);
    return () => clearTimeout(minuteur);
  }, [saisie]);
  const dispo = useLecture<Disponibilite>(
    "/partners/espace/codes/disponibilite/",
    { code: differee },
    differee.length >= TAILLE_MIN,
  );
  const fige = Boolean(moi.code?.used);
  const peutChanger = !fige && !moi.read_only;

  return (
    <Section
      icone={Hash}
      titre="Mon code de parrainage"
      detail={
        fige
          ? "Une boutique l'a déjà employé : il ne peut plus changer."
          : `Vous pouvez le choisir tant qu'aucune boutique ne l'a employé : ${TAILLE_MIN} à ${TAILLE_MAX} lettres et chiffres.`
      }
    >
      <CodeParrainage code={moi.code?.code} taille="xl" copiable vide="Aucun code" />
      {peutChanger && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            setErreur("");
            ecrire.mutate(
              { methode: "POST", chemin: "/partners/espace/code/", corps: { code: saisie.trim() } },
              {
                onSuccess: () => {
                  toast.success("Code changé.");
                  setSaisie("");
                },
                onError: (err) => setErreur(err instanceof RefusParrainage && err.champs?.code ? err.champs.code : messageDe(err)),
              },
            );
          }}
        >
          <Label htmlFor="mc-code">Nouveau code</Label>
          <div className="flex gap-2">
            <ChampCode id="mc-code" value={saisie} placeholder="Vide : un code est tiré" onChange={setSaisie} />
            <Button type="submit" disabled={ecrire.isPending || (Boolean(saisie.trim()) && dispo.data?.disponible === false)}>
              {saisie.trim() ? "Prendre" : "Tirer"}
            </Button>
          </div>
          {saisie.trim().length >= TAILLE_MIN && differee === saisie.trim() && dispo.data && (
            <p className={`text-xs ${dispo.data.disponible ? "text-success" : "text-destructive"}`}>
              {dispo.data.disponible ? `${affichage(dispo.data.code ?? saisie)} est libre.` : dispo.data.message}
            </p>
          )}
          {erreur && <p className="text-xs text-destructive">{erreur}</p>}
        </form>
      )}
    </Section>
  );
}

function MonAffiche() {
  const moi = useMoi();
  const code = moi.code?.code;
  return (
    <Section icone={IconeQr} titre="Mon affiche" detail="Mon code en grand et son QR, sur une feuille A5 à poser sur un comptoir.">
      {code ? (
        <>
          <div className="flex items-center gap-4">
            <div className="shrink-0 rounded-lg border bg-white p-1.5 shadow-sm">
              <QrCode valeur={lienInscription(code)} libelle={`QR code du code ${code}`} className="h-20 w-20" />
            </div>
            <div className="min-w-0 space-y-2">
              <CodeParrainage code={code} taille="md" />
              <p className="text-xs text-muted-foreground">Le vendeur scanne le QR ou recopie le code en créant sa boutique.</p>
            </div>
          </div>
          <Button asChild variant="outline" className="w-full sm:w-auto">
            <Link href="/parrainage/compte/affiche">
              <Printer className="h-4 w-4" aria-hidden /> Voir et imprimer
            </Link>
          </Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Prenez d&apos;abord un code ci-dessus : l&apos;affiche le portera en grand.</p>
      )}
    </Section>
  );
}

function MotDePasse() {
  const jeton = useJeton();
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  return (
    <Section icone={Lock} titre="Mot de passe" detail="Un mot de passe que vous seul connaissez.">
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!jeton) return;
          setErreur("");
          if (nouveau !== confirmation) {
            setErreur("Les deux mots de passe ne sont pas identiques.");
            return;
          }
          setEnCours(true);
          const r = await changePassword(jeton, {
            current_password: actuel,
            new_password: nouveau,
            new_password_confirm: confirmation,
          });
          setEnCours(false);
          if (r.success) {
            toast.success("Mot de passe changé.");
            setActuel("");
            setNouveau("");
            setConfirmation("");
          } else {
            setErreur(r.message);
          }
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="mp-actuel">Mot de passe actuel</Label>
          <Input id="mp-actuel" type="password" autoComplete="current-password" required value={actuel} onChange={(e) => setActuel(e.target.value)} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="mp-nouveau">Nouveau mot de passe</Label>
            <Input id="mp-nouveau" type="password" autoComplete="new-password" required value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mp-confirmation">Confirmer</Label>
            <Input
              id="mp-confirmation"
              type="password"
              autoComplete="new-password"
              required
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </div>
        </div>
        {erreur && <p className="text-xs text-destructive">{erreur}</p>}
        <Button type="submit" disabled={enCours}>
          {enCours && <Spinner />}
          Changer le mot de passe
        </Button>
      </form>
    </Section>
  );
}

function Deconnexion() {
  return (
    <Section icone={LogOut} titre="Se déconnecter" detail="Fermer ma session sur cet appareil.">
      <p className="text-sm text-muted-foreground">
        Sur un téléphone partagé, déconnectez-vous en partant : votre code et vos commissions restent à vous.
      </p>
      <Button
        variant="outline"
        className="w-full text-destructive hover:text-destructive sm:w-auto"
        onClick={() => signOut({ callbackUrl: "/auth/login" })}
      >
        <LogOut className="h-4 w-4" aria-hidden /> Se déconnecter
      </Button>
    </Section>
  );
}
