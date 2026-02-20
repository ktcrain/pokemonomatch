/**
 * Finite field arithmetic for Dobble card generation.
 * Supports GF(p) for primes p and GF(4), GF(8) via polynomial tables.
 */

export interface Field {
  order: number;
  add: (a: number, b: number) => number;
  mul: (a: number, b: number) => number;
  elements: number[]; // 0 .. order-1
}

/** GF(p) for prime p: arithmetic is just mod p */
function makePrimeField(p: number): Field {
  return {
    order: p,
    elements: Array.from({ length: p }, (_, i) => i),
    add: (a, b) => (((a + b) % p) + p) % p,
    mul: (a, b) => (((a * b) % p) + p) % p,
  };
}

/**
 * GF(4) = GF(2)[x]/(x²+x+1)
 * Elements encoded as bit vectors: 0→0, 1→1, α→2, α+1→3
 */
function makeGF4(): Field {
  // Add is XOR (char 2)
  const add = (a: number, b: number) => a ^ b;
  // Multiply table
  const mulTable = [
    [0, 0, 0, 0],
    [0, 1, 2, 3],
    [0, 2, 3, 1],
    [0, 3, 1, 2],
  ];
  return {
    order: 4,
    elements: [0, 1, 2, 3],
    add,
    mul: (a, b) => mulTable[a][b],
  };
}

/**
 * GF(8) = GF(2)[x]/(x³+x+1)
 * Elements encoded as 3-bit: bit0=const, bit1=x, bit2=x²
 */
function makeGF8(): Field {
  const add = (a: number, b: number) => a ^ b;
  // Precompute multiply table using polynomial reduction
  const mulTable: number[][] = Array.from({ length: 8 }, () =>
    new Array(8).fill(0),
  );
  for (let a = 0; a < 8; a++) {
    for (let b = 0; b < 8; b++) {
      // Multiply polynomials mod x³+x+1 (= 0b1011 = 11)
      let result = 0;
      let bb = b;
      let aa = a;
      while (bb > 0) {
        if (bb & 1) result ^= aa;
        aa <<= 1;
        if (aa & 8) aa ^= 11; // reduce by x³+x+1 (x³ = x+1 in GF(2), so 0b1011)
        bb >>= 1;
      }
      mulTable[a][b] = result;
    }
  }
  return {
    order: 8,
    elements: Array.from({ length: 8 }, (_, i) => i),
    add,
    mul: (a, b) => mulTable[a][b],
  };
}

/**
 * GF(9) = GF(3)[x]/(x²+1)  — irreducible over GF(3): 0²+1=1, 1²+1=2, 2²+1=5≡2, all nonzero ✓
 * Elements encoded as a + b*3 where a,b ∈ {0,1,2} (representing a + bx)
 */
function makeGF9(): Field {
  const p = 3;
  const mod3 = (n: number) => ((n % p) + p) % p;

  const toCoeffs = (e: number): [number, number] => [e % p, Math.floor(e / p)];
  const fromCoeffs = (a: number, b: number): number => mod3(a) + mod3(b) * p;

  const add = (ea: number, eb: number): number => {
    const [a0, a1] = toCoeffs(ea);
    const [b0, b1] = toCoeffs(eb);
    return fromCoeffs(mod3(a0 + b0), mod3(a1 + b1));
  };

  // (a0 + a1*x)(b0 + b1*x) = a0*b0 + (a0*b1+a1*b0)*x + a1*b1*x²
  // x² ≡ -1 ≡ 2 mod 3
  const mul = (ea: number, eb: number): number => {
    const [a0, a1] = toCoeffs(ea);
    const [b0, b1] = toCoeffs(eb);
    const c0 = mod3(a0 * b0 + 2 * a1 * b1); // +2 because x²=-1≡2
    const c1 = mod3(a0 * b1 + a1 * b0);
    return fromCoeffs(c0, c1);
  };

  return {
    order: 9,
    elements: Array.from({ length: 9 }, (_, i) => i),
    add,
    mul,
  };
}

/** Supported Dobble orders with their field factories */
export type DobbleOrder = 2 | 3 | 4 | 5 | 7 | 8 | 9;

export const SUPPORTED_ORDERS: DobbleOrder[] = [2, 3, 4, 5, 7, 8, 9];

export function getField(order: DobbleOrder): Field {
  switch (order) {
    case 4:
      return makeGF4();
    case 8:
      return makeGF8();
    case 9:
      return makeGF9();
    default:
      return makePrimeField(order);
  }
}
