import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { RaidBattle } from "../src/raid/engine";
import { GRID } from "../src/raid/model";
import {
  bakeShading, buildField, buildingTint, ensureColors, finishPart, groundOcclusion, groundShade, paintSurface, RaidSurfaces,
  shadedBox, shadingRows, SURFACE_KINDS, SURFACES, worldUVs, type GroundScene, type SurfaceKind,
} from "../src/raid/surfaces3d";
import { Raid3DView } from "../src/raid/view3d";

const SIZES: Record<SurfaceKind, number> = {
  sandstone: 1024, granite: 512, plaster: 512, terracotta: 512, teak: 512, brass: 512, ground: 1024,
};

const attr = (geo: THREE.BufferGeometry, name: string) => geo.getAttribute(name) as THREE.BufferAttribute;

/** Average vertex brightness of the side faces between two heights. */
function sideLight(geo: THREE.BufferGeometry, from: number, to: number): number {
  const pos = attr(geo, "position");
  const nor = attr(geo, "normal");
  const col = attr(geo, "color");
  let sum = 0;
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(nor.getY(i)) > 0.5 || pos.getY(i) < from || pos.getY(i) > to) continue;
    sum += (col.getX(i) + col.getY(i) + col.getZ(i)) / 3;
    n++;
  }
  expect(n).toBeGreaterThan(0);
  return sum / n;
}

/** A wall block standing on the earth. */
const block = (h = 2): THREE.BufferGeometry => shadedBox(1, h, 1).translate(0, h / 2, 0);

