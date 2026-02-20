/* Dobble / Spot It deck generator (projective plane construction)

Key facts:
- If s = symbolsPerCard, q = s - 1 (order)
- Full deck size = q^2 + q + 1 = s^2 - s + 1
- Works for q being a prime power (q = p^m), using arithmetic in GF(q)

Construction used matches the well-known loop recipe:
  q^2 cards, then q cards, then 1 last card
See: https://math.stackexchange.com/a/1316968 (Karinka) for the core loops.
*/

export type RandomSource = () => number;

export interface DobbleGenerateOptions {
  /** Add 1 if you prefer symbols to be 1..N instead of 0..N-1 */
  symbolOffset?: 0 | 1;
  /** Return only the first K cards (useful for "exceptions"/subset decks) */
  limitCards?: number;
  /** Shuffle order of cards */
  shuffleCards?: boolean;
  /** Shuffle symbols within each card */
  shuffleSymbols?: boolean;
  /** RNG used for shuffling (defaults to Math.random) */
  rng?: RandomSource;
}

interface FieldOps {
  readonly order: number;
  add(a: number, b: number): number;
  mul(a: number, b: number): number;
}

function modP(x: number, p: number): number {
  const r = x % p;
  return r < 0 ? r + p : r;
}

function powInt(base: number, exp: number): number {
  let out = 1;
  for (let i = 0; i < exp; i++) out *= base;
  return out;
}

function isPrime(n: number): boolean {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n % 2 === 0) return n === 2;
  for (let d = 3; d * d <= n; d += 2) {
    if (n % d === 0) return false;
  }
  return true;
}

/** Returns {p, exp} if n = p^exp for prime p; otherwise null. */
function primePowerDecomposition(n: number): { p: number; exp: number } | null {
  if (!Number.isInteger(n) || n < 2) return null;

  // If prime -> n = n^1
  if (isPrime(n)) return { p: n, exp: 1 };

  // Find smallest prime factor p
  let p = 2;
  while (p * p <= n && n % p !== 0) p++;
  if (p * p > n) {
    // n is prime (should have been caught above), but keep safe:
    return { p: n, exp: 1 };
  }

  // Count exponent
  let exp = 0;
  let m = n;
  while (m % p === 0) {
    m = Math.floor(m / p);
    exp++;
  }

  // If leftover factor exists, not a prime power
  if (m !== 1) return null;

  // p should be prime as smallest factor, but double-check:
  if (!isPrime(p)) return null;

  return { p, exp };
}

class PrimeField implements FieldOps {
  public readonly order: number;
  private readonly p: number;
  constructor(p: number) {
    if (!isPrime(p))
      throw new Error(`PrimeField requires a prime modulus; got ${p}`);
    this.p = p;
    this.order = p;
  }
  add(a: number, b: number): number {
    return (a + b) % this.p;
  }
  mul(a: number, b: number): number {
    return (a * b) % this.p;
  }
}

/**
 * Extension field GF(p^m) with polynomial basis, reduced mod an irreducible polynomial.
 * Elements are encoded as integers 0..p^m-1 (base-p digits are coefficients).
 */
class ExtensionField implements FieldOps {
  public readonly order: number;

  private readonly pPows: number[];
  private readonly coeffsOf: number[][]; // coeffsOf[x] = base-p digits length m
  private readonly modPoly: number[]; // irreducible polynomial coefficients (ascending), length m+1, monic

  private readonly p: number;
  private readonly m: number;
  constructor(p: number, m: number) {
    if (!isPrime(p))
      throw new Error(`ExtensionField requires prime p; got ${p}`);
    if (!Number.isInteger(m) || m < 2)
      throw new Error(`ExtensionField requires m >= 2; got ${m}`);
    this.p = p;
    this.m = m;
    this.order = powInt(p, m);

    this.pPows = [];
    for (let i = 0; i < m; i++) this.pPows.push(powInt(p, i));

    this.modPoly = findIrreduciblePolynomial(p, m);

    this.coeffsOf = new Array(this.order);
    for (let x = 0; x < this.order; x++) {
      this.coeffsOf[x] = toBasePDigits(x, p, m);
    }
  }

  private fromCoeffs(coeffs: number[]): number {
    let acc = 0;
    for (let i = 0; i < this.m; i++) {
      acc += coeffs[i] * this.pPows[i];
    }
    return acc;
  }

  add(a: number, b: number): number {
    const ca = this.coeffsOf[a];
    const cb = this.coeffsOf[b];
    const out = new Array(this.m).fill(0);
    for (let i = 0; i < this.m; i++) {
      out[i] = (ca[i] + cb[i]) % this.p;
    }
    return this.fromCoeffs(out);
  }

