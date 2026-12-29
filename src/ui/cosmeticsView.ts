/** Display tints and labels for equipped Treasury cosmetics. */
import { cosmeticById, type CosmeticSlot } from "../progression/cosmetics";
import type { AccountMeta } from "../progression/saveStore";

export const BANNER_TINT: Record<string, string> = {
  banner_saffron_lotus: "#ff9a1f",
  banner_garuda_crest: "#f0d24a",
};

export const TRAIL_TINT: Record<string, string> = {
  trail_solar_ember: "#ffb347",
  trail_celestial_cyan: "#7ee7ff",
};

export const CHARIOT_TINT: Record<string, string> = {
  chariot_indraprastha_gold: "#f0d24a",
  chariot_lanka_obsidian: "#c45a4a",
};

export function equippedId(meta: AccountMeta, slot: CosmeticSlot): string | undefined {
  return meta.cosmetics.equipped[slot];
}

export function equippedCosmeticName(meta: AccountMeta, slot: CosmeticSlot): string | null {
  const id = equippedId(meta, slot);
  return id ? cosmeticById(id)?.name ?? null : null;
}

export function bannerTint(meta: AccountMeta): string {
  const id = equippedId(meta, "banner");
  return (id && BANNER_TINT[id]) || "#ff9a1f";
}

export function trailTint(meta: AccountMeta): string | null {
  const id = equippedId(meta, "trail");
  return id ? TRAIL_TINT[id] ?? null : null;
}

export function chariotTint(meta: AccountMeta): string | null {
  const id = equippedId(meta, "chariot");
  return id ? CHARIOT_TINT[id] ?? null : null;
}