describe("surface textures", () => {
  let surfaces: RaidSurfaces;
  beforeAll(() => {
    surfaces = new RaidSurfaces("high", 16);
  }, 60_000);
  afterAll(() => surfaces.dispose());

  it("makes map, normal and roughness for all seven surfaces at their full size", () => {
    expect([...SURFACE_KINDS].sort()).toEqual(Object.keys(SIZES).sort());
    for (const kind of SURFACE_KINDS) {
      const { map, normalMap, roughnessMap } = surfaces.sets[kind];
      for (const tex of [map, normalMap, roughnessMap]) {
        expect(tex.image.width).toBe(SIZES[kind]);
        expect(tex.image.height).toBe(SIZES[kind]);
        expect((tex.image.data as Uint8Array).length).toBe(SIZES[kind] ** 2 * 4);
      }
    }
    expect(new Set(surfaces.textures).size).toBe(21);
  });

  it("repeats, mipmaps, and marks only the albedo as sRGB", () => {
    for (const kind of SURFACE_KINDS) {
      const set = surfaces.sets[kind];
      for (const tex of [set.map, set.normalMap, set.roughnessMap]) {
        expect(tex.wrapS).toBe(THREE.RepeatWrapping);
        expect(tex.wrapT).toBe(THREE.RepeatWrapping);
        expect(tex.generateMipmaps).toBe(true);
        expect(tex.minFilter).toBe(THREE.LinearMipmapLinearFilter);
        expect(tex.magFilter).toBe(THREE.LinearFilter);
        expect(tex.repeat.x).toBeCloseTo(1 / SURFACES[kind].tile);
      }
      expect(set.map.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(set.normalMap.colorSpace).toBe(THREE.NoColorSpace);
      expect(set.roughnessMap.colorSpace).toBe(THREE.NoColorSpace);
    }
  });

  it("paints the same pixels every time", () => {
    for (const kind of SURFACE_KINDS) {
      const a = paintSurface(kind, 0.25);
      const b = paintSurface(kind, 0.25);
      for (const key of ["albedo", "normal", "rough"] as const) expect(Buffer.compare(a[key], b[key])).toBe(0);
    }
  });

  it.each(SURFACE_KINDS)("%s meets itself at its edges like any two neighbouring texels", (kind) => {
    const { size: n, albedo, normal } = paintSurface(kind, 0.5);
    for (const data of [albedo, normal]) {
      const step = (a: (k: number) => number, b: (k: number) => number): number => {
        let sum = 0;
        for (let k = 0; k < n; k++) sum += Math.abs(data[a(k) * 4] - data[b(k) * 4]) + Math.abs(data[a(k) * 4 + 1] - data[b(k) * 4 + 1]);
        return sum / n;
      };
      const across = (x: number) => step((y) => y * n + x, (y) => y * n + ((x + 1) % n));
      const up = (y: number) => step((x) => y * n + x, (x) => ((y + 1) % n) * n + x);
      for (const edge of [across, up]) {
        let inside = 0;
        for (let k = 0; k < n - 1; k++) inside = Math.max(inside, edge(k));
        expect(edge(n - 1)).toBeLessThanOrEqual(inside * 1.5 + 3);
      }
    }
  });

  it("keeps the albedo bright and varied, so material colours stay true", () => {
    for (const kind of SURFACE_KINDS) {
      const data = surfaces.sets[kind].map.image.data as Uint8Array;
      let sum = 0;
      let lo = 255;
      let hi = 0;
      for (let i = 1; i < data.length; i += 4) {
        sum += data[i];
        lo = Math.min(lo, data[i]);
        hi = Math.max(hi, data[i]);
      }
      expect(sum / (data.length / 4)).toBeGreaterThan(209); // 0.82 of full
      expect(hi - lo).toBeGreaterThan(12);
    }
  });

  it("keeps brass glossy and stone matte", () => {
    const range = (kind: SurfaceKind): [number, number] => {
      const data = surfaces.sets[kind].roughnessMap.image.data as Uint8Array;
      let lo = 1;
      let hi = 0;
      for (let i = 1; i < data.length; i += 4) {
        lo = Math.min(lo, data[i] / 255);
        hi = Math.max(hi, data[i] / 255);
      }
      return [lo, hi];
    };
    const [shiny, dull] = range("brass");
    expect(shiny * 0.36).toBeGreaterThanOrEqual(0.19);
    expect(dull * 0.42).toBeLessThanOrEqual(0.421);
    expect(dull - shiny).toBeGreaterThan(0.1);
    for (const kind of ["sandstone", "ground"] as const) expect(surfaces.sets[kind].roughMean).toBeGreaterThan(0.85);
  });
});

describe("quality tiers", () => {
  it("filters up to 4x on high, bounded by the GPU, and 1x on low", () => {
    const aniso = (s: RaidSurfaces) => new Set(s.textures.map((t) => t.anisotropy));
    expect(aniso(new RaidSurfaces("high", 16, 1 / 32))).toEqual(new Set([4]));
    expect(aniso(new RaidSurfaces("high", 2, 1 / 32))).toEqual(new Set([2]));
    expect(aniso(new RaidSurfaces("low", 16, 1 / 32))).toEqual(new Set([1]));
  });

  /** One material per surface, each with its own roughness. */
  const dress = (s: RaidSurfaces) => SURFACE_KINDS.map((kind, i) => {
    const roughness = 0.4 + i * 0.08;
    const mat = new THREE.MeshStandardMaterial({ roughness });
    s.apply(mat, kind);
    return { kind, mat, roughness };
  });
  const expectFull = (s: RaidSurfaces, worn: ReturnType<typeof dress>): void => {
    for (const { kind, mat, roughness } of worn) {
      expect(mat.map).toBe(s.sets[kind].map);
      expect(mat.normalMap).toBe(s.sets[kind].normalMap);
      expect(mat.normalScale.x).toBeCloseTo(SURFACES[kind].normalScale);
      expect(mat.roughnessMap).toBe(s.sets[kind].roughnessMap);
      expect(mat.roughness).toBe(roughness);
    }
  };
  const expectAlbedoOnly = (s: RaidSurfaces, worn: ReturnType<typeof dress>): void => {
    for (const { kind, mat, roughness } of worn) {
      expect(mat.map).toBe(s.sets[kind].map);
      expect(mat.normalMap).toBeNull();
      expect(mat.roughnessMap).toBeNull();
      expect(mat.roughness).toBeCloseTo(roughness * s.sets[kind].roughMean);
    }
  };

  it("binds albedo, normal and roughness maps on every surface on high", () => {
    const s = new RaidSurfaces("high", 16, 1 / 32);
    expectFull(s, dress(s));
  });

  it("binds only the albedo on every surface, brass included, on low", () => {
    const s = new RaidSurfaces("low", 16, 1 / 32);
    expectAlbedoOnly(s, dress(s));
  });

  it("steps down in place to the albedo alone, and back up", () => {
    const s = new RaidSurfaces("high", 16, 1 / 32);
    const worn = dress(s);
    const before = s.textures;
    const versions = before.map((t) => t.version);
    const compiled = worn.map(({ mat }) => mat.version);

    s.setQuality("low");
    s.textures.forEach((t, i) => {
      expect(t).toBe(before[i]);
      expect(t.anisotropy).toBe(1);
      expect(t.version).toBeGreaterThan(versions[i]); // re-uploaded, or the GPU would keep the old filter
    });
    expectAlbedoOnly(s, worn);
    // Recompiled, or the shader would keep sampling the maps it was built with.
    worn.forEach(({ mat }, i) => expect(mat.version).toBeGreaterThan(compiled[i]));

    s.setQuality("high");
    expectFull(s, worn);
  });

  it("disposes every texture exactly once", () => {
    const s = new RaidSurfaces("low", 1, 1 / 32);
    const mat = new THREE.MeshStandardMaterial();
    s.apply(mat, "granite");
    const freed = new Map<THREE.Texture, number>();
    for (const t of s.textures) t.addEventListener("dispose", () => freed.set(t, (freed.get(t) ?? 0) + 1));
    s.dispose();
    expect(freed.size).toBe(21);
    expect([...freed.values()].every((n) => n === 1)).toBe(true);
    expect([mat.map, mat.normalMap, mat.roughnessMap]).toEqual([null, null, null]);
  });
});

describe("world-scale UVs", () => {
  it("covers one UV unit per world unit on walls of any size", () => {
    for (const w of [0.5, 3]) {
      const geo = worldUVs(shadedBox(w, 1, w));
      const uv = attr(geo, "uv");
      const pos = attr(geo, "position");
      for (let i = 0; i < pos.count; i += 3) {
        for (const [a, b] of [[i, i + 1], [i + 1, i + 2]]) {
          const world = Math.hypot(pos.getX(a) - pos.getX(b), pos.getY(a) - pos.getY(b), pos.getZ(a) - pos.getZ(b));
          expect(Math.hypot(uv.getX(a) - uv.getX(b), uv.getY(a) - uv.getY(b))).toBeCloseTo(world);
        }
      }
    }
  });
});

describe("baked shading", () => {
  it("puts a vertex row at the foot and a thin lip at the top", () => {
    const rows = shadingRows(2);
    expect(rows[0]).toBe(0);
    expect(rows[rows.length - 1]).toBe(2);
    expect(rows[rows.length - 2]).toBeCloseTo(1.95);
  });

  it("darkens the foot of a wall and fades out within about a unit", () => {
    const geo = bakeShading(block());
    const foot = sideLight(geo, 0, 0.01);
    const low = sideLight(geo, 0.3, 0.4);
    const mid = sideLight(geo, 1.2, 1.7);
    expect(foot).toBeLessThan(low);
    expect(low).toBeLessThan(mid);
    expect(mid).toBeCloseTo(1, 1);
    expect(groundOcclusion(1.4)).toBe(0);
  });

  it("wears the top edge paler, unless an eave covers it, which darkens it instead", () => {
    const open = bakeShading(block());
    expect(sideLight(open, 1.99, 2)).toBeGreaterThan(sideLight(open, 1.2, 1.7));

    const self = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 2, 0.5));
    const eave = new THREE.Box3(new THREE.Vector3(-0.8, 2, -0.8), new THREE.Vector3(0.8, 2.1, 0.8));
    const covered = bakeShading(block(), { parts: [self, eave], self });
    expect(sideLight(covered, 1.99, 2)).toBeLessThan(sideLight(covered, 1.2, 1.4) * 0.75);
  });

  it("blackens stone near a cannon and leaves the far side clean", () => {
    const clean = bakeShading(block());
    const sooty = bakeShading(block(), { soot: [{ x: 0.5, y: 2, z: 0.5, radius: 0.8, strength: 0.7 }] });
    const pos = attr(clean, "position");
    let near = 0;
    for (let i = 0; i < pos.count; i++) {
      const d = Math.hypot(pos.getX(i) - 0.5, pos.getY(i) - 2, pos.getZ(i) - 0.5);
      const ratio = attr(sooty, "color").getX(i) / attr(clean, "color").getX(i);
      if (d < 0.01) {
        near++;
        expect(ratio).toBeLessThan(0.55);
      } else if (d > 0.8) expect(ratio).toBeCloseTo(1);
    }
    expect(near).toBeGreaterThan(0);
  });

  it("stains damp wall feet mossy, not the stone above", () => {
    const base = ensureColors(block());
    const finish = { id: 3, x: 5, y: 6, tint: 0 };
    for (const lanka of [false, true]) {
      const wet = attr(finishPart(base, { ...finish, lanka, damp: 1 }), "color");
      const pos = attr(base, "position");
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < 0.01) {
          expect(wet.getY(i)).toBeLessThan(0.8);
          expect(wet.getY(i)).toBeGreaterThan(wet.getX(i));
          expect(wet.getY(i)).toBeGreaterThan(wet.getZ(i));
        } else if (pos.getY(i) > 0.75) expect(wet.getY(i)).toBeCloseTo(1);
      }
    }
  });
});

