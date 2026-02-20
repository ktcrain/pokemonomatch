/**
 * Dobble deck helpers wrapping the existing DobbleDeckGenerator.
 *
 * The DobbleDeckGenerator uses `symbolsPerCard` (= order + 1).
 * We expose a `generateDeck(order)` API that returns a DobbleDeck.
 */

import { DobbleDeckGenerator } from "../lib/DobbleDeckGenerator";
import type { DobbleDeck } from "./types";
export type { DobbleOrder } from "./field";
export { SUPPORTED_ORDERS } from "./field";

/**
 * Generate a complete Dobble deck for field order `order`.
 *   - symbolsPerCard = order + 1
 *   - numCards       = order² + order + 1
 *   - numSymbols     = order² + order + 1
 */
export function generateDeck(order: number): DobbleDeck {
  const symbolsPerCard = order + 1;
  if (!DobbleDeckGenerator.supports(symbolsPerCard)) {
    throw new Error(
      `Order ${order} is not supported. 'order' must be a prime power (2, 3, 4, 5, 7, 8, 9, …).`,
    );
  }
  const gen = new DobbleDeckGenerator(symbolsPerCard);
  const cards = gen.generate({ shuffleCards: true, shuffleSymbols: true });
  return {
    order,
    numCards: gen.totalCards,
    symbolsPerCard: gen.symbolsPerCard,
    cards,
  };
}

/** Fisher-Yates shuffle (returns a new array). */
export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
