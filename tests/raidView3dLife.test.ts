import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { settings } from "../src/engine/settings";
import { RaidBattle } from "../src/raid/engine";
import {
  bodySquash, buildHills, FLAG_LENGTH, HILLS_INNER, HILLS_MAX_HEIGHT, HILLS_ORDER, HILLS_OUTER, INNER_GRASS, INNER_STONE,
  RaidLife, SCATTER_REACH, scatterProps, SMOKE_ALPHA,
} from "../src/raid/life3d";
import { createSkyDomeMaterial, LANKA_MOOD, NORMAL_MOOD, SKY_DOME_ORDER, SKY_DOME_RADIUS } from "../src/raid/light3d";
import { GRID, TERRAIN_FLAT, TERRAIN_MOAT } from "../src/raid/model";
import { QUALITY_TIERS } from "../src/raid/quality3d";
import { Raid3DView } from "../src/raid/view3d";

const HIGH = QUALITY_TIERS.high.life;
const LOW = QUALITY_TIERS.low.life;
const MEADOW_Y = -0.04;

let lives: RaidLife[] = [];
beforeEach(() => { settings().reducedMotion = false; });
afterEach(() => {
  settings().reducedMotion = false;
  for (const l of lives) l.dispose();
  lives = [];
});

function open(chapter = 0): { life: RaidLife; b: RaidBattle } {
  const life = new RaidLife();
  lives.push(life);
  const b = new RaidBattle(chapter);
  life.reset(b, chapter >= 7);
  return { life, b };
}

function run(life: RaidLife, b: RaidBattle, seconds: number, each?: () => void): void {
  for (let t = 0; t < seconds; t += 1 / 30) {
    life.update(b, 1 / 30);
    each?.();
  }
}

function raze(b: RaidBattle, pick: (bd: RaidBattle["buildings"][number]) => boolean): number {
  const hit = b.buildings.filter(pick);
  for (const bd of hit) {
    bd.destroyed = true;
    bd.collapseT = 0;
  }
  return hit.length;
}

const matrices = (m: THREE.InstancedMesh): number[] => Array.from(m.instanceMatrix.array.slice(0, m.count * 16));
const lowest = (g: THREE.BufferGeometry): number => {
  g.computeBoundingBox();
  return g.boundingBox!.min.y;
};

/** Runs a material's shader hook on three's own standard shader. */
function compile(mat: THREE.Material) {
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  mat.onBeforeCompile(shader as never, null as never);
  return shader;
}

describe("quality tiers", () => {
  it("draws far less on low", () => {
    for (const key of ["dust", "embers", "smoke", "stones", "grass", "flags", "torches", "fires", "bridgeFlames"] as const) {
      expect(LOW[key]).toBeGreaterThan(0);
      expect(LOW[key]).toBeLessThanOrEqual(HIGH[key] / 2);
    }
    expect(HIGH.dust).toBeGreaterThanOrEqual(90);
    expect(HIGH.dust).toBeLessThanOrEqual(120);
    expect(LOW.dust).toBeGreaterThanOrEqual(20);
    expect(LOW.dust).toBeLessThanOrEqual(28);
    expect(LOW.waterFine).toBe(false);
  });

  it("adds at most ten draw calls and no lights", () => {
    const { life } = open();
    let meshes = 0;
    life.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
      expect((o as THREE.Light).isLight).toBeFalsy();
    });
    expect(meshes).toBeLessThanOrEqual(10);
  });

  it("steps down at once, in the middle of a battle", () => {
    const { life, b } = open(9);
    raze(b, () => true);
    b.bridgeBurn.fill(5);
    run(life, b, 8);
    for (let i = 0; i < 200; i++) life.spawnEmber(5, 5, 1);
    expect(life.embers.live).toBe(HIGH.embers);
    expect(life.smoke.live).toBeGreaterThan(LOW.smoke);
    expect(life.fires.count).toBe(HIGH.fires);

    life.setQuality("low");
    expect(life.dust.mesh.count).toBe(LOW.dust);
    expect(life.embers.mesh.count).toBe(LOW.embers);
    expect(life.smoke.mesh.count).toBe(LOW.smoke);
    expect(life.fires.count).toBe(LOW.fires);
    expect(life.stones.count).toBe(LOW.stones);
    expect(life.grass.count).toBe(LOW.grass);
    run(life, b, 2, () => {
      expect(life.embers.live).toBeLessThanOrEqual(LOW.embers);
      expect(life.smoke.live).toBeLessThanOrEqual(LOW.smoke);
      expect(life.fires.count).toBeLessThanOrEqual(LOW.fires);
    });
  });
});