describe("per-building tint", () => {
  it("is the same for the same building", () => {
    expect(buildingTint(12, 4, 9)).toEqual(buildingTint(12, 4, 9));
    const base = ensureColors(block());
    const f = { id: 12, x: 4, y: 9, lanka: false, tint: 1, damp: 0.5 };
    expect(attr(finishPart(base, f), "color").array).toEqual(attr(finishPart(base, f), "color").array);
  });

  it("differs subtly between buildings", () => {
    const seen = new Set<string>();
    let lo = 2;
    let hi = 0;
    for (let id = 0; id < 100; id++) {
      const tint = buildingTint(id, id % GRID, (id * 7) % GRID);
      seen.add(tint.map((c) => c.toFixed(4)).join());
      lo = Math.min(lo, ...tint);
      hi = Math.max(hi, ...tint);
    }
    expect(seen.size).toBeGreaterThan(95);
    expect(lo).toBeGreaterThanOrEqual(0.919);
    expect(hi).toBeLessThanOrEqual(1.081);
    expect(hi - lo).toBeGreaterThan(0.05);
  });

  it("leaves the shared template alone", () => {
    const base = ensureColors(block());
    finishPart(base, { id: 1, x: 2, y: 3, lanka: false, tint: 1, damp: 1 });
    expect(attr(base, "color").array.every((v) => v === 1)).toBe(true);
  });
});

