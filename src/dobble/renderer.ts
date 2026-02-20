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
 * Deterministic but visually scattered layout: place n symbols inside a circle.
 * Returns [{cx, cy, r}] for each symbol.
 */
function layoutSymbols(
  n: number,
  cardR: number,
): { cx: number; cy: number; r: number }[] {
  // Each symbol gets a roughly equal "slice" of area.
  // We use a spiral-like placement seeded per-card-size to avoid overlap.

  const positions: { cx: number; cy: number; r: number }[] = [];
  const symbolR = (cardR * 0.82) / (Math.sqrt(n) + 0.6);
  const safeR = cardR - symbolR - 4;

  if (n === 1) {
    return [{ cx: 0, cy: 0, r: symbolR }];
  }

  // Place symbols on concentric rings
  // Ring 0 (centre): 1 symbol if n is odd, else skip
  let placed = 0;
  const layers: Array<{ count: number; ringR: number }> = [];

  if (n <= 4) {
    // All on one ring
    layers.push({ count: n, ringR: safeR * 0.55 });
  } else if (n <= 6) {
    layers.push({ count: 1, ringR: 0 });
    layers.push({ count: n - 1, ringR: safeR * 0.58 });
  } else if (n <= 9) {
    layers.push({ count: 1, ringR: 0 });
    layers.push({ count: Math.floor((n - 1) / 2), ringR: safeR * 0.38 });
    layers.push({
      count: n - 1 - Math.floor((n - 1) / 2),
      ringR: safeR * 0.72,
    });
  } else {
    layers.push({ count: 1, ringR: 0 });
    const inner = Math.floor((n - 1) * 0.4);
    const mid = Math.floor((n - 1) * 0.35);
    const outer = n - 1 - inner - mid;
    layers.push({ count: inner, ringR: safeR * 0.3 });
    layers.push({ count: mid, ringR: safeR * 0.57 });
    layers.push({ count: outer, ringR: safeR * 0.82 });
  }

  let symIdx = 0;
  for (const { count, ringR } of layers) {
    for (let i = 0; i < count && symIdx < n; i++, symIdx++, placed++) {
      const angle = (2 * Math.PI * i) / count + (symIdx % 2 === 0 ? 0.3 : 0);
      const cx = ringR === 0 ? 0 : ringR * Math.cos(angle);
      const cy = ringR === 0 ? 0 : ringR * Math.sin(angle);
      positions.push({ cx, cy, r: symbolR });
    }
  }

  // Fallback if layout miscounted
  while (placed < n) {
    const angle = (2 * Math.PI * placed) / n;
    positions.push({
      cx: safeR * 0.6 * Math.cos(angle),
      cy: safeR * 0.6 * Math.sin(angle),
      r: symbolR,
    });
    placed++;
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
