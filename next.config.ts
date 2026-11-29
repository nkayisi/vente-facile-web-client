import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

import { HOTE_WWW, URL_SITE } from "./lib/seo/site";
import { LIMITE_CORPS_ACTION } from "./lib/uploads";

const nextConfig: NextConfig = {
  /**
   * La borne du corps d'une server action.
   *
   * ┌──────────────────────────────────────────────────────────────────────────┐
   * │ SANS ELLE, NEXT BORNE À 1 Mo ET LA PHOTO D'UN PRODUIT NE PASSAIT PAS.    │
   * │                                                                          │
   * │ La photo passe par `uploadProductImage`, une server action : le fichier  │
   * │ voyage donc dans le corps de la requête vers le serveur Next, que le     │
   * │ défaut de 1 Mo refusait. Le produit était créé (son payload est du JSON  │
   * │ de quelques centaines d'octets), puis l'envoi de la photo levait, et le  │
   * │ marchand lisait « Body exceeded 1 MB limit » sur un écran de crash.      │
   * └──────────────────────────────────────────────────────────────────────────┘
   *
   * ⚠ LA VALEUR EST DÉRIVÉE DE CE QUE LE CHAMP PHOTO ACCEPTE, elle n'est pas
   * choisie ici : voir [lib/uploads.ts](lib/uploads.ts). La recopier rouvrirait
   * la contradiction que ce correctif ferme.
   *
   * ⚠ `serverActions` est encore sous `experimental` en Next 16.1 - vérifié
   * dans `next/dist/server/config-shared.d.ts` de la version installée, et non
   * de mémoire.
   */
  experimental: {
    serverActions: {
      bodySizeLimit: LIMITE_CORPS_ACTION,
    },
  },

  /**
   * `www` vers l'apex, en 308 permanent.
   *
   * ┌──────────────────────────────────────────────────────────────────────────┐
   * │ MESURÉ : `vente-facile.net` ET `www.vente-facile.net` rendaient tous     │
   * │ deux un 200, sans redirection. La même page à deux adresses divise les   │
   * │ signaux de classement entre elles, et Google doit deviner laquelle       │
   * │ compte.                                                                  │
   * └──────────────────────────────────────────────────────────────────────────┘
   *
   * ⚠ Une redirection posée au niveau de l'HÉBERGEUR serait préférable, elle
   * économiserait un passage par Next. Celle-ci fonctionne quel que soit
   * l'hébergeur, et elle est vérifiable depuis le dépôt.
   *
   * ⚠ Pas de condition sur `NODE_ENV` : elle doit être active en production, et
   * elle est de toute façon inerte en développement, l'hôte ne correspondant
   * jamais.
   */
  async redirects() {
    return [
      {
        source: "/:chemin*",
        has: [{ type: "host", value: HOTE_WWW }],
        destination: `${URL_SITE}/:chemin*`,
        permanent: true,
      },
      /**
       * Les anciennes adresses du parrainage, renommées le 2026-11-29 : un lien
       * gardé en favori ou partagé par un agent doit encore mener quelque part.
       * La requête suit (`?onglet=`, `?prospect=`). Temporaires (307) : rien
       * n'est indexé ici, et une 308 se garde des mois dans un navigateur.
       *
       * ⚠ `/parrainage/inscrire` n'est plus une page : c'est une modale, qu'un
       * `?inscrire=1` ouvre sur la page Boutiques.
       */
      { source: "/parrainage/argent", destination: "/parrainage/finance", permanent: false },
      { source: "/parrainage/nouvelles", destination: "/parrainage/notifications", permanent: false },
      { source: "/parrainage/affiche", destination: "/parrainage/compte/affiche", permanent: false },
      { source: "/parrainage/inscrire", destination: "/parrainage/boutiques?inscrire=1", permanent: false },
      { source: "/admin/parrainage/argent", destination: "/admin/parrainage/finance", permanent: false },
    ];
  },

  async headers() {
    const entetes = [
      // Empêche un navigateur de deviner un type de contenu autre que celui
      // qu'on déclare. Sans lui, un fichier servi en texte peut être exécuté.
      { key: "X-Content-Type-Options", value: "nosniff" },
    ];

    /**
     * ⚠ SANS `includeSubDomains`, ET C'EST DÉLIBÉRÉ. L'inclure engagerait
     * `backend.vente-facile.net` et tout sous-domaine à naître : un seul servi
     * en clair deviendrait injoignable, sans recours pendant un an, et le
     * navigateur ne dirait pas pourquoi.
     */
    if (process.env.NODE_ENV === "production") {
      entetes.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000",
      });
    }

    return [{ source: "/(.*)", headers: entetes }];
  },
};

export default withSentryConfig(nextConfig, {
  // Slugs org/projet Sentry, requis uniquement pour l'upload des source maps
  // en CI (avec SENTRY_AUTH_TOKEN). Pilotés par env pour ne rien coder en dur.
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,

  // N'affiche les logs d'upload de source maps qu'en CI.
  silent: !process.env.CI,

  // Masque les requêtes Sentry derrière une route de l'app pour contourner
  // les bloqueurs de pub (améliore le taux de capture côté navigateur).
  //
  // Uniquement en production : le tunnel fait relayer les envelopes par le
  // serveur Next, donc en dev c'est le conteneur Docker qui doit joindre
  // ingest.sentry.io. Sa résolution DNS échoue par intermittence (EAI_AGAIN)
  // et pollue les logs. Sans tunnel, c'est le navigateur qui parle à Sentry
  // directement : le conteneur sort du chemin.
  tunnelRoute: process.env.NODE_ENV === "production" ? "/monitoring" : undefined,
});
