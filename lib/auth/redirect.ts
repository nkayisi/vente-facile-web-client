/**
 * La page d'arrivée d'un compte, selon ce qu'il est.
 *
 * - un administrateur de la plateforme : `/admin` ;
 * - un partenaire ou un agent du parrainage : `/parrainage` (son espace) ;
 * - un marchand : `/dashboard`.
 *
 * ⚠ `espace` vient du SERVEUR, à la connexion (`user.espace`) : le client ne le
 * devine jamais. Absent (module éteint, ancien jeton), on retombe sur le marchand.
 */
export function getDefaultRedirectPath(isStaff?: boolean, espace?: string | null): string {
  if (isStaff) return "/admin";
  if (espace === "parrainage") return "/parrainage";
  return "/dashboard";
}