  mul(a: number, b: number): number {
    if (a === 0 || b === 0) return 0;

    const ca = this.coeffsOf[a];
    const cb = this.coeffsOf[b];

    // Polynomial multiply (degree < m) => degree < 2m-1
    const tmpLen = 2 * this.m - 1;
    const tmp = new Array(tmpLen).fill(0);

    for (let i = 0; i < this.m; i++) {
      for (let j = 0; j < this.m; j++) {
        tmp[i + j] = (tmp[i + j] + ca[i] * cb[j]) % this.p;
      }
    }

    // Reduce modulo modPoly (monic degree m)
    for (let deg = tmpLen - 1; deg >= this.m; deg--) {
      const coef = modP(tmp[deg], this.p);
      if (coef === 0) continue;

      // tmp -= coef * x^(deg-m) * modPoly
      const shift = deg - this.m;
      for (let j = 0; j <= this.m; j++) {
        tmp[shift + j] = modP(tmp[shift + j] - coef * this.modPoly[j], this.p);
      }
    }

    // Result is degree < m
    const out = new Array(this.m).fill(0);
    for (let i = 0; i < this.m; i++) out[i] = modP(tmp[i], this.p);
    return this.fromCoeffs(out);
  }
}

function toBasePDigits(x: number, p: number, len: number): number[] {
  const digits = new Array(len).fill(0);
  let n = x;
  for (let i = 0; i < len; i++) {
    digits[i] = n % p;
    n = Math.floor(n / p);
  }
  return digits;
}

function polyTrim(a: number[]): number[] {
  let i = a.length - 1;
  while (i > 0 && a[i] === 0) i--;
  return a.slice(0, i + 1);
}

/** Remainder of dividend / divisor, assuming divisor is monic, coefficients mod p (ascending). */
function polyModMonic(
  dividend: number[],
  divisor: number[],
  p: number,
): number[] {
  let r = dividend.slice();
  r = polyTrim(r);
  const d = polyTrim(divisor);

  const degR = r.length - 1;
  const degD = d.length - 1;
  if (degR < degD) return r;

  for (let k = degR - degD; k >= 0; k--) {
    const leadIdx = degD + k;
    const coef = modP(r[leadIdx], p);
    if (coef !== 0) {
      // r -= coef * x^k * d (since d is monic)
      for (let j = 0; j <= degD; j++) {
        r[j + k] = modP(r[j + k] - coef * d[j], p);
      }
    }
  }
  return polyTrim(r);
}

function isZeroPoly(a: number[]): boolean {
  for (const c of a) if (c !== 0) return false;
  return true;
}

/** Brute irreducibility test by checking for factors of degree 1..floor(m/2). */
function isIrreducible(poly: number[], p: number): boolean {
  const f = polyTrim(poly);
  const m = f.length - 1;

  for (let d = 1; d <= Math.floor(m / 2); d++) {
    const count = powInt(p, d); // number of monic polys of degree d (lower coeffs)
    for (let mask = 0; mask < count; mask++) {
      const lower = toBasePDigits(mask, p, d);
      const g = lower.concat([1]); // monic
      const rem = polyModMonic(f, g, p);
      if (isZeroPoly(rem)) return false;
    }
  }
  return true;
}

/** Finds some monic irreducible polynomial of degree m over GF(p). */
function findIrreduciblePolynomial(p: number, m: number): number[] {
  const candidates = powInt(p, m); // coefficients for degrees 0..m-1
  for (let mask = 0; mask < candidates; mask++) {
    const lower = toBasePDigits(mask, p, m);

    // If constant term is 0 then polynomial divisible by x => reducible
    if (lower[0] === 0) continue;

    const poly = lower.concat([1]); // monic degree m
    if (isIrreducible(poly, p)) return poly;
  }
  throw new Error(
    `Could not find an irreducible polynomial for p=${p}, m=${m}`,
  );
}

function fieldForOrder(q: number): FieldOps {
  const pp = primePowerDecomposition(q);
  if (!pp) {
    throw new Error(
      `q = ${q} is not a prime power. A full Dobble projective-plane deck may not exist for this size.`,
    );
  }
  if (pp.exp === 1) return new PrimeField(pp.p);
  return new ExtensionField(pp.p, pp.exp);
}

function shuffleInPlace<T>(arr: T[], rng: RandomSource): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

export class DobbleDeckGenerator {
  public readonly symbolsPerCard: number; // s
  public readonly order: number; // q = s - 1
  public readonly totalCards: number; // s^2 - s + 1
  public readonly totalSymbols: number; // same as totalCards

