/** Capture scenarios for raid unit motion. Each returns a script the page runs. */

export const SCENARIOS = [
  { id: "01", name: "padati-wall", chapter: 4, troop: "padati", near: "wall", frames: 180 },
  { id: "02", name: "dhanurdhara-shoot", chapter: 0, troop: "dhanurdhara", near: "defense", frames: 160 },
  { id: "03", name: "ashvarohi-charge", chapter: 0, troop: "ashvarohi", near: "resource", frames: 160 },
  { id: "04", name: "gaja-mahagaja-tower", chapter: 5, troops: ["gaja", "mahagaja"], near: "defense", frames: 200 },
  { id: "05", name: "vanara-leap", chapter: 4, troop: "vanara", near: "wall", frames: 160 },
  { id: "06", name: "garuda-dive", chapter: 4, troop: "garuda", near: "defense", frames: 160 },
  { id: "07", name: "mantrika-cast", chapter: 4, troop: "mantrika", near: "defense", frames: 180 },
  { id: "08", name: "narayani-rally", chapter: 6, troops: ["narayani", "padati", "padati", "padati"], near: "wall", frames: 180 },
  { id: "09", name: "troops-hit", chapter: 0, troops: ["padati", "padati", "dhanurdhara"], near: "defense", frames: 200 },
  { id: "10", name: "troop-death", chapter: 0, troop: "padati", near: "defense", frames: 280 },
  { id: "11", name: "hero-ability", chapter: 0, troop: "padati", hero: true, ability: true, near: "defense", frames: 180 },
  { id: "12", name: "commander-attack", chapter: 2, troops: ["padati", "padati", "ashvarohi"], near: "commander", frames: 240 },
  { id: "13", name: "full-army-perf", chapter: 9, fullArmy: true, hero: true, near: "edge", frames: 90 },
];

export function pageScript(scenario, motion, view3d) {
  return `(() => {
    const cap = window.__ASTRA_CAPTURE__;
    const s = ${JSON.stringify(scenario)};
    cap.setMotion(${motion ? "true" : "false"});
    cap.openRaid(s.chapter, 17 + s.chapter, "arjuna");
    cap.set3d(${view3d ? "true" : "false"});
    const army = cap.army();
    const kinds = [];
    if (s.fullArmy) {
      for (const [id, n] of Object.entries(army)) {
        for (let i = 0; i < n; i++) kinds.push(id);
      }
    } else {
      for (const id of (s.troops || [s.troop])) kinds.push(id);
      for (const id of kinds) cap.setArmy(id, 12);
    }
    const spots = cap.findSpots(s.near, kinds.length + (s.hero ? 1 : 0)) || [];
    const deployed = [];
    kinds.forEach((id, i) => {
      const spot = spots[i] || spots[0] || { x: 3.5, y: 3.5 };
      if (cap.deploy(id, spot.x, spot.y)) deployed.push({ id, ...spot });
    });
    if (s.hero) {
      const spot = spots[kinds.length] || spots[0] || { x: 4.2, y: 3.8 };
      cap.deployHero(spot.x, spot.y);
    }
    const focus = cap.info().troops[0] || spots[0] || { x: 8, y: 8 };
    if (!s.fullArmy) cap.lookAt(focus.x, focus.y, 2.45);
    return { spots: spots.slice(0, 8), deployed: deployed.length, info: cap.info() };
  })()`;
}
