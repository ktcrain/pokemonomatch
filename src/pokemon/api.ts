/**
 * PokéAPI client with in-memory caching.
 * Prefers local pokemon-db.json for speed; falls back to live PokéAPI.
 */

import type { PokemonSummary, PokemonTypeName, PokemonListItem } from "./types";

const BASE = "https://pokeapi.co/api/v2";

// ── Local DB ─────────────────────────────────────────────────────────────────
// Loaded once on first use from public/data/pokemon-db.json.
// Maps id → PokemonSummary-compatible shape with local image paths.
interface LocalEntry {
  id: number;
  name: string;
  label: string;
  types: string[];
  height: number;
  weight: number;
  img: string;
  cry: string | null;
}

let localDb: Record<string, LocalEntry> | null = null;
let localDbPromise: Promise<Record<string, LocalEntry>> | null = null;

function getLocalDb(): Promise<Record<string, LocalEntry>> {
  if (localDb) return Promise.resolve(localDb);
  if (localDbPromise) return localDbPromise;
  localDbPromise = fetch("/data/pokemon-db.json")
    .then((r) => r.json())
    .then((data) => {
      localDb = data as Record<string, LocalEntry>;
      return localDb;
    })
    .catch(() => {
      localDb = {};
      return localDb;
    });
  return localDbPromise;
}

function localToSummary(entry: LocalEntry): PokemonSummary {
  return {
    id: entry.id,
    name: entry.name,
    sprites: {
      front_default: entry.img,
      other: {
        "official-artwork": { front_default: entry.img },
      },
    },
    types: entry.types.map((name, slot) => ({
      slot,
      type: { name, url: "" },
    })),
  };
}

// ── Cache ────────────────────────────────────────────────────────────────────
const pokemonCache = new Map<number, PokemonSummary>();
const typeCache = new Map<string, PokemonListItem[]>();

// ── Helpers ──────────────────────────────────────────────────────────────────

function idFromUrl(url: string): number {
  return parseInt(url.replace(/\/$/, "").split("/").pop()!, 10);
}

function spriteUrl(p: PokemonSummary): string {
  return (
    p.sprites?.other?.["official-artwork"]?.front_default ||
    p.sprites?.other?.home?.front_default ||
    p.sprites?.front_default ||
    `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${p.id}.png`
  );
}

// ── Public API ───────────────────────────────────────────────────────────────

/** Fetch a single Pokémon by id (1-based). Uses local DB when available. */
export async function fetchPokemon(id: number): Promise<PokemonSummary> {
  if (pokemonCache.has(id)) return pokemonCache.get(id)!;
  const db = await getLocalDb();
  if (db[id]) {
    const summary = localToSummary(db[id]);
    pokemonCache.set(id, summary);
    return summary;
  }
  const res = await fetch(`${BASE}/pokemon/${id}`);
  if (!res.ok) throw new Error(`PokéAPI ${res.status}: pokemon/${id}`);
  const data: PokemonSummary = await res.json();
  pokemonCache.set(id, data);
  return data;
}

/** Fetch all Pokémon ids that belong to a given type. */
export async function fetchPokemonByType(
  type: PokemonTypeName,
): Promise<PokemonListItem[]> {
  if (typeCache.has(type)) return typeCache.get(type)!;
  const res = await fetch(`${BASE}/type/${type}`);
  if (!res.ok) throw new Error(`PokéAPI ${res.status}: type/${type}`);
  const data = await res.json();
  const list: PokemonListItem[] = (
    data.pokemon as { pokemon: PokemonListItem }[]
  )
    .map((p) => p.pokemon)
    .filter((p) => idFromUrl(p.url) <= 1025); // exclude special forms beyond main dex
  typeCache.set(type, list);
  return list;
}

/** Fetch all Pokémon in a generation (1-9). */
export async function fetchPokemonByGeneration(gen: number): Promise<number[]> {
  const res = await fetch(`${BASE}/generation/${gen}`);
  if (!res.ok) throw new Error(`PokéAPI ${res.status}: generation/${gen}`);
  const data = await res.json();
  return (data.pokemon_species as { name: string; url: string }[])
    .map((s) => idFromUrl(s.url))
    .filter((id) => id > 0 && id <= 1025)
    .sort((a, b) => a - b);
}

export interface PoolOptions {
  /** Pokémon types to include (empty = all) */
  includeTypes?: PokemonTypeName[];
  /** Pokémon types to exclude */
  excludeTypes?: PokemonTypeName[];
  /** Generations to include (empty = all 1-9) */
  generations?: number[];
  /** Specific Pokémon IDs to exclude */
  excludeIds?: number[];
  /** Required pool size (n²+n+1) */
  required: number;
}

/**
 * Build a pool of `required` distinct Pokémon matching the given criteria.
 * Returns fully resolved PokemonSummary objects.
 */
export async function buildPool(
  opts: PoolOptions,
  onProgress?: (loaded: number, total: number) => void,
): Promise<PokemonSummary[]> {
  let candidateIds: Set<number>;

  if (opts.includeTypes && opts.includeTypes.length > 0) {
    // Union of all matching-type Pokémon
    const lists = await Promise.all(opts.includeTypes.map(fetchPokemonByType));
    const ids = new Set<number>();
    for (const list of lists) {
      for (const p of list) {
        ids.add(idFromUrl(p.url));
      }
    }
    candidateIds = ids;
  } else if (opts.generations && opts.generations.length > 0) {
    const lists = await Promise.all(
      opts.generations.map(fetchPokemonByGeneration),
    );
    candidateIds = new Set(lists.flat());
  } else {
    // All Pokémon (IDs 1-1025)
    candidateIds = new Set(Array.from({ length: 1025 }, (_, i) => i + 1));
  }

  // Apply generation filter if types were selected
  if (
    opts.includeTypes &&
    opts.includeTypes.length > 0 &&
    opts.generations &&
    opts.generations.length > 0
  ) {
    const genLists = await Promise.all(
      opts.generations.map(fetchPokemonByGeneration),
    );
    const genIds = new Set(genLists.flat());
    for (const id of [...candidateIds]) {
      if (!genIds.has(id)) candidateIds.delete(id);
    }
  }

  // Exclude types
  if (opts.excludeTypes && opts.excludeTypes.length > 0) {
    const excludeLists = await Promise.all(
      opts.excludeTypes.map(fetchPokemonByType),
    );
    const excludeIds = new Set(
      excludeLists.flat().map((p) => idFromUrl(p.url)),
    );
    for (const id of excludeIds) candidateIds.delete(id);
  }

  // Exclude specific IDs
  for (const id of opts.excludeIds ?? []) candidateIds.delete(id);

  const available = [...candidateIds];
  if (available.length < opts.required) {
    throw new Error(
      `Not enough Pokémon match the criteria. Need ${opts.required}, found ${available.length}.`,
    );
  }

  // Shuffle and take required count
  const shuffled = available
    .sort(() => Math.random() - 0.5)
    .slice(0, opts.required);

  // Fetch details in parallel batches of 20
  const results: PokemonSummary[] = [];
  const batchSize = 20;
  for (let i = 0; i < shuffled.length; i += batchSize) {
    const batch = shuffled.slice(i, i + batchSize);
    const fetched = await Promise.all(batch.map(fetchPokemon));
    results.push(...fetched);
    onProgress?.(results.length, opts.required);
  }

  return results;
}

/** Return the best available sprite URL for a Pokémon. */
export { spriteUrl };
