/**
 * Un QR code, fond blanc FORCÉ : un QR noir sur le fond sombre d'un thème
 * sombre ne se lit pas, et le lecteur d'un téléphone ne pardonne rien.
 */
import { cheminQr, type NiveauCorrection } from "@/lib/parrainage/qr";
import { cn } from "@/lib/utils";

export function QrCode({
  valeur,
  ecc = "M",
  marge = 2,
  libelle,
  className,
}: {
  valeur: string;
  ecc?: NiveauCorrection;
  marge?: number;
  /** Ce que le lecteur d'écran annonce. */
  libelle: string;
  className?: string;
}) {
  const { taille, d } = cheminQr(valeur, { ecc, marge });
  return (
    <svg
      viewBox={`0 0 ${taille} ${taille}`}
      role="img"
      aria-label={libelle}
      shapeRendering="crispEdges"
      className={cn("block bg-white", className)}
    >
      <rect width={taille} height={taille} fill="#ffffff" />
      <path d={d} fill="#000000" />
    </svg>
  );
}
