/**
 * Raid units in 3D: chunky low-poly warriors, each troop kind one merged model drawn for every troop of that
 * kind in a single instanced draw call, with a soft blob shadow under each instead of a shadow-map pass.
 * The hero and the defending commander are one-off models built from the same kit.
 *
 * `setUnitModel` hot-swaps an externally loaded mesh into those same draws, so a .glb can replace a
 * fallback silhouette without changing the simulation or the draw-call count.
 */
import * as THREE from "three";
import type { Commander, RaidBattle, Troop } from "./engine";
import { TERRAIN_SLOPE, TROOPS, type CommanderStyle, type TroopId } from "./model";
import { corpsePose, isRaidMotionEnabled, type CorpseGhost, type RaidMotionTracker } from "./unitMotion";

/** How high a banked-slope tile stands (matches the terrain in view3d.ts). */
const SLOPE_LIFT = 0.44;

const SKIN = "#b87a4b";
const DHOTI = "#f1e8d2";
const STEEL = "#d9dee5";
const WOOD = "#6b3e1f";
const BRONZE = "#8a5a2b";
const GOLD = "#f2c14e";
const IVORY = "#fff4dc";
const DARK = "#2a1a10";

export type UnitModelKind = TroopId | "hero" | "commander";

// --- Model kit: primitives with a transform and a flat colour, merged into one geometry ------------

class Kit {
  private parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: string, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale),
    );
    g.applyMatrix4(m);
    g.deleteAttribute("uv");
    const c = new THREE.Color(color);
    const n = g.getAttribute("position").count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    this.parts.push(g);
    return this;
  }

  box(w: number, h: number, d: number, color: string, pos: [number, number, number], rot?: [number, number, number]): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, pos, rot);
  }

  cyl(rt: number, rb: number, h: number, color: string, pos: [number, number, number], rot?: [number, number, number], seg = 8): this {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, pos, rot);
  }

  ball(r: number, color: string, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1], seg = 8): this {
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)), color, pos, [0, 0, 0], scale);
  }

  cone(r: number, h: number, color: string, pos: [number, number, number], rot?: [number, number, number], seg = 8): this {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, pos, rot);
  }

  arc(radius: number, tube: number, arc: number, color: string, pos: [number, number, number], rot?: [number, number, number]): this {
    return this.add(new THREE.TorusGeometry(radius, tube, 4, 14, arc), color, pos, rot);
  }

  /** One geometry with position, normal and colour; the parts are disposed. */
  build(): THREE.BufferGeometry {
    let total = 0;
    for (const g of this.parts) total += g.getAttribute("position").count;
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    let o = 0;
    for (const g of this.parts) {
      const n = g.getAttribute("position").count;
      pos.set((g.getAttribute("position") as THREE.BufferAttribute).array as Float32Array, o * 3);
      nor.set((g.getAttribute("normal") as THREE.BufferAttribute).array as Float32Array, o * 3);
      col.set((g.getAttribute("color") as THREE.BufferAttribute).array as Float32Array, o * 3);
      o += n;
      g.dispose();
    }
    this.parts = [];
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    return out;
  }
}

// --- Models (facing +Z, feet at y = 0, about 1.1 tiles tall for a foot soldier) --------------------

/** Legs, dhoti, torso, belt, head and a readable helm shared by the foot troops. */
function footman(k: Kit, body: string, trim: string, s = 1): Kit {
  k.cyl(0.075 * s, 0.06 * s, 0.36 * s, SKIN, [-0.1 * s, 0.18 * s, 0]);
  k.cyl(0.075 * s, 0.06 * s, 0.36 * s, SKIN, [0.1 * s, 0.18 * s, 0]);
  k.box(0.08 * s, 0.06 * s, 0.16 * s, DARK, [-0.1 * s, 0.03 * s, 0.04 * s]);
  k.box(0.08 * s, 0.06 * s, 0.16 * s, DARK, [0.1 * s, 0.03 * s, 0.04 * s]);
  k.cyl(0.22 * s, 0.26 * s, 0.28 * s, DHOTI, [0, 0.42 * s, 0]);
  k.cyl(0.2 * s, 0.18 * s, 0.36 * s, body, [0, 0.7 * s, 0]);
  k.box(0.34 * s, 0.1 * s, 0.16 * s, body, [-0.2 * s, 0.82 * s, 0]);
  k.box(0.34 * s, 0.1 * s, 0.16 * s, body, [0.2 * s, 0.82 * s, 0]);
  k.cyl(0.21 * s, 0.21 * s, 0.05 * s, GOLD, [0, 0.54 * s, 0]);
  k.ball(0.135 * s, SKIN, [0, 1.0 * s, 0.02 * s]);
  k.cyl(0.145 * s, 0.15 * s, 0.08 * s, trim, [0, 1.1 * s, 0]);
  k.ball(0.15 * s, trim, [0, 1.14 * s, -0.01 * s], [1.05, 0.55, 1.05]);
  return k;
}

function padati(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = footman(new Kit(), def.color, def.trim);
  // Conical helm and a short plume so the swordsman reads at a glance.
  k.cone(0.13, 0.16, STEEL, [0, 1.22, 0], undefined, 6);
  k.cone(0.035, 0.16, def.trim, [0, 1.36, -0.02]);
  // Round dhal shield on the left arm, sword raised in the right.
  k.cyl(0.26, 0.26, 0.055, BRONZE, [-0.3, 0.68, 0.08], [0, 0, Math.PI / 2], 12);
  k.cyl(0.18, 0.18, 0.03, def.color, [-0.33, 0.68, 0.08], [0, 0, Math.PI / 2], 12);
  k.ball(0.055, GOLD, [-0.34, 0.68, 0.08]);
  k.cyl(0.05, 0.05, 0.32, SKIN, [0.26, 0.72, 0.06], [0.55, 0, 0]);
  k.box(0.045, 0.62, 0.08, STEEL, [0.28, 1.05, 0.28], [0.5, 0, 0]);
  k.box(0.16, 0.035, 0.055, GOLD, [0.28, 0.82, 0.16], [0.5, 0, 0]);
  return k.build();
}

function dhanurdhara(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = footman(new Kit(), def.color, def.trim, 0.96);
  k.box(0.22, 0.05, 0.08, def.trim, [0, 1.08, 0.08]);
  // A tall bow held out in front, a nocked arrow, and a quiver of white-fletched shafts.
  k.arc(0.52, 0.028, Math.PI * 1.05, WOOD, [-0.18, 0.74, 0.24], [0, Math.PI / 2, Math.PI / 2]);
  k.box(0.012, 1.02, 0.012, IVORY, [-0.18, 0.74, 0.24]);
  k.cyl(0.012, 0.012, 0.55, WOOD, [-0.02, 0.74, 0.42], [Math.PI / 2, 0, 0], 5);
  k.cone(0.025, 0.08, STEEL, [-0.02, 0.74, 0.7], [Math.PI / 2, 0, 0], 5);
  k.cyl(0.075, 0.065, 0.48, BRONZE, [0.12, 0.8, -0.22], [0.35, 0, 0]);
  k.box(0.12, 0.1, 0.12, IVORY, [0.12, 1.06, -0.32], [0.35, 0, 0]);
  k.cyl(0.05, 0.05, 0.3, SKIN, [-0.22, 0.72, 0.12], [1.15, 0, 0]);
  return k.build();
}