describe("reduced motion", () => {
  it("stops the ambient clock, the flicker and the drift, and calms the flags", () => {
    const { life, b } = open();
    run(life, b, 1);
    const moving = life.stats;
    expect(moving.clock).toBeGreaterThan(0.9);
    expect([moving.wind, moving.flicker]).toEqual([1, 1]);

    settings().reducedMotion = true;
    life.update(b, 1 / 30);
    const dust = matrices(life.dust.mesh);
    run(life, b, 2);
    expect(life.stats.clock).toBe(moving.clock);
    expect(life.stats.flicker).toBe(0);
    expect(life.stats.wind).toBeLessThanOrEqual(0.25);
    expect(matrices(life.dust.mesh)).toEqual(dust);
  });

  it("throws no ambient embers, and thins and slows bursts", () => {
    settings().reducedMotion = true;
    const { life, b } = open();
    run(life, b, 3);
    expect(life.embers.live).toBe(0);
    for (let i = 0; i < 60; i++) life.spawnEmber(5, 5, 1);
    expect(life.embers.live).toBeGreaterThan(0);
    expect(life.embers.live).toBeLessThan(40);
    const from = life.embers.y[0];
    life.update(b, 0.1);
    expect(life.embers.y[0] - from).toBeLessThan(0.04);
  });

  it("makes smoke rise much more slowly", () => {
    const climb = (calm: boolean): number => {
      settings().reducedMotion = calm;
      const { life, b } = open();
      life.smoke.spawn(5, 0.35, 5, 0.5, 9, 1, 0);
      run(life, b, 1);
      return life.smoke.y[0] - 0.35;
    };
    expect(climb(true)).toBeLessThan(climb(false) * 0.3);
  });
});

describe("stones and grass", () => {
  const forts = Array.from({ length: 10 }, (_, chapter) => new RaidBattle(chapter));

  it("lie the same way for the same fort, and differently for another", () => {
    expect(scatterProps(new RaidBattle(3))).toEqual(scatterProps(new RaidBattle(3)));
    expect(scatterProps(forts[3])).not.toEqual(scatterProps(forts[4]));
  });

  it("stay off buildings, water, causeways and every tile a troop can land on", () => {
    for (const b of forts) {
      const { stones, grass } = scatterProps(b);
      expect([stones.length, grass.length]).toEqual([HIGH.stones, HIGH.grass]);
      for (const p of [...stones, ...grass]) {
        const onField = p.x >= 0 && p.z >= 0 && p.x < GRID && p.z < GRID;
        expect(onField).toBe(p.inner);
        expect(b.canDeploy(p.x, p.z)).toBe(false);
        if (!onField) {
          for (const v of [p.x, p.z]) {
            expect(v).toBeGreaterThanOrEqual(-SCATTER_REACH);
            expect(v).toBeLessThanOrEqual(GRID + SCATTER_REACH);
          }
          continue;
        }
        expect(b.terrainAt(p.x, p.z)).toBe(TERRAIN_FLAT);
        expect(b.buildings.some((bd) => p.x >= bd.x && p.x < bd.x + bd.size && p.z >= bd.y && p.z < bd.y + bd.size)).toBe(false);
      }
    }
  });

  it("stop short of the hills", () => {
    for (const b of forts) {
      const { stones, grass } = scatterProps(b);
      // Neither shape is wider than 1 at scale 1; a tuft of grass is under 0.25.
      for (const [list, wide] of [[stones, 1], [grass, 0.25]] as const) {
        for (const p of list) expect(Math.hypot(p.x - GRID / 2, p.z - GRID / 2) + p.scale * wide).toBeLessThan(HILLS_INNER);
      }
    }
  });

  it("are small wherever troops fight", () => {
    for (const b of forts) {
      const { stones, grass } = scatterProps(b);
      expect(stones.some((p) => p.inner)).toBe(true);
      for (const p of stones) if (p.inner) expect(p.scale).toBeLessThanOrEqual(INNER_STONE);
      for (const p of grass) if (p.inner) expect(p.scale).toBeLessThanOrEqual(INNER_GRASS);
    }
  });

  it("stand on the ground, with their feet buried", () => {
    const { life, b } = open();
    const props = scatterProps(b);
    for (const [mesh, list] of [[life.stones, props.stones], [life.grass, props.grass]] as const) {
      const foot = lowest(mesh.geometry);
      const m = new THREE.Matrix4();
      list.forEach((p, i) => {
        mesh.getMatrixAt(i, m);
        expect(m.elements[13]).toBe(0);
        expect(foot * p.scale).toBeLessThan(p.inner ? 0 : MEADOW_Y);
      });
    }
  });
});

