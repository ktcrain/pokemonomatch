/**
 * Interactive Dobble game UI.
 *
 * Shows two cards; the player taps the matching symbol to score a point.
 * Configurable to use any symbol set (Pokémon or otherwise).
 */

import type { DobbleDeck, Symbol as DobbleSymbol } from "../dobble/types";
import { renderCard } from "../dobble/renderer";
import { shuffle } from "../dobble/generator";
import { playCry, preloadCryMap } from "../pokemon/cries";

export interface GameState {
  deck: DobbleDeck;
  symbols: DobbleSymbol[];
  /** Resolved cards (parallel to deck.cards after shuffling) */
  pile: number[][];
  pileIndex: number;
  score: number;
  startTime: number;
  elapsed: number; // seconds
}

export function createGameUI(
  deck: DobbleDeck,
  symbols: DobbleSymbol[],
  onExit: () => void,
): HTMLElement {
  const pile = shuffle([...deck.cards]);
  preloadCryMap();

  // ── Nudge timer ────────────────────────────────────────────────────────────
  // After NUDGE_BASE_MS with no match, pulses a card and plays its Pokémon cry.
  // Each subsequent nudge in the same round shortens the interval (min 5s).
  const NUDGE_BASE_MS = 10_000;
  let nudgeTimeout: ReturnType<typeof setTimeout> | null = null;
  let nudgeInterval = NUDGE_BASE_MS;
  let nudgeCount = 0;

  function clearNudge() {
    if (nudgeTimeout !== null) {
      clearTimeout(nudgeTimeout);
      nudgeTimeout = null;
    }
  }

  function scheduleNudge(cardA: number[], matchId: number, wrapA: HTMLElement) {
    clearNudge();
    nudgeTimeout = setTimeout(async () => {
      // Always nudge the player's card at the matching symbol
      const symbolIndex = cardA.indexOf(matchId);
      const pokemonName = symbols[matchId].label;

      // Find the <g class="dobble-symbol"> for the matching symbol and animate it
      const svg = wrapA.querySelector(".dobble-card");
      const symbolEls = svg?.querySelectorAll(".dobble-symbol");
      const symEl = symbolEls?.[symbolIndex] as SVGGElement | undefined;
      if (symEl) {
        symEl.classList.add("symbol-nudge");
        symEl.addEventListener(
          "animationend",
          function handler() {
            symEl.classList.remove("symbol-nudge");
            symEl.removeEventListener("animationend", handler);
          },
          { once: true },
        );
      }

      nudgeCount++;
      await playCry(pokemonName);

      // Shorten next interval: subtract ~1s, jitter ±2s, floor at 5s
      nudgeInterval = Math.max(
        5_000,
        nudgeInterval - 1_000 + (Math.random() * 4_000 - 2_000),
      );
      scheduleNudge(cardA, matchId, wrapA);
    }, nudgeInterval);
  }

  const state: GameState = {
    deck,
    symbols,
    pile,
    pileIndex: 0,
    score: 0,
    startTime: Date.now(),
    elapsed: 0,
  };

  const root = document.createElement("div");
  root.className = "game-ui";

  // ── HUD ───────────────────────────────────────────────────────────────────
  const hud = document.createElement("div");
  hud.className = "game-hud";

  const scoreEl = document.createElement("span");
  scoreEl.className = "hud-score";
  scoreEl.textContent = "Score: 0";

  const timerEl = document.createElement("span");
  timerEl.className = "hud-timer";

  const exitBtn = document.createElement("button");
  exitBtn.className = "btn-secondary";
  exitBtn.textContent = "✕ Exit";
  exitBtn.addEventListener("click", () => {
    clearInterval(timerInterval);
    clearNudge();
    onExit();
  });

  hud.append(scoreEl, timerEl, exitBtn);
  root.appendChild(hud);

  // ── Cards area ────────────────────────────────────────────────────────────
  const cardsArea = document.createElement("div");
  cardsArea.className = "game-cards";
  root.appendChild(cardsArea);

  // ── Message overlay ───────────────────────────────────────────────────────
  const msgEl = document.createElement("div");
  msgEl.className = "game-msg hidden";
  root.appendChild(msgEl);

  // ── Timer ─────────────────────────────────────────────────────────────────
  const timerInterval = setInterval(() => {
    state.elapsed = Math.floor((Date.now() - state.startTime) / 1000);
    const m = Math.floor(state.elapsed / 60)
      .toString()
      .padStart(2, "0");
    const s = (state.elapsed % 60).toString().padStart(2, "0");
    timerEl.textContent = `${m}:${s}`;
  }, 500);

  // ── Render helper ─────────────────────────────────────────────────────────
  function renderRound() {
    clearNudge();
    nudgeInterval = NUDGE_BASE_MS;
    cardsArea.innerHTML = "";
    msgEl.classList.add("hidden");

    if (state.pileIndex + 1 >= state.pile.length) {
      // Game over
      clearInterval(timerInterval);
      const m = Math.floor(state.elapsed / 60)
        .toString()
        .padStart(2, "0");
      const s = (state.elapsed % 60).toString().padStart(2, "0");
      msgEl.className = "game-msg game-over";
      msgEl.innerHTML = `
        <h2>🎉 Deck Complete!</h2>
        <p>Score: <strong>${state.score}</strong></p>
        <p>Time: <strong>${m}:${s}</strong></p>
        <p>Cries: <strong>${nudgeCount}</strong></p>
        <button class="btn-primary" id="play-again">Play Again</button>
        <button class="btn-secondary" id="game-exit">Change Deck</button>
      `;
      msgEl.classList.remove("hidden");
      msgEl.querySelector("#play-again")?.addEventListener("click", () => {
        state.pile = shuffle([...deck.cards]);
        state.pileIndex = 0;
        state.score = 0;
        state.startTime = Date.now();
        state.elapsed = 0;
        nudgeCount = 0;
        scoreEl.textContent = "Score: 0";
        renderRound();
      });
      msgEl.querySelector("#game-exit")?.addEventListener("click", () => {
        clearInterval(timerInterval);
        onExit();
      });
      return;
    }

    const cardA = state.pile[state.pileIndex];
    const cardB = state.pile[state.pileIndex + 1];

    // Find the matching symbol
    const matchId = cardA.find((id) => cardB.includes(id))!;

    function handleClick(clickedId: number) {
      if (clickedId === matchId) {
        // Correct!
        state.score++;
        scoreEl.textContent = `Score: ${state.score}`;
        state.pileIndex++;
        // Flash match then advance
        showFlash("✓ Match!", true);
        setTimeout(renderRound, 600);
      } else {
        // Wrong
        showFlash("✗ Try again!", false);
      }
    }

    const svgA = renderCard(resolveCard(cardA, symbols), {
      size: 600,
      onSymbolClick: handleClick,
    });
    const svgB = renderCard(resolveCard(cardB, symbols), {
      size: 600,
    });

    const wrapA = cardWrapper("Your card");
    const wrapB = cardWrapper("Top of pile", "card-wrapper--pile");
    wrapA.appendChild(svgA);
    wrapB.appendChild(svgB);
    // Pile on top, your card on bottom
    cardsArea.append(wrapB, wrapA);

    // Start nudge timer for this round
    scheduleNudge(cardA, matchId, wrapA);
  }

  function showFlash(text: string, success: boolean) {
    msgEl.className = `game-msg game-flash ${success ? "flash-success" : "flash-error"}`;
    msgEl.textContent = text;
    msgEl.classList.remove("hidden");
    setTimeout(() => msgEl.classList.add("hidden"), 500);
  }

  renderRound();

  return root;
}