describe("ground", () => {
  const open: GroundScene = { lanka: false, buildings: [], cannons: [], water: [] };
  const at = (scene: Partial<GroundScene>, x = 10.5, z = 10.5): [number, number, number] => {
    const rgb: [number, number, number] = [1, 1, 1];
    groundShade(x, z, { ...open, ...scene }, rgb);
    return rgb;
  };
  const here = [{ x: 10, y: 10, size: 1 }];

  it("darkens against buildings, cannons and water", () => {
    const [, plain] = at({});
    expect(at({ buildings: here })[1]).toBeLessThan(plain * 0.7);
    expect(at({ cannons: here })[1]).toBeLessThan(plain * 0.85);
    expect(at({ water: here })[1]).toBeLessThan(plain * 0.85);
    expect(at({ buildings: [{ x: 0, y: 0, size: 2 }] })).toEqual(at({}));
  });

  it("faces up, with the soil running on across tiles", () => {
    const geo = buildField(4, () => ({ color: 0xffffff, height: 0, shaded: true }), open);
    expect(geo.index!.count).toBe(16 * 24);
    const pos = attr(geo, "position");
    const uv = attr(geo, "uv");
    for (let i = 0; i < pos.count; i++) expect([uv.getX(i), uv.getY(i)]).toEqual([pos.getX(i), pos.getZ(i)]);
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, geo.index!.getX(k)));
    expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0);
  });
});

