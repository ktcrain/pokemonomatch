/**
 * GenerativeDobble – entry point
 *
 * Flow:
 *   1. Show the generator form
 *   2. On submit → fetch Pokémon → generate deck → show mode picker
 *   3. Mode: Play (game UI) | Print (print view)
 */

import "./style.css";
import { createGeneratorForm, type FormValues } from "./ui/form";
import { createGameUI, createPrintView } from "./ui/game";
import { generateDeck } from "./dobble/generator";
import { buildPool, spriteUrl } from "./pokemon/api";
import type { Symbol as DobbleSymbol } from "./dobble/types";

const app = document.getElementById("app")!;

// ── Sections ──────────────────────────────────────────────────────────────────

function showForm() {
  app.innerHTML = "";
  const header = document.createElement("header");
  header.className = "app-header";
  header.innerHTML = `
    <div class="logo">🎴 Generative Dobble</div>
    <p class="tagline">Generate custom Pokémon Spot-It cards with projective plane math</p>
  `;
  app.appendChild(header);
  app.appendChild(createGeneratorForm(handleGenerate));
}

async function handleGenerate(values: FormValues) {
  app.innerHTML = "";
  const loader = createLoader("Fetching Pokémon…");
  app.appendChild(loader);

  try {
    const deck = generateDeck(values.order);
    const required = deck.numCards;

    const excludeNames = values.excludeNames
      ? values.excludeNames
          .split(",")
          .map((n) => n.trim().toLowerCase())
          .filter(Boolean)
      : [];

    const pool = await buildPool(
      {
        includeTypes: values.includeTypes.length
          ? values.includeTypes
          : undefined,
        excludeTypes: values.excludeTypes.length
          ? values.excludeTypes
          : undefined,
        generations: values.generations.length ? values.generations : undefined,
        required,
      },
      (loaded, total) => {
        const p = Math.round((loaded / total) * 100);
        const bar = loader.querySelector<HTMLElement>(".loader-bar-fill");
        const pct = loader.querySelector<HTMLElement>(".loader-pct");
        if (bar) bar.style.width = `${p}%`;
        if (pct) pct.textContent = `${loaded}/${total}`;
      },
    );

    const filteredPool = pool.filter(
      (p) => !excludeNames.includes(p.name.toLowerCase()),
    );

    if (filteredPool.length < required) {
      throw new Error(
        `After exclusions, only ${filteredPool.length} Pokémon remain (need ${required}).`,
      );
    }

    const symbols: DobbleSymbol[] = filteredPool
      .slice(0, required)
      .map((p, i) => ({
        id: i,
        label: p.name.charAt(0).toUpperCase() + p.name.slice(1),
        imageUrl: spriteUrl(p),
      }));

    showModeSelector(deck, symbols);
  } catch (err) {
    app.innerHTML = "";
    const errEl = document.createElement("div");
    errEl.className = "error-banner";
    errEl.innerHTML = `
      <strong>Error:</strong> ${escapeHtml(String(err))}
      <br><button class="btn-secondary" id="go-back">← Back to form</button>
    `;
    app.appendChild(errEl);
    document.getElementById("go-back")?.addEventListener("click", showForm);
  }
}

function showModeSelector(
  deck: ReturnType<typeof generateDeck>,
  symbols: DobbleSymbol[],
) {
  app.innerHTML = "";

  const header = document.createElement("header");
  header.className = "app-header";
  header.innerHTML = `
    <div class="logo">🎴 Generative Dobble</div>
    <p class="tagline">Deck ready! n=${deck.order} · ${deck.numCards} cards · ${deck.symbolsPerCard} symbols each</p>
  `;
  app.appendChild(header);

  const picker = document.createElement("div");
  picker.className = "mode-picker";

  const playBtn = document.createElement("button");
  playBtn.className = "btn-mode";
  playBtn.innerHTML = '<span class="btn-icon">🎮</span><span>Play</span>';
  playBtn.addEventListener("click", () => {
    app.innerHTML = "";
    app.appendChild(createGameUI(deck, symbols, showForm));
  });

  const printBtn = document.createElement("button");
  printBtn.className = "btn-mode";
  printBtn.innerHTML =
    '<span class="btn-icon">🖨</span><span>Print / View All</span>';
  printBtn.addEventListener("click", () => {
    app.innerHTML = "";
    app.appendChild(
      createPrintView(deck, symbols, () => showModeSelector(deck, symbols)),
    );
  });

  const backBtn = document.createElement("button");
  backBtn.className = "btn-secondary";
  backBtn.textContent = "← New Deck";
  backBtn.addEventListener("click", showForm);

  picker.append(playBtn, printBtn, backBtn);
  app.appendChild(picker);

  // Preview first few cards
  import("./dobble/renderer").then(({ renderCard }) => {
    const preview = document.createElement("div");
    preview.className = "deck-preview";
    const sampleCards = deck.cards.slice(0, Math.min(6, deck.numCards));
    sampleCards.forEach((card) => {
      const symObjs = card.map((id) => symbols[id]);
      preview.appendChild(renderCard(symObjs, { size: 200 }));
    });
    app.appendChild(preview);
  });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function createLoader(message: string): HTMLElement {
  const div = document.createElement("div");
  div.className = "loader";
  div.innerHTML = `
    <div class="loader-spinner"></div>
    <p class="loader-msg">${escapeHtml(message)}</p>
    <div class="loader-bar"><div class="loader-bar-fill" style="width:0%"></div></div>
    <p class="loader-pct">0/0</p>
  `;
  return div;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// ── Boot ──────────────────────────────────────────────────────────────────────
showForm();
