/**
 * Raid units in 3D: chunky low-poly warriors, each troop kind one merged model drawn for every troop of that
 * kind in a single instanced draw call, with a soft blob shadow under each instead of a shadow-map pass.
 * The hero and the defending commander are one-off models built from the same kit.
 */
import * as THREE from "three";
import type { Commander, RaidBattle, Troop } from "./engine";
import { TERRAIN_SLOPE, type CommanderStyle, type TroopId } from "./model";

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

/** Legs, dhoti, torso, belt, head and turban shared by the foot troops. */
function footman(k: Kit, body: string, trim: string, s = 1): Kit {
  k.cyl(0.07 * s, 0.06 * s, 0.34 * s, SKIN, [-0.09 * s, 0.17 * s, 0]);
  k.cyl(0.07 * s, 0.06 * s, 0.34 * s, SKIN, [0.09 * s, 0.17 * s, 0]);
  k.cyl(0.2 * s, 0.24 * s, 0.26 * s, DHOTI, [0, 0.4 * s, 0]);
  k.cyl(0.19 * s, 0.17 * s, 0.34 * s, body, [0, 0.68 * s, 0]);
  k.cyl(0.2 * s, 0.2 * s, 0.05 * s, GOLD, [0, 0.53 * s, 0]);
  k.ball(0.13 * s, SKIN, [0, 0.97 * s, 0.01 * s]);
  k.ball(0.15 * s, trim, [0, 1.06 * s, -0.01 * s], [1, 0.62, 1]);
  return k;
}

function padati(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = footman(new Kit(), def.color, def.trim);
  // Round dhal shield on the left arm, sword raised in the right.
  k.cyl(0.2, 0.2, 0.05, BRONZE, [-0.25, 0.66, 0.06], [0, 0, Math.PI / 2], 12);
  k.ball(0.05, GOLD, [-0.28, 0.66, 0.06]);
  k.cyl(0.05, 0.05, 0.3, SKIN, [0.24, 0.7, 0.05], [0.6, 0, 0]);
  k.box(0.04, 0.5, 0.07, STEEL, [0.26, 0.98, 0.24], [0.55, 0, 0]);
  k.box(0.14, 0.03, 0.05, GOLD, [0.26, 0.8, 0.14], [0.55, 0, 0]);
  return k.build();
}

function dhanurdhara(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = footman(new Kit(), def.color, def.trim, 0.96);
  // A tall bow held out in front on the left, a quiver of white-fletched arrows on the back.
  k.arc(0.46, 0.025, Math.PI, WOOD, [-0.16, 0.7, 0.2], [0, Math.PI / 2, Math.PI / 2]);
  k.box(0.01, 0.9, 0.01, IVORY, [-0.16, 0.7, 0.2]);
  k.cyl(0.07, 0.06, 0.44, BRONZE, [0.1, 0.78, -0.2], [0.35, 0, 0]);
  k.box(0.1, 0.08, 0.1, IVORY, [0.1, 1.02, -0.28], [0.35, 0, 0]);
  k.cyl(0.05, 0.05, 0.28, SKIN, [-0.2, 0.7, 0.1], [1.2, 0, 0]);
  return k.build();
}

function ashvarohi(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = new Kit();
  const horse = "#7a4b28";
  // Horse: barrel, neck, head, four legs and a tail; a saddle cloth in the troop's colour.
  k.ball(0.26, horse, [0, 0.62, 0], [0.9, 0.9, 1.7]);
  k.cyl(0.1, 0.13, 0.42, horse, [0, 0.86, 0.42], [-0.7, 0, 0]);
  k.box(0.14, 0.16, 0.36, horse, [0, 1.02, 0.62], [0.35, 0, 0]);
  k.box(0.04, 0.12, 0.2, DARK, [0, 1.06, 0.5], [0.3, 0, 0]);
  for (const [x, z] of [[-0.12, 0.3], [0.12, 0.3], [-0.12, -0.3], [0.12, -0.3]] as const) k.cyl(0.05, 0.04, 0.46, horse, [x, 0.23, z]);
  k.cyl(0.03, 0.06, 0.36, DARK, [0, 0.62, -0.5], [0.6, 0, 0]);
  k.box(0.5, 0.06, 0.46, def.color, [0, 0.86, -0.02]);
  k.box(0.52, 0.03, 0.48, GOLD, [0, 0.83, -0.02]);
  // Rider: torso, head, turban and a long lance with a pennant.
  k.cyl(0.14, 0.16, 0.36, def.color, [0, 1.08, -0.04]);
  k.ball(0.11, SKIN, [0, 1.34, -0.03]);
  k.ball(0.13, def.trim, [0, 1.42, -0.04], [1, 0.6, 1]);
  k.cyl(0.02, 0.02, 1.3, WOOD, [0.2, 1.2, 0.3], [1.15, 0, 0], 5);
  k.cone(0.035, 0.12, STEEL, [0.2, 1.47, 0.89], [1.15, 0, 0], 5);
  k.box(0.02, 0.12, 0.18, def.trim, [0.2, 1.36, 0.66], [1.15, 0, 0]);
  return k.build();
}

