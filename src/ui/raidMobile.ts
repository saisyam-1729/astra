/** Narrow-viewport raid HUD priorities: troops first, prominent hero action, compact astras. */
export function isNarrowRaid(w: number): boolean {
  return w < 780;
}

export function mobileHeroActionLabel(heroDeployed: boolean, abilityReady: boolean): string | null {
  if (!heroDeployed) return "Deploy Hero";
  if (abilityReady) return "Hero Ability";
  return null;
}

export function compactAstraTray(w: number): boolean {
  return isNarrowRaid(w);
}
