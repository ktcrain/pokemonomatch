/**
 * Generator form component.
 * Lets the user configure deck options and triggers deck generation.
 */

import { ALL_TYPES, TYPE_COLORS, type PokemonTypeName } from "../pokemon/types";
import { SUPPORTED_ORDERS } from "../dobble/field";

export type DobbleOrder = number;

export interface FormValues {
  order: DobbleOrder;
  includeTypes: PokemonTypeName[];
  excludeTypes: PokemonTypeName[];
  generations: number[];
  excludeNames: string; // comma-separated Pokémon names
}

export type OnGenerate = (values: FormValues) => void;

export function createGeneratorForm(onGenerate: OnGenerate): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "gen-form";

  // ── Header ─────────────────────────────────────────────────────────────────
  const h2 = document.createElement("h2");
  h2.textContent = "Configure Your Pokémon Dobble Deck";
  wrap.appendChild(h2);

  // ── Surprise Me ────────────────────────────────────────────────────────────
  const surpriseRow = document.createElement("div");
  surpriseRow.className = "surprise-row";
  const surpriseBtn = document.createElement("button");
  surpriseBtn.type = "button";
  surpriseBtn.className = "btn-surprise";
  surpriseBtn.innerHTML = "🎲 Surprise Me!";
  const surpriseHint = document.createElement("span");
  surpriseHint.className = "surprise-hint";
  surpriseHint.textContent = "n=7 · 2 random types · all generations";
  surpriseRow.appendChild(surpriseBtn);
  surpriseRow.appendChild(surpriseHint);
  wrap.appendChild(surpriseRow);

  const divider = document.createElement("div");
  divider.className = "form-divider";
  divider.innerHTML = "<span>or configure manually</span>";
  wrap.appendChild(divider);

  const orderGroup = formGroup("Deck Order (n)");
  const orderDesc = document.createElement("p");
  orderDesc.className = "field-hint";
  orderDesc.id = "order-desc";
  const orderSelect = document.createElement("select");
  orderSelect.name = "order";
  orderSelect.id = "order-select";
  for (const o of SUPPORTED_ORDERS) {
    const opt = document.createElement("option");
    opt.value = String(o);
    opt.textContent = `n=${o}  →  ${o * o + o + 1} cards, ${o + 1} symbols each`;
    if (o === 7) opt.selected = true;
    orderSelect.appendChild(opt);
  }
  const updateOrderDesc = () => {
    const o = parseInt(orderSelect.value, 10);
    orderDesc.textContent = `${o * o + o + 1} unique Pokémon needed.`;
  };
  orderSelect.addEventListener("change", updateOrderDesc);
  orderGroup.appendChild(orderSelect);
  orderGroup.appendChild(orderDesc);
  wrap.appendChild(orderGroup);
  updateOrderDesc();

  // ── Include types ──────────────────────────────────────────────────────────
  const inclGroup = formGroup("Include Pokémon Types");
  const inclHint = document.createElement("p");
  inclHint.className = "field-hint";
  inclHint.textContent = "Leave all unselected to use all types.";
  inclGroup.appendChild(inclHint);
  const inclGrid = typeGrid("incl");
  inclGroup.appendChild(inclGrid);
  wrap.appendChild(inclGroup);

  // ── Exclude types ──────────────────────────────────────────────────────────
  const exclGroup = formGroup("Exclude Pokémon Types");
  const exclGrid = typeGrid("excl");
  exclGroup.appendChild(exclGrid);
  wrap.appendChild(exclGroup);

  // ── Generations ────────────────────────────────────────────────────────────
  const genGroup = formGroup("Generations");
  const genHint = document.createElement("p");
  genHint.className = "field-hint";
  genHint.textContent = "Leave all unselected to use all generations.";
  genGroup.appendChild(genHint);
  const genGrid = document.createElement("div");
  genGrid.className = "checkbox-grid";
  for (let g = 1; g <= 9; g++) {
    const label = document.createElement("label");
    label.className = "chip";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.name = "gen";
    cb.value = String(g);
    label.appendChild(cb);
    label.append(` Gen ${g}`);
    genGrid.appendChild(label);
  }
  genGroup.appendChild(genGrid);
  wrap.appendChild(genGroup);

  // ── Exclude specific Pokémon ───────────────────────────────────────────────
  const excludeGroup = formGroup("Exclude Specific Pokémon");
  const excludeHint = document.createElement("p");
  excludeHint.className = "field-hint";
  excludeHint.textContent =
    "Comma-separated names to exclude (e.g. pikachu, mewtwo)";
  const excludeInput = document.createElement("input");
  excludeInput.type = "text";
  excludeInput.name = "excludeNames";
  excludeInput.placeholder = "pikachu, mewtwo, ...";
  excludeInput.className = "text-input";
  excludeGroup.appendChild(excludeHint);
  excludeGroup.appendChild(excludeInput);
  wrap.appendChild(excludeGroup);

  // ── Submit ─────────────────────────────────────────────────────────────────
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-primary";
  btn.textContent = "⚡ Generate Deck";
  btn.addEventListener("click", () => {
    const order = parseInt(orderSelect.value, 10) as DobbleOrder;
    const includeTypes = checkedValues<PokemonTypeName>(inclGrid, "incl");
    const excludeTypes = checkedValues<PokemonTypeName>(exclGrid, "excl");
    const generations = checkedValues<string>(genGrid, "gen").map(Number);
    const excludeNames = excludeInput.value.trim();
    onGenerate({
      order,
      includeTypes,
      excludeTypes,
      generations,
      excludeNames,
    });
  });
  wrap.appendChild(btn);

  // ── Surprise Me wiring ─────────────────────────────────────────────────────
  surpriseBtn.addEventListener("click", () => {
    const values = buildSurprise();

    // Reflect the chosen types in the UI
    uncheckAll(inclGrid, "incl");
    for (const t of values.includeTypes) {
      const cb = inclGrid.querySelector<HTMLInputElement>(
        `input[name="incl"][value="${t}"]`,
      );
      if (cb) cb.checked = true;
    }

    // Set order to 7
    orderSelect.value = "7";
    updateOrderDesc();

    // Update hint to show what was picked
    surpriseHint.textContent = `n=7 · ${values.includeTypes.join(" + ")} · all generations`;

    onGenerate(values);
  });

  return wrap;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formGroup(label: string): HTMLElement {
  const div = document.createElement("div");
  div.className = "form-group";
  const l = document.createElement("label");
  l.className = "form-label";
  l.textContent = label;
  div.appendChild(l);
  return div;
}