function gaja(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = new Kit();
  const hide = "#8d8a99";
  // War elephant: barrel body, four pillar legs, head with fanned ears, curled trunk and tusks.
  k.ball(0.5, hide, [0, 0.95, -0.05], [1, 0.92, 1.3]);
  for (const [x, z] of [[-0.26, 0.34], [0.26, 0.34], [-0.26, -0.42], [0.26, -0.42]] as const) k.cyl(0.13, 0.14, 0.6, hide, [x, 0.3, z]);
  k.ball(0.34, hide, [0, 1.16, 0.62]);
  k.ball(0.26, hide, [-0.34, 1.16, 0.52], [0.35, 1.05, 0.95]);
  k.ball(0.26, hide, [0.34, 1.16, 0.52], [0.35, 1.05, 0.95]);
  k.cyl(0.1, 0.12, 0.34, hide, [0, 0.9, 0.86], [0.5, 0, 0]);
  k.cyl(0.07, 0.1, 0.32, hide, [0, 0.62, 0.98], [0.1, 0, 0]);
  k.cyl(0.05, 0.07, 0.2, hide, [0, 0.42, 1.04], [-0.6, 0, 0]);
  k.cone(0.045, 0.42, IVORY, [-0.14, 0.86, 0.96], [1.25, 0, 0]);
  k.cone(0.045, 0.42, IVORY, [0.14, 0.86, 0.96], [1.25, 0, 0]);
  // Caparison: a red cloth with a gold border, a forehead plate, and the howdah with its canopy.
  k.box(0.96, 0.5, 0.86, "#b8322a", [0, 1.02, -0.08]);
  k.box(0.98, 0.06, 0.88, GOLD, [0, 0.78, -0.08]);
  k.box(0.3, 0.26, 0.04, GOLD, [0, 1.28, 0.93], [0.25, 0, 0]);
  k.box(0.6, 0.26, 0.56, def.trim, [0, 1.56, -0.08]);
  for (const [x, z] of [[-0.26, 0.18], [0.26, 0.18], [-0.26, -0.34], [0.26, -0.34]] as const) k.cyl(0.02, 0.02, 0.36, GOLD, [x, 1.86, z], undefined, 4);
  k.cone(0.48, 0.3, def.color, [0, 2.18, -0.08], undefined, 4);
  k.ball(0.06, GOLD, [0, 2.36, -0.08]);
  return k.build();
}

function vanara(def: { color: string; trim: string }): THREE.BufferGeometry {
  const k = new Kit();
  // Hunched monkey warrior: stocky legs, round body, pale face and belly, long arms, curled tail, a rock-headed club.
  k.cyl(0.08, 0.07, 0.26, def.color, [-0.1, 0.13, 0]);
  k.cyl(0.08, 0.07, 0.26, def.color, [0.1, 0.13, 0]);
  k.ball(0.24, def.color, [0, 0.5, -0.02], [1, 1.05, 0.9]);
  k.ball(0.16, def.trim, [0, 0.48, 0.12], [1, 1.1, 0.6]);
  k.ball(0.17, def.color, [0, 0.86, 0.06]);
  k.ball(0.11, def.trim, [0, 0.83, 0.17], [1, 0.85, 0.7]);
  k.ball(0.06, def.trim, [-0.17, 0.92, 0.04]);
  k.ball(0.06, def.trim, [0.17, 0.92, 0.04]);
  k.cyl(0.05, 0.05, 0.44, def.color, [-0.27, 0.48, 0.06], [0, 0, 0.25]);
  k.cyl(0.05, 0.05, 0.4, def.color, [0.26, 0.62, 0.12], [0.8, 0, 0]);
  k.arc(0.2, 0.035, Math.PI * 1.4, def.color, [0, 0.5, -0.34], [0, Math.PI / 2, 0]);
  k.cyl(0.03, 0.03, 0.46, WOOD, [0.27, 0.86, 0.3], [0.8, 0, 0], 5);
  k.ball(0.12, "#7b7368", [0.27, 1.02, 0.46], [1, 0.9, 1], 6);
  return k.build();
}