function ashvarohi(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = new Kit();
  const horse = "#7a4b28";
  // Horse: barrel, neck, head, ears, four legs and a tail; a saddle cloth in the troop's colour.
  k.ball(0.28, horse, [0, 0.64, 0], [0.95, 0.92, 1.75]);
  k.cyl(0.11, 0.14, 0.46, horse, [0, 0.9, 0.44], [-0.7, 0, 0]);
  k.box(0.15, 0.17, 0.38, horse, [0, 1.06, 0.66], [0.32, 0, 0]);
  k.cone(0.035, 0.12, horse, [-0.05, 1.2, 0.58], [0.2, 0, -0.3], 5);
  k.cone(0.035, 0.12, horse, [0.05, 1.2, 0.58], [0.2, 0, 0.3], 5);
  k.box(0.04, 0.12, 0.2, DARK, [0, 1.1, 0.52], [0.3, 0, 0]);
  for (const [x, z] of [[-0.13, 0.32], [0.13, 0.32], [-0.13, -0.32], [0.13, -0.32]] as const) k.cyl(0.055, 0.042, 0.48, horse, [x, 0.24, z]);
  k.cyl(0.03, 0.065, 0.4, DARK, [0, 0.64, -0.54], [0.55, 0, 0]);
  k.box(0.54, 0.07, 0.5, def.color, [0, 0.9, -0.02]);
  k.box(0.56, 0.03, 0.52, GOLD, [0, 0.86, -0.02]);
  // Rider: torso, head, turban and a long lance with a tall pennant.
  k.cyl(0.15, 0.17, 0.38, def.color, [0, 1.12, -0.04]);
  k.ball(0.115, SKIN, [0, 1.38, -0.02]);
  k.ball(0.135, def.trim, [0, 1.47, -0.03], [1, 0.62, 1]);
  k.cyl(0.022, 0.022, 1.45, WOOD, [0.22, 1.28, 0.34], [1.12, 0, 0], 5);
  k.cone(0.04, 0.14, STEEL, [0.22, 1.58, 0.98], [1.12, 0, 0], 5);
  k.box(0.02, 0.22, 0.28, def.trim, [0.22, 1.42, 0.7], [1.12, 0, 0]);
  return k.build();
}

function gaja(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = new Kit();
  const hide = "#8d8a99";
  // War elephant: barrel body, four pillar legs, head with wide fanned ears, curled trunk and tusks.
  k.ball(0.52, hide, [0, 0.98, -0.05], [1.02, 0.94, 1.32]);
  for (const [x, z] of [[-0.28, 0.36], [0.28, 0.36], [-0.28, -0.44], [0.28, -0.44]] as const) k.cyl(0.14, 0.15, 0.62, hide, [x, 0.31, z]);
  k.ball(0.36, hide, [0, 1.2, 0.64]);
  k.ball(0.32, hide, [-0.4, 1.18, 0.52], [0.28, 1.2, 1.05]);
  k.ball(0.32, hide, [0.4, 1.18, 0.52], [0.28, 1.2, 1.05]);
  k.cyl(0.11, 0.13, 0.36, hide, [0, 0.92, 0.9], [0.5, 0, 0]);
  k.cyl(0.075, 0.105, 0.34, hide, [0, 0.62, 1.04], [0.15, 0, 0]);
  k.cyl(0.05, 0.075, 0.24, hide, [0, 0.4, 1.12], [-0.7, 0, 0]);
  k.cone(0.05, 0.48, IVORY, [-0.15, 0.88, 1.0], [1.22, 0, 0]);
  k.cone(0.05, 0.48, IVORY, [0.15, 0.88, 1.0], [1.22, 0, 0]);
  // Caparison: a red cloth with a gold border, a forehead plate, and the howdah with its canopy.
  k.box(1.0, 0.52, 0.9, "#b8322a", [0, 1.05, -0.08]);
  k.box(1.02, 0.06, 0.92, GOLD, [0, 0.8, -0.08]);
  k.box(0.32, 0.28, 0.045, GOLD, [0, 1.32, 0.96], [0.25, 0, 0]);
  k.box(0.64, 0.28, 0.58, def.trim, [0, 1.6, -0.08]);
  for (const [x, z] of [[-0.28, 0.18], [0.28, 0.18], [-0.28, -0.34], [0.28, -0.34]] as const) k.cyl(0.022, 0.022, 0.38, GOLD, [x, 1.9, z], undefined, 4);
  k.cone(0.52, 0.32, def.color, [0, 2.24, -0.08], undefined, 4);
  k.ball(0.065, GOLD, [0, 2.44, -0.08]);
  return k.build();
}

/** White-and-gold four-tusked Airavata: larger than gaja, gilded howdah, extra tusks. */
function mahagaja(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = new Kit();
  const hide = def.color;
  k.ball(0.58, hide, [0, 1.08, -0.05], [1.06, 0.96, 1.36]);
  for (const [x, z] of [[-0.32, 0.4], [0.32, 0.4], [-0.32, -0.48], [0.32, -0.48]] as const) k.cyl(0.16, 0.17, 0.68, hide, [x, 0.34, z]);
  k.ball(0.4, hide, [0, 1.32, 0.7]);
  k.ball(0.36, hide, [-0.46, 1.3, 0.56], [0.28, 1.22, 1.08]);
  k.ball(0.36, hide, [0.46, 1.3, 0.56], [0.28, 1.22, 1.08]);
  k.cyl(0.12, 0.14, 0.4, hide, [0, 1.02, 0.98], [0.5, 0, 0]);
  k.cyl(0.08, 0.115, 0.38, hide, [0, 0.68, 1.14], [0.15, 0, 0]);
  k.cyl(0.055, 0.08, 0.26, hide, [0, 0.44, 1.22], [-0.7, 0, 0]);
  k.cone(0.055, 0.56, IVORY, [-0.2, 0.96, 1.08], [1.18, 0, -0.12]);
  k.cone(0.055, 0.56, IVORY, [0.2, 0.96, 1.08], [1.18, 0, 0.12]);
  k.cone(0.04, 0.38, GOLD, [-0.1, 0.82, 1.12], [1.32, 0, -0.08]);
  k.cone(0.04, 0.38, GOLD, [0.1, 0.82, 1.12], [1.32, 0, 0.08]);
  k.box(1.12, 0.56, 0.98, def.trim, [0, 1.16, -0.08]);
  k.box(1.14, 0.07, 1.0, GOLD, [0, 0.88, -0.08]);
  k.box(0.36, 0.3, 0.05, GOLD, [0, 1.44, 1.04], [0.25, 0, 0]);
  k.box(0.72, 0.32, 0.64, GOLD, [0, 1.76, -0.08]);
  k.box(0.64, 0.08, 0.56, def.trim, [0, 1.94, -0.08]);
  for (const [x, z] of [[-0.3, 0.2], [0.3, 0.2], [-0.3, -0.36], [0.3, -0.36]] as const) k.cyl(0.026, 0.026, 0.42, GOLD, [x, 2.08, z], undefined, 4);
  k.cone(0.58, 0.34, GOLD, [0, 2.44, -0.08], undefined, 4);
  k.ball(0.075, IVORY, [0, 2.66, -0.08]);
  return k.build();
}

