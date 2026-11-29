"use client";

import { createContext, useContext } from "react";

import type { Moi } from "@/lib/parrainage/types";

export const ContexteMoi = createContext<Moi | null>(null);

/** Le compte du réseau connecté : son rôle, son code, l'état de son espace. */
export function useMoi(): Moi {
  const moi = useContext(ContexteMoi);
  if (!moi) throw new Error("useMoi hors de l'espace du réseau.");
  return moi;
}
