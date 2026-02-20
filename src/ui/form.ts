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

  // ── Order ──────────────────────────────────────────────────────────────────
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