/** A hero or a commander: a tall warrior with a gold crown and a cape, armed by fighting style. */
function champion(style: CommanderStyle, color: string, trim: string, crown: string): THREE.BufferGeometry {
  const s = style === "giant" ? 1.5 : 1.2;
  const k = footman(new Kit(), color, trim, s);
  // Gold mukuta in place of the turban, a necklace, a cape down the back.
  k.cyl(0.11 * s, 0.14 * s, 0.14 * s, crown, [0, 1.1 * s, 0]);
  k.cone(0.09 * s, 0.2 * s, crown, [0, 1.25 * s, 0], undefined, 6);
  k.cyl(0.2 * s, 0.2 * s, 0.04 * s, crown, [0, 0.84 * s, 0]);
  k.box(0.42 * s, 0.62 * s, 0.04 * s, trim, [0, 0.62 * s, -0.2 * s], [-0.12, 0, 0]);
  if (style === "bow") {
    k.arc(0.58 * s, 0.03 * s, Math.PI, crown, [-0.2 * s, 0.72 * s, 0.22 * s], [0, Math.PI / 2, Math.PI / 2]);
    k.box(0.012 * s, 1.14 * s, 0.012 * s, IVORY, [-0.2 * s, 0.72 * s, 0.22 * s]);
    k.cyl(0.07 * s, 0.06 * s, 0.5 * s, BRONZE, [0.12 * s, 0.8 * s, -0.24 * s], [0.35, 0, 0]);
  } else if (style === "giant") {
    k.cyl(0.035 * s, 0.035 * s, 0.7 * s, WOOD, [0.28 * s, 0.86 * s, 0.22 * s], [0.5, 0, 0], 6);
    k.ball(0.17 * s, crown, [0.28 * s, 1.16 * s, 0.4 * s], [1, 1.15, 1]);
  } else {
    k.cyl(0.22 * s, 0.22 * s, 0.05 * s, crown, [-0.26 * s, 0.66 * s, 0.06 * s], [0, 0, Math.PI / 2], 12);
    k.box(0.05 * s, 0.6 * s, 0.08 * s, STEEL, [0.27 * s, 1.0 * s, 0.26 * s], [0.55, 0, 0]);
  }
  return k.build();
}

const TROOP_MODELS: Record<TroopId, (def: { color: string; trim: string }) => THREE.BufferGeometry> = {
  padati, dhanurdhara, ashvarohi, gaja, vanara,
};

// --- Renderer ---------------------------------------------------------------------------------------

interface Pose {
  heading: number;
  x: number;
  y: number;
}

/** Turn `a` toward `b` by at most `step` radians, the short way round. */
function turnToward(a: number, b: number, step: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + Math.max(-step, Math.min(step, d));
}