describe("dust", () => {
  it("fills its budget, drifts, and stays over the field", () => {
    const { life, b } = open();
    run(life, b, 0.1);
    expect(life.dust.live).toBe(HIGH.dust);
    const before = matrices(life.dust.mesh);
    run(life, b, 40);
    expect(matrices(life.dust.mesh)).not.toEqual(before);
    for (let i = 0; i < life.dust.live; i++) {
      expect(life.dust.y[i]).toBeGreaterThan(0);
      for (const v of [life.dust.x[i], life.dust.z[i]]) {
        expect(v).toBeGreaterThan(-4);
        expect(v).toBeLessThan(GRID + 4);
      }
      expect(life.dust.tint.getW(i)).toBeLessThan(0.421);
    }
  });
});

describe("fires and embers", () => {
  it("lights torches that put out embers, within the pool", () => {
    const { life, b } = open(9);
    let seen = 0;
    run(life, b, 6, () => {
      seen = Math.max(seen, life.embers.live);
      expect(life.embers.live).toBeLessThanOrEqual(HIGH.embers);
      expect(life.embers.mesh.count).toBe(life.embers.live);
    });
    expect(life.fires.count).toBeGreaterThan(0);
    expect(seen).toBeGreaterThan(0);
  });

  it("always leaves room for bursts, and never overfills", () => {
    const { life, b } = open(9);
    raze(b, () => true);
    run(life, b, 10);
    const ambient = life.embers.live;
    expect(ambient).toBeLessThan(HIGH.embers);
    for (let i = 0; i < 500; i++) life.spawnEmber(10, 10, 2);
    expect(life.embers.live).toBe(HIGH.embers);
  });

  it("burns on causeways, and goes out with them", () => {
    const { life, b } = open();
    life.update(b, 1 / 30);
    const torches = life.fires.count;
    b.bridgeBurn[5 * GRID + 7] = 4;
    life.update(b, 1 / 30);
    expect(life.fires.count).toBe(torches + HIGH.bridgeFlames);
    b.bridgeBurn[5 * GRID + 7] = 0;
    life.update(b, 1 / 30);
    expect(life.fires.count).toBe(torches);
  });

  it("gives every fire its own phase", () => {
    const { life, b } = open(9);
    life.update(b, 1 / 30);
    const attr = life.fires.geometry.getAttribute("aFire");
    const phases = new Set<number>();
    for (let i = 0; i < life.fires.count; i++) phases.add(attr.getX(i));
    expect(phases.size).toBe(life.fires.count);
  });
});

