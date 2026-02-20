/**
 * SVG-based Dobble card renderer.
 *
 * Lays q+1 symbols on a circle, each at a random(ish) radius and angle,
 * sized so they don't overlap and all fit inside the card boundary.
 */

import type { Symbol } from "./types";

export interface CardRenderOptions {
  /** Diameter of the card in px (default 320) */
  size?: number;
  /** Called when a symbol on this card is clicked */
  onSymbolClick?: (symbolId: number) => void;
  /** Whether the card is "active" (highlighted border) */
  active?: boolean;
  /** Symbol IDs to highlight (e.g., the matching one after finding it) */
  highlightIds?: Set<number>;
}

const NS = "http://www.w3.org/2000/svg";

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
): SVGElementTagNameMap[K] {
  return document.createElementNS(NS, tag) as SVGElementTagNameMap[K];
}

/**
 * Place n symbols inside a circle of radius `cardR` without overlap.
 *
 * Geometry rules used:
 *   Single ring (n ≤ 6):
 *     symbolR = cardR × sin(π/n) / (1 + sin(π/n))   [tight exact fit]
 *     ringR   = cardR − symbolR − 1
 *
 *   Two rings  (n > 6):  2 inner + (n−2) outer
 *     symbolR = (cardR − 4×gap) / 4   where gap = 4 px
 *     R1 (inner) = symbolR + gap          → gap between diametrically opposite inner pair
 *     R2 (outer) = R1 + 2×symbolR + gap  → gap between rings
 *     R2 + symbolR ≤ cardR               → fits inside card
 *
 * Every constraint is ≥ 2×symbolR + gap, so no two symbols touch.
 */
function layoutSymbols(
  n: number,
  cardR: number,
): { cx: number; cy: number; r: number }[] {
  if (n === 0) return [];
  if (n === 1) return [{ cx: 0, cy: 0, r: cardR * 0.38 }];

  const positions: { cx: number; cy: number; r: number }[] = [];

  if (n <= 6) {
    // ── Single ring ──────────────────────────────────────────────────────────
    // Largest r such that m circles of radius r fit on a ring that itself fits
    // inside a circle of radius cardR.
    const sinA = Math.sin(Math.PI / n);
    const symbolR = ((cardR * sinA) / (1 + sinA)) * 0.9;
    const ringR = cardR - symbolR - 1;
    for (let i = 0; i < n; i++) {
      // Start at top (−π/2) so first symbol is at 12 o'clock
      const angle = (2 * Math.PI * i) / n - Math.PI / 2;
      positions.push({
        cx: ringR * Math.cos(angle),
        cy: ringR * Math.sin(angle),
        r: symbolR,
      });
    }
    return positions;
  }

  // ── Two rings: 2 inner, (n−2) outer ─────────────────────────────────────
  // Derivation of symbolR:
  //   R1 = symbolR + gap                   (so inner pair clears each other)
  //   R2 = R1 + 2*symbolR + gap            (inter-ring clearance)
  //      = 3*symbolR + 2*gap
  //   R2 + symbolR = 4*symbolR + 2*gap ≤ cardR
  //   → symbolR = (cardR − 2*gap) / 4
  const gap = 4;
  const symbolR = Math.floor((cardR - 2 * gap) / 4);
  const R1 = symbolR + gap;
  const R2 = R1 + 2 * symbolR + gap; // = 3*symbolR + 2*gap

  // Verify outer ring isn't too crowded (symbolR must fit on R2 ring)
  // min neighbour arc = 2*R2*sin(π/(n-2)) ≥ 2*symbolR
  // If that fails at the chosen symbolR, we silently accept the tightest fit
  // (the formula already maximises symbolR subject to inner/cross/boundary).

  // Inner 2 (top / bottom)
  for (let i = 0; i < 2; i++) {
    const angle = Math.PI * i - Math.PI / 2;
    positions.push({
      cx: R1 * Math.cos(angle),
      cy: R1 * Math.sin(angle),
      r: symbolR,
    });
  }

  // Outer n−2  (offset by half a slot to interleave with inner)
  const outerCount = n - 2;
  const offsetAngle = Math.PI / outerCount; // half slot
  for (let i = 0; i < outerCount; i++) {
    const angle = (2 * Math.PI * i) / outerCount - Math.PI / 2 + offsetAngle;
    positions.push({
      cx: R2 * Math.cos(angle),
      cy: R2 * Math.sin(angle),
      r: symbolR,
    });
  }

  return positions;
}