// ── Print View ────────────────────────────────────────────────────────────────

export function createPrintView(
  deck: DobbleDeck,
  symbols: DobbleSymbol[],
  onBack: () => void,
): HTMLElement {
  const root = document.createElement("div");
  root.className = "print-view";

  const toolbar = document.createElement("div");
  toolbar.className = "print-toolbar no-print";
  const backBtn = document.createElement("button");
  backBtn.className = "btn-secondary";
  backBtn.textContent = "← Back";
  backBtn.addEventListener("click", onBack);
  const printBtn = document.createElement("button");
  printBtn.className = "btn-primary";
  printBtn.textContent = "🖨 Print";
  printBtn.addEventListener("click", () => window.print());
  toolbar.append(backBtn, printBtn);
  root.appendChild(toolbar);

  const h2 = document.createElement("h2");
  h2.className = "no-print";
  h2.textContent = `Deck: n=${deck.order} · ${deck.numCards} cards · ${deck.symbolsPerCard} symbols each`;
  root.appendChild(h2);

  const grid = document.createElement("div");
  grid.className = "print-grid";

  for (const card of deck.cards) {
    const svg = renderCard(resolveCard(card, symbols), { size: 240 });
    grid.appendChild(svg);
  }

  root.appendChild(grid);
  return root;
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function resolveCard(
  cardSymbolIds: number[],
  symbols: DobbleSymbol[],
): DobbleSymbol[] {
  return cardSymbolIds.map((id) => symbols[id]);
}

function cardWrapper(label: string, extraClass?: string): HTMLElement {
  const div = document.createElement("div");
  div.className = ["card-wrapper", extraClass].filter(Boolean).join(" ");
  const lbl = document.createElement("p");
  lbl.className = "card-label";
  lbl.textContent = label;
  div.appendChild(lbl);
  return div;
}
