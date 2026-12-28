/**
 * ASTRA — Vyuha War: Fortress Raid. Saved army presets.
 *
 * Pure logic only: reading untrusted slot data, editing slots and fitting a preset to a fort. The
 * slots live inside RaidProgress, so every progress save carries them. A preset holds troop counts;
 * the hero has its own picker and astras are fixed by the durg.
 */
import { HOUSING, TROOPS, TROOP_ORDER, armyHousing, type TroopId } from "./model";

export const PRESET_SLOTS = 3;
/** Far above any durg's budget; larger saved counts are treated as junk. */
const MAX_COUNT = 999;

type Army = Record<TroopId, number>;
/** Troop counts, holding only the troops the preset includes (whole numbers above zero). */
export type ArmyPreset = Partial<Army>;
export type ArmyPresetSlots = (ArmyPreset | null)[];

export interface PresetFit {
  /** The whole army to field, including any locked troops the durg itself lent. */
  army: Army;
  /** Troops the preset wanted that this durg does not allow. */
  locked: { id: TroopId; count: number }[];
  /** Counts were cut to fit the housing budget. */
  trimmed: boolean;
  /** Nothing in the preset can be used here. */
  empty: boolean;
}

export function emptyPresets(): ArmyPresetSlots {
  return Array.from({ length: PRESET_SLOTS }, () => null);
}

function zeroArmy(): Army {
  return Object.fromEntries(TROOP_ORDER.map((id) => [id, 0])) as Army;
}

/** Keeps known troops with sane counts; null when nothing usable is left. */
export function sanitizePreset(raw: unknown): ArmyPreset | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const out: ArmyPreset = {};
  for (const id of TROOP_ORDER) {
    const n = src[id];
    if (typeof n === "number" && Number.isInteger(n) && n > 0 && n <= MAX_COUNT) out[id] = n;
  }
  return Object.keys(out).length ? out : null;
}

/** Reads saved slots of any shape into exactly PRESET_SLOTS slots. */
export function sanitizePresets(raw: unknown): ArmyPresetSlots {
  const list: unknown[] = Array.isArray(raw) ? raw : [];
  return emptyPresets().map((_, i) => sanitizePreset(list[i]));
}

function validSlot(slot: number): boolean {
  return Number.isInteger(slot) && slot >= 0 && slot < PRESET_SLOTS;
}

/** Copies an army into a slot, replacing what was there. False for a bad slot or an empty army. */
export function savePreset(slots: ArmyPresetSlots, slot: number, army: ArmyPreset): boolean {
  const preset = sanitizePreset(army);
  if (!validSlot(slot) || !preset) return false;
  slots[slot] = preset;
  return true;
}

/** Empties a slot. False if it held nothing. */
export function clearPreset(slots: ArmyPresetSlots, slot: number): boolean {
  if (!validSlot(slot) || !slots[slot]) return false;
  slots[slot] = null;
  return true;
}

/**
 * Fits a preset to a durg. Locked troops are dropped first. If the rest is over budget, the army is
 * filled one troop at a time, always the kind furthest below its wanted count that still fits. So
 * each kind gets one troop first (a lone elephant survives), then all grow in the preset's mix.
 *
 * Locked troops already in `current` were lent by the durg (the Garuda Swarm twist) and the editor
 * cannot change them, so they stay and keep using their housing.
 */
export function fitPreset(preset: ArmyPreset, current: Army, cap: number, unlocked: (id: TroopId) => boolean): PresetFit {
  const army = zeroArmy();
  const want = zeroArmy();
  const locked: PresetFit["locked"] = [];
  const open: TroopId[] = [];
  for (const id of TROOP_ORDER) {
    const n = preset[id] ?? 0;
    if (unlocked(id)) {
      want[id] = n;
      if (n > 0) open.push(id);
    } else {
      army[id] = current[id] ?? 0;
      if (n > army[id]) locked.push({ id, count: n - army[id] });
    }
  }
  let left = cap - armyHousing(army);
  const trimmed = armyHousing(want) > left;
  if (!trimmed) {
    for (const id of open) army[id] = want[id];
  } else {
    // Every step spends housing, so this ends within `cap` steps however large the counts are.
    for (;;) {
      let pick: TroopId | null = null;
      let worst = 0;
      for (const id of open) {
        const short = (want[id] - army[id]) / want[id];
        if (HOUSING[id] <= left && short > worst) {
          pick = id;
          worst = short;
        }
      }
      if (!pick) break;
      army[pick]++;
      left -= HOUSING[pick];
    }
  }
  return { army, locked, trimmed, empty: open.every((id) => army[id] === 0) };
}

/** What happened when a preset was loaded, in one short sentence. */
export function loadMessage(slot: number, fit: PresetFit): string {
  const name = `Preset ${slot + 1}`;
  if (fit.empty) return `${name} not loaded: none of its troops can be used here`;
  const notes: string[] = [];
  if (fit.locked.length > 2) {
    notes.push(`${fit.locked.reduce((n, l) => n + l.count, 0)} troops left out (locked)`);
  } else if (fit.locked.length) {
    notes.push(`${fit.locked.map((l) => `${l.count} ${TROOPS[l.id].name}`).join(", ")} left out (locked)`);
  }
  if (fit.trimmed) notes.push("trimmed to housing");
  return notes.length ? `${name} loaded: ${notes.join(", ")}` : `${name} loaded`;
}

export function presetHousing(preset: ArmyPreset): number {
  return armyHousing({ ...zeroArmy(), ...preset });
}

/** The troops taking the most housing, then how many other kinds there are. */
export function presetSummary(preset: ArmyPreset, max = 3): string {
  const ids = TROOP_ORDER.filter((id) => (preset[id] ?? 0) > 0);
  ids.sort((a, b) => (preset[b] ?? 0) * HOUSING[b] - (preset[a] ?? 0) * HOUSING[a]);
  const text = ids.slice(0, max).map((id) => `${preset[id]} ${TROOPS[id].name}`).join(", ");
  return ids.length > max ? `${text} +${ids.length - max} more` : text;
}