function typeGrid(prefix: string): HTMLElement {
  const grid = document.createElement("div");
  grid.className = "checkbox-grid type-grid";
  for (const t of ALL_TYPES) {
    const label = document.createElement("label");
    label.className = "chip type-chip";
    label.style.setProperty("--type-color", TYPE_COLORS[t]);
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.name = prefix;
    cb.value = t;
    label.appendChild(cb);
    label.append(` ${t}`);
    grid.appendChild(label);
  }
  return grid;
}

function checkedValues<T extends string>(
  container: HTMLElement,
  name: string,
): T[] {
  return [
    ...container.querySelectorAll<HTMLInputElement>(
      `input[name="${name}"]:checked`,
    ),
  ].map((el) => el.value as T);
}

function uncheckAll(container: HTMLElement, name: string): void {
  container
    .querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)
    .forEach((cb) => (cb.checked = false));
}

/**
 * Build a "Surprise Me" configuration:
 *   - Fixed order n=7 (standard Dobble: 57 cards, 8 symbols)
 *   - 2 randomly chosen Pokémon types  (enough pool, thematic coherence)
 *   - All generations, no exclusions
 */
function buildSurprise(): FormValues {
  const shuffled = [...ALL_TYPES].sort(() => Math.random() - 0.5);
  const includeTypes = shuffled.slice(0, 2) as PokemonTypeName[];
  return {
    order: 7,
    includeTypes,
    excludeTypes: [],
    generations: [],
    excludeNames: "",
  };
}