describe("the raid view", () => {
  /** The parts of the view these tests reach into. Without a page it builds its scene but never draws. */
  interface Inside {
    terrainGroup: THREE.Group;
    buildingGroup: THREE.Group;
    rebuildTerrain(b: RaidBattle, apron: Set<number>, lanka: boolean): void;
    buildBuildingMesh(bd: RaidBattle["buildings"][number], b: RaidBattle): unknown;
    clearGroup(g: THREE.Object3D): void;
    surfaces: RaidSurfaces | null;
  }

  function build(chapter: number): { view: Raid3DView; inside: Inside; battle: RaidBattle } {
    const view = new Raid3DView();
    const inside = view as unknown as Inside;
    const battle = new RaidBattle(chapter);
    inside.rebuildTerrain(battle, new Set(), chapter >= 7);
    for (const bd of battle.buildings) inside.buildBuildingMesh(bd, battle);
    return { view, inside, battle };
  }

  it.each([0, 5, 7, 9])("chapter %i gives every vertex-coloured mesh real colours", (chapter) => {
    const { view, inside } = build(chapter);
    let checked = 0;
    for (const root of [inside.terrainGroup, inside.buildingGroup]) {
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || !(mesh.material as THREE.Material).vertexColors) return;
        const color = mesh.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
        expect(color?.count).toBe(mesh.geometry.getAttribute("position").count);
        const values = color!.array as Float32Array;
        expect(values.every((v) => Number.isFinite(v) && v > 0 && v < 2)).toBe(true);
        expect((mesh.geometry.getAttribute("uv").array as Float32Array).every(Number.isFinite)).toBe(true);
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(20);
    view.dispose();
  });

  it("keeps surface textures when a fort is cleared, and frees everything on dispose", () => {
    const { view, inside } = build(0);
    const surfaces = new RaidSurfaces("low", 1, 1 / 32);
    inside.surfaces = surfaces;
    const freedTextures = new Set<THREE.Texture>();
    for (const t of surfaces.textures) t.addEventListener("dispose", () => freedTextures.add(t));
    const geos = new Set<THREE.BufferGeometry>();
    const freedGeos = new Set<THREE.BufferGeometry>();
    for (const root of [inside.terrainGroup, inside.buildingGroup]) {
      root.traverse((o) => {
        const geo = (o as THREE.Mesh).geometry;
        if (!geo || geos.has(geo)) return;
        geos.add(geo);
        geo.addEventListener("dispose", () => freedGeos.add(geo));
      });
    }

    inside.clearGroup(inside.buildingGroup);
    inside.clearGroup(inside.terrainGroup);
    expect(freedTextures.size).toBe(0);
    expect(freedGeos.size).toBeGreaterThan(0);

    view.dispose();
    expect(freedTextures.size).toBe(21);
    expect(freedGeos.size).toBe(geos.size);
  });
});