export class UnitRenderer {
  readonly group = new THREE.Group();
  private material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08, flatShading: true });
  private kinds = new Map<TroopId, THREE.InstancedMesh>();
  private shadow: THREE.InstancedMesh;
  private shadowGeo = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
  private shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
  private hero: { mesh: THREE.Mesh; key: string } | null = null;
  private commander: { mesh: THREE.Mesh; key: string } | null = null;
  private auraGeo = new THREE.RingGeometry(0.5, 0.68, 28).rotateX(-Math.PI / 2);
  private heroAura = new THREE.Mesh(this.auraGeo, new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.7, depthWrite: false }));
  private cmdAura = new THREE.Mesh(this.auraGeo, new THREE.MeshBasicMaterial({ color: 0xff7043, transparent: true, opacity: 0.6, depthWrite: false }));
  private poses = new Map<number, Pose>();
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

  constructor() {
    this.shadow = new THREE.InstancedMesh(this.shadowGeo, this.shadowMat, 64);
    this.shadow.renderOrder = 1;
    this.shadow.frustumCulled = false;
    this.group.add(this.shadow, this.heroAura, this.cmdAura);
  }

  /** Instanced mesh for a troop kind, grown (rebuilt) when the army outgrows it. */
  private kind(id: TroopId, color: string, trim: string, need: number): THREE.InstancedMesh {
    let m = this.kinds.get(id);
    if (m && m.instanceMatrix.count >= need) return m;
    const geo = m ? m.geometry : TROOP_MODELS[id]({ color, trim });
    if (m) {
      this.group.remove(m);
      m.dispose();
    }
    m = new THREE.InstancedMesh(geo, this.material, Math.max(16, need * 2));
    m.frustumCulled = false;
    m.receiveShadow = true;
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

  private championMesh(slot: "hero" | "commander", style: CommanderStyle, color: string, trim: string, crown: string): THREE.Mesh {
    const key = `${style}|${color}|${trim}|${crown}`;
    const cur = this[slot];
    if (cur && cur.key === key) return cur.mesh;
    if (cur) {
      this.group.remove(cur.mesh);
      cur.mesh.geometry.dispose();
    }
    const mesh = new THREE.Mesh(champion(style, color, trim, crown), this.material);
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

  sync(b: RaidBattle, time: number): void {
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
    const shadowCount = b.troops.length + 1;
    this.placeShadows(shadowCount);
    let si = 0;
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
        const fx = t.attacking && t.target ? t.target.x + t.target.size / 2 : null;
        const fy = t.attacking && t.target ? t.target.y + t.target.size / 2 : null;
        const p = this.pose(t.id, t.x, t.y, fx, fy, dt);
        const ground = this.lift(b, t.x, t.y);
        const walking = !t.attacking;
        const bob = walking ? Math.abs(Math.sin(t.walkPhase)) * 0.09 : 0;
        // A forward lunge right after each blow, a slight lean while marching.
        const lunge = t.attacking ? Math.max(0, 1 - t.sinceBlow / 0.25) * 0.35 : 0.06;
        const grow = Math.min(1, 0.4 + (t.spawnT ?? 1) * 0.6);
        const cloaked = (t.cloakedT ?? 0) > 0 && Math.sin(time * 16) < 0;
        const size = (id === "gaja" ? 1.0 : id === "ashvarohi" ? 1.05 : 1.1) * grow * (cloaked ? 0 : 1);
        this.q.setFromEuler(this.eu.set(lunge, p.heading, 0, "YXZ"));
        this.m4.compose(this.v.set(t.x, ground + bob, t.y), this.q, this.sc.setScalar(size));
        m.setMatrixAt(i, this.m4);
        const flash = t.hitFlash > 0 ? 1 + t.hitFlash * 1.2 : t.boosted ? 1.15 : 1;
        m.setColorAt(i, this.col.setRGB(flash, flash * (t.hitFlash > 0 ? 0.75 : 1), flash * (t.hitFlash > 0 ? 0.7 : 1)));
        // Blob shadow.
        const r = t.def.radius * (id === "gaja" ? 1.6 : 1.5) * grow;
        this.m4.compose(this.v.set(t.x, ground + 0.03, t.y), this.q.identity(), this.sc.set(r, 1, r));
        this.shadow.setMatrixAt(si++, this.m4);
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
      const bob = !hero.attacking ? Math.abs(Math.sin(hero.walkPhase)) * 0.1 : 0;
      const lunge = hero.attacking ? Math.max(0, 1 - hero.sinceBlow / 0.25) * 0.3 : 0.05;
      const cloaked = (hero.cloakedT ?? 0) > 0 && Math.sin(time * 16) < 0;
      mesh.visible = !cloaked;
      mesh.position.set(hero.x, ground + bob, hero.y);
      mesh.rotation.set(lunge, p.heading, 0, "YXZ");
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
      const bob = !c.attacking ? Math.abs(Math.sin(c.walkPhase)) * 0.08 : 0;
      cm.position.set(c.x, ground + bob, c.y);
      cm.rotation.set(0, this.cmdPose.heading, 0, "YXZ");
      this.cmdAura.position.set(c.x, ground + 0.05, c.y);
      const s = (c.rageT > 0 ? 1.3 + Math.sin(time * 12) * 0.12 : 1) * (c.def.style === "giant" ? 1.4 : 1.15);
      this.cmdAura.scale.setScalar(s);
      this.drawCalls += 3;
    }

    // Shadows for hero and commander too.
    for (const u of [hero, c.dead ? null : c] as const) {
      if (!u) continue;
      const r = (u === hero ? 0.48 : c.def.style === "giant" ? 0.75 : 0.55);
      this.m4.compose(this.v.set(u.x, this.lift(b, u.x, u.y) + 0.03, u.y), this.q.identity(), this.sc.set(r, 1, r));
      if (si < this.shadow.instanceMatrix.count) this.shadow.setMatrixAt(si++, this.m4);
    }
    this.shadow.count = si;
    this.shadow.instanceMatrix.needsUpdate = true;
    this.drawCalls++;

    for (const id of this.poses.keys()) if (!alive.has(id)) this.poses.delete(id);
  }

  /** Forget everything for a new raid (models are kept; they depend only on the troop kind). */
  reset(): void {
    this.poses.clear();
    for (const m of this.kinds.values()) m.count = 0;
    this.shadow.count = 0;
  }

  dispose(): void {
    for (const m of this.kinds.values()) {
      m.geometry.dispose();
      m.dispose();
    }
    this.kinds.clear();
    for (const slot of ["hero", "commander"] as const) {
      const cur = this[slot];
      if (cur) cur.mesh.geometry.dispose();
      this[slot] = null;
    }
    this.shadow.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.auraGeo.dispose();
    (this.heroAura.material as THREE.Material).dispose();
    (this.cmdAura.material as THREE.Material).dispose();
    this.material.dispose();
  }
}
