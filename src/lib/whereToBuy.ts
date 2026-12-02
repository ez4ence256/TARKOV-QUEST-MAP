import type { TraderOffersFile } from "./traderOffers";

export interface BuyInfo {
  cash: { trader: string; level: number; amount: number; currency: string; task: string | null; limit: number }[];
  /** Marchands qui l'échangent (détail dans l'onglet Barters). */
  barter: { trader: string; level: number; task: string | null }[];
}

/** Offres des marchands pour un objet : achats contre argent, puis barters, par niveau de loyauté. */
export function buyInfo(file: TraderOffersFile, itemId: string): BuyInfo {
  const byLevel = <T extends { level: number }>(a: T[]) => a.sort((x, y) => x.level - y.level);
  return {
    cash: byLevel(file.cash.filter((o) => o[1] === itemId).map(([trader, , level, amount, currency, task, limit]) => ({ trader, level, amount, currency, task, limit }))),
    barter: byLevel(file.barters.filter((o) => o[1] === itemId).map(([trader, , level, , , task]) => ({ trader, level, task }))),
  };
}
