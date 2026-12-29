/**
 * ASTRA v1 — Non-Pay-to-Win Post-Chapter-10 Treasury Cosmetics Catalog & Purchase Rules.
 *
 * Driven directly from `shared/v1/economy_rules.json` so Web and Godot share identical
 * cosmetic IDs, slots, prices, and Renown rank gates.
 */
import economyRules from "../../shared/v1/economy_rules.json";

export type CosmeticSlot = "banner" | "chariot" | "trail" | "title";

export interface CosmeticDef {
  id: string;
  slot: CosmeticSlot;
  name: string;
  blurb: string;
  gold: number;
  grain: number;
  minRenownRank: number;
}

export interface CosmeticState {
  owned: string[];
  equipped: Partial<Record<CosmeticSlot, string>>;
}

export const COSMETICS: readonly CosmeticDef[] = economyRules.cosmetics as CosmeticDef[];

export function cosmeticById(id: string): CosmeticDef | undefined {
  return COSMETICS.find((c) => c.id === id);
}

export function freshCosmeticState(): CosmeticState {
  return { owned: [], equipped: {} };
}

export function canPurchaseCosmetic(
  id: string,
  gold: number,
  grain: number,
  renownRank: number,
  owned: readonly string[],
): { ok: boolean; reason?: "unknown" | "owned" | "renown" | "funds" } {
  const def = cosmeticById(id);
  if (!def) return { ok: false, reason: "unknown" };
  if (owned.includes(id)) return { ok: false, reason: "owned" };
  if (renownRank < def.minRenownRank) return { ok: false, reason: "renown" };
  if (gold < def.gold || grain < def.grain) return { ok: false, reason: "funds" };
  return { ok: true };
}

export function purchaseCosmetic(
  state: CosmeticState,
  id: string,
  treasury: { gold: number; grain: number },
  renownRank: number,
): { ok: boolean; gold: number; grain: number; state: CosmeticState; reason?: string } {
  const check = canPurchaseCosmetic(id, treasury.gold, treasury.grain, renownRank, state.owned);
  if (!check.ok) {
    return { ok: false, gold: treasury.gold, grain: treasury.grain, state, reason: check.reason };
  }
  const def = cosmeticById(id)!;
  const next: CosmeticState = {
    owned: [...state.owned, def.id],
    equipped: { ...state.equipped, [def.slot]: def.id },
  };
  return {
    ok: true,
    gold: treasury.gold - def.gold,
    grain: treasury.grain - def.grain,
    state: next,
  };
}

export function equipCosmetic(state: CosmeticState, id: string): CosmeticState {
  const def = cosmeticById(id);
  if (!def || !state.owned.includes(id)) return state;
  return {
    owned: [...state.owned],
    equipped: { ...state.equipped, [def.slot]: def.id },
  };
}