/** Violet-and-gold Vedic battle mystic with a glowing staff. */
function mantrika(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = footman(new Kit(), def.color, def.trim, 0.98);
  k.box(0.42, 0.72, 0.08, def.color, [0, 0.52, -0.16], [-0.12, 0, 0]);
  k.box(0.44, 0.06, 0.1, GOLD, [0, 0.22, -0.18], [-0.12, 0, 0]);
  k.cyl(0.16, 0.17, 0.1, GOLD, [0, 1.12, 0]);
  k.cone(0.08, 0.22, def.trim, [0, 1.28, -0.02], undefined, 6);
  k.cyl(0.028, 0.028, 1.28, WOOD, [0.28, 0.78, 0.12], [0.12, 0, 0], 6);
  k.ball(0.09, def.trim, [0.3, 1.44, 0.16]);
  k.ball(0.055, IVORY, [0.3, 1.44, 0.16]);
  k.cyl(0.05, 0.05, 0.28, SKIN, [0.22, 0.78, 0.1], [0.4, 0, 0]);
  k.cyl(0.05, 0.05, 0.26, SKIN, [-0.22, 0.7, 0.08], [0.2, 0, 0.3]);
  return k.build();
}

/** Sapphire-and-gold royal phalanx: kite shield, long spear, gold helm. */
function narayani(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = footman(new Kit(), def.color, def.trim, 1.04);
  k.cyl(0.14, 0.16, 0.12, GOLD, [0, 1.18, 0]);
  k.cone(0.12, 0.18, def.trim, [0, 1.32, 0], undefined, 6);
  k.box(0.08, 0.18, 0.04, GOLD, [0, 1.42, 0.02]);
  k.box(0.08, 0.62, 0.42, GOLD, [-0.34, 0.72, 0.1], [0, 0.15, 0]);
  k.box(0.05, 0.52, 0.34, def.color, [-0.38, 0.72, 0.1], [0, 0.15, 0]);
  k.ball(0.05, GOLD, [-0.4, 0.72, 0.1]);
  k.cyl(0.022, 0.022, 1.35, WOOD, [0.26, 0.95, 0.18], [0.18, 0, 0], 5);
  k.cone(0.045, 0.18, STEEL, [0.28, 1.64, 0.3], [0.18, 0, 0], 5);
  k.cyl(0.05, 0.05, 0.3, SKIN, [0.24, 0.78, 0.08], [0.45, 0, 0]);
  return k.build();
}

function vanara(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = new Kit();
  // Hunched monkey warrior: stocky legs, round body, pale face, big ears, long arms, curled tail, rock club.
  k.cyl(0.085, 0.07, 0.28, def.color, [-0.11, 0.14, 0]);
  k.cyl(0.085, 0.07, 0.28, def.color, [0.11, 0.14, 0]);
  k.ball(0.26, def.color, [0, 0.52, -0.02], [1.05, 1.08, 0.92]);
  k.ball(0.17, def.trim, [0, 0.5, 0.13], [1, 1.12, 0.62]);
  k.ball(0.18, def.color, [0, 0.9, 0.06]);
  k.ball(0.12, def.trim, [0, 0.86, 0.18], [1, 0.88, 0.72]);
  k.ball(0.08, def.trim, [-0.2, 0.96, 0.04]);
  k.ball(0.08, def.trim, [0.2, 0.96, 0.04]);
  k.cyl(0.055, 0.05, 0.48, def.color, [-0.3, 0.5, 0.06], [0, 0, 0.28]);
  k.cyl(0.055, 0.05, 0.44, def.color, [0.28, 0.64, 0.14], [0.85, 0, 0]);
  k.arc(0.26, 0.04, Math.PI * 1.55, def.color, [0, 0.52, -0.38], [0, Math.PI / 2, 0]);
  k.cyl(0.032, 0.032, 0.52, WOOD, [0.3, 0.9, 0.34], [0.85, 0, 0], 5);
  k.ball(0.15, "#7b7368", [0.3, 1.08, 0.52], [1.05, 0.95, 1.05], 6);
  return k.build();
}

/** Vanara engineer: saffron sash and headband, a timber beam across the back, a mallet in the right hand. */
function setuVanara(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = new Kit();
  k.cyl(0.085, 0.07, 0.3, def.color, [-0.11, 0.15, 0]);
  k.cyl(0.085, 0.07, 0.3, def.color, [0.11, 0.15, 0]);
  k.ball(0.24, def.color, [0, 0.54, -0.02], [1, 1.14, 0.9]);
  k.cyl(0.22, 0.25, 0.16, "#e87b28", [0, 0.38, 0]);
  k.cyl(0.235, 0.235, 0.045, GOLD, [0, 0.47, 0]);
  k.ball(0.17, def.color, [0, 0.94, 0.05]);
  k.ball(0.115, def.trim, [0, 0.9, 0.16], [1, 0.88, 0.72]);
  k.ball(0.07, def.trim, [-0.18, 0.98, 0.03]);
  k.ball(0.07, def.trim, [0.18, 0.98, 0.03]);
  k.cyl(0.165, 0.17, 0.05, "#e87b28", [0, 1.03, 0.04]);
  k.arc(0.24, 0.035, Math.PI * 1.45, def.color, [0, 0.5, -0.36], [0, Math.PI / 2, 0]);
  // The beam, with pale sawn ends and rope lashings.
  k.box(1.15, 0.14, 0.14, WOOD, [0, 0.8, -0.24], [0, 0, 0.2]);
  k.box(0.03, 0.12, 0.12, "#d9b27a", [-0.575, 0.683, -0.24], [0, 0, 0.2]);
  k.box(0.03, 0.12, 0.12, "#d9b27a", [0.575, 0.917, -0.24], [0, 0, 0.2]);
  k.box(0.05, 0.17, 0.17, DHOTI, [-0.25, 0.75, -0.24], [0, 0, 0.2]);
  k.box(0.05, 0.17, 0.17, DHOTI, [0.25, 0.85, -0.24], [0, 0, 0.2]);
  k.cyl(0.055, 0.05, 0.44, def.color, [-0.28, 0.54, 0.05], [0, 0, 0.28]);
  k.cyl(0.055, 0.05, 0.4, def.color, [0.27, 0.64, 0.14], [0.85, 0, 0]);
  k.cyl(0.028, 0.028, 0.5, BRONZE, [0.29, 0.88, 0.34], [0.6, 0, 0], 5);
  k.box(0.15, 0.17, 0.32, WOOD, [0.29, 1.08, 0.48], [0.6, 0, 0]);
  return k.build();
}