describe("smoke", () => {
  it("rises only from ruins", () => {
    const { life, b } = open();
    run(life, b, 3);
    expect(life.smoke.live).toBe(0);

    expect(raze(b, (bd) => bd.kind === "rajmahal")).toBe(1);
    const core = b.buildings.find((bd) => bd.kind === "rajmahal")!;
    run(life, b, 6);
    expect(life.smoke.live).toBeGreaterThan(0);
    for (let i = 0; i < life.smoke.live; i++) {
      expect(life.smoke.y[i]).toBeGreaterThan(0.35);
      expect(Math.hypot(life.smoke.x[i] - core.x - core.size / 2, life.smoke.z[i] - core.y - core.size / 2)).toBeLessThan(core.size);
      expect(life.smoke.tint.getW(i)).toBeLessThan(SMOKE_ALPHA + 0.001);
    }
  });

  it("still stands over a large ruin half a minute later", () => {
    for (const q of ["high", "low"] as const) {
      const { life, b } = open();
      life.setQuality(q);
      raze(b, (bd) => bd.kind === "rajmahal");
      run(life, b, 15);
      let fewest = Infinity;
      let faintest = Infinity;
      run(life, b, 15, () => {
        let thickest = 0;
        for (let i = 0; i < life.smoke.live; i++) thickest = Math.max(thickest, life.smoke.tint.getW(i));
        fewest = Math.min(fewest, life.smoke.live);
        faintest = Math.min(faintest, thickest);
      });
      expect(fewest).toBeGreaterThanOrEqual(5);
      expect(faintest).toBeGreaterThan(0.4);
    }
  });

  it("keeps going, and stays within the pool when the whole fort is down", () => {
    for (const q of ["high", "low"] as const) {
      const { life, b } = open(9);
      life.setQuality(q);
      raze(b, () => true);
      run(life, b, 30, () => expect(life.smoke.live).toBeLessThanOrEqual(QUALITY_TIERS[q].life.smoke));
      expect(life.smoke.live).toBeGreaterThan(QUALITY_TIERS[q].life.smoke / 3);
    }
  });
});

describe("flags", () => {
  it("ripple in the vertex shader, pinned at the pole", () => {
    const { life, b } = open();
    const shader = compile(life.flags.material as THREE.Material);
    expect(shader.vertexShader).toContain("attribute float aPhase;");
    expect(shader.vertexShader).toContain("transformed.z += lifeFlagWave(position.x);");
    expect(shader.vertexShader).toContain("objectNormal = normalize(vec3((lifeFlagWave");
    expect(shader.vertexShader).toMatch(/return uWind \* pin \*/);

    const pos = life.flags.geometry.getAttribute("position");
    const xs = Array.from({ length: pos.count }, (_, i) => pos.getX(i));
    expect(Math.min(...xs)).toBeCloseTo(0);
    expect(Math.max(...xs)).toBeCloseTo(FLAG_LENGTH);

    const still = Array.from(pos.array);
    run(life, b, 0.5);
    expect(shader.uniforms.uLifeTime.value).toBeCloseTo(life.stats.clock);
    expect(shader.uniforms.uLifeTime.value).toBeGreaterThan(0.4);
    expect(Array.from(pos.array)).toEqual(still);
  });

  it("come down with their building", () => {
    const { life, b } = open();
    life.update(b, 1 / 30);
    const flying = life.stats.flags;
    expect(flying).toBeGreaterThan(0);
    raze(b, (bd) => bd.kind === "rajmahal");
    life.update(b, 1 / 30);
    expect(life.stats.flags).toBe(flying - 1);
  });

  it("follow the building as it flinches and falls", () => {
    const bd = new RaidBattle(0).buildings[0];
    bd.hitFlash = 0;
    expect(bodySquash(bd)).toBe(1);
    bd.hitFlash = 0.5;
    expect(bodySquash(bd)).toBeCloseTo(0.92);
    bd.destroyed = true;
    bd.collapseT = 0.225;
    expect(bodySquash(bd)).toBeCloseTo(0.25);
  });
});

describe("moat", () => {
  it("ripples with the ambient clock, per pixel on high and per vertex on low", () => {
    const { life, b } = open();
    const mat = new THREE.MeshStandardMaterial();
    life.dressWater(mat);
    expect(mat.defines).toHaveProperty("LIFE_WATER_FINE");
    expect(mat.defines).toHaveProperty("STANDARD");
    const shader = compile(mat);
    for (const piece of ["vMapUv = vLifeXZ", "transformedNormal = normalize(transformedNormal +"]) expect(shader.vertexShader).toContain(piece);
    for (const piece of ["texture2D(map, vLifeXZ", "normal = normalize(normal +", "totalEmissiveRadiance += uGlint"]) {
      expect(shader.fragmentShader).toContain(piece);
    }
    run(life, b, 1);
    expect(shader.uniforms.uLifeTime.value).toBeGreaterThan(0.9);

    const version = mat.version;
    life.setQuality("low");
    expect(mat.defines).not.toHaveProperty("LIFE_WATER_FINE");
    expect(mat.version).toBeGreaterThan(version);
    mat.dispose();
  });
});