  constructor(symbolsPerCard: number) {
    if (!Number.isInteger(symbolsPerCard) || symbolsPerCard < 3) {
      throw new Error(
        `symbolsPerCard must be an integer >= 3; got ${symbolsPerCard}`,
      );
    }
    this.symbolsPerCard = symbolsPerCard;
    this.order = symbolsPerCard - 1;
    this.totalCards = symbolsPerCard * symbolsPerCard - symbolsPerCard + 1;
    this.totalSymbols = this.totalCards;
  }

  /** Theoretical full-deck size for s symbols per card: s^2 - s + 1 */
  static cardsForSymbolsPerCard(symbolsPerCard: number): number {
    return symbolsPerCard * symbolsPerCard - symbolsPerCard + 1;
  }

  /** Returns true if q=s-1 is a prime power (so this construction is supported). */
  static supports(symbolsPerCard: number): boolean {
    if (!Number.isInteger(symbolsPerCard) || symbolsPerCard < 3) return false;
    const q = symbolsPerCard - 1;
    return primePowerDecomposition(q) !== null;
  }

  /**
   * Generate the deck as a matrix of symbol indices.
   * Each card is an array of length `symbolsPerCard`.
   */
  generate(options: DobbleGenerateOptions = {}): number[][] {
    const {
      symbolOffset = 0,
      limitCards,
      shuffleCards = false,
      shuffleSymbols = false,
      rng = Math.random,
    } = options;

    const s = this.symbolsPerCard;
    const q = this.order;

    // Build GF(q) arithmetic (prime or prime-power)
    const F = fieldForOrder(q);

    const cards: number[][] = [];

    // q^2 first cards
    for (let i = 0; i < q; i++) {
      for (let j = 0; j < q; j++) {
        const card: number[] = [];
        for (let k = 0; k < q; k++) {
          const ik = F.mul(i, k);
          const a = F.add(ik, j);
          card.push(a * q + k);
        }
        card.push(q * q + i);
        cards.push(card);
      }
    }

    // q following cards
    for (let i = 0; i < q; i++) {
      const card: number[] = [];
      for (let j = 0; j < q; j++) {
        card.push(j * q + i);
      }
      card.push(q * q + q);
      cards.push(card);
    }

    // Last card
    const last: number[] = [];
    for (let i = 0; i <= q; i++) last.push(q * q + i);
    cards.push(last);

    // Sanity check for size
    if (cards.length !== this.totalCards) {
      throw new Error(
        `Internal error: generated ${cards.length} cards, expected ${this.totalCards}`,
      );
    }
    for (const c of cards) {
      if (c.length !== s) {
        throw new Error(
          `Internal error: a card has ${c.length} symbols, expected ${s}`,
        );
      }
    }

    // Optionally shuffle symbols inside each card
    if (shuffleSymbols) {
      for (const c of cards) shuffleInPlace(c, rng);
    }

    // Optionally shuffle card order
    if (shuffleCards) {
      shuffleInPlace(cards, rng);
    }

    // Optionally limit cards (useful for "exceptions"/subset decks)
    let out = cards;
    if (typeof limitCards === "number") {
      if (!Number.isInteger(limitCards) || limitCards < 1) {
        throw new Error(
          `limitCards must be a positive integer; got ${limitCards}`,
        );
      }
      out = cards.slice(0, Math.min(limitCards, cards.length));
    }

    // Optionally offset symbols to start at 1
    if (symbolOffset === 1) {
      out = out.map((card) => card.map((x) => x + 1));
    }

    return out;
  }

  /**
   * Validate the key Spot It property: every pair of cards shares exactly one symbol.
   * (Also checks card sizes and duplicates on a card.)
   */
  static validate(
    cards: readonly number[][],
    symbolsPerCard?: number,
  ): { ok: boolean; errors: string[] } {
    const errors: string[] = [];
    if (cards.length === 0)
      return { ok: false, errors: ["No cards provided."] };

    const s = symbolsPerCard ?? cards[0].length;

    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (card.length !== s) {
        errors.push(`Card ${i} has ${card.length} symbols; expected ${s}.`);
        continue;
      }
      const set = new Set(card);
      if (set.size !== card.length) {
        errors.push(`Card ${i} contains duplicate symbols.`);
      }
    }

    for (let i = 0; i < cards.length; i++) {
      const setA = new Set(cards[i]);
      for (let j = i + 1; j < cards.length; j++) {
        let common = 0;
        for (const sym of cards[j]) {
          if (setA.has(sym)) common++;
          if (common > 1) break;
        }
        if (common !== 1) {
          errors.push(
            `Cards ${i} and ${j} share ${common} symbols (expected exactly 1).`,
          );
        }
      }
    }

    return { ok: errors.length === 0, errors };
  }
}