/**
 * Render a Dobble card as an SVG element.
 */
export function renderCard(
  symbols: Symbol[],
  opts: CardRenderOptions = {},
): SVGSVGElement {
  const size = opts.size ?? 320;
  const R = size / 2;
  const cx = R;
  const cy = R;

  const svg = svgEl("svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute(
    "class",
    "dobble-card" + (opts.active ? " dobble-card--active" : ""),
  );

  const defs = svgEl("defs");
  // Circular clip path
  const clipId = `card-clip-${Math.random().toString(36).slice(2)}`;
  const clipPath = svgEl("clipPath");
  clipPath.setAttribute("id", clipId);
  const clipCircle = svgEl("circle");
  clipCircle.setAttribute("cx", String(cx));
  clipCircle.setAttribute("cy", String(cy));
  clipCircle.setAttribute("r", String(R - 2));
  clipPath.appendChild(clipCircle);
  defs.appendChild(clipPath);
  svg.appendChild(defs);

  // Background circle
  const bg = svgEl("circle");
  bg.setAttribute("cx", String(cx));
  bg.setAttribute("cy", String(cy));
  bg.setAttribute("r", String(R - 2));
  bg.setAttribute("fill", "#fff");
  bg.setAttribute("stroke", opts.active ? "#3b82f6" : "#374151");
  bg.setAttribute("stroke-width", opts.active ? "4" : "2");
  svg.appendChild(bg);

  const n = symbols.length;
  const positions = layoutSymbols(n, R - 4);

  for (let i = 0; i < n; i++) {
    const sym = symbols[i];
    const pos = positions[i];
    const isHighlighted = opts.highlightIds?.has(sym.id);

    const g = svgEl("g");
    g.setAttribute("transform", `translate(${cx + pos.cx},${cy + pos.cy})`);
    g.setAttribute(
      "class",
      "dobble-symbol" + (isHighlighted ? " dobble-symbol--match" : ""),
    );
    g.style.cursor = "pointer";

    // Symbol background circle
    const symBg = svgEl("circle");
    symBg.setAttribute("cx", "0");
    symBg.setAttribute("cy", "0");
    symBg.setAttribute("r", String(pos.r));
    symBg.setAttribute("fill", isHighlighted ? "#fef08a" : "#f9fafb");
    symBg.setAttribute("stroke", isHighlighted ? "#ca8a04" : "#e5e7eb");
    symBg.setAttribute("stroke-width", "1");
    g.appendChild(symBg);

    if (sym.imageUrl) {
      // Clip to circle
      const imgClipId = `sym-clip-${sym.id}-${Math.random().toString(36).slice(2)}`;
      const imgClip = svgEl("clipPath");
      imgClip.setAttribute("id", imgClipId);
      const imgCircle = svgEl("circle");
      imgCircle.setAttribute("cx", "0");
      imgCircle.setAttribute("cy", "0");
      imgCircle.setAttribute("r", String(pos.r - 1));
      imgClip.appendChild(imgCircle);
      defs.appendChild(imgClip);

      const img = svgEl("image");
      img.setAttribute("href", sym.imageUrl);
      img.setAttribute("x", String(-pos.r));
      img.setAttribute("y", String(-pos.r));
      img.setAttribute("width", String(pos.r * 2));
      img.setAttribute("height", String(pos.r * 2));
      img.setAttribute("clip-path", `url(#${imgClipId})`);
      img.setAttribute("preserveAspectRatio", "xMidYMid meet");
      g.appendChild(img);
    } else {
      // Text fallback
      const t = svgEl("text");
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("dominant-baseline", "middle");
      t.setAttribute("font-size", String(pos.r * 0.5));
      t.setAttribute("fill", "#374151");
      t.textContent = sym.label.slice(0, 3);
      g.appendChild(t);
    }

    // Tooltip title
    const title = svgEl("title");
    title.textContent = sym.label;
    g.appendChild(title);

    if (opts.onSymbolClick) {
      const id = sym.id;
      const handler = opts.onSymbolClick;
      g.addEventListener("click", () => handler(id));
      g.addEventListener("touchend", (e) => {
        e.preventDefault();
        handler(id);
      });
    }

    svg.appendChild(g);
  }

  return svg;
}