describe.each([["normal", false, NORMAL_MOOD], ["lanka", true, LANKA_MOOD]] as const)("%s hills", (_name, lanka, mood) => {
  const geo = buildHills(lanka);
  const pos = geo.getAttribute("position");
  const col = geo.getAttribute("color");

  it("ring the meadow, standing on the ground", () => {
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      expect(r).toBeGreaterThanOrEqual(HILLS_INNER - 0.001);
      expect(r).toBeLessThanOrEqual(HILLS_OUTER + 0.001);
      expect(pos.getY(i)).toBeGreaterThanOrEqual(0);
      expect(pos.getY(i)).toBeLessThanOrEqual(HILLS_MAX_HEIGHT);
    }
  });

  it("face up, and fade to exactly the horizon colour at their feet", () => {
    const horizon = new THREE.Color(mood.horizon);
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < pos.count; i += 3) {
      v.forEach((p, k) => p.fromBufferAttribute(pos, i + k));
      expect(v[1].sub(v[0]).cross(v[2].sub(v[0])).y).toBeGreaterThan(0);
    }
    let feet = 0;
    for (let i = 0; i < pos.count; i++) {
      // Only the inner foot is clear, to fade in over the meadow. Everything else is solid.
      const inner = Math.hypot(pos.getX(i), pos.getZ(i)) < HILLS_INNER + 0.01;
      expect(col.getW(i)).toBe(inner ? 0 : 1);
      if (pos.getY(i) > 0) continue;
      feet++;
      expect(col.getX(i)).toBeCloseTo(horizon.r, 5);
      expect(col.getY(i)).toBeCloseTo(horizon.g, 5);
      expect(col.getZ(i)).toBeCloseTo(horizon.b, 5);
    }
    expect(feet).toBeGreaterThan(0);
  });
});

