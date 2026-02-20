/** A Dobble card is an array of symbol indices */
export type DobbleCard = number[];

/** A full Dobble deck */
export interface DobbleDeck {
  order: number; // n
  numCards: number; // n²+n+1
  symbolsPerCard: number; // n+1
  cards: DobbleCard[];
}

/** A symbol that can be placed on a card */
export interface Symbol {
  id: number;
  label: string; // display name
  imageUrl: string; // sprite URL
}

/** A resolved card with actual symbol data */
export interface ResolvedCard {
  index: number;
  symbols: Symbol[];
}