/** Fallback winged Garuda: gold eagle body, cream breast, spread wings. `setUnitModel("garuda", …)` replaces this. */
function garuda(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = new Kit();
  const plume = def.color;
  const cream = def.trim;
  k.ball(0.22, plume, [0, 0.38, 0.02], [1.05, 0.82, 1.42]);
  k.ball(0.15, cream, [0, 0.34, 0.16], [0.95, 0.78, 0.72]);
  k.ball(0.13, plume, [0, 0.54, 0.28]);
  k.cone(0.045, 0.18, GOLD, [0, 0.5, 0.44], [Math.PI / 2, 0, 0], 5);
  k.cone(0.035, 0.16, cream, [0, 0.7, 0.22], [-0.25, 0, 0], 5);
  k.ball(0.028, DARK, [-0.05, 0.56, 0.38]);
  k.ball(0.028, DARK, [0.05, 0.56, 0.38]);
  // Spread wings: inner gold vanes and cream primaries so the silhouette reads from the raid camera.
  k.box(0.78, 0.045, 0.3, plume, [-0.5, 0.44, -0.02], [0.08, 0.18, 0.22]);
  k.box(0.78, 0.045, 0.3, plume, [0.5, 0.44, -0.02], [0.08, -0.18, -0.22]);
  k.box(0.42, 0.03, 0.2, cream, [-0.86, 0.42, -0.1], [0.1, 0.28, 0.28]);
  k.box(0.42, 0.03, 0.2, cream, [0.86, 0.42, -0.1], [0.1, -0.28, -0.28]);
  k.box(0.18, 0.03, 0.36, plume, [0, 0.34, -0.4], [-0.35, 0, 0]);
  k.cyl(0.03, 0.025, 0.16, GOLD, [-0.07, 0.12, 0.08]);
  k.cyl(0.03, 0.025, 0.16, GOLD, [0.07, 0.12, 0.08]);
  return k.build();
}

/** A hero or a commander: a tall warrior with a gold crown and a cape, armed by fighting style. */
function champion(style: CommanderStyle, color: string, trim: string, crown: string): THREE.BufferGeometry {
  const s = style === "giant" ? 1.55 : 1.24;
  const k = footman(new Kit(), color, trim, s);
  // Gold mukuta, shoulder plates, a necklace, and a cape that widens the silhouette.
  k.cyl(0.12 * s, 0.15 * s, 0.16 * s, crown, [0, 1.16 * s, 0]);
  k.cone(0.1 * s, 0.28 * s, crown, [0, 1.36 * s, 0], undefined, 6);
  k.ball(0.035 * s, GOLD, [0, 1.52 * s, 0]);
  k.cyl(0.21 * s, 0.21 * s, 0.045 * s, crown, [0, 0.86 * s, 0]);
  k.box(0.16 * s, 0.08 * s, 0.2 * s, crown, [-0.24 * s, 0.9 * s, 0]);
  k.box(0.16 * s, 0.08 * s, 0.2 * s, crown, [0.24 * s, 0.9 * s, 0]);
  k.box(0.5 * s, 0.78 * s, 0.045 * s, trim, [0, 0.58 * s, -0.22 * s], [-0.14, 0, 0]);
  if (style === "bow") {
    k.arc(0.64 * s, 0.032 * s, Math.PI * 1.05, crown, [-0.22 * s, 0.76 * s, 0.24 * s], [0, Math.PI / 2, Math.PI / 2]);
    k.box(0.014 * s, 1.24 * s, 0.014 * s, IVORY, [-0.22 * s, 0.76 * s, 0.24 * s]);
    k.cyl(0.075 * s, 0.065 * s, 0.54 * s, BRONZE, [0.13 * s, 0.84 * s, -0.26 * s], [0.35, 0, 0]);
  } else if (style === "giant") {
    k.cyl(0.04 * s, 0.04 * s, 0.78 * s, WOOD, [0.3 * s, 0.9 * s, 0.24 * s], [0.5, 0, 0], 6);
    k.ball(0.2 * s, crown, [0.3 * s, 1.22 * s, 0.44 * s], [1, 1.18, 1]);
  } else {
    k.cyl(0.26 * s, 0.26 * s, 0.055 * s, crown, [-0.3 * s, 0.68 * s, 0.08 * s], [0, 0, Math.PI / 2], 12);
    k.box(0.055 * s, 0.7 * s, 0.09 * s, STEEL, [0.3 * s, 1.06 * s, 0.3 * s], [0.5, 0, 0]);
  }
  return k.build();
}

const TROOP_MODELS: Record<TroopId, (def: { color: string; trim: string }) => THREE.BufferGeometry> = {
  padati, dhanurdhara, ashvarohi, gaja, vanara, garuda,
  mahagaja, mantrika, narayani, setu_vanara: setuVanara,
};

/** Hover height of flying troops, in tiles above the ground. */
export const AIR_ALTITUDE = 2.4;

function modelHeight(id: TroopId | "hero" | "commander", giant = false): number {
  if (id === "mahagaja") return 1.85;
  if (id === "gaja") return 1.55;
  if (id === "ashvarohi") return 1.35;
  if (id === "garuda") return 1.18;
  if (id === "narayani") return 1.15;
  if (id === "vanara") return 0.95;
  if (id === "hero" || id === "commander") return giant ? 1.7 : 1.25;
  return 1.0;
}