describe("hills in view", () => {
  interface Inside {
    camera: THREE.PerspectiveCamera;
    updateCamera(w: number, h: number, zoom: number, panX: number, panY: number): void;
  }
  const SCREENS = [[1280, 720], [844, 390], [768, 1024], [390, 844]] as const;

  /**
   * The dome is a 10-unit backdrop around the camera, smaller than the fort itself, so the hills cannot lie
   * inside it. What keeps them from clashing is that the dome has no depth and is drawn first.
   */
  it("are always drawn over the sky dome", () => {
    const { life } = open();
    const dome = createSkyDomeMaterial();
    expect([dome.depthTest, dome.depthWrite, dome.transparent]).toEqual([false, false, false]);
    const hills = life.hills.material as THREE.Material;
    expect([hills.depthTest, hills.depthWrite, hills.transparent]).toEqual([true, true, true]);
    expect(life.hills.renderOrder).toBe(HILLS_ORDER);
    expect(SKY_DOME_ORDER).toBeLessThan(HILLS_ORDER);
    // After RaidSky's ground haze (-2), before its standing haze (-1).
    expect(HILLS_ORDER).toBeGreaterThan(-2);
    expect(HILLS_ORDER).toBeLessThan(-1);
    dome.dispose();
  });

  it.each([[1280, 720], [844, 390]])("fill the upper corners of the %ix%i overview, well clear of the dust", (w, h) => {
    const view = new Raid3DView();
    const inside = view as unknown as Inside;
    const ray = new THREE.Raycaster();
    for (const chapter of [0, 7]) {
      const { life } = open(chapter);
      life.group.updateMatrixWorld(true);
      inside.updateCamera(w, h, 1, 0, 0);
      for (const side of [-1, 1]) {
        let tallest = 0;
        for (const x of [0.75, 0.85, 0.95]) {
          ray.setFromCamera(new THREE.Vector2(side * x, 0.95), inside.camera);
          const hit = ray.intersectObject(life.hills)[0];
          expect(hit).toBeDefined();
          tallest = Math.max(tallest, hit.point.y);
        }
        expect(tallest).toBeGreaterThan(1.5);
      }
    }
    view.dispose();
  });

  it("stay within the camera's reach, and never in front of the field", () => {
    const view = new Raid3DView();
    const inside = view as unknown as Inside;
    const p = new THREE.Vector3();
    expect(SKY_DOME_RADIUS).toBeGreaterThan(inside.camera.near);
    expect(SKY_DOME_RADIUS).toBeLessThan(inside.camera.far);
    for (const [w, h] of SCREENS) {
      for (const zoom of [1, 1.8]) {
        inside.updateCamera(w, h, zoom, 0, 0);
        const cam = inside.camera;
        const toView = cam.matrixWorld.clone().invert();
        for (let a = 0; a < 48; a++) {
          const angle = (a / 48) * Math.PI * 2;
          for (const y of [0, HILLS_MAX_HEIGHT]) {
            p.set(GRID / 2 + Math.cos(angle) * HILLS_OUTER, y, GRID / 2 + Math.sin(angle) * HILLS_OUTER).applyMatrix4(toView);
            expect(-p.z).toBeLessThan(cam.far);
          }
        }
        for (const x of [0, GRID / 2, GRID]) {
          for (const z of [0, GRID / 2, GRID]) {
            for (let t = 0; t < 1; t += 0.01) {
              p.set(x, 0, z).lerp(cam.position, t);
              if (Math.hypot(p.x - GRID / 2, p.z - GRID / 2) >= HILLS_INNER) expect(p.y).toBeGreaterThan(HILLS_MAX_HEIGHT);
            }
          }
        }
      }
    }
    view.dispose();
  });
});

describe("memory", () => {
  it("dresses one fort after another in the same buffers", () => {
    const { life } = open();
    const geos = life.group.children.map((o) => (o as THREE.Mesh).geometry);
    const buffers = [life.stones, life.grass, life.flags, life.masts].map((m) => m.instanceMatrix);
    life.reset(new RaidBattle(4), false);
    life.group.children.forEach((o, i) => expect((o as THREE.Mesh).geometry).toBe(geos[i]));
    [life.stones, life.grass, life.flags, life.masts].forEach((m, i) => expect(m.instanceMatrix).toBe(buffers[i]));
  });

  it("frees every geometry, material, texture and instance buffer", () => {
    const life = new RaidLife();
    const made = new Set<unknown>();
    const freed = new Set<unknown>();
    const watch = (o: THREE.EventDispatcher<{ dispose: object }>): void => {
      if (made.has(o)) return;
      made.add(o);
      o.addEventListener("dispose", () => freed.add(o));
    };
    for (const chapter of [0, 7]) {
      life.reset(new RaidBattle(chapter), chapter >= 7);
      life.group.traverse((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (!mesh.isMesh) return;
        watch(mesh.geometry as never);
        watch(mesh.material as never);
        if (mesh.isInstancedMesh) watch(mesh as never);
        const puff = (mesh.material as THREE.ShaderMaterial).uniforms?.uPuff;
        if (puff) watch(puff.value as never);
      });
    }
    // 10 geometries (two sets of hills), 8 materials, 8 instanced meshes and 1 texture.
    expect(made.size).toBe(27);
    life.dispose();
    expect(freed.size).toBe(made.size);
  });

  it("is freed with the view", () => {
    const view = new Raid3DView();
    let gone = false;
    view.life.stones.geometry.addEventListener("dispose", () => { gone = true; });
    view.dispose();
    expect(gone).toBe(true);
  });
});

it("covers forts both with and without a moat", () => {
  const wet = Array.from({ length: 10 }, (_, c) => new RaidBattle(c)).filter((b) => b.terrain.includes(TERRAIN_MOAT as never));
  expect(wet.length).toBeGreaterThan(0);
});
