"use server";

/**
 * Le relais du back-office vers `/api/v1/partners/…` : administration ET espace.
 *
 * ⚠ UN RELAIS BORNÉ. Le chemin doit commencer par `/partners/admin/` ou
 * `/partners/espace/` et ne porter que des segments sûrs : sans cette borne, la
 * server action serait un relais vers n'importe quelle route du serveur. Le
 * jeton est celui de l'appelant, et c'est le serveur qui décide de tout.
 *
 * ⚠ Le message d'un refus est celui du SERVEUR (`detail`), et son `code` voyage
 * avec lui : l'écran réagit au code (« versement_superieur_au_du »), jamais au
 * texte. Les erreurs de champ reviennent champ par champ.
 */
import axios, { type AxiosError } from "axios";

import { enTetesDeBordure } from "@/lib/api/bordure";
import { signalerSiSessionFermee } from "@/lib/auth/session-fermee";

const BASE = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8005/api/v1";

export type Methode = "GET" | "POST" | "PATCH";

export type Resultat<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; message: string; code?: string; champs?: Record<string, string>; statut?: number };

export interface Fichier {
  data: number[];
  contentType: string;
  filename: string;
}

const CHEMIN_SUR = /^\/partners\/(admin|espace)\/[a-zA-Z0-9\-/]*$/;

const client = axios.create();
client.interceptors.response.use(
  (r) => r,
  async (erreur: AxiosError) => {
    await signalerSiSessionFermee(erreur);
    return Promise.reject(erreur);
  },
);

async function enTetes(jeton: string, json = true): Promise<Record<string, string>> {
  return {
    Authorization: `Bearer ${jeton}`,
    ...(json ? { "Content-Type": "application/json" } : {}),
    ...(await enTetesDeBordure()),
  };
}

function premier(valeur: unknown): string {
  if (Array.isArray(valeur)) return premier(valeur[0]);
  if (valeur && typeof valeur === "object") return premier(Object.values(valeur)[0]);
  return valeur == null ? "" : String(valeur);
}

function refus(erreur: unknown, repli: string): Resultat<never> {
  const reponse = (erreur as AxiosError).response;
  let corps = reponse?.data as unknown;
  if (corps instanceof ArrayBuffer) {
    try {
      corps = JSON.parse(new TextDecoder().decode(corps));
    } catch {
      corps = undefined;
    }
  }
  if (!reponse) return { ok: false, message: "Le serveur est injoignable. Réessayez dans un instant." };
  if (corps && typeof corps === "object") {
    const objet = corps as Record<string, unknown>;
    const code = typeof objet.code === "string" ? objet.code : undefined;
    const champs: Record<string, string> = {};
    for (const [cle, valeur] of Object.entries(objet)) {
      if (["detail", "code", "fields", "reste"].includes(cle)) continue;
      champs[cle] = premier(valeur);
    }
    const message =
      (typeof objet.detail === "string" && objet.detail) || Object.values(champs)[0] || repli;
    return { ok: false, message, code, champs: Object.keys(champs).length ? champs : undefined, statut: reponse.status };
  }
  return { ok: false, message: repli, statut: reponse.status };
}

export async function appelParrainage<T = unknown>(
  jeton: string,
  methode: Methode,
  chemin: string,
  corps?: unknown,
  params?: Record<string, string | number | boolean | undefined | null>,
): Promise<Resultat<T>> {
  if (!CHEMIN_SUR.test(chemin)) return { ok: false, message: "Chemin refusé." };
  const requete = new URLSearchParams();
  Object.entries(params ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") requete.set(k, String(v));
  });
  const url = `${BASE}${chemin}${requete.toString() ? `?${requete}` : ""}`;
  try {
    const reponse = await client.request({ method: methode, url, data: corps, headers: await enTetes(jeton) });
    return { ok: true, data: reponse.data as T };
  } catch (erreur) {
    return refus(erreur, "L'opération n'a pas abouti.");
  }
}

/** Un fichier (export, pièce d'identité) : les octets et leur nom. */
export async function fichierParrainage(
  jeton: string,
  chemin: string,
  params?: Record<string, string | number | undefined | null>,
): Promise<Resultat<Fichier>> {
  if (!CHEMIN_SUR.test(chemin)) return { ok: false, message: "Chemin refusé." };
  const requete = new URLSearchParams();
  Object.entries(params ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") requete.set(k, String(v));
  });
  try {
    const reponse = await client.get(`${BASE}${chemin}${requete.toString() ? `?${requete}` : ""}`, {
      headers: await enTetes(jeton, false),
      responseType: "arraybuffer",
    });
    const disposition = String(reponse.headers["content-disposition"] || "");
    return {
      ok: true,
      data: {
        data: Array.from(new Uint8Array(reponse.data)),
        contentType: String(reponse.headers["content-type"] || "application/octet-stream"),
        filename: /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? "document",
      },
    };
  } catch (erreur) {
    return refus(erreur, "Le fichier n'a pas pu être préparé.");
  }
}

/** Le dépôt de la pièce d'identité d'un partenaire (PDF ou image, 5 Mo au plus). */
export async function deposerPiecePartenaire(jeton: string, partenaireId: string, formulaire: FormData): Promise<Resultat> {
  if (!/^[0-9a-f-]{36}$/i.test(partenaireId)) return { ok: false, message: "Partenaire inconnu." };
  try {
    const reponse = await client.post(`${BASE}/partners/admin/partenaires/${partenaireId}/deposer-piece/`, formulaire, {
      headers: await enTetes(jeton, false),
    });
    return { ok: true, data: reponse.data };
  } catch (erreur) {
    return refus(erreur, "La pièce n'a pas pu être déposée.");
  }
}