/** Warm rim so a unit's outline lifts off the grass and sandstone. */
function applyRim(material: THREE.MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `{
        float ndv = saturate(dot(normalize(normal), normalize(vViewPosition)));
        float rim = pow(1.0 - ndv, 2.6);
        outgoingLight += vec3(1.0, 0.9, 0.68) * rim * 0.34;
      }
      #include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => "raid-unit-rim";
}

// --- Renderer ---------------------------------------------------------------------------------------

interface Pose {
  heading: number;
  x: number;
  y: number;
}

interface ModelSwap {
  geometry: THREE.BufferGeometry;
  material?: THREE.Material;
}

/** Turn `a` toward `b` by at most `step` radians, the short way round. */
function turnToward(a: number, b: number, step: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + Math.max(-step, Math.min(step, d));
}

export class Units3D {
  readonly group = new THREE.Group();
  private material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.1, flatShading: true });
  private plainMaterial = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.12, flatShading: true });
  private kinds = new Map<TroopId, THREE.InstancedMesh>();
  private corpseKinds = new Map<TroopId, THREE.InstancedMesh>();
  private heroCorpse: THREE.Mesh | null = null;
  private cmdCorpse: THREE.Mesh | null = null;
  private swaps = new Map<UnitModelKind, ModelSwap>();
  private ownedGeo = new Set<THREE.BufferGeometry>();
  private shadow: THREE.InstancedMesh;
  private airShadow: THREE.InstancedMesh;
  private shadowGeo = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
  private shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
  private airShadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false });
  private hero: { mesh: THREE.Mesh; key: string } | null = null;
  private commander: { mesh: THREE.Mesh; key: string } | null = null;
  private auraGeo = new THREE.RingGeometry(0.5, 0.68, 28).rotateX(-Math.PI / 2);
  private heroAura = new THREE.Mesh(this.auraGeo, new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.7, depthWrite: false }));
  private cmdAura = new THREE.Mesh(this.auraGeo, new THREE.MeshBasicMaterial({ color: 0xff7043, transparent: true, opacity: 0.6, depthWrite: false }));
  private bannerAura: THREE.InstancedMesh;
  private bannerAuraMat = new THREE.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });
  private poses = new Map<number, Pose>();
  private corpseHeadings = new Map<string, number>();
  private cmdPose: Pose = { heading: 0, x: 0, y: 0 };
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private sc = new THREE.Vector3();
  private col = new THREE.Color();
  private eu = new THREE.Euler(0, 0, 0, "YXZ");
  private lastTime = 0;
  /** Draw calls this renderer issues per frame (for the speed check): one per kind in use, plus shadows. */
  drawCalls = 0;
  /** Troops cast sun shadows as well as their soft blobs (one more shadow-pass draw per kind). */
  private castShadows = false;

  /** The materials every built-in troop, hero and commander is lit with. */
  get bodyMaterials(): THREE.Material[] {
    return [this.material, this.plainMaterial];
  }

  /** Sun shadows for troops. The blobs stay as contact shadows, lighter when the sun already draws one. */
  setCastShadows(on: boolean): void {
    this.castShadows = on;
    this.shadowMat.opacity = on ? 0.18 : 0.3;
    for (const m of this.kinds.values()) m.castShadow = on;
    for (const m of this.corpseKinds.values()) m.castShadow = on;
  }

  constructor() {
    applyRim(this.material);
    applyRim(this.plainMaterial);
    this.shadow = new THREE.InstancedMesh(this.shadowGeo, this.shadowMat, 64);
    this.shadow.renderOrder = 1;
    this.shadow.frustumCulled = false;
    this.airShadow = new THREE.InstancedMesh(this.shadowGeo, this.airShadowMat, 16);
    this.airShadow.renderOrder = 1;
    this.airShadow.frustumCulled = false;
    this.bannerAura = new THREE.InstancedMesh(this.auraGeo, this.bannerAuraMat, 16);
    this.bannerAura.renderOrder = 1;
    this.bannerAura.frustumCulled = false;
    this.bannerAura.count = 0;
    this.group.add(this.shadow, this.airShadow, this.heroAura, this.cmdAura, this.bannerAura);
  }

  /**
   * Replace a fallback silhouette with an external mesh (typically baked from a .glb).
   * The troop kind stays one instanced draw; hero and commander stay one mesh each.
   */
  setUnitModel(kind: UnitModelKind, geometry: THREE.BufferGeometry, material?: THREE.Material): void {
    this.swaps.set(kind, { geometry, material });
    if (kind === "hero" || kind === "commander") {
      const slot = this[kind];
      if (slot) {
        slot.mesh.geometry = geometry;
        slot.mesh.material = material ?? this.materialFor(geometry);
        slot.key = `swap:${kind}`;
      }
      const corpse = kind === "hero" ? this.heroCorpse : this.cmdCorpse;
      if (corpse) {
        corpse.geometry = geometry;
        corpse.material = material ?? this.materialFor(geometry);
      }
      return;
    }
    const mesh = this.kinds.get(kind);
    if (mesh) {
      const prev = mesh.geometry;
      mesh.geometry = geometry;
      mesh.material = material ?? this.materialFor(geometry);
      if (this.ownedGeo.has(prev)) {
        prev.dispose();
        this.ownedGeo.delete(prev);
      }
    }
    const corpse = this.corpseKinds.get(kind);
    if (corpse) {
      corpse.geometry = geometry;
      corpse.material = material ?? this.materialFor(geometry);
    }
  }

  private materialFor(geometry: THREE.BufferGeometry, override?: THREE.Material): THREE.Material {
    if (override) return override;
    return geometry.getAttribute("color") ? this.material : this.plainMaterial;
  }

  private troopGeometry(id: TroopId, color: string, trim: string): THREE.BufferGeometry {
    const swap = this.swaps.get(id);
    if (swap) return swap.geometry;
    const geo = TROOP_MODELS[id]({ color, trim });
    this.ownedGeo.add(geo);
    return geo;
  }

  /** Instanced mesh for a troop kind, grown (rebuilt) when the army outgrows it. */
  private kind(id: TroopId, color: string, trim: string, need: number): THREE.InstancedMesh {
    let m = this.kinds.get(id);
    if (m && m.instanceMatrix.count >= need) return m;
    const swap = this.swaps.get(id);
    const geo = m ? m.geometry : this.troopGeometry(id, color, trim);
    const mat = m ? m.material : this.materialFor(geo, swap?.material);
    if (m) {
      this.group.remove(m);
      m.dispose();
    }
    m = new THREE.InstancedMesh(geo, mat, Math.max(16, need * 2));
    m.frustumCulled = false;
    m.castShadow = this.castShadows;
    m.receiveShadow = false;
    m.setColorAt(0, this.col.setRGB(1, 1, 1));
    this.kinds.set(id, m);
    this.group.add(m);
    return m;
  }

  private placeShadows(n: number): void {
    if (this.shadow.instanceMatrix.count < n) {
      this.group.remove(this.shadow);
      this.shadow.dispose();
      this.shadow = new THREE.InstancedMesh(this.shadowGeo, this.shadowMat, n * 2);
      this.shadow.renderOrder = 1;
      this.shadow.frustumCulled = false;
      this.group.add(this.shadow);
    }
  }

  private placeAirShadows(n: number): void {
    if (this.airShadow.instanceMatrix.count < n) {
      this.group.remove(this.airShadow);
      this.airShadow.dispose();
      this.airShadow = new THREE.InstancedMesh(this.shadowGeo, this.airShadowMat, Math.max(8, n * 2));
      this.airShadow.renderOrder = 1;
      this.airShadow.frustumCulled = false;
      this.group.add(this.airShadow);
    }
  }

  private championMesh(slot: "hero" | "commander", style: CommanderStyle, color: string, trim: string, crown: string): THREE.Mesh {
    const swap = this.swaps.get(slot);
    const key = swap ? `swap:${slot}` : `${style}|${color}|${trim}|${crown}`;
    const cur = this[slot];
    if (cur && cur.key === key) return cur.mesh;
    if (cur) {
      this.group.remove(cur.mesh);
      if (this.ownedGeo.has(cur.mesh.geometry)) {
        cur.mesh.geometry.dispose();
        this.ownedGeo.delete(cur.mesh.geometry);
      }
    }
    const geo = swap?.geometry ?? champion(style, color, trim, crown);
    if (!swap) this.ownedGeo.add(geo);
    const mesh = new THREE.Mesh(geo, swap?.material ?? this.materialFor(geo));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this[slot] = { mesh, key };
    return mesh;
  }

  /** Where a unit faces: its target while fighting, else the way it is moving. */
  private pose(id: number, x: number, y: number, faceX: number | null, faceY: number | null, dt: number): Pose {
    let p = this.poses.get(id);
    if (!p) {
      p = { heading: Math.atan2(16 - x, 16 - y), x, y };
      this.poses.set(id, p);
    }
    const dx = x - p.x;
    const dy = y - p.y;
    let want: number | null = null;
    if (faceX !== null && faceY !== null) want = Math.atan2(faceX - x, faceY - y);
    else if (dx * dx + dy * dy > 1e-6) want = Math.atan2(dx, dy);
    if (want !== null) p.heading = turnToward(p.heading, want, dt * 9);
    p.x = x;
    p.y = y;
    return p;
  }

  /** Ground height under a point: banked slopes stand higher. */
  private lift(b: RaidBattle, x: number, y: number): number {
    return b.terrainAt(x, y) === TERRAIN_SLOPE ? SLOPE_LIFT : 0;
  }

  /** Walk bob, stride lean, and an attack lunge. Returns the height above the feet. */
  private gait(
    walkPhase: number,
    attacking: boolean,
    sinceBlow: number,
    interval: number,
    heavy: boolean,
  ): { bob: number; pitch: number; roll: number } {
    const stride = Math.sin(walkPhase);
    if (attacking) {
      const hit = Math.max(0, 1 - sinceBlow / 0.28);
      const windup = sinceBlow > interval * 0.62 ? -0.16 : 0;
      return { bob: hit * 0.04, pitch: windup + hit * (heavy ? 0.42 : 0.62), roll: hit * 0.08 };
    }
    return {
      bob: Math.abs(stride) * (heavy ? 0.12 : 0.2),
      pitch: 0.18 + stride * 0.05,
      roll: stride * (heavy ? 0.08 : 0.16),
    };
  }

  /** Hover bob, wing-flap roll, and a bank into the current heading. */
  private airGait(time: number, id: number, attacking: boolean, sinceBlow: number): { bob: number; pitch: number; roll: number } {
    const flap = Math.sin(time * 11 + id * 0.7);
    const hover = Math.sin(time * 2.4 + id) * 0.1;
    if (attacking) {
      const hit = Math.max(0, 1 - sinceBlow / 0.28);
      return { bob: hover + hit * 0.06, pitch: 0.12 + hit * 0.38, roll: flap * 0.18 };
    }
    return { bob: hover, pitch: 0.1 + flap * 0.04, roll: flap * 0.32 };
  }

  sync(b: RaidBattle, time: number, motion?: RaidMotionTracker): void {
    const dt = Math.max(0, Math.min(0.1, time - this.lastTime || 0));
    this.lastTime = time;
    const byKind = new Map<TroopId, Troop[]>();
    let hero: Troop | null = null;
    for (const t of b.troops) {
      if (t.heroId) hero = t;
      else {
        let list = byKind.get(t.def.id);
        if (!list) byKind.set(t.def.id, (list = []));
        list.push(t);
      }
    }
    const flyingCount = b.troops.filter((t) => t.def.flying).length;
    const shadowCount = b.troops.length + 1 - flyingCount;
    this.placeShadows(Math.max(1, shadowCount));
    this.placeAirShadows(Math.max(1, flyingCount));
    let si = 0;
    let ai = 0;
    let bi = 0;
    const bannerNeed = b.troops.filter((t) => t.bannerBoosted).length;
    if (this.bannerAura.instanceMatrix.count < Math.max(1, bannerNeed)) {
      this.group.remove(this.bannerAura);
      this.bannerAura.dispose();
      this.bannerAura = new THREE.InstancedMesh(this.auraGeo, this.bannerAuraMat, Math.max(16, bannerNeed * 2));
      this.bannerAura.renderOrder = 1;
      this.bannerAura.frustumCulled = false;
      this.group.add(this.bannerAura);
    }
    const alive = new Set<number>();
    this.drawCalls = 0;

    // Troop kinds: one instanced mesh each.
    for (const [id, m] of this.kinds) if (!byKind.has(id)) m.count = 0;
    for (const [id, list] of byKind) {
      const m = this.kind(id, list[0].def.color, list[0].def.trim, list.length);
      m.count = list.length;
      this.drawCalls++;
      list.forEach((t, i) => {
        alive.add(t.id);
        let fx = t.attacking && t.target ? t.target.x + t.target.size / 2 : null;
        let fy = t.attacking && t.target ? t.target.y + t.target.size / 2 : null;
        if (t.bridgeBuilding && t.bridgeTargetX !== undefined && t.bridgeTargetY !== undefined) {
          fx = t.bridgeTargetX + 0.5;
          fy = t.bridgeTargetY + 0.5;
        }
        const p = this.pose(t.id, t.x, t.y, fx, fy, dt);
        const ground = this.lift(b, t.x, t.y);
        const flying = !!t.def.flying;
        const live = isRaidMotionEnabled() && motion ? motion.troopPose(t) : null;
        const gait = flying
          ? this.airGait(time, t.id, t.attacking, t.sinceBlow)
          : t.bridgeBuilding
            ? { bob: 0, pitch: 0, roll: 0 }
            : this.gait(t.walkPhase, t.attacking, t.sinceBlow, t.def.interval, id === "gaja" || id === "mahagaja");
        const grow = Math.min(1, 0.4 + (t.spawnT ?? 1) * 0.6);
        const cloaked = (t.cloakedT ?? 0) > 0 && Math.sin(time * 16) < 0;
        const size = (id === "mahagaja" ? 1.18 : id === "gaja" ? 1.0 : id === "ashvarohi" ? 1.05 : flying ? 1.18 : 1.1) * grow * (cloaked ? 0 : 1);
        const h = modelHeight(id);
        const bank = flying ? Math.sin(p.heading) * 0.12 : 0;
        let bob = gait.bob;
        let pitch = gait.pitch;
        let roll = gait.roll + bank;
        let px = t.x;
        let pz = t.y;
        let sx = size;
        let sy = size;
        if (live) {
          bob = live.bob * h;
          pitch = live.lean;
          roll = live.roll + bank + (flying ? live.wing * 0.3 : 0);
          px = t.x + Math.sin(p.heading) * live.offsetX * h;
          pz = t.y + Math.cos(p.heading) * live.offsetX * h;
          sx = size * live.squashX;
          sy = size * live.squashY;
        }
        this.q.setFromEuler(this.eu.set(pitch, p.heading, roll, "YXZ"));
        const alt = flying ? AIR_ALTITUDE + bob : bob;
        this.m4.compose(this.v.set(px, ground + alt, pz), this.q, this.sc.set(sx, sy, sx));
        m.setMatrixAt(i, this.m4);
        const flash = t.hitFlash > 0 ? 1 + t.hitFlash * 1.2 : t.boosted ? 1.15 : 1;
        const stun = (t.stunT ?? 0) > 0 ? 0.72 : 1;
        const frost = (t.slowT ?? 0) > 0 ? 0.82 : 1;
        const glow = live && (id === "dhanurdhara" || id === "mantrika") ? 1 + live.draw * 0.22 : 1;
        m.setColorAt(i, this.col.setRGB(flash * frost * glow, flash * (t.hitFlash > 0 ? 0.75 : 1) * stun * glow, flash * (t.hitFlash > 0 ? 0.7 : 1) * (frost < 1 ? 1.15 : 1) * glow));
        const liftAmt = live ? Math.max(0, live.bob) : Math.max(0, gait.bob);
        const shrink = live ? 1 / (1 + liftAmt * 2.4) : 1;
        if (flying) {
          const r = t.def.radius * 0.85 * grow * shrink;
          this.m4.compose(this.v.set(t.x, 0.02, t.y), this.q.identity(), this.sc.set(r, 1, r));
          this.airShadow.setMatrixAt(ai++, this.m4);
        } else {
          const r = t.def.radius * (id === "mahagaja" ? 1.7 : id === "gaja" ? 1.6 : 1.5) * grow * shrink;
          this.m4.compose(this.v.set(t.x, ground + 0.03, t.y), this.q.identity(), this.sc.set(r, 1, r));
          this.shadow.setMatrixAt(si++, this.m4);
        }
        if (t.bannerBoosted && !cloaked) {
          const pulse = 1.05 + Math.sin(time * 6 + t.id) * 0.08;
          this.m4.compose(this.v.set(t.x, ground + 0.06, t.y), this.q.identity(), this.sc.setScalar(pulse));
          this.bannerAura.setMatrixAt(bi++, this.m4);
        }
      });
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    // Hero.
    if (hero && hero.heroDef) {
      const hd = hero.heroDef;
      const mesh = this.championMesh("hero", hd.style, hd.color, hd.trim, GOLD);
      const fx = hero.attacking && hero.target ? hero.target.x + hero.target.size / 2 : null;
      const fy = hero.attacking && hero.target ? hero.target.y + hero.target.size / 2 : null;
      const p = this.pose(hero.id, hero.x, hero.y, fx, fy, dt);
      alive.add(hero.id);
      const ground = this.lift(b, hero.x, hero.y);
      const live = isRaidMotionEnabled() && motion ? motion.troopPose(hero) : null;
      const gait = this.gait(hero.walkPhase, hero.attacking, hero.sinceBlow, hero.def.interval, hd.style === "giant");
      const cloaked = (hero.cloakedT ?? 0) > 0 && Math.sin(time * 16) < 0;
      mesh.visible = !cloaked;
      if (live) {
        const h = modelHeight("hero", hd.style === "giant");
        mesh.position.set(hero.x + Math.sin(p.heading) * live.offsetX * h, ground + live.bob * h, hero.y + Math.cos(p.heading) * live.offsetX * h);
        mesh.rotation.set(live.lean, p.heading, live.roll, "YXZ");
        mesh.scale.set(live.squashX, live.squashY, live.squashX);
      } else {
        mesh.position.set(hero.x, ground + gait.bob, hero.y);
        mesh.rotation.set(gait.pitch, p.heading, gait.roll, "YXZ");
        mesh.scale.set(1, 1, 1);
      }
      this.heroAura.visible = true;
      this.heroAura.position.set(hero.x, ground + 0.05, hero.y);
      const pulse = (hero.heroActiveT ?? 0) > 0 ? 1.3 + Math.sin(time * 10) * 0.15 : 1 + Math.sin(time * 3) * 0.05;
      this.heroAura.scale.setScalar(pulse);
      this.drawCalls += 3;
    } else {
      if (this.hero) this.hero.mesh.visible = false;
      this.heroAura.visible = false;
    }

    // Defending commander.
    const c: Commander = b.commander;
    const cm = this.championMesh("commander", c.def.style, c.def.color, c.def.trim, c.def.style === "giant" ? BRONZE : GOLD);
    cm.visible = !c.dead;
    this.cmdAura.visible = !c.dead;
    if (!c.dead) {
      const fx = c.attacking && c.target ? c.target.x : null;
      const fy = c.attacking && c.target ? c.target.y : null;
      const dx = c.x - this.cmdPose.x;
      const dy = c.y - this.cmdPose.y;
      const want: number | null = fx !== null && fy !== null ? Math.atan2(fx - c.x, fy - c.y) : dx * dx + dy * dy > 1e-6 ? Math.atan2(dx, dy) : null;
      if (want !== null) this.cmdPose.heading = turnToward(this.cmdPose.heading, want, dt * 7);
      this.cmdPose.x = c.x;
      this.cmdPose.y = c.y;
      const ground = this.lift(b, c.x, c.y);
      const live = isRaidMotionEnabled() && motion ? motion.commanderPose(c) : null;
      const gait = this.gait(c.walkPhase, c.attacking, c.sinceBlow, c.def.interval, c.def.style === "giant");
      if (live) {
        const h = modelHeight("commander", c.def.style === "giant");
        cm.position.set(c.x + Math.sin(this.cmdPose.heading) * live.offsetX * h, ground + live.bob * h, c.y + Math.cos(this.cmdPose.heading) * live.offsetX * h);
        cm.rotation.set(live.lean, this.cmdPose.heading, live.roll, "YXZ");
        cm.scale.set(live.squashX, live.squashY, live.squashX);
      } else {
        cm.position.set(c.x, ground + gait.bob, c.y);
        cm.rotation.set(gait.pitch, this.cmdPose.heading, gait.roll, "YXZ");
        cm.scale.set(1, 1, 1);
      }
      this.cmdAura.position.set(c.x, ground + 0.05, c.y);
      const s = (c.rageT > 0 ? 1.3 + Math.sin(time * 12) * 0.12 : 1) * (c.def.style === "giant" ? 1.4 : 1.15);
      this.cmdAura.scale.setScalar(s);
      this.drawCalls += 3;
    }

    // Shadows for hero and commander too.
    for (const u of [hero, c.dead ? null : c] as const) {
      if (!u) continue;
      const live = isRaidMotionEnabled() && motion
        ? (u === hero ? motion.troopPose(hero!) : motion.commanderPose(c))
        : null;
      const shrink = live ? 1 / (1 + Math.max(0, live.bob) * 2.4) : 1;
      const r = (u === hero ? 0.48 : c.def.style === "giant" ? 0.75 : 0.55) * shrink;
      this.m4.compose(this.v.set(u.x, this.lift(b, u.x, u.y) + 0.03, u.y), this.q.identity(), this.sc.set(r, 1, r));
      if (si < this.shadow.instanceMatrix.count) this.shadow.setMatrixAt(si++, this.m4);
    }
    this.shadow.count = si;
    this.shadow.instanceMatrix.needsUpdate = true;
    this.airShadow.count = ai;
    this.airShadow.instanceMatrix.needsUpdate = true;
    this.bannerAura.count = bi;
    this.bannerAura.instanceMatrix.needsUpdate = true;
    this.drawCalls += flyingCount > 0 ? 2 : 1;
    if (bi > 0) this.drawCalls++;

    for (const [id, p] of this.poses) {
      if (alive.has(id)) continue;
      this.corpseHeadings.set(`t:${id}`, p.heading);
      this.corpseHeadings.set(`hero:${id}`, p.heading);
      this.poses.delete(id);
    }
    this.syncCorpses(b, motion);
  }

  private corpseMesh(id: TroopId, color: string, trim: string, need: number): THREE.InstancedMesh {
    let m = this.corpseKinds.get(id);
    const live = this.kinds.get(id);
    const geo = live?.geometry ?? this.troopGeometry(id, color, trim);
    const mat = live?.material ?? this.materialFor(geo, this.swaps.get(id)?.material);
    if (m && m.instanceMatrix.count >= need && m.geometry === geo) return m;
    if (m) {
      this.group.remove(m);
      m.dispose();
    }
    m = new THREE.InstancedMesh(geo, mat, Math.max(8, need * 2));
    m.frustumCulled = false;
    m.castShadow = this.castShadows;
    m.setColorAt(0, this.col.setRGB(1, 1, 1));
    this.corpseKinds.set(id, m);
    this.group.add(m);
    return m;
  }

  private corpseKindOf(g: CorpseGhost): TroopId {
    if (g.troopId) return g.troopId;
    if (g.style === "bow") return "dhanurdhara";
    if (g.style === "giant") return "gaja";
    return "padati";
  }

  private syncCorpses(b: RaidBattle, motion?: RaidMotionTracker): void {
    for (const m of this.corpseKinds.values()) m.count = 0;
    if (this.heroCorpse) this.heroCorpse.visible = false;
    if (this.cmdCorpse) this.cmdCorpse.visible = false;
    if (!isRaidMotionEnabled() || !motion) return;
    const byKind = new Map<TroopId, CorpseGhost[]>();
    let heroGhost: CorpseGhost | null = null;
    let cmdGhost: CorpseGhost | null = null;
    const activeKeys = new Set<string>();
    for (const g of motion.corpses()) {
      activeKeys.add(g.key);
      if (g.kind === "hero") heroGhost = g;
      else if (g.kind === "commander") cmdGhost = g;
      else {
        const id = this.corpseKindOf(g);
        let list = byKind.get(id);
        if (!list) byKind.set(id, (list = []));
        list.push(g);
      }
    }
    for (const key of this.corpseHeadings.keys()) {
      if (!activeKeys.has(key)) this.corpseHeadings.delete(key);
    }
    for (const [id, list] of byKind) {
      const def = TROOPS[id];
      const mesh = this.corpseMesh(id, def.color, def.trim, list.length);
      mesh.count = list.length;
      this.drawCalls++;
      list.forEach((g, i) => this.placeCorpse(mesh, i, b, g, id));
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    if (heroGhost) {
      const mesh = this.ensureChampionCorpse("hero", heroGhost);
      this.placeChampionCorpse(mesh, b, heroGhost);
      this.drawCalls++;
    }
    if (cmdGhost) {
      const mesh = this.ensureChampionCorpse("commander", cmdGhost);
      this.placeChampionCorpse(mesh, b, cmdGhost);
      this.drawCalls++;
    }
  }

  private placeCorpse(mesh: THREE.InstancedMesh, i: number, b: RaidBattle, g: CorpseGhost, id: TroopId): void {
    const fall = corpsePose(g);
    const ground = this.lift(b, g.x, g.y);
    const drop = g.flying ? AIR_ALTITUDE * (1 - fall.drop) : 0;
    const heading = this.corpseHeadings.get(g.key) ?? Math.atan2(16 - g.x, 16 - g.y);
    const x = g.x - Math.sin(heading) * fall.slide;
    const z = g.y - Math.cos(heading) * fall.slide;
    const fade = Math.min(1, g.age / 0.1);
    this.q.setFromEuler(this.eu.set(g.pose.lean * (1 - fade) - fall.topple, heading, g.pose.roll * (1 - fade), "YXZ"));
    const s = (id === "mahagaja" ? 1.18 : id === "gaja" ? 1.0 : id === "ashvarohi" ? 1.05 : g.flying ? 1.18 : 1.1) * (0.55 + 0.45 * fall.alpha);
    this.m4.compose(this.v.set(x, ground + drop - fall.sink * 0.35, z), this.q, this.sc.set(s, s * (1 - fall.sink * 0.4), s));
    mesh.setMatrixAt(i, this.m4);
    const shade = 0.45 + 0.4 * fall.alpha;
    mesh.setColorAt(i, this.col.setRGB(shade, shade * 0.92, shade * 0.85));
  }

  private ensureChampionCorpse(slot: "hero" | "commander", g: CorpseGhost): THREE.Mesh {
    const cur = slot === "hero" ? this.heroCorpse : this.cmdCorpse;
    const src = this[slot];
    if (cur && src && cur.geometry === src.mesh.geometry) {
      cur.visible = true;
      return cur;
    }
    if (cur) {
      this.group.remove(cur);
    }
    const geo = src?.mesh.geometry ?? champion(g.style ?? "blade", "#c8b090", "#ffe0a0", GOLD);
    const mat = src?.mesh.material ?? this.materialFor(geo);
    const mesh = new THREE.Mesh(geo, mat);
    this.group.add(mesh);
    if (slot === "hero") this.heroCorpse = mesh;
    else this.cmdCorpse = mesh;
    return mesh;
  }

  private placeChampionCorpse(mesh: THREE.Mesh, b: RaidBattle, g: CorpseGhost): void {
    const fall = corpsePose(g);
    const ground = this.lift(b, g.x, g.y);
    const heading = g.kind === "commander" ? this.cmdPose.heading : (this.corpseHeadings.get(g.key) ?? Math.atan2(16 - g.x, 16 - g.y));
    const x = g.x - Math.sin(heading) * fall.slide;
    const z = g.y - Math.cos(heading) * fall.slide;
    mesh.visible = true;
    mesh.position.set(x, ground - fall.sink * 0.4, z);
    mesh.rotation.set(-fall.topple, heading, 0, "YXZ");
    const s = 0.55 + 0.45 * fall.alpha;
    mesh.scale.set(s, s * (1 - fall.sink * 0.4), s);
  }

  /** Forget everything for a new raid (models are kept; they depend only on the troop kind). */
  reset(): void {
    this.poses.clear();
    this.corpseHeadings.clear();
    for (const m of this.kinds.values()) m.count = 0;
    for (const m of this.corpseKinds.values()) m.count = 0;
    if (this.heroCorpse) this.heroCorpse.visible = false;
    if (this.cmdCorpse) this.cmdCorpse.visible = false;
    this.shadow.count = 0;
    this.airShadow.count = 0;
    this.bannerAura.count = 0;
  }

  debugDump(): Record<string, unknown> {
    const kinds: Record<string, unknown> = {};
    for (const [id, m] of this.kinds) {
      const mat = m.instanceMatrix.array;
      kinds[id] = {
        count: m.count,
        visible: m.visible,
        geo: m.geometry.getAttribute("position")?.count ?? 0,
        mat: (m.material as THREE.Material).type,
        color: !!(m.material as THREE.MeshStandardMaterial).vertexColors,
        m0: [mat[12], mat[13], mat[14], mat[0], mat[5], mat[10]],
      };
    }
    return {
      kinds,
      groupVisible: this.group.visible,
      groupChildren: this.group.children.length,
      hero: this.hero ? { visible: this.hero.mesh.visible, pos: this.hero.mesh.position.toArray(), scale: this.hero.mesh.scale.toArray() } : null,
      cmd: this.commander ? { visible: this.commander.mesh.visible, pos: this.commander.mesh.position.toArray(), scale: this.commander.mesh.scale.toArray() } : null,
      shadowCount: this.shadow.count,
    };
  }

  dispose(): void {
    for (const m of this.kinds.values()) {
      if (this.ownedGeo.has(m.geometry)) m.geometry.dispose();
      m.dispose();
    }
    this.kinds.clear();
    for (const m of this.corpseKinds.values()) m.dispose();
    this.corpseKinds.clear();
    this.heroCorpse = null;
    this.cmdCorpse = null;
    for (const slot of ["hero", "commander"] as const) {
      const cur = this[slot];
      if (cur && this.ownedGeo.has(cur.mesh.geometry)) cur.mesh.geometry.dispose();
      this[slot] = null;
    }
    this.ownedGeo.clear();
    this.shadow.dispose();
    this.airShadow.dispose();
    this.bannerAura.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.airShadowMat.dispose();
    this.bannerAuraMat.dispose();
    this.auraGeo.dispose();
    (this.heroAura.material as THREE.Material).dispose();
    (this.cmdAura.material as THREE.Material).dispose();
    this.material.dispose();
    this.plainMaterial.dispose();
  }
}

/** Previous name, kept so the 3D view can keep importing the unit drawer. */
export { Units3D as UnitRenderer };
