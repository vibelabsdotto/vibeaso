import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...values: ClassValue[]) {
  return twMerge(clsx(values));
}
export type Store = "apple" | "google";
export const storeNames: Record<Store, string> = {
  apple: "App Store",
  google: "Google Play",
};
/** App-Store-IDs sind Zahlen, Play-Paketnamen enthalten immer einen Punkt. */
export const storeOf = (appId: string): Store =>
  appId.includes(".") ? "google" : "apple";
