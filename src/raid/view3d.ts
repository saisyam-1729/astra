/**
 * ASTRA — Vyuha War: Fortress Raid. Three.js 3D PBR Renderer.
 *
 * Renders the 24x24 isometric fortress simulation (RaidBattle) in real-time 3D with
 * ACES Filmic tone mapping, soft sun shadows, PBR sandstone/gold/bronze/water materials,
 * Kurukshetra vs. Lanka lighting moods, 3D arcing projectiles, and exact raycast picking.
 */
import * as THREE from "three";
import type { AlliedTurret, Building, RaidBattle, RaidEvent, Shot } from "./engine";
import { loadRaidUnitModels, raidGlbTroopsEnabled, RAID_UNIT_GLBS } from "./glbLoader";
import { fitShadowBox, RaidSky, sunDirection } from "./light3d";
import { detectQuality, FrameGovernor, pixelRatioFor, QUALITY_TIERS, type RaidQuality } from "./quality3d";
import {
  bakeShading, buildField, ensureColors, finishPart, RaidSurfaces, shadedBox, shadedCylinder, shadeGround, SURFACES, worldUVs, wrappedUVs,
  type Footprint, type GroundScene, type SootSource, type SurfaceKind,
} from "./surfaces3d";
import { AIR_ALTITUDE, Units3D } from "./units3d";
import { isRaidMotionEnabled, type RaidMotionTracker } from "./unitMotion";
import { settings } from "../engine/settings";
import {
  COMMANDER_GUARD,
  GRID,
  MANDIR_HEAL_RADIUS,
  SPELLS,
  STAMBHA_RADIUS,
  TERRAIN_BRIDGE,
  TERRAIN_MOAT,
  TERRAIN_SLOPE,
  TRIGGER_CAPTURE_RADIUS,
  turretAstraFor,
  type BuildingKind,
  type TurretAstra,
} from "./model";

const SLOPE_H = 0.44;
/** Pratibimba phantoms: their colour, and their size next to the tower they mirror. */
const PHANTOM_CYAN = 0x7ef0ff;
const PHANTOM_SCALE = 0.62;

/** Where fire and powder have blackened each building, in its own coordinates. */
const SOOT: Record<string, SootSource[]> = {
  shataghni: [{ x: 0, y: 0.62, z: 0, radius: 1.3, strength: 0.6 }],
  jwala_yantra: [{ x: 0, y: 0.6, z: 0, radius: 1.35, strength: 0.6 }],
  agni_kund: [{ x: 0, y: 1.1, z: 0, radius: 1.05, strength: 0.55 }],
  // Arrow slits
  dhanush_burj: [[0.76, 0.22], [0.22, 0.76], [0.58, 0.58]].map(([x, z]) => ({ x, y: 1.5, z, radius: 0.4, strength: 0.35 })),
  sahasra_burj: [[0.92, 0.2], [0.2, 0.92], [0.68, 0.68]].map(([x, z]) => ({ x, y: 2, z, radius: 0.4, strength: 0.35 })),
};
/** Scorched barrel ends, in the cannon's own coordinates: its muzzle points along +X. */
const MUZZLE: SootSource = { x: 1, y: 0.4, z: 0, radius: 0.6, strength: 0.7 };

/** Height of a building's HP bar above the ground. */
function hpBarHeight(kind: BuildingKind): number {
  switch (kind) {
    case "rajmahal": return 4.3;
    case "sahasra_burj": return 4.5;
    case "dhanush_burj": return 4.1;
    case "vayu_stambha": return 3.5;
    case "astra_turret": return 3.0;
    case "mandir": return 3.1;
    case "jwala_yantra": return 2.2;
    case "trigger_peetha": return 1.8;
    default: return 2.3;
  }
}

/** The 3D body of a Pratibimba phantom. All its geometry and materials are shared. */
interface PhantomEntry {
  group: THREE.Group;
  body: THREE.Group;
  turret?: THREE.Object3D;
  crystal?: THREE.Object3D;
  windRings?: THREE.Group;
}

interface BuildingEntry {
  group: THREE.Group;
  body: THREE.Group;
  rubble: THREE.Group;
  turret?: THREE.Object3D;
  crystal?: THREE.Object3D;
  cauldron?: THREE.Mesh;
  windRings?: THREE.Group;
  hexSigil: THREE.Mesh;
  statusRing: THREE.Mesh;
}

interface GeoPart {
  geo: THREE.BufferGeometry;
  mat: THREE.MeshStandardMaterial;
  castShadow: boolean;
}

interface BuildingTemplate {
  staticParts: GeoPart[];
  turretParts?: GeoPart[];
  crystalGeo?: THREE.BufferGeometry;
  cauldronGeo?: THREE.BufferGeometry;
}

/** Merge several BufferGeometries into one non-indexed BufferGeometry and dispose the inputs. */
function mergeGeos(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIdx = parts.map((g) => {
    const out = g.index ? g.toNonIndexed() : g;
    if (!out.getAttribute("normal")) out.computeVertexNormals();
    if (out !== g) g.dispose();
    return out;
  });
  let totalVerts = 0;
  for (const g of nonIdx) totalVerts += g.getAttribute("position").count;
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  // Parts without baked colours stay white: zeros would draw black.
  const color = new Float32Array(totalVerts * 3).fill(1);
  let offset = 0;
  for (const g of nonIdx) {
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const n = g.getAttribute("normal") as THREE.BufferAttribute;
    const t = g.getAttribute("uv") as THREE.BufferAttribute | undefined;
    pos.set(p.array as Float32Array, offset * 3);
    norm.set(n.array as Float32Array, offset * 3);
    if (t) uv.set(t.array as Float32Array, offset * 2);
    const c = g.getAttribute("color") as THREE.BufferAttribute | undefined;
    if (c) color.set(c.array as Float32Array, offset * 3);
    offset += p.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  merged.setAttribute("color", new THREE.BufferAttribute(color, 3));
  return merged;
}

/** 128×128 canvas texture, generated once. */
function canvasTexture(paint: (ctx: CanvasRenderingContext2D, n: number) => void): THREE.CanvasTexture {
  const n = 128;
  const canvas = document.createElement("canvas");
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext("2d")!;
  paint(ctx, n);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function paintWater(ctx: CanvasRenderingContext2D, n: number): void {
  const g = ctx.createLinearGradient(0, 0, n, n);
  g.addColorStop(0, "#1a6a9a");
  g.addColorStop(1, "#2f97c8");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, n, n);
  ctx.strokeStyle = "rgba(210, 244, 255, 0.82)";
  ctx.lineWidth = 2;
  for (let row = 0; row < 8; row++) {
    ctx.beginPath();
    for (let x = 0; x <= n; x += 4) {
      const y = 8 + row * 16 + Math.sin((x / n) * Math.PI * 4 + row) * 3.6;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.38)";
  for (let i = 0; i < 36; i++) ctx.fillRect((i * 19) % n, (i * 31) % n, 4, 1);
}

export class Raid3DView {
  readonly canvas: HTMLCanvasElement;
  available: boolean;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.5, 160);
  // Colours, angles and strengths come from the mood; see applyMood.
  private sun = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private sky: RaidSky | null = null;
  private qualityNow: RaidQuality = "high";
  /** Quality was chosen explicitly, so slow frames must not change it. */
  private qualityPinned = false;
  private governor = new FrameGovernor();
  private lastFrameAt = 0;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private worldGroup = new THREE.Group();
  private terrainGroup = new THREE.Group();
  private buildingGroup = new THREE.Group();
  private unitGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private phantomGroup = new THREE.Group();
  /** Phantom turrets on the field, by AlliedTurret id. */
  private phantoms = new Map<number, PhantomEntry>();
  private mirrorBursts: { x: number; z: number; life: number; max: number; spawn: boolean }[] = [];

  private buildingMap = new Map<number, BuildingEntry>();
  /** Troops, hero and commander: instanced low-poly models (units3d.ts). */
  readonly units = new Units3D();
  /** PBR textures of stone, timber, metal and soil. Made once with the renderer, freed only in dispose(). */
  private surfaces: RaidSurfaces | null = null;
  private texWater: THREE.CanvasTexture | null = null;
  private sharedTextures = new Set<THREE.Texture>();
  private burstGroup = new THREE.Group();
  private razed = new Set<number>();
  private zoneSeen = new Set<number>();
  private spellSeen: Record<string, number> | null = null;
  private hpSeen = new Map<number, number>();
  private debris: { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; life: number; scale: number }[] = [];
  private embers: { x: number; y: number; z: number; vy: number; life: number; max: number }[] = [];
  private mists: { mesh: THREE.Mesh; life: number; max: number; radius: number }[] = [];
  private bolt: THREE.Line | null = null;
  private boltLife = 0;
  private impacts: { x: number; z: number; astra: TurretAstra; life: number; max: number }[] = [];
  private debrisMesh: THREE.InstancedMesh | null = null;
  private emberMesh: THREE.InstancedMesh | null = null;
  private hpBack: THREE.InstancedMesh | null = null;
  private hpFill: THREE.InstancedMesh | null = null;
  private fxDummy = new THREE.Object3D();
  private hpColor = new THREE.Color();
  /** Third-person follow camera: wanted by the player, and how far it has blended in (0 = overview, 1 = follow). */
  followWanted = true;
  private followT = 0;
  private followAt: THREE.Vector3 | null = null;
  private followDir = new THREE.Vector3(1, 0, 1).normalize();
  private lastRenderTime = 0;
  private builtFor: RaidBattle | null = null;
  /** True once GLB loads have settled, or immediately when the troop GLB swap is skipped. */
  modelsReady = false;
  /** Last full-scene draw-call count, for capture. */
  sceneDraws = 0;
  private modelsLeft = 0;
  private strikeFx: { x: number; z: number; life: number; max: number; kind: string }[] = [];
  private strikeRingMesh: THREE.InstancedMesh | null = null;
  private strikeM4 = new THREE.Matrix4();
  private strikeQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private strikeV = new THREE.Vector3();
  private strikeS = new THREE.Vector3();
  private strikeCol = new THREE.Color();
  private terrainSig = "";
  private lankaMode: boolean | null = null;
  private width = 1;
  private height = 1;

  // Shared materials. Roughness is multiplied by the surface's roughness map: about 0.92 on average for stone,
  // timber and soil, 0.73 for metal.
  private matSand = new THREE.MeshStandardMaterial({ color: 0xe2c088, roughness: 0.92, metalness: 0.02 });
  private matSandDark = new THREE.MeshStandardMaterial({ color: 0xb99460, roughness: 0.95, metalness: 0.02 });
  private matWall = new THREE.MeshStandardMaterial({ color: 0xd4b686, roughness: 0.94, metalness: 0.02 });
  // Metals take their colour almost entirely from the sky they reflect; envMapIntensity applies because
  // applyMood gives them the environment map directly, so the mood's low envIntensity does not dim them.
  private matGold = new THREE.MeshStandardMaterial({ color: 0xffc652, roughness: 0.36, metalness: 0.96, envMapIntensity: 1.85 });
  private matBronze = new THREE.MeshStandardMaterial({ color: 0x8f6840, roughness: 0.42, metalness: 0.9, envMapIntensity: 1.6 });
  private matWood = new THREE.MeshStandardMaterial({ color: 0x6b3e1f, roughness: 0.92, metalness: 0.02 });
  private matRoof = new THREE.MeshStandardMaterial({ color: 0xc85528, roughness: 0.88, metalness: 0.02 });
  private matSaffron = new THREE.MeshStandardMaterial({ color: 0xe87b28, roughness: 0.86, metalness: 0.02 });
  private matStone = new THREE.MeshStandardMaterial({ color: 0x5c534c, roughness: 0.95, metalness: 0.04 });
  private matRubble = new THREE.MeshStandardMaterial({ color: 0x8f7c64, roughness: 1, metalness: 0.02 });
  private matViolet = new THREE.MeshStandardMaterial({ color: 0x63487c, roughness: 0.68, metalness: 0.12 });
  private matCrystal = new THREE.MeshStandardMaterial({
    color: 0xe6b8ff,
    emissive: 0x8a3dff,
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.35,
  });
  /** Hologram skin of every Pratibimba phantom; its glow is animated each frame. */
  private matPhantom = new THREE.MeshStandardMaterial({
    color: PHANTOM_CYAN, emissive: PHANTOM_CYAN, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.1,
    transparent: true, opacity: 0.45, depthWrite: false,
  });
  private matTurquoise = new THREE.MeshStandardMaterial({ color: 0x3cb8b0, roughness: 0.42, metalness: 0.42 });
  private matSilver = new THREE.MeshStandardMaterial({ color: 0xdde4ea, roughness: 0.36, metalness: 0.95, envMapIntensity: 1.55 });
  private matBrass = new THREE.MeshStandardMaterial({ color: 0xd2a04a, roughness: 0.42, metalness: 0.93, envMapIntensity: 1.7 });
  private matWater = new THREE.MeshStandardMaterial({
    color: 0x2c82b8,
    roughness: 0.18,
    metalness: 0.35,
    envMapIntensity: 1.35,
    transparent: true,
    opacity: 0.92,
  });
  /** Given the environment map directly, so each one's own envMapIntensity applies. */
  private reflective = [this.matGold, this.matBronze, this.matSilver, this.matBrass, this.matWater];
  private matSlope = new THREE.MeshStandardMaterial({ color: 0x748a48, roughness: 0.97, metalness: 0 });
  private matSlopeLanka = new THREE.MeshStandardMaterial({ color: 0x40623c, roughness: 0.97, metalness: 0 });
  private matPlank = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.02 });
  // Kept across terrain rebuilds: causeways come and go in battle, and new materials would recompile their shaders.
  private matMeadow = new THREE.MeshStandardMaterial({ roughness: 0.98, metalness: 0 });
  private matTile = new THREE.MeshStandardMaterial({ roughness: 0.97, metalness: 0 });
  private matLeaf = new THREE.MeshStandardMaterial({ roughness: 0.85 });

  /** Which surface each material wears. */
  private surfaceOf = new Map<THREE.MeshStandardMaterial, SurfaceKind>([
    [this.matSand, "sandstone"], [this.matSandDark, "sandstone"], [this.matWall, "sandstone"],
    [this.matStone, "granite"], [this.matRubble, "granite"],
    [this.matSaffron, "plaster"], [this.matViolet, "plaster"], [this.matTurquoise, "plaster"],
    [this.matRoof, "terracotta"],
    [this.matWood, "teak"], [this.matPlank, "teak"],
    [this.matGold, "brass"], [this.matBrass, "brass"], [this.matBronze, "brass"], [this.matSilver, "brass"],
    [this.matMeadow, "ground"], [this.matTile, "ground"], [this.matSlope, "ground"], [this.matSlopeLanka, "ground"],
  ]);

  /** Materials made once and shared by many meshes: never disposed with a mesh. */
  private shared = new Set<THREE.Material>();
  /** Geometries built once and shared across buildings/FX: never disposed with a mesh. */
  private sharedGeos = new Set<THREE.BufferGeometry>();
  private buildingTemplates = new Map<string, BuildingTemplate>();
  private rubbleGeoSmall: THREE.BufferGeometry | null = null;
  private rubbleGeoLarge: THREE.BufferGeometry | null = null;
  private ringGeos = new Map<number, THREE.BufferGeometry>();
  private fxSphereGeo: THREE.BufferGeometry | null = null;
  private fxRingGeo: THREE.BufferGeometry | null = null;
  private fxBoxGeo: THREE.BufferGeometry | null = null;
  private fxFlameGeo: THREE.BufferGeometry | null = null;
  private hexSigilGeo: THREE.BufferGeometry | null = null;
  /** Per-frame temporary geometries created inside fxGroup; disposed whenever that group is cleared. */
  private frameGeos: THREE.BufferGeometry[] = [];
  /** Cloned astra-turret crystal materials, freed on rebuild and dispose(). */
  private crystalClones: THREE.Material[] = [];
  private hexBursts: { x: number; z: number; life: number; max: number }[] = [];
  private gusts: { x: number; z: number; ox: number; oz: number; life: number; max: number }[] = [];
  private hexSeen = new Map<number, number>();
  private vayuShot = new Map<number, number>();

  /**
   * Effect materials and ring shapes, made once and kept: a material made and disposed every frame makes
   * three.js throw its shader away and compile it again on the next frame (about 25 ms a frame in battle).
   */
  private fxMats = new Map<string, THREE.Material>();
  private fxRings = new Map<string, THREE.BufferGeometry>();

  private fxMat(color: THREE.ColorRepresentation, opacity = 1, line = false): THREE.Material {
    const hex = new THREE.Color(color).getHex();
    const key = `${line ? "L" : "M"}${hex}|${opacity}`;
    let m = this.fxMats.get(key);
    if (!m) {
      const transparent = opacity < 1;
      m = line
        ? new THREE.LineBasicMaterial({ color: hex, transparent, opacity })
        : new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent, opacity });
      this.fxMats.set(key, m);
      this.shared.add(m);
    }
    return m;
  }

  private fxRing(inner: number, outer: number, segments: number): THREE.BufferGeometry {
    const key = `${inner.toFixed(3)}|${outer.toFixed(3)}|${segments}`;
    let g = this.fxRings.get(key);
    if (!g) {
      g = this.registerSharedGeo(new THREE.RingGeometry(inner, outer, segments));
      this.fxRings.set(key, g);
    }
    return g;
  }

  private registerSharedGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.sharedGeos.add(g);
    return g;
  }

  /** Detach every child of a group and free its GPU buffers (geometry, own materials and their textures). */
  private clearGroup(g: THREE.Object3D): void {
    for (const ch of [...g.children]) {
      g.remove(ch);
      this.disposeTree(ch);
    }
  }

  private trackFrameGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.frameGeos.push(g);
    return g;
  }

  /** Clear the per-frame FX group and free every temporary geometry allocated this frame. */
  private clearFxGroup(): void {
    this.clearGroup(this.fxGroup);
    for (const g of this.frameGeos) g.dispose();
    this.frameGeos.length = 0;
  }

  private disposeCrystalClones(): void {
    for (const mat of this.crystalClones) mat.dispose();
    this.crystalClones.length = 0;
  }

  private disposeTree(o: THREE.Object3D): void {
    o.traverse((n) => {
      const m = n as THREE.Mesh;
      if (m.geometry && !this.sharedGeos.has(m.geometry)) m.geometry.dispose();
      const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
      for (const mat of mats) {
        if (this.shared.has(mat)) continue;
        const map = (mat as THREE.MeshStandardMaterial).map;
        if (map && !this.sharedTextures.has(map)) map.dispose();
        mat.dispose();
      }
    });
  }

  constructor() {
    this.canvas = typeof document !== "undefined" ? document.createElement("canvas") : (null as unknown as HTMLCanvasElement);
    let ok = false;
    if (this.canvas) {
      try {
        const renderer = new THREE.WebGLRenderer({
          canvas: this.canvas,
          antialias: true,
          alpha: false,
          powerPreference: "high-performance",
        });
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer = renderer;
        ok = true;
      } catch {
        this.renderer = null;
      }
    }
    this.available = ok;
    for (const v of Object.values(this)) if (v instanceof THREE.Material) this.shared.add(v);
    // Every geometry drawn with these carries baked colours. Planks are tinted per instance instead.
    for (const mat of this.surfaceOf.keys()) mat.vertexColors = mat !== this.matPlank;
    if (!ok) return;
    // If the browser takes the GPU back, fall back to the 2D field rather than drawing black.
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.available = false;
    });

    this.sun.castShadow = true;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.sun.target.position.set(GRID / 2, 0, GRID / 2);
    this.scene.add(this.hemi);
    this.sky = new RaidSky(this.renderer!, this.scene);
    const choice = detectQuality();
    this.qualityPinned = choice.pinned;
    this.applyQuality(choice.quality);
    this.applyMood(false);

    this.worldGroup.add(this.terrainGroup);
    this.worldGroup.add(this.buildingGroup);
    this.worldGroup.add(this.unitGroup);
    this.worldGroup.add(this.units.group);
    this.worldGroup.add(this.fxGroup);
    this.worldGroup.add(this.phantomGroup);
    this.worldGroup.add(this.burstGroup);
    this.scene.add(this.worldGroup);
    this.buildTextures();
    // Loader and this call site share raidGlbTroopsEnabled() so modelsLeft accounting stays correct:
    // skipped loads (default desktop, compact/mobile, headless) must mark ready immediately.
    if (!raidGlbTroopsEnabled()) this.modelsReady = true;
    else {
      this.modelsLeft = Object.keys(RAID_UNIT_GLBS).length;
      loadRaidUnitModels((id, m) => {
        this.units.setUnitModel(id, m.geometry, m.material);
        this.modelsLeft = Math.max(0, this.modelsLeft - 1);
        if (this.modelsLeft === 0) this.modelsReady = true;
      });
      if (typeof window !== "undefined") window.setTimeout(() => { this.modelsReady = true; }, 6000);
    }
  }

  /** The surface textures and the moat's ripples, painted once. */
  private buildTextures(): void {
    this.surfaces = new RaidSurfaces(this.qualityNow, this.renderer!.capabilities.getMaxAnisotropy());
    for (const [mat, kind] of this.surfaceOf) this.surfaces.apply(mat, kind);
    for (const tex of this.surfaces.textures) this.sharedTextures.add(tex);
    this.texWater = canvasTexture(paintWater);
    this.texWater.repeat.set(1.4, 1.4);
    this.sharedTextures.add(this.texWater);
    this.matWater.map = this.texWater;
    this.matWater.color.setHex(0xffffff);
    this.matWater.needsUpdate = true;
  }

  private updateCamera(w: number, h: number, zoom: number, panX: number, panY: number): void {
    const aspect = Math.max(0.4, w / Math.max(1, h));
    if (Math.abs(this.camera.aspect - aspect) > 0.001) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    const cx = GRID / 2;
    const cz = GRID / 2;
    // Slight pan mapping from screen pixels to world XZ along isometric diagonal
    const panScale = 0.022 / Math.max(1, zoom);
    const tx = cx - (panX + panY) * panScale * 0.6;
    const tz = cz - (panY - panX) * panScale * 0.6;
    const fit = this.fitView(aspect);
    const z = Math.max(1, zoom);
    this.place(tx + fit.lift / z, tz + fit.lift / z, fit.dist / z);
    if (this.followT > 0.001 && this.followAt) this.blendFollow(z);
  }

  /** Whether the follow camera is on (or blending in): the overview's zoom and pan do not apply then. */
  get following(): boolean {
    return this.followT > 0.001 && this.followAt !== null;
  }

  /**
   * Blend from the overview toward a third-person view: low behind the followed unit, looking past it toward
   * the palace. Uses the pose render() last computed, so taps map to the same view that was drawn.
   */
  private blendFollow(zoom: number): void {
    const at = this.followAt!;
    const t = this.followT * this.followT * (3 - 2 * this.followT);
    const near = Math.max(1, zoom * 0.8);
    const back = 7 / near;
    const pos = new THREE.Vector3(at.x + this.followDir.x * back, 5.4 / near + 0.6, at.z + this.followDir.z * back);
    const look = new THREE.Vector3(at.x - this.followDir.x * 3.4, 0.5, at.z - this.followDir.z * 3.4);
    const overviewLook = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).multiplyScalar(10).add(this.camera.position);
    this.camera.position.lerp(pos, t);
    this.camera.lookAt(overviewLook.lerp(look, t));
    this.camera.updateMatrixWorld(true);
  }

  /** Who the follow camera tracks once the whole army is on the field: the hero, else the army's middle. */
  private updateFollow(b: RaidBattle, dt: number): void {
    let target: { x: number; y: number } | null = null;
    const allIn = b.stage === "battle" && b.troopsLeft === 0 && b.heroDeployed;
    if (this.followWanted && allIn && b.troops.length > 0) {
      if (b.hero && b.hero.hp > 0) target = b.hero;
      else {
        let x = 0;
        let y = 0;
        for (const t of b.troops) {
          x += t.x;
          y += t.y;
        }
        target = { x: x / b.troops.length, y: y / b.troops.length };
      }
    }
    if (target) {
      if (!this.followAt) this.followAt = new THREE.Vector3(target.x, 0, target.y);
      const k = Math.min(1, dt * 4);
      this.followAt.x += (target.x - this.followAt.x) * k;
      this.followAt.z += (target.y - this.followAt.z) * k;
      // Stand on the far side of the unit from the palace, so the fight is in front of the camera.
      const core = b.buildings.find((x) => x.kind === "rajmahal");
      const cx = core ? core.x + core.size / 2 : GRID / 2;
      const cz = core ? core.y + core.size / 2 : GRID / 2;
      const dir = new THREE.Vector3(this.followAt.x - cx, 0, this.followAt.z - cz);
      if (dir.lengthSq() > 0.5) this.followDir.lerp(dir.normalize(), Math.min(1, dt * 1.5)).normalize();
      this.followT = Math.min(1, this.followT + dt / 1.2);
    } else {
      this.followT = Math.max(0, this.followT - dt / 0.8);
      if (this.followT <= 0) this.followAt = null;
    }
  }

  private place(tx: number, tz: number, dist: number): void {
    this.camera.position.set(tx + dist * 0.66, dist * 0.78, tz + dist * 0.66);
    this.camera.lookAt(tx, 0.2, tz);
    // lookAt refreshes the world matrix before turning the camera: refresh it again so picking uses this frame's view.
    this.camera.updateMatrixWorld(true);
  }

  private fitCache = new Map<number, { dist: number; lift: number }>();

  /**
   * Camera distance and aim at zoom 1 that frame the whole field between the HUD above and the tray below:
   * as close as it fits, aimed so the field sits in the middle of that band.
   */
  private fitView(aspect: number): { dist: number; lift: number } {
    const key = Math.round(aspect * 100);
    const hit = this.fitCache.get(key);
    if (hit) return hit;
    const TOP = 0.82;
    const BOTTOM = -0.6;
    const corners = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(GRID, 0, 0), new THREE.Vector3(0, 0, GRID), new THREE.Vector3(GRID, 0, GRID)];
    const span = (d: number, lift: number) => {
      this.place(GRID / 2 + lift, GRID / 2 + lift, d);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of corners) {
        const v = c.clone().project(this.camera);
        x0 = Math.min(x0, v.x);
        x1 = Math.max(x1, v.x);
        y0 = Math.min(y0, v.y);
        y1 = Math.max(y1, v.y);
      }
      return { x0, x1, y0, y1 };
    };
    // Aim: moving the aim toward the camera raises the field on screen; centre it in the band.
    const liftFor = (d: number): number => {
      let lo = -GRID / 2;
      let hi = GRID / 2;
      for (let i = 0; i < 16; i++) {
        const mid = (lo + hi) / 2;
        const sp = span(d, mid);
        if ((sp.y0 + sp.y1) / 2 < (TOP + BOTTOM) / 2) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    };
    const fits = (d: number): boolean => {
      const sp = span(d, liftFor(d));
      return sp.x0 >= -0.95 && sp.x1 <= 0.95 && sp.y0 >= BOTTOM && sp.y1 <= TOP;
    };
    let lo = 8;
    let hi = 120;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid;
      else lo = mid;
    }
    const out = { dist: hi, lift: liftFor(hi) };
    this.fitCache.set(key, out);
    return out;
  }

  screenToTile(sx: number, sy: number, w: number, h: number, zoom: number, panX: number, panY: number): { x: number; y: number } {
    this.updateCamera(w, h, zoom, panX, panY);
    const ndc = new THREE.Vector2((sx / Math.max(1, w)) * 2 - 1, -(sy / Math.max(1, h)) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return { x: -1, y: -1 };
    return { x: hit.x, y: hit.z };
  }

  tileToScreen(tx: number, ty: number, z: number, w: number, h: number, zoom: number, panX: number, panY: number): { sx: number; sy: number } {
    this.updateCamera(w, h, zoom, panX, panY);
    const v = new THREE.Vector3(tx, z, ty).project(this.camera);
    return { sx: (v.x * 0.5 + 0.5) * w, sy: (-v.y * 0.5 + 0.5) * h };
  }

  private applyMood(lanka: boolean): void {
    if (this.lankaMode === lanka) return;
    this.lankaMode = lanka;
    const mood = this.sky!.setMood(lanka);
    for (const m of this.reflective) m.envMap = this.sky!.environment;
    this.renderer!.toneMappingExposure = mood.exposure;
    this.hemi.color.setHex(mood.hemiSky);
    this.hemi.groundColor.setHex(mood.hemiGround);
    this.hemi.intensity = mood.hemiIntensity;
    this.sun.color.setHex(mood.sunColor);
    this.sun.intensity = mood.sunIntensity;
    const target = this.sun.target.position;
    sunDirection(mood.sunElevation, this.sun.position).multiplyScalar(40).add(target);
    Object.assign(this.sun.shadow.camera, fitShadowBox(this.sun.position, target));
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  get quality(): RaidQuality {
    return this.qualityNow;
  }

  setQuality(q: RaidQuality): void {
    if (this.renderer && q !== this.qualityNow) this.applyQuality(q);
  }

  private applyQuality(q: RaidQuality): void {
    this.qualityNow = q;
    (globalThis as { __ASTRA_RAID_QUALITY_ACTIVE__?: RaidQuality }).__ASTRA_RAID_QUALITY_ACTIVE__ = q;
    const tier = QUALITY_TIERS[q];
    this.renderer!.setPixelRatio(pixelRatioFor(q, window.devicePixelRatio));
    const shadow = this.sun.shadow;
    shadow.mapSize.set(tier.shadowMapSize, tier.shadowMapSize);
    shadow.bias = tier.shadowBias;
    shadow.normalBias = tier.shadowNormalBias;
    // Three.js only reads mapSize when it creates the map, so drop the old one.
    shadow.map?.dispose();
    shadow.map = null;
    this.sky!.setHeightHaze(tier.heightHaze);
    this.units.setCastShadows(tier.troopShadows);
    this.surfaces?.setQuality(q);
    this.governor.reset();
  }

  /** Times the gap since the last frame, which includes the GPU's share, and steps down for good if it stays slow. */
  private watchFrameTime(): void {
    const now = performance.now();
    const gap = now - this.lastFrameAt;
    this.lastFrameAt = now;
    if (this.qualityNow === "high" && !this.qualityPinned && this.governor.sample(gap)) this.applyQuality("low");
  }

  /** Flickering flames on every burning causeway tile: an orange cone with a gold heart at three spots. */
  private drawBridgeFlames(b: RaidBattle, time: number): void {
    if (!this.fxFlameGeo) this.fxFlameGeo = this.registerSharedGeo(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0));
    const outer = this.fxMat(0xff6a1c, 0.8);
    const heart = this.fxMat(0xffd65c, 0.95);
    for (let idx = 0; idx < b.bridgeBurn.length; idx++) {
      if (b.bridgeBurn[idx] <= 0) continue;
      const x = idx % GRID;
      const y = Math.floor(idx / GRID);
      for (const [i, fx, fy] of [[0, 0.28, 0.3], [1, 0.74, 0.42], [2, 0.44, 0.76]] as const) {
        const ph = time * 11 + x * 2.3 + y * 3.7 + i * 2.1;
        const tall = 0.5 + 0.16 * Math.sin(ph);
        for (const [mat, size] of [[outer, 1], [heart, 0.6]] as const) {
          const m = new THREE.Mesh(this.fxFlameGeo, mat);
          m.scale.set(0.15 * size, tall * size, 0.15 * size);
          m.position.set(x + fx, 0.09, y + fy);
          m.rotation.z = Math.sin(ph * 0.7) * 0.16;
          this.fxGroup.add(m);
        }
      }
    }
  }

  private rebuildTerrain(b: RaidBattle, apron: Set<number>, lanka: boolean): void {
    this.clearGroup(this.terrainGroup);

    const isWater = (cell: number): boolean => b.terrain[cell] === TERRAIN_MOAT || b.terrain[cell] === TERRAIN_BRIDGE;
    const water: Footprint[] = [];
    for (let cell = 0; cell < GRID * GRID; cell++) {
      if (isWater(cell)) water.push({ x: cell % GRID, y: Math.floor(cell / GRID), size: 1 });
    }
    const ground: GroundScene = {
      lanka,
      buildings: b.buildings,
      cannons: b.buildings.filter((bd) => bd.kind === "shataghni" || bd.kind === "jwala_yantra"),
      water,
    };

    // Outer ground meadow. It reaches 48 from the centre, past where RaidSky's ground haze turns solid (46).
    // The ground colours are dusty: the soil texture is brighter than the grain it replaced.
    this.matMeadow.color.setHex(lanka ? 0x304d2f : 0x667c3c);
    const meadowGeo = new THREE.PlaneGeometry(GRID * 4, GRID * 4, 48, 48).rotateX(-Math.PI / 2).translate(GRID / 2, -0.04, GRID / 2);
    const outer = new THREE.Mesh(shadeGround(meadowGeo, { lanka, buildings: [], cannons: [], water: [] }), this.matMeadow);
    outer.receiveShadow = true;
    this.terrainGroup.add(outer);

    // The 24x24 battlefield: one mesh, one draw call
    const fieldGeo = buildField(GRID, (x, y) => {
      const cell = y * GRID + x;
      // The moat's bed lies just above the meadow and shows through the water; a causeway stands over its water.
      if (isWater(cell)) return { color: 0x1f4f73, height: -0.02, shaded: false };
      const even = (x + y) % 2 === 0;
      const color = apron.has(cell)
        ? lanka ? (even ? 0xbc9456 : 0xb48c50) : even ? 0xb4945f : 0xac8c59
        : lanka ? (even ? 0x42663e : 0x3e603a) : even ? 0x788f4a : 0x728846;
      return { color, height: 0, shaded: true };
    }, ground);
    const field = new THREE.Mesh(fieldGeo, this.matTile);
    field.receiveShadow = true;
    this.terrainGroup.add(field);

    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    const slopePositions: [number, number][] = [];
    const moatPositions: [number, number][] = [];
    const bridgePositions: [number, number][] = [];

    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const cell = y * GRID + x;
        const tk = b.terrain[cell];
        if (tk === TERRAIN_SLOPE) slopePositions.push([x, y]);
        else if (isWater(cell)) moatPositions.push([x, y]);
        if (tk === TERRAIN_BRIDGE) bridgePositions.push([x, y]);
      }
    }

    if (slopePositions.length > 0) {
      // Merged in place rather than instanced, so the soil runs on from block to block.
      const blocks = slopePositions.map(([x, y]) =>
        bakeShading(worldUVs(shadedBox(1, SLOPE_H, 1).translate(x + 0.5, SLOPE_H / 2, y + 0.5))));
      const slopes = new THREE.Mesh(mergeGeos(blocks), lanka ? this.matSlopeLanka : this.matSlope);
      slopes.castShadow = true;
      slopes.receiveShadow = true;
      this.terrainGroup.add(slopes);
    }
    if (moatPositions.length > 0) {
      const moatGeo = new THREE.BoxGeometry(1.0, 0.12, 1.0);
      const moatInst = new THREE.InstancedMesh(moatGeo, this.matWater, moatPositions.length);
      moatInst.receiveShadow = true;
      for (let i = 0; i < moatPositions.length; i++) {
        dummy.position.set(moatPositions[i][0] + 0.5, -0.05, moatPositions[i][1] + 0.5);
        dummy.updateMatrix();
        moatInst.setMatrixAt(i, dummy.matrix);
      }
      moatInst.instanceMatrix.needsUpdate = true;
      this.terrainGroup.add(moatInst);
    }
    if (bridgePositions.length > 0) {
      const PLANKS = 4;
      const planks = new THREE.InstancedMesh(worldUVs(new THREE.BoxGeometry(0.22, 0.05, 0.96), true), this.matPlank, bridgePositions.length * PLANKS);
      const beams = new THREE.InstancedMesh(ensureColors(worldUVs(new THREE.BoxGeometry(1, 0.06, 0.12), true)), this.matWood, bridgePositions.length * 2);
      planks.castShadow = true;
      planks.receiveShadow = true;
      bridgePositions.forEach(([x, y], i) => {
        // Causeways saved by Setu-Varuna carry a cool aqua sheen.
        const tones = b.bridgeSaved[y * GRID + x] === 1 ? [0x7fae9f, 0x6f9f94, 0x8fbcab] : [0xb98548, 0xa87439, 0xc49256];
        for (let p = 0; p < PLANKS; p++) {
          dummy.position.set(x + (p + 0.5) / PLANKS, 0.065, y + 0.5);
          dummy.updateMatrix();
          planks.setMatrixAt(i * PLANKS + p, dummy.matrix);
          planks.setColorAt(i * PLANKS + p, c.setHex(tones[(p + x + y * 2) % 3]));
        }
        for (let n = 0; n < 2; n++) {
          dummy.position.set(x + 0.5, 0.02, y + (n ? 0.81 : 0.19));
          dummy.updateMatrix();
          beams.setMatrixAt(i * 2 + n, dummy.matrix);
        }
      });
      planks.instanceMatrix.needsUpdate = true;
      if (planks.instanceColor) planks.instanceColor.needsUpdate = true;
      beams.instanceMatrix.needsUpdate = true;
      this.terrainGroup.add(planks, beams);
    }

    // Perimeter trees (tropical palms in Lanka, lush trees in Kurukshetra) via InstancedMesh
    const treeCount = 26;
    const trunkGeo = ensureColors(worldUVs(new THREE.CylinderGeometry(0.1, 0.15, 0.9, 6), true));
    const crownGeo = lanka ? new THREE.ConeGeometry(0.75, 0.5, 6) : new THREE.DodecahedronGeometry(0.55, 0);
    this.matLeaf.color.setHex(lanka ? 0x2e7d3b : 0x3c8a32);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, this.matWood, treeCount);
    const crownInst = new THREE.InstancedMesh(crownGeo, this.matLeaf, treeCount);
    trunkInst.castShadow = true;
    crownInst.castShadow = true;
    for (let i = 0; i < treeCount; i++) {
      const side = i % 4;
      const t = ((i * 37) % 100) / 100;
      const px = side === 0 ? -1.4 : side === 1 ? GRID + 1.4 : t * GRID;
      const pz = side === 2 ? -1.4 : side === 3 ? GRID + 1.4 : t * GRID;
      dummy.position.set(px, 0.45, pz);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(px, 1.05, pz);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    this.terrainGroup.add(trunkInst, crownInst);
  }

  /** Build and cache one merged-per-material geometry template per building kind. */
  private getBuildingTemplate(kind: string, s: number): BuildingTemplate {
    const cached = this.buildingTemplates.get(kind);
    if (cached) return cached;

    type Mat = THREE.MeshStandardMaterial;
    const isWood = (mat: Mat): boolean => this.surfaceOf.get(mat) === "teak";
    const tileOf = (mat: Mat): number => SURFACES[this.surfaceOf.get(mat) ?? "sandstone"].tile;
    const buckets = new Map<Mat, { geo: THREE.BufferGeometry; box: THREE.Box3 }[]>();
    /** `wrapped` geometry already has its world-scale UVs. */
    const addGeo = (mat: Mat, input: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, wrapped = false) => {
      if (rx) input.rotateX(rx);
      if (ry) input.rotateY(ry);
      if (rz) input.rotateZ(rz);
      if (x || y || z) input.translate(x, y, z);
      const geo = wrapped ? input : worldUVs(input, isWood(mat));
      geo.computeBoundingBox();
      let list = buckets.get(mat);
      if (!list) {
        list = [];
        buckets.set(mat, list);
      }
      list.push({ geo, box: geo.boundingBox! });
    };
    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: Mat) =>
      addGeo(mat, shadedBox(w, h, d), x, y, z);
    const addCyl = (rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, mat: Mat, ry = 0) => {
      // Up to eight sides read as flat faces, each textured on its own; beyond that the courses run round.
      const round = seg > 8;
      const geo = shadedCylinder(rt, rb, h, seg);
      addGeo(mat, round ? wrappedUVs(geo, Math.PI * (rt + rb), h, tileOf(mat), true) : geo, x, y, z, 0, ry, 0, round);
    };
    const addCone = (r: number, h: number, seg: number, x: number, y: number, z: number, mat: Mat, ry = 0) =>
      addGeo(mat, new THREE.ConeGeometry(r, h, seg), x, y, z, 0, ry, 0);
    const addDome = (r: number, x: number, y: number, z: number, mat: Mat, seg = 12) => {
      const dome = new THREE.SphereGeometry(r, seg, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
      addGeo(mat, wrappedUVs(dome, Math.PI * 2 * r, Math.PI * 0.58 * r, tileOf(mat), false), x, y, z, 0, 0, 0, true);
    };
    const turretPart = (mat: Mat, geos: THREE.BufferGeometry[], castShadow: boolean): GeoPart => {
      const baked = geos.map((g) => bakeShading(worldUVs(g, isWood(mat)), { grounded: false, metal: !isWood(mat), soot: [MUZZLE] }));
      return { geo: this.registerSharedGeo(mergeGeos(baked)), mat, castShadow };
    };

    let turretParts: GeoPart[] | undefined;
    let crystalGeo: THREE.BufferGeometry | undefined;
    let cauldronGeo: THREE.BufferGeometry | undefined;

    switch (kind) {
      case "rajmahal": {
        // Stepped sandstone jagati plinth & two stacked palace storeys
        addBox(s - 0.16, 0.36, s - 0.16, 0, 0.18, 0, this.matSandDark);
        addBox(s - 0.56, 0.96, s - 0.56, 0, 0.84, 0, this.matSand);
        addBox(s - 0.42, 0.14, s - 0.42, 0, 1.38, 0, this.matSandDark);
        addBox(s - 1.32, 0.68, s - 1.32, 0, 1.78, 0, this.matSand);
        addBox(s - 1.18, 0.12, s - 1.18, 0, 2.16, 0, this.matGold);
        // Central golden onion dome with lotus neck & kalasha finial
        addCyl(0.86, 0.94, 0.22, 12, 0, 2.30, 0, this.matSand);
        addDome(1.02, 0, 2.38, 0, this.matGold, 14);
        addCyl(0.14, 0.22, 0.22, 8, 0, 3.38, 0, this.matGold);
        addCone(0.16, 0.62, 8, 0, 3.74, 0, this.matGold);
        // Four corner chhatri kiosks (open 4-pillar pavilions + chhajja eaves + golden domes)
        for (const cx of [-1.32, 1.32]) {
          for (const cz of [-1.32, 1.32]) {
            addBox(0.68, 1.18, 0.68, cx, 0.95, cz, this.matSand);
            addBox(0.76, 0.1, 0.76, cx, 1.56, cz, this.matSandDark);
            for (const px of [-0.22, 0.22]) {
              for (const pz of [-0.22, 0.22]) {
                addCyl(0.045, 0.055, 0.52, 6, cx + px, 1.86, cz + pz, this.matSand);
              }
            }
            addBox(0.78, 0.08, 0.78, cx, 2.14, cz, this.matSandDark);
            addDome(0.36, cx, 2.18, cz, this.matGold, 10);
            addCone(0.07, 0.26, 6, cx, 2.62, cz, this.matGold);
          }
        }
        // Arched Torana ceremonial entrances on front (+Z and +X) faces
        for (const side of [0, 1]) {
          const isZ = side === 0;
          const ox = isZ ? 0 : s * 0.5 - 0.14;
          const oz = isZ ? s * 0.5 - 0.14 : 0;
          // Recessed dark doorway
          addBox(isZ ? 0.66 : 0.12, 0.72, isZ ? 0.12 : 0.66, ox, 0.72, oz, this.matStone);
          // Twin Torana pillars
          for (const off of [-0.46, 0.46]) {
            addCyl(0.08, 0.1, 1.08, 6, ox + (isZ ? off : 0.08), 0.90, oz + (isZ ? 0.08 : off), this.matSandDark);
          }
          // Carved Torana architrave beams & finials
          addBox(isZ ? 1.24 : 0.22, 0.16, isZ ? 0.22 : 1.24, ox + (isZ ? 0 : 0.08), 1.46, oz + (isZ ? 0.08 : 0), this.matRoof);
          addBox(isZ ? 1.44 : 0.18, 0.1, isZ ? 0.18 : 1.44, ox + (isZ ? 0 : 0.08), 1.62, oz + (isZ ? 0.08 : 0), this.matGold);
          addCone(0.14, 0.24, 6, ox + (isZ ? 0 : 0.08), 1.78, oz + (isZ ? 0.08 : 0), this.matGold);
        }
        break;
      }
      case "sahasra_burj": {
        // Multi-tiered golden-crested archery bastion.
        addCyl(1.18, 1.32, 0.32, 8, 0, 0.16, 0, this.matSandDark, Math.PI / 8);
        addCyl(1.02, 1.14, 1.05, 12, 0, 0.84, 0, this.matSand);
        addCyl(0.86, 0.98, 0.95, 12, 0, 1.82, 0, this.matSand);
        addCyl(0.7, 0.82, 0.82, 12, 0, 2.68, 0, this.matWall);
        for (const [ax, az] of [[0.92, 0.2], [0.2, 0.92], [-0.92, 0.18], [0.18, -0.92], [0.68, 0.68], [-0.66, 0.66]]) {
          addBox(0.08, 0.32, 0.08, ax, 1.9, az, this.matStone);
        }
        addCyl(0.96, 0.78, 0.2, 12, 0, 3.18, 0, this.matGold);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          addBox(0.16, 0.22, 0.16, Math.cos(a) * 0.82, 3.38, Math.sin(a) * 0.82, this.matGold);
        }
        addCyl(0.62, 0.7, 0.1, 8, 0, 3.52, 0, this.matSandDark);
        addDome(0.52, 0, 3.56, 0, this.matGold, 12);
        addCone(0.1, 0.36, 6, 0, 4.18, 0, this.matGold);
        addCyl(0.12, 0.16, 0.42, 8, -0.22, 3.42, 0, this.matRoof);
        addCyl(0.12, 0.16, 0.42, 8, 0.22, 3.42, 0, this.matRoof);
        break;
      }
      case "astra_turret": {
        addCyl(0.92, 1.02, 0.28, 8, 0, 0.14, 0, this.matSandDark, Math.PI / 8);
        addCyl(0.62, 0.78, 0.95, 10, 0, 0.74, 0, this.matStone);
        addCyl(0.48, 0.58, 0.55, 8, 0, 1.48, 0, this.matViolet, Math.PI / 8);
        addCyl(0.58, 0.42, 0.16, 8, 0, 1.82, 0, this.matGold, Math.PI / 8);
        crystalGeo = this.registerSharedGeo(new THREE.OctahedronGeometry(0.38, 0));
        break;
      }
      case "trigger_peetha": {
        addCyl(0.88, 0.98, 0.18, 12, 0, 0.09, 0, this.matSandDark);
        addCyl(0.62, 0.72, 0.22, 10, 0, 0.28, 0, this.matSand);
        addBox(0.72, 0.42, 0.72, 0, 0.58, 0, this.matSand);
        addCyl(0.16, 0.2, 0.18, 8, 0, 0.88, 0, this.matGold);
        addCone(0.12, 0.28, 6, 0, 1.1, 0, this.matGold);
        break;
      }
      case "jwala_yantra": {
        // Brass rolling-fireball launcher on a 3×3 stone pad, with a wheeled chute that tracks aim.
        addBox(s - 0.18, 0.28, s - 0.18, 0, 0.14, 0, this.matSandDark);
        addBox(s - 0.52, 0.22, s - 0.52, 0, 0.38, 0, this.matSand);
        addCyl(0.92, 1.02, 0.16, 10, 0, 0.56, 0, this.matBrass);
        for (const [wx, wz] of [[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]] as const) {
          addCyl(0.16, 0.16, 0.1, 10, wx, 0.22, wz, this.matWood, Math.PI / 2);
          addCyl(0.06, 0.06, 0.12, 8, wx, 0.22, wz, this.matBrass, Math.PI / 2);
        }
        const tBrass: THREE.BufferGeometry[] = [];
        const tWood: THREE.BufferGeometry[] = [];
        const tGold: THREE.BufferGeometry[] = [];
        const pushT = (arr: THREE.BufferGeometry[], g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
          if (rx) g.rotateX(rx);
          if (ry) g.rotateY(ry);
          if (rz) g.rotateZ(rz);
          if (x || y || z) g.translate(x, y, z);
          arr.push(g);
        };
        pushT(tWood, new THREE.BoxGeometry(1.15, 0.16, 0.62), -0.08, 0.08, 0);
        pushT(tBrass, new THREE.CylinderGeometry(0.22, 0.28, 1.35, 12, 5), 0.22, 0.32, 0, 0, 0, -Math.PI / 2 + 0.12);
        pushT(tBrass, new THREE.SphereGeometry(0.2, 8, 6), -0.52, 0.28, 0);
        pushT(tGold, new THREE.CylinderGeometry(0.3, 0.3, 0.08, 12), 0.82, 0.4, 0, 0, 0, -Math.PI / 2 + 0.12);
        pushT(tGold, new THREE.TorusGeometry(0.26, 0.035, 6, 14), 0.18, 0.34, 0, 0, Math.PI / 2, 0);
        turretParts = [
          turretPart(this.matWood, tWood, true),
          turretPart(this.matBrass, tBrass, true),
          turretPart(this.matGold, tGold, false),
        ];
        cauldronGeo = this.registerSharedGeo(new THREE.SphereGeometry(0.22, 8, 6));
        break;
      }
      case "vayu_stambha": {
        // Tall turquoise/silver wind-repulsor spire; spinning rings are added per instance.
        addCyl(0.78, 0.9, 0.22, 8, 0, 0.11, 0, this.matSandDark, Math.PI / 8);
        addCyl(0.42, 0.58, 0.28, 8, 0, 0.34, 0, this.matSilver, Math.PI / 8);
        addCyl(0.18, 0.28, 2.35, 8, 0, 1.62, 0, this.matTurquoise, Math.PI / 8);
        addCyl(0.22, 0.2, 0.1, 8, 0, 0.92, 0, this.matSilver, Math.PI / 8);
        addCyl(0.2, 0.18, 0.1, 8, 0, 1.48, 0, this.matSilver, Math.PI / 8);
        addCyl(0.18, 0.16, 0.1, 8, 0, 2.04, 0, this.matSilver, Math.PI / 8);
        addCyl(0.28, 0.16, 0.22, 8, 0, 2.88, 0, this.matTurquoise, Math.PI / 8);
        addCone(0.12, 0.38, 6, 0, 3.16, 0, this.matSilver);
        break;
      }
      case "dhanush_burj": {
        // Stepped octagonal plinth & round tapering stone bastion (burj)
        addCyl(0.98, 1.12, 0.34, 8, 0, 0.17, 0, this.matSandDark, Math.PI / 8);
        addCyl(0.76, 0.88, 1.88, 12, 0, 1.26, 0, this.matSand);
        // Arrow slits recessed into the front walls
        for (const [ax, az] of [[0.76, 0.22], [0.22, 0.76], [0.58, 0.58]]) {
          addBox(0.09, 0.34, 0.09, ax, 1.42, az, this.matStone);
        }
        // Projecting Jharokha balconies on +X and +Z faces (corbel + bay + curved bangla roof)
        for (const isZ of [true, false]) {
          const jx = isZ ? 0 : 0.92;
          const jz = isZ ? 0.92 : 0;
          addBox(isZ ? 0.58 : 0.32, 0.14, isZ ? 0.32 : 0.58, jx, 1.18, jz, this.matSandDark);
          addBox(isZ ? 0.52 : 0.26, 0.42, isZ ? 0.26 : 0.52, jx, 1.44, jz, this.matStone);
          addBox(isZ ? 0.62 : 0.34, 0.08, isZ ? 0.34 : 0.62, jx, 1.68, jz, this.matSandDark);
          addCone(0.36, 0.24, 4, jx, 1.84, jz, this.matRoof, Math.PI / 4);
        }
        // Battlemented parapet deck
        addCyl(0.92, 0.80, 0.22, 12, 0, 2.28, 0, this.matSandDark);
        // Chhatri pavilion on top (4 pillars + crimson dome + golden finial + sentinel)
        for (const px of [-0.42, 0.42]) {
          for (const pz of [-0.42, 0.42]) {
            addCyl(0.055, 0.065, 0.62, 6, px, 2.68, pz, this.matSand);
          }
        }
        addCyl(0.68, 0.74, 0.1, 8, 0, 3.02, 0, this.matSandDark);
        addDome(0.56, 0, 3.06, 0, this.matRoof, 10);
        addCone(0.1, 0.34, 6, 0, 3.70, 0, this.matGold);
        // Sentinel silhouette inside the chhatri
        addCyl(0.14, 0.18, 0.46, 8, 0, 2.62, 0, this.matRoof);
        break;
      }
      case "shataghni": {
        // Carved octagonal stone gun platform with corner parapet blocks
        addCyl(1.18, 1.30, 0.46, 8, 0, 0.23, 0, this.matSandDark, Math.PI / 8);
        addCyl(1.06, 1.12, 0.14, 8, 0, 0.53, 0, this.matWall, Math.PI / 8);
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2 + Math.PI / 4;
          addBox(0.38, 0.32, 0.38, Math.cos(a) * 0.92, 0.70, Math.sin(a) * 0.92, this.matWall);
        }
        // Rotating bronze cannon mounted on a wheeled wooden carriage (separate shared turret template)
        const tWood: THREE.BufferGeometry[] = [];
        const tBronze: THREE.BufferGeometry[] = [];
        const tGold: THREE.BufferGeometry[] = [];
        const pushT = (arr: THREE.BufferGeometry[], g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
          if (rx) g.rotateX(rx);
          if (ry) g.rotateY(ry);
          if (rz) g.rotateZ(rz);
          if (x || y || z) g.translate(x, y, z);
          arr.push(g);
        };
        // Wooden carriage cheeks, trail & axle
        pushT(tWood, new THREE.BoxGeometry(1.05, 0.26, 0.14), -0.05, 0.12, -0.30);
        pushT(tWood, new THREE.BoxGeometry(1.05, 0.26, 0.14), -0.05, 0.12, 0.30);
        pushT(tWood, new THREE.BoxGeometry(0.42, 0.18, 0.68), -0.32, 0.06, 0);
        pushT(tWood, new THREE.CylinderGeometry(0.07, 0.07, 0.96, 8), 0.18, 0.08, 0, Math.PI / 2);
        // Two wooden gun-carriage wheels + bronze hubs
        for (const wz of [-0.46, 0.46]) {
          pushT(tWood, new THREE.CylinderGeometry(0.30, 0.30, 0.10, 12), 0.18, 0.08, wz, Math.PI / 2);
          pushT(tBronze, new THREE.CylinderGeometry(0.10, 0.10, 0.14, 8), 0.18, 0.08, wz, Math.PI / 2);
        }
        // Tapered bronze cannon barrel + muzzle flare + cascabel knob
        pushT(tBronze, new THREE.CylinderGeometry(0.19, 0.29, 1.48, 12, 5), 0.26, 0.34, 0, 0, 0, -Math.PI / 2 + 0.08);
        pushT(tBronze, new THREE.SphereGeometry(0.14, 8, 6), -0.52, 0.28, 0);
        // Decorative gold reinforce bands & flared muzzle ring
        pushT(tGold, new THREE.CylinderGeometry(0.24, 0.24, 0.10, 12), 0.94, 0.39, 0, 0, 0, -Math.PI / 2 + 0.08);
        pushT(tGold, new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), 0.14, 0.33, 0, 0, 0, -Math.PI / 2 + 0.08);
        turretParts = [
          turretPart(this.matWood, tWood, true),
          turretPart(this.matBronze, tBronze, true),
          turretPart(this.matGold, tGold, false),
        ];
        break;
      }
      case "agni_kund": {
        // Three-tier stepped stone fire altar with corner brazier posts
        addBox(2.05, 0.36, 2.05, 0, 0.18, 0, this.matStone);
        addBox(1.62, 0.36, 1.62, 0, 0.54, 0, this.matStone);
        addBox(1.24, 0.26, 1.24, 0, 0.85, 0, this.matBronze);
        for (const cx of [-0.74, 0.74]) {
          for (const cz of [-0.74, 0.74]) {
            addBox(0.22, 0.48, 0.22, cx, 0.72, cz, this.matStone);
            addCone(0.12, 0.22, 6, cx, 1.06, cz, this.matGold);
          }
        }
        cauldronGeo = this.registerSharedGeo(new THREE.CylinderGeometry(0.56, 0.40, 0.36, 10));
        break;
      }
      case "tapa_stambha": {
        // Stepped lotus plinth + tall carved tapering octagonal obelisk + gold mantra bands
        addCyl(0.84, 0.96, 0.28, 8, 0, 0.14, 0, this.matViolet, Math.PI / 8);
        addCyl(0.64, 0.76, 0.22, 8, 0, 0.39, 0, this.matSandDark, Math.PI / 8);
        addCyl(0.28, 0.50, 1.48, 8, 0, 1.22, 0, this.matViolet, Math.PI / 8);
        // Three carved golden mantra collars along the obelisk shaft
        addCyl(0.47, 0.51, 0.08, 8, 0, 0.72, 0, this.matGold, Math.PI / 8);
        addCyl(0.40, 0.43, 0.08, 8, 0, 1.18, 0, this.matGold, Math.PI / 8);
        addCyl(0.33, 0.36, 0.08, 8, 0, 1.62, 0, this.matGold, Math.PI / 8);
        // Flared lotus capital cradle
        addCyl(0.46, 0.26, 0.24, 8, 0, 1.98, 0, this.matViolet, Math.PI / 8);
        crystalGeo = this.registerSharedGeo(new THREE.OctahedronGeometry(0.42, 0));
        break;
      }
      case "mandir": {
        // Stepped temple jagati plinth & sanctum with recessed front doorway
        addBox(1.74, 0.28, 1.74, 0, 0.14, 0, this.matSandDark);
        addBox(1.38, 0.56, 1.38, 0, 0.56, 0, this.matSand);
        addBox(0.42, 0.46, 0.12, 0, 0.50, 0.68, this.matStone);
        addBox(0.12, 0.46, 0.42, 0.68, 0.50, 0, this.matStone);
        // Curved multi-tiered Nagara Shikhara spire + corner urushringa turrets
        addBox(1.18, 0.38, 1.18, 0, 1.03, 0, this.matSaffron);
        addBox(0.96, 0.38, 0.96, 0, 1.40, 0, this.matRoof);
        addBox(0.74, 0.36, 0.74, 0, 1.76, 0, this.matSaffron);
        addBox(0.52, 0.32, 0.52, 0, 2.08, 0, this.matRoof);
        for (const cx of [-0.46, 0.46]) {
          for (const cz of [-0.46, 0.46]) {
            addCone(0.16, 0.44, 4, cx, 1.42, cz, this.matSaffron, Math.PI / 4);
          }
        }
        // Ribbed golden Amalaka disc + Kalasha finial
        addCyl(0.32, 0.32, 0.14, 10, 0, 2.31, 0, this.matGold);
        addCone(0.14, 0.48, 8, 0, 2.62, 0, this.matGold);
        break;
      }
      case "kosha": {
        // Vaulted sandstone treasury with arched portal, golden dome & coin chests
        addBox(2.04, 0.32, 2.04, 0, 0.16, 0, this.matSandDark);
        addBox(1.64, 0.84, 1.64, 0, 0.74, 0, this.matSand);
        addBox(1.76, 0.12, 1.76, 0, 1.20, 0, this.matSandDark);
        addBox(0.48, 0.56, 0.12, 0, 0.60, 0.82, this.matStone);
        addDome(0.72, 0, 1.26, 0, this.matGold, 12);
        addCone(0.12, 0.34, 6, 0, 2.06, 0, this.matGold);
        // Coin chests flanking the entrance
        addBox(0.38, 0.26, 0.28, -0.58, 0.45, 0.94, this.matGold);
        addBox(0.38, 0.26, 0.28, 0.58, 0.45, 0.94, this.matGold);
        break;
      }
      case "anna": {
        // Raised stone platform with three domed granary storage bins
        addBox(2.14, 0.30, 1.96, 0, 0.15, 0, this.matSandDark);
        for (const [bx, bz, r, h] of [[-0.52, -0.32, 0.48, 0.92], [0.52, -0.32, 0.48, 0.92], [0, 0.42, 0.56, 1.06]] as [number, number, number, number][]) {
          addCyl(r, r * 1.04, h, 10, bx, 0.30 + h / 2, bz, this.matSand);
          addDome(r * 1.02, bx, 0.30 + h, bz, this.matSaffron, 10);
          addCone(0.09, 0.22, 6, bx, 0.30 + h + r * 0.98, bz, this.matGold);
        }
        break;
      }
      case "shivir": {
        // Fenced akhara training yard + thatched pitched camp pavilion
        addBox(2.26, 0.12, 2.26, 0, 0.06, 0, this.matSandDark);
        for (const fx of [-1.02, 1.02]) {
          for (const fz of [-1.02, 1.02]) {
            addCyl(0.06, 0.07, 0.48, 6, fx, 0.30, fz, this.matWood);
          }
        }
        addBox(2.04, 0.06, 0.06, 0, 0.44, 1.02, this.matWood);
        addBox(0.06, 0.06, 2.04, 1.02, 0.44, 0, this.matWood);
        // Thatched main hut: timber posts, mud walls, thick layered thatch roof & ridge pole
        addBox(1.24, 0.64, 1.12, -0.18, 0.44, -0.18, this.matSand);
        addBox(0.36, 0.48, 0.08, -0.18, 0.36, 0.38, this.matStone);
        addCone(1.18, 0.88, 4, -0.18, 1.16, -0.18, this.matSaffron, Math.PI / 4);
        addCone(1.24, 0.22, 4, -0.18, 0.82, -0.18, this.matWood, Math.PI / 4);
        addCyl(0.06, 0.06, 0.28, 6, -0.18, 1.66, -0.18, this.matWood);
        // Side camp awning tent
        addCone(0.56, 0.68, 4, 0.66, 0.46, 0.56, this.matRoof, Math.PI / 4);
        break;
      }
      case "kantaka": {
        // Twin sandstone piers + arched lintel + iron-spiked teak gate
        addBox(0.24, 1.24, 0.88, -0.34, 0.62, 0, this.matSand);
        addBox(0.24, 1.24, 0.88, 0.34, 0.62, 0, this.matSand);
        addBox(0.96, 0.22, 0.92, 0, 1.24, 0, this.matSandDark);
        addBox(0.48, 1.04, 0.32, 0, 0.54, 0, this.matWood);
        // Projecting bronze spikes on both faces
        for (const sx of [-0.12, 0.12]) {
          for (const sy of [0.32, 0.66, 0.94]) {
            addGeo(this.matBronze, new THREE.ConeGeometry(0.055, 0.22, 5), sx, sy, 0.24, Math.PI / 2);
            addGeo(this.matBronze, new THREE.ConeGeometry(0.055, 0.22, 5), sx, sy, -0.24, -Math.PI / 2);
          }
        }
        break;
      }
      default: {
        // Wall with slight inward batter + cornice + 4 rounded kangura merlons
        addCyl(0.60, 0.68, 0.90, 4, 0, 0.45, 0, this.matWall, Math.PI / 4);
        addBox(0.92, 0.12, 0.92, 0, 0.94, 0, this.matSandDark);
        for (const mx of [-0.26, 0.26]) {
          for (const mz of [-0.26, 0.26]) {
            addCyl(0.11, 0.14, 0.20, 6, mx, 1.10, mz, this.matSand);
            addCone(0.12, 0.14, 6, mx, 1.26, mz, this.matSand);
          }
        }
        break;
      }
    }

    const staticParts: GeoPart[] = [];
    const parts = [...buckets.values()].flat().map((p) => p.box);
    for (const [mat, pieces] of buckets.entries()) {
      const metal = this.surfaceOf.get(mat) === "brass";
      const baked = pieces.map((p) => bakeShading(p.geo, { parts, self: p.box, soot: SOOT[kind], metal }));
      staticParts.push({ geo: this.registerSharedGeo(mergeGeos(baked)), mat, castShadow: true });
    }
    const tpl: BuildingTemplate = { staticParts, turretParts, crystalGeo, cauldronGeo };
    this.buildingTemplates.set(kind, tpl);
    return tpl;
  }

  private getRubbleGeo(isSmall: boolean): THREE.BufferGeometry {
    if (isSmall && this.rubbleGeoSmall) return this.rubbleGeoSmall;
    if (!isSmall && this.rubbleGeoLarge) return this.rubbleGeoLarge;
    const count = isSmall ? 3 : 6;
    const scale = isSmall ? 1 : 2.6;
    const geos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.5;
      const rr = (0.16 + ((i * 7) % 10) * 0.035) * scale;
      const g = new THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.06, 0);
      g.scale(1.2, 0.6, 1.0);
      g.translate(Math.cos(a) * rr, 0.12, Math.sin(a) * rr);
      geos.push(bakeShading(worldUVs(g)));
    }
    const merged = this.registerSharedGeo(mergeGeos(geos));
    if (isSmall) this.rubbleGeoSmall = merged;
    else this.rubbleGeoLarge = merged;
    return merged;
  }

  private windRingGeos = new Map<number, THREE.BufferGeometry>();

  private windRingGeo(r: number): THREE.BufferGeometry {
    let g = this.windRingGeos.get(r);
    if (!g) {
      g = this.registerSharedGeo(new THREE.TorusGeometry(r, 0.035, 6, 22));
      this.windRingGeos.set(r, g);
    }
    return g;
  }

  private getRingGeo(s: number): THREE.BufferGeometry {
    let g = this.ringGeos.get(s);
    if (!g) {
      g = this.registerSharedGeo(new THREE.RingGeometry(s * 0.42, s * 0.52, 24));
      this.ringGeos.set(s, g);
    }
    return g;
  }

  /** How damp a building's footings are: walls more than the rest, and anything on the moat's bank most of all. */
  private dampOf(b: Building, battle: RaidBattle): number {
    for (let y = Math.max(0, b.y - 1); y <= Math.min(GRID - 1, b.y + b.size); y++) {
      for (let x = Math.max(0, b.x - 1); x <= Math.min(GRID - 1, b.x + b.size); x++) {
        const t = battle.terrain[y * GRID + x];
        if (t === TERRAIN_MOAT || t === TERRAIN_BRIDGE) return 1;
      }
    }
    return b.def.role === "wall" ? 0.55 : 0.3;
  }

  private buildBuildingMesh(b: Building, battle: RaidBattle): BuildingEntry {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const rubble = new THREE.Group();
    const s = b.size;
    let turret: THREE.Object3D | undefined;
    let crystal: THREE.Object3D | undefined;
    let cauldron: THREE.Mesh | undefined;

    const tpl = this.getBuildingTemplate(b.kind, s);
    const lanka = battle.chapter >= 7;
    const damp = this.dampOf(b, battle);
    for (const part of tpl.staticParts) {
      const kind = this.surfaceOf.get(part.mat);
      const stone = kind === "sandstone" || kind === "granite";
      // This building's own colours on the shared material; freed with the mesh.
      const geo = finishPart(part.geo, { id: b.id, x: b.x, y: b.y, lanka, tint: kind === "brass" ? 0.4 : 1, damp: stone ? damp : 0 });
      const m = new THREE.Mesh(geo, part.mat);
      m.castShadow = part.castShadow;
      m.receiveShadow = true;
      body.add(m);
    }

    if (tpl.turretParts) {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.72, 0);
      for (const part of tpl.turretParts) {
        const m = new THREE.Mesh(part.geo, part.mat);
        m.castShadow = part.castShadow;
        m.receiveShadow = true;
        pivot.add(m);
      }
      body.add(pivot);
      turret = pivot;
    }

    if (tpl.crystalGeo) {
      const crMat = b.kind === "astra_turret" ? this.matCrystal.clone() : this.matCrystal;
      if (b.kind === "astra_turret") this.crystalClones.push(crMat);
      const cr = new THREE.Mesh(tpl.crystalGeo, crMat);
      cr.position.set(0, b.kind === "astra_turret" ? 2.18 : 2.38, 0);
      cr.castShadow = true;
      body.add(cr);
      crystal = cr;
    }

    if (tpl.cauldronGeo) {
      const fireMat = new THREE.MeshStandardMaterial({
        color: 0xff7b22,
        emissive: 0xff4500,
        emissiveIntensity: 1.1,
        roughness: 0.3,
      });
      const pot = new THREE.Mesh(tpl.cauldronGeo, fireMat);
      pot.position.set(b.kind === "jwala_yantra" ? 0.55 : 0, b.kind === "jwala_yantra" ? 1.02 : 1.12, 0);
      body.add(pot);
      cauldron = pot;
    }

    let windRings: THREE.Group | undefined;
    if (b.kind === "vayu_stambha") {
      windRings = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x9ef0ea, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
      const silverMat = new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      for (const [r, y, mat] of [[0.42, 1.15, ringMat], [0.52, 1.85, silverMat], [0.36, 2.48, ringMat]] as const) {
        const ring = new THREE.Mesh(this.windRingGeo(r), mat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = y;
        windRings.add(ring);
      }
      body.add(windRings);
    }

    // Shared rubble heap geometry shown after destruction
    const rMesh = new THREE.Mesh(this.getRubbleGeo(b.def.role === "wall"), this.matRubble);
    rMesh.rotation.y = (b.id * 1.7) % (Math.PI * 2);
    rMesh.receiveShadow = true;
    rubble.add(rMesh);
    rubble.visible = false;

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 });
    const statusRing = new THREE.Mesh(this.getRingGeo(s), ringMat);
    statusRing.rotation.x = -Math.PI / 2;
    statusRing.position.y = 0.07;
    statusRing.visible = false;

    if (!this.hexSigilGeo) this.hexSigilGeo = this.registerSharedGeo(new THREE.RingGeometry(0.42, 0.62, 6));
    const hexMat = new THREE.MeshBasicMaterial({ color: 0xc77dff, side: THREE.DoubleSide, transparent: true, opacity: 0.82, depthWrite: false });
    const hexSigil = new THREE.Mesh(this.hexSigilGeo, hexMat);
    hexSigil.rotation.x = -Math.PI / 2;
    hexSigil.position.y = 0.11;
    hexSigil.scale.setScalar(Math.max(1, s * 0.72));
    hexSigil.visible = false;

    group.add(body, rubble, statusRing, hexSigil);
    group.position.set(b.x + s / 2, 0, b.y + s / 2);
    this.buildingGroup.add(group);
    return { group, body, rubble, turret, crystal, cauldron, windRings, hexSigil, statusRing };
  }

  private buildPhantom(at: AlliedTurret): PhantomEntry {
    const group = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(PHANTOM_SCALE);
    const add = (geo: THREE.BufferGeometry, parent: THREE.Object3D): THREE.Mesh => {
      const m = new THREE.Mesh(geo, this.matPhantom);
      m.renderOrder = 2;
      parent.add(m);
      return m;
    };
    const entry: PhantomEntry = { group, body };
    const tpl = this.getBuildingTemplate(at.kind, at.size);
    for (const part of tpl.staticParts) add(part.geo, body);
    if (tpl.turretParts) {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.72, 0);
      for (const part of tpl.turretParts) add(part.geo, pivot);
      body.add(pivot);
      entry.turret = pivot;
    }
    if (tpl.crystalGeo) {
      const crystal = add(tpl.crystalGeo, body);
      crystal.position.y = at.kind === "astra_turret" ? 2.18 : 2.38;
      entry.crystal = crystal;
    }
    if (tpl.cauldronGeo) {
      const jwala = at.kind === "jwala_yantra";
      add(tpl.cauldronGeo, body).position.set(jwala ? 0.55 : 0, jwala ? 1.02 : 1.12, 0);
    }
    if (at.kind === "vayu_stambha") {
      const windRings = new THREE.Group();
      for (const [r, y] of [[0.42, 1.15], [0.52, 1.85], [0.36, 2.48]] as const) {
        const ring = add(this.windRingGeo(r), windRings);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = y;
      }
      body.add(windRings);
      entry.windRings = windRings;
    }
    group.add(body);
    this.phantomGroup.add(group);
    return entry;
  }

  /** Adds, moves and removes phantom bodies to match the battle. */
  private syncPhantoms(b: RaidBattle, time: number): void {
    for (const [id, entry] of this.phantoms) {
      if (b.alliedTurrets.some((at) => at.id === id)) continue;
      this.phantomGroup.remove(entry.group);
      this.disposeTree(entry.group);
      this.phantoms.delete(id);
    }
    if (b.alliedTurrets.length === 0) return;
    const shimmer = Math.sin(time * 6);
    this.matPhantom.opacity = 0.44 + shimmer * 0.1;
    this.matPhantom.emissiveIntensity = 0.65 + shimmer * 0.25;
    for (const at of b.alliedTurrets) {
      let entry = this.phantoms.get(at.id);
      if (!entry) {
        entry = this.buildPhantom(at);
        this.phantoms.set(at.id, entry);
      }
      const lift = b.terrainAt(at.x, at.y) === TERRAIN_SLOPE ? SLOPE_H : 0;
      entry.group.position.set(at.x, lift, at.y);
      // Rises out of the ground, sinks back as it fades, and flinches when struck.
      const grow = Math.max(0.05, Math.min(1, at.t / 0.25, (at.dur - at.t) / 0.35));
      const flinch = at.hitFlash > 0 ? 1 - Math.sin(at.hitFlash * Math.PI) * 0.08 : 1;
      entry.body.scale.set(PHANTOM_SCALE, PHANTOM_SCALE * grow * flinch, PHANTOM_SCALE);
      if (entry.turret) entry.turret.rotation.y = -at.aim;
      if (entry.crystal) entry.crystal.rotation.y = time * 1.8 + at.id;
      if (entry.windRings) entry.windRings.rotation.y = time * 2.6 + at.id;
    }
  }

  /** Each phantom's base ring with its remaining time, and the bursts as phantoms appear and fade. */
  private drawPhantomFx(b: RaidBattle, dt: number, time: number): void {
    for (const at of b.alliedTurrets) {
      const lift = b.terrainAt(at.x, at.y) === TERRAIN_SLOPE ? SLOPE_H : 0;
      const r = at.size * 0.36;
      const base = new THREE.Mesh(this.fxRing(r - 0.06, r + 0.06, 36), this.fxMat(PHANTOM_CYAN, 0.3));
      base.rotation.x = -Math.PI / 2;
      base.position.set(at.x, lift + 0.1, at.y);
      this.fxGroup.add(base);
      const left = Math.max(0, 1 - at.t / at.dur);
      if (left > 0.01) {
        const arcGeo = this.trackFrameGeo(new THREE.RingGeometry(r - 0.1, r + 0.1, 36, 1, Math.PI / 2, left * Math.PI * 2));
        const arc = new THREE.Mesh(arcGeo, this.fxMat(PHANTOM_CYAN, 0.95));
        arc.rotation.x = -Math.PI / 2;
        arc.position.set(at.x, lift + 0.12, at.y);
        this.fxGroup.add(arc);
      }
      const climb = (time * 0.7 + at.id * 0.37) % 1;
      const scan = new THREE.Mesh(this.fxRing(r - 0.04, r, 36), this.fxMat(0xdcfcff, Math.ceil((1 - climb) * 8) / 10));
      scan.rotation.x = -Math.PI / 2;
      scan.position.set(at.x, lift + 0.15 + climb * hpBarHeight(at.kind) * PHANTOM_SCALE, at.y);
      this.fxGroup.add(scan);
    }
    for (let i = this.mirrorBursts.length - 1; i >= 0; i--) {
      const hit = this.mirrorBursts[i];
      hit.life -= dt;
      if (hit.life <= 0) {
        this.mirrorBursts.splice(i, 1);
        continue;
      }
      const f = hit.life / hit.max;
      const grown = 1 - f;
      const fade = Math.ceil(f * 10) / 10; // stepped, so only a handful of materials are ever cached
      const ring = new THREE.Mesh(this.fxRingGeo!, this.fxMat(PHANTOM_CYAN, 0.9 * fade));
      ring.scale.setScalar(hit.spawn ? 0.5 + grown * 1.7 : 1.4 - grown * 0.9);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(hit.x, 0.16, hit.z);
      this.fxGroup.add(ring);
      for (let s = 0; s < 10; s++) {
        const a = (s / 10) * Math.PI * 2;
        const shard = new THREE.Mesh(this.fxBoxGeo!, this.fxMat(s % 2 ? 0xe8fdff : PHANTOM_CYAN, 0.9 * fade));
        shard.position.set(hit.x + Math.cos(a) * (0.3 + grown * 1.3), 0.5 + (s % 3) * 0.35 + grown * 0.9, hit.z + Math.sin(a) * (0.3 + grown * 1.3));
        shard.rotation.set(a + grown * 5, a, grown * 4);
        shard.scale.set(0.07, 0.2, 0.07);
        this.fxGroup.add(shard);
      }
    }
  }

  /** Pratibimba Astra's aim: a cyan ring on the defence it would mirror, amber and crossed if warded, a red cross if there is none. */
  private drawMirrorAim(b: RaidBattle, tile: { x: number; y: number }): void {
    const { target, ward } = b.pratibimbaTarget(tile.x, tile.y);
    const color = !target ? 0xff5a45 : ward ? 0xffb02e : PHANTOM_CYAN;
    const reach = SPELLS.pratibimba.radius;
    const flat = (inner: number, outer: number, x: number, z: number, opacity: number) => {
      const ring = new THREE.Mesh(this.fxRing(inner, outer, 36), this.fxMat(color, opacity));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.12, z);
      this.fxGroup.add(ring);
    };
    flat(reach - 0.1, reach, tile.x, tile.y, 0.5);
    const mx = target ? target.x + target.size / 2 : tile.x;
    const mz = target ? target.y + target.size / 2 : tile.y;
    if (target) flat(target.size * 0.62, target.size * 0.62 + 0.18, mx, mz, 0.95);
    if (target && !ward) return;
    for (const yaw of [Math.PI / 4, -Math.PI / 4]) {
      const bar = new THREE.Mesh(this.fxBoxGeo!, this.fxMat(color, 0.95));
      bar.scale.set(target ? target.size * 1.1 : 1.3, 0.06, 0.16);
      bar.rotation.y = yaw;
      bar.position.set(mx, 0.2, mz);
      this.fxGroup.add(bar);
    }
  }

  private resetSceneFor(b: RaidBattle, apron: Set<number>): void {
    this.clearGroup(this.phantomGroup);
    this.phantoms.clear();
    this.mirrorBursts.length = 0;
    this.clearGroup(this.buildingGroup);
    this.disposeCrystalClones();
    this.buildingMap.clear();
    this.clearGroup(this.unitGroup);
    this.units.reset();
    this.followT = 0;
    this.followAt = null;
    this.razed.clear();
    this.zoneSeen.clear();
    this.spellSeen = null;
    this.hpSeen.clear();
    this.debris.length = 0;
    this.embers.length = 0;
    for (const m of this.mists) {
      this.burstGroup.remove(m.mesh);
      (m.mesh.material as THREE.Material).dispose();
    }
    this.mists.length = 0;
    this.boltLife = 0;
    if (this.bolt) this.bolt.visible = false;
    this.vayuShot.clear();
    this.hexSeen.clear();
    this.hexBursts.length = 0;
    this.gusts.length = 0;
    this.impacts.length = 0;
    this.strikeFx.length = 0;
    if (this.strikeRingMesh) this.strikeRingMesh.count = 0;
    for (const bd of b.buildings) if (bd.destroyed) this.razed.add(bd.id);
    for (const z of b.zones) this.zoneSeen.add(z.id);
    const lanka = b.chapter >= 7;
    this.applyMood(lanka);
    this.rebuildTerrain(b, apron, lanka);
    for (const bd of b.buildings) {
      this.buildingMap.set(bd.id, this.buildBuildingMesh(bd, b));
    }
    this.builtFor = b;
    this.governor.reset();
    this.terrainSig = this.terrainSignature(b);
  }

  /** Changes whenever the terrain meshes must be rebuilt: a tile's ground kind, or a causeway newly saved from fire. */
  private terrainSignature(b: RaidBattle): string {
    let sig = "";
    for (let i = 0; i < b.terrain.length; i++) sig += b.terrain[i] === TERRAIN_BRIDGE && b.bridgeSaved[i] === 1 ? "s" : b.terrain[i];
    return sig;
  }

  private scrollWater(time: number): void {
    if (!this.texWater) return;
    this.texWater.offset.x = (time * 0.14) % 1;
    this.texWater.offset.y = (time * 0.09) % 1;
  }

  private ensureBurstMeshes(): void {
    if (!this.debrisMesh) {
      const geo = this.registerSharedGeo(worldUVs(new THREE.BoxGeometry(1, 1, 1)));
      const mat = new THREE.MeshStandardMaterial({ color: 0x9a8468, roughness: 0.92, metalness: 0.04, map: this.surfaces?.sets.granite.map ?? null });
      this.shared.add(mat);
      this.debrisMesh = new THREE.InstancedMesh(geo, mat, 96);
      this.debrisMesh.frustumCulled = false;
      this.debrisMesh.castShadow = true;
      this.burstGroup.add(this.debrisMesh);
    }
    if (!this.emberMesh) {
      const geo = this.registerSharedGeo(new THREE.SphereGeometry(1, 6, 4));
      const mat = new THREE.MeshBasicMaterial({ color: 0xff8a32, transparent: true, opacity: 0.9, depthWrite: false });
      this.shared.add(mat);
      this.emberMesh = new THREE.InstancedMesh(geo, mat, 80);
      this.emberMesh.frustumCulled = false;
      this.burstGroup.add(this.emberMesh);
    }
    if (!this.bolt) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xfff4b0 });
      this.shared.add(mat);
      this.bolt = new THREE.Line(geo, mat);
      this.bolt.frustumCulled = false;
      this.bolt.visible = false;
      this.burstGroup.add(this.bolt);
    }
  }

  private spawnDebris(x: number, z: number, size: number): void {
    const n = size >= 3 ? 14 : size >= 2 ? 10 : 7;
    for (let i = 0; i < n && this.debris.length < 96; i++) {
      const a = (i / n) * Math.PI * 2 + size;
      const speed = 1.4 + (i % 4) * 0.45;
      this.debris.push({
        x: x + Math.cos(a) * 0.2,
        y: 0.4 + (i % 3) * 0.15,
        z: z + Math.sin(a) * 0.2,
        vx: Math.cos(a) * speed,
        vy: 2.2 + (i % 5) * 0.35,
        vz: Math.sin(a) * speed,
        rx: i * 0.7,
        ry: i * 1.1,
        life: 1.55 + (i % 3) * 0.18,
        scale: 0.16 + (i % 4) * 0.06 * Math.max(1, size * 0.45),
      });
    }
  }

  private spawnEmber(x: number, z: number, spread: number): void {
    if (this.embers.length >= 80) return;
    this.embers.push({
      x: x + (Math.random() - 0.5) * spread,
      y: 0.3 + Math.random() * 0.4,
      z: z + (Math.random() - 0.5) * spread,
      vy: 0.7 + Math.random() * 0.8,
      life: 0.55 + Math.random() * 0.35,
      max: 0.9,
    });
  }

  private spawnMist(x: number, z: number, radius: number, color: number, life = 1.15): void {
    const geo = this.fxRing(Math.max(0.2, radius * 0.72), radius, 28);
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.12, z);
    this.burstGroup.add(mesh);
    this.mists.push({ mesh, life, max: life, radius });
  }

  private strikeBolt(x: number, z: number): void {
    this.ensureBurstMeshes();
    if (!this.bolt) return;
    const pos = this.bolt.geometry.getAttribute("position") as THREE.BufferAttribute;
    let px = x;
    let pz = z;
    for (let i = 0; i < 16; i++) {
      const y = 7.2 - i * 0.46;
      px += ((i * 17) % 7 - 3) * 0.07;
      pz += ((i * 11) % 5 - 2) * 0.08;
      pos.setXYZ(i, px, Math.max(0.15, y), pz);
    }
    pos.needsUpdate = true;
    this.bolt.geometry.computeBoundingSphere();
    this.bolt.visible = true;
    this.boltLife = 0.32;
  }

  /** Mirror battle state into pooled 3D bursts. Raid events are already consumed before this draw. */
  private updateBursts(b: RaidBattle, dt: number, time: number): void {
    this.ensureBurstMeshes();
    for (const bd of b.buildings) {
      if (bd.destroyed && !this.razed.has(bd.id)) {
        this.razed.add(bd.id);
        this.spawnDebris(bd.x + bd.size / 2, bd.y + bd.size / 2, bd.size);
      }
      if (!bd.destroyed && (bd.burnT ?? 0) > 0 && Math.random() < dt * 10) {
        this.spawnEmber(bd.x + bd.size / 2, bd.y + bd.size / 2, bd.size * 0.7);
      }
    }
    for (const z of b.zones) {
      if (!this.zoneSeen.has(z.id)) {
        this.zoneSeen.add(z.id);
        if (z.spell === "sammohana") this.spawnMist(z.x, z.y, z.radius, 0xd4b4ff, Math.max(1.2, z.dur - z.t));
        if (z.spell === "varuna") this.spawnMist(z.x, z.y, z.radius, 0x9fe6ff, Math.max(1.2, z.dur - z.t));
        if (z.spell === "kavacha") this.spawnMist(z.x, z.y, z.radius, 0xffdf6b, Math.max(1.2, z.dur - z.t));
      }
      if (z.spell === "agneya" && Math.random() < dt * 18) this.spawnEmber(z.x, z.y, z.radius * 1.4);
      if ((z.spell === "sammohana" || z.spell === "varuna" || z.spell === "kavacha") && Math.random() < dt * 1.6) {
        this.spawnMist(
          z.x, z.y, z.radius * (0.7 + Math.random() * 0.3),
          z.spell === "varuna" ? 0xb8f0ff : z.spell === "kavacha" ? 0xffe888 : 0xe0c8ff,
        );
      }
    }
    if (this.spellSeen && b.spells.indra < (this.spellSeen.indra ?? 0)) {
      let best: { x: number; y: number; drop: number } | null = null;
      for (const bd of b.buildings) {
        const was = this.hpSeen.get(bd.id) ?? bd.maxHp;
        const drop = was - bd.hp;
        if (drop > (best?.drop ?? 0)) best = { x: bd.x + bd.size / 2, y: bd.y + bd.size / 2, drop };
      }
      if (best) this.strikeBolt(best.x, best.y);
    }
    this.spellSeen = { ...b.spells };
    for (const bd of b.buildings) this.hpSeen.set(bd.id, bd.hp);

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.vy -= 9.5 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      d.rx += dt * 6;
      d.ry += dt * 4;
      if (d.y < 0.08) {
        d.y = 0.08;
        d.vy *= -0.28;
        d.vx *= 0.55;
        d.vz *= 0.55;
      }
      if (d.life <= 0) this.debris.splice(i, 1);
    }
    for (let i = this.embers.length - 1; i >= 0; i--) {
      const e = this.embers[i];
      e.life -= dt;
      e.y += e.vy * dt;
      e.x += Math.sin(time * 7 + e.z) * dt * 0.25;
      if (e.life <= 0) this.embers.splice(i, 1);
    }
    for (let i = this.mists.length - 1; i >= 0; i--) {
      const m = this.mists[i];
      m.life -= dt;
      const f = Math.max(0, m.life / m.max);
      m.mesh.scale.setScalar(1 + (1 - f) * 0.35);
      const mat = m.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.5 * f;
      if (m.life <= 0) {
        this.burstGroup.remove(m.mesh);
        (m.mesh.material as THREE.Material).dispose();
        this.mists.splice(i, 1);
      }
    }
    if (this.bolt) {
      this.boltLife -= dt;
      this.bolt.visible = this.boltLife > 0;
    }

    if (this.debrisMesh) {
      this.debrisMesh.count = this.debris.length;
      this.debris.forEach((d, i) => {
        this.fxDummy.position.set(d.x, d.y, d.z);
        this.fxDummy.rotation.set(d.rx, d.ry, 0);
        this.fxDummy.scale.setScalar(d.scale);
        this.fxDummy.updateMatrix();
        this.debrisMesh!.setMatrixAt(i, this.fxDummy.matrix);
      });
      this.debrisMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.emberMesh) {
      this.emberMesh.count = this.embers.length;
      this.embers.forEach((e, i) => {
        const s = 0.05 + 0.06 * Math.max(0, e.life / e.max);
        this.fxDummy.position.set(e.x, e.y, e.z);
        this.fxDummy.rotation.set(0, 0, 0);
        this.fxDummy.scale.setScalar(s);
        this.fxDummy.updateMatrix();
        this.emberMesh!.setMatrixAt(i, this.fxDummy.matrix);
      });
      this.emberMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private ensureHpBars(): void {
    if (this.hpBack) return;
    const geo = this.registerSharedGeo(new THREE.PlaneGeometry(1, 1));
    const backMat = new THREE.MeshBasicMaterial({ color: 0x1a100c, depthTest: false, depthWrite: false, transparent: true, opacity: 0.88 });
    // Fill must share the transparent pass with the back plate, otherwise the plate draws later and covers it.
    const fillMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, transparent: true, opacity: 1 });
    this.shared.add(backMat);
    this.shared.add(fillMat);
    this.hpBack = new THREE.InstancedMesh(geo, backMat, 64);
    this.hpFill = new THREE.InstancedMesh(geo, fillMat, 64);
    this.hpBack.frustumCulled = false;
    this.hpFill!.frustumCulled = false;
    this.hpBack.renderOrder = 4;
    this.hpFill!.renderOrder = 5;
    this.burstGroup.add(this.hpBack, this.hpFill!);
  }

  private growHp(need: number): void {
    this.ensureHpBars();
    if (!this.hpBack || !this.hpFill || this.hpBack.instanceMatrix.count >= need) return;
    this.burstGroup.remove(this.hpBack, this.hpFill);
    this.hpBack.dispose();
    this.hpFill.dispose();
    const geo = this.hpBack.geometry;
    this.hpBack = new THREE.InstancedMesh(geo, this.hpBack.material, need * 2);
    this.hpFill = new THREE.InstancedMesh(geo, this.hpFill.material, need * 2);
    this.hpBack.frustumCulled = false;
    this.hpFill.frustumCulled = false;
    this.hpBack.renderOrder = 4;
    this.hpFill.renderOrder = 5;
    this.burstGroup.add(this.hpBack, this.hpFill);
  }

  /** Billboard HP bars over damaged buildings, troops, the hero, and the commander. */
  private drawHpBars(b: RaidBattle): void {
    const bars: { x: number; y: number; z: number; frac: number; w: number; color?: number }[] = [];
    for (const bd of b.buildings) {
      if (bd.destroyed || bd.hp >= bd.maxHp || bd.def.role === "wall") continue;
      bars.push({ x: bd.x + bd.size / 2, y: hpBarHeight(bd.kind), z: bd.y + bd.size / 2, frac: bd.hp / bd.maxHp, w: 0.7 + bd.size * 0.28 });
    }
    for (const at of b.alliedTurrets) {
      const lift = b.terrainAt(at.x, at.y) === TERRAIN_SLOPE ? SLOPE_H : 0;
      bars.push({ x: at.x, y: lift + hpBarHeight(at.kind) * PHANTOM_SCALE + 0.2, z: at.y, frac: at.hp / at.maxHp, w: 0.9, color: PHANTOM_CYAN });
    }
    for (const t of b.troops) {
      if (t.hp >= t.maxHp) continue;
      const lift = b.terrainAt(t.x, t.y) === TERRAIN_SLOPE ? SLOPE_H : 0;
      const tall = t.heroId ? 2.15 : t.def.flying ? AIR_ALTITUDE + 1.15 : t.def.id === "mahagaja" ? 2.95 : t.def.id === "gaja" ? 2.55 : t.def.id === "ashvarohi" ? 1.85 : 1.45;
      bars.push({ x: t.x, y: (t.def.flying ? 0 : lift) + tall, z: t.y, frac: t.hp / t.maxHp, w: t.def.id === "mahagaja" ? 1.32 : t.def.id === "gaja" ? 1.15 : 0.72 });
    }
    if (!b.commander.dead && b.commander.hp < b.commander.maxHp) {
      const lift = b.terrainAt(b.commander.x, b.commander.y) === TERRAIN_SLOPE ? SLOPE_H : 0;
      bars.push({
        x: b.commander.x,
        y: lift + (b.commander.def.style === "giant" ? 2.6 : 2.05),
        z: b.commander.y,
        frac: b.commander.hp / b.commander.maxHp,
        w: 1.05,
      });
    }
    this.growHp(Math.max(1, bars.length));
    if (!this.hpBack || !this.hpFill) return;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
    bars.forEach((bar, i) => {
      const frac = Math.max(0, Math.min(1, bar.frac));
      this.fxDummy.quaternion.copy(this.camera.quaternion);
      this.fxDummy.position.set(bar.x, bar.y, bar.z);
      this.fxDummy.scale.set(bar.w, 0.14, 1);
      this.fxDummy.updateMatrix();
      this.hpBack!.setMatrixAt(i, this.fxDummy.matrix);
      const shift = bar.w * (frac - 1) * 0.5;
      this.fxDummy.position.set(bar.x + right.x * shift, bar.y + right.y * shift, bar.z + right.z * shift);
      this.fxDummy.scale.set(Math.max(0.03, bar.w * frac), 0.1, 1);
      this.fxDummy.updateMatrix();
      this.hpFill!.setMatrixAt(i, this.fxDummy.matrix);
      const col = bar.color ?? (frac > 0.5 ? 0x5dcc6a : frac > 0.25 ? 0xe0b43a : 0xe24b3a);
      this.hpFill!.setColorAt(i, this.hpColor.setHex(col));
    });
    this.hpBack.count = bars.length;
    this.hpFill.count = bars.length;
    this.hpBack.instanceMatrix.needsUpdate = true;
    this.hpFill.instanceMatrix.needsUpdate = true;
    if (this.hpFill.instanceColor) this.hpFill.instanceColor.needsUpdate = true;
  }

  render(
    b: RaidBattle,
    apron: Set<number>,
    w: number,
    h: number,
    time: number,
    zoom: number,
    panX: number,
    panY: number,
    hoverTile: { x: number; y: number } | null,
    motion?: RaidMotionTracker,
  ): void {
    if (!this.renderer || !this.available) return;
    this.watchFrameTime();
    const rw = Math.max(1, Math.floor(w));
    const rh = Math.max(1, Math.floor(h));
    if (rw !== this.width || rh !== this.height) {
      this.width = rw;
      this.height = rh;
      this.renderer.setPixelRatio(pixelRatioFor(this.qualityNow, window.devicePixelRatio));
      this.renderer.setSize(rw, rh, false);
    }

    if (this.builtFor !== b) {
      this.resetSceneFor(b, apron);
    } else {
      const sig = this.terrainSignature(b);
      if (sig !== this.terrainSig) {
        this.terrainSig = sig;
        this.rebuildTerrain(b, apron, b.chapter >= 7);
      }
    }

    const dt = Math.max(0, Math.min(0.1, time - this.lastRenderTime));
    this.lastRenderTime = time;
    this.updateFollow(b, dt);
    this.updateCamera(rw, rh, zoom, panX, panY);

    // Sync buildings (collapse squash, rotating cannons, spinning Tapa-Stambha crystal, status rings)
    for (const bd of b.buildings) {
      const entry = this.buildingMap.get(bd.id);
      if (!entry) continue;
      const collapse = bd.destroyed ? Math.max(0, bd.collapseT ?? 0) : 0;
      if (bd.destroyed && collapse <= 0) {
        entry.body.visible = false;
        entry.rubble.visible = true;
        entry.statusRing.visible = false;
      } else {
        entry.body.visible = true;
        entry.rubble.visible = bd.destroyed;
        const cFrac = collapse > 0 ? collapse / 0.45 : 1;
        const sy = collapse > 0 ? Math.max(0.12, cFrac * cFrac) : bd.hitFlash > 0 ? 1 - Math.sin(bd.hitFlash * Math.PI) * 0.08 : 1;
        entry.body.scale.set(1, sy, 1);
        if (entry.turret) entry.turret.rotation.y = -bd.aim;
        if (entry.crystal) {
          entry.crystal.rotation.y = time * 1.8 + bd.id;
          const crystalY = bd.kind === "astra_turret" ? 2.18 : 2.38;
          entry.crystal.position.y = crystalY + Math.sin(time * 4 + bd.id) * 0.12;
          if (bd.kind === "astra_turret") {
            const mat = (entry.crystal as THREE.Mesh).material as THREE.MeshStandardMaterial;
            const live = b.isTriggerActive();
            const astra = bd.turretAstra ?? turretAstraFor(b.chapter);
            const hex = !live ? 0x7a8894 : astra === "agni" ? 0xff6a28 : astra === "vajra" ? 0xfff0a0 : astra === "naga_pasha" ? 0x3dcc78 : astra === "soma_freeze" ? 0x9fe6ff : astra === "parvata" ? 0xc4b49a : 0xffd24a;
            mat.color.setHex(hex);
            mat.emissive.setHex(hex);
            mat.emissiveIntensity = live ? 0.95 : 0.18;
          }
        }
        if (entry.cauldron) {
          const mat = entry.cauldron.material as THREE.MeshStandardMaterial;
          if ((bd.quenchT ?? 0) > 0) {
            mat.color.setHex(0x68d4ff);
            mat.emissive.setHex(0x1f6b8a);
          } else {
            mat.color.setHex(0xff7b22);
            mat.emissive.setHex(0xff4500);
          }
        }
        if (entry.windRings) {
          entry.windRings.rotation.y = time * 2.6 + bd.id;
          entry.windRings.children.forEach((ch, i) => {
            ch.rotation.z = time * (1.4 + i * 0.55);
          });
        }
        // Persistent status rings
        const ringMat = entry.statusRing.material as THREE.MeshBasicMaterial;
        const hexed = (bd.hexT ?? 0) > 0;
        if ((bd.sleepT ?? 0) > 0) {
          entry.statusRing.visible = true;
          ringMat.color.setHex(0xd4a8ff);
        } else if (hexed) {
          entry.statusRing.visible = true;
          ringMat.color.setHex(0xb56cff);
        } else if ((bd.quenchT ?? 0) > 0) {
          entry.statusRing.visible = true;
          ringMat.color.setHex(0x78e2ff);
        } else if ((bd.burnT ?? 0) > 0) {
          entry.statusRing.visible = true;
          ringMat.color.setHex(0xff7b22);
        } else {
          entry.statusRing.visible = false;
        }
        const hexMat = entry.hexSigil.material as THREE.MeshBasicMaterial;
        if (hexed && !bd.destroyed) {
          const pulse = 0.55 + Math.sin(time * 7 + bd.id) * 0.28;
          entry.hexSigil.visible = true;
          entry.hexSigil.rotation.z = time * 0.8 + bd.id;
          hexMat.opacity = pulse;
          entry.hexSigil.scale.setScalar(Math.max(1, bd.size * 0.72) * (0.92 + pulse * 0.12));
        } else {
          entry.hexSigil.visible = false;
        }
      }
    }

    // Troops, hero and the defending commander.
    this.units.sync(b, time, motion);
    this.scrollWater(time);
    this.updateBursts(b, dt, time);
    this.updateTurretFx(dt);
    this.updateBatch2Fx(b, dt);
    this.syncPhantoms(b, time);
    this.drawHpBars(b);

    // Dynamic FX layer (projectiles, active Astra zones, Mandir heal beams, ward/guard rings, hover preview)
    this.clearFxGroup();
    if (!this.fxSphereGeo) this.fxSphereGeo = this.registerSharedGeo(new THREE.SphereGeometry(1, 8, 6));
    if (!this.fxRingGeo) this.fxRingGeo = this.registerSharedGeo(new THREE.RingGeometry(0.88, 1, 28));
    if (!this.fxBoxGeo) this.fxBoxGeo = this.registerSharedGeo(new THREE.BoxGeometry(1, 1, 1));
    this.drawStrikeFx(dt);
    this.drawBridgeFlames(b, time);

    // 3D Parabolic shots (Sahasra-Dhanush volleys leave a fan of streak trails)
    const arrowTrail = this.fxMat(0xffe7a8, 0.85, true);
    const hexTrail = this.fxMat(0xd48cff, 0.92, true);
    const alliedTrail = this.fxMat(PHANTOM_CYAN, 0.95, true);
    for (const s of b.shots) {
      const f = Math.min(1, s.t / Math.max(0.01, s.dur));
      const fan = volleyFan(s, b.shots);
      const at = (q: number) => shotPoint(s, q, fan);
      const cur = at(f);
      const jwala = s.kind === "jwala_ball";
      const hexBolt = s.kind === "troop_arrow" && !!s.hex;
      const y0 = s.kind === "arrow" ? 2.6 : jwala ? 0.72 : 1.0;
      const y = y0 * (1 - f) + (jwala ? 0.28 : 0.35) * f + s.arc * (jwala ? 1.6 : 3.2) * f * (1 - f);
      const col = s.allied ? PHANTOM_CYAN : s.kind === "fireball" || jwala ? 0xff9b28 : s.kind === "ball" ? 0x2f2a26 : hexBolt ? 0xc77dff : 0xf4e4b8;
      const rad = s.kind === "fireball" ? 0.24 : jwala ? 0.28 : s.kind === "ball" ? 0.16 : hexBolt ? 0.13 : 0.1;
      const m = new THREE.Mesh(this.fxSphereGeo, this.fxMat(col, hexBolt ? 0.95 : 1));
      m.scale.setScalar(rad);
      m.position.set(cur.x, y, cur.z);
      this.fxGroup.add(m);
      if (jwala || (s.allied && s.kind !== "arrow")) {
        for (let i = 1; i <= 4; i++) {
          const q = Math.max(0, f - i * 0.05);
          const prev = at(q);
          const ey = y0 * (1 - q) + (jwala ? 0.28 : 0.35) * q + s.arc * (jwala ? 1.6 : 3.2) * q * (1 - q);
          const emberCol = s.allied ? (i < 3 ? PHANTOM_CYAN : 0xdcfcff) : i < 3 ? 0xff7a22 : 0xffc14a;
          const ember = new THREE.Mesh(this.fxSphereGeo, this.fxMat(emberCol, 0.55 - i * 0.08));
          ember.scale.setScalar(rad * (1 - i * 0.16));
          ember.position.set(prev.x, ey, prev.z);
          this.fxGroup.add(ember);
        }
      }
      if (s.kind === "arrow" || s.kind === "troop_arrow") {
        const trail = fan !== 0 ? 0.2 : hexBolt ? 0.18 : s.kind === "troop_arrow" && isRaidMotionEnabled() ? 0.18 : 0.12;
        const back = Math.max(0, f - trail);
        const prev = at(back);
        const by = y0 * (1 - back) + 0.35 * back + s.arc * 3.2 * back * (1 - back);
        const geo = this.trackFrameGeo(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(prev.x, by, prev.z), new THREE.Vector3(cur.x, y, cur.z)]));
        this.fxGroup.add(new THREE.Line(geo, s.allied ? alliedTrail : hexBolt ? hexTrail : arrowTrail));
        if (isRaidMotionEnabled() && s.kind === "troop_arrow") {
          const fadeBack = Math.max(0, f - trail * 1.6);
          const faded = at(fadeBack);
          const fy = y0 * (1 - fadeBack) + 0.35 * fadeBack + s.arc * 3.2 * fadeBack * (1 - fadeBack);
          const fadeGeo = this.trackFrameGeo(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(faded.x, fy, faded.z), new THREE.Vector3(prev.x, by, prev.z)]));
          this.fxGroup.add(new THREE.Line(fadeGeo, this.fxMat(hexBolt ? 0xd48cff : 0xc8ffbe, hexBolt ? 0.38 : 0.3, true)));
        }
        if (hexBolt) {
          const glow = new THREE.Mesh(this.fxSphereGeo, this.fxMat(0xe5a8ff, 0.55));
          glow.scale.setScalar(0.2);
          glow.position.set(cur.x, y, cur.z);
          this.fxGroup.add(glow);
        }
      }
    }

    this.drawAstraField(b, time);
    this.drawTurretImpacts();
    this.drawBatch2Fx(b, time);
    this.drawPhantomFx(b, dt, time);

    // Active Astra zones
    for (const z of b.zones) {
      const disc = new THREE.Mesh(this.fxRingGeo, this.fxMat(SPELLS[z.spell].color, 0.72));
      disc.scale.setScalar(z.radius);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(z.x, 0.08, z.y);
      this.fxGroup.add(disc);
    }

    // Mandir golden heal beams in 3D
    if (b.stage === "battle") {
      const beamMat = this.fxMat(0xffe078, 0.85, true);
      for (const m of b.buildings) {
        if (m.destroyed || m.kind !== "mandir") continue;
        const mx = m.x + m.size / 2;
        const mz = m.y + m.size / 2;
        const from = new THREE.Vector3(mx, 2.0, mz);
        for (const d of b.buildings) {
          if (d.destroyed || d.def.role !== "defense" || d.hp >= d.maxHp) continue;
          const dx = d.x + d.size / 2;
          const dz = d.y + d.size / 2;
          if (Math.hypot(dx - mx, dz - mz) <= MANDIR_HEAL_RADIUS) {
            const geo = this.trackFrameGeo(new THREE.BufferGeometry().setFromPoints([from, new THREE.Vector3(dx, 1.1, dz)]));
            this.fxGroup.add(new THREE.Line(geo, beamMat));
          }
        }
        if (!b.commander.dead && b.commander.hp < b.commander.maxHp && Math.hypot(b.commander.x - mx, b.commander.y - mz) <= MANDIR_HEAL_RADIUS) {
          const geo = this.trackFrameGeo(new THREE.BufferGeometry().setFromPoints([from, new THREE.Vector3(b.commander.x, 1.1, b.commander.y)]));
          this.fxGroup.add(new THREE.Line(geo, beamMat));
        }
      }
    }

    // Scouting rings (Tapa-Stambha wards + Commander guard ring + hover preview); the wards also show while aiming warded spells.
    const mirroring = b.stage !== "over" && b.selected.kind === "spell" && b.selected.id === "pratibimba" && (b.spells.pratibimba ?? 0) > 0;
    const aimingWarded = b.stage === "battle" && b.selected.kind === "spell" && (b.selected.id === "agneya" || b.selected.id === "indra" || b.selected.id === "pratibimba");
    if (b.stage === "scout" || mirroring || aimingWarded) {
      for (const st of b.buildings) {
        if (st.destroyed || st.kind !== "tapa_stambha") continue;
        const hexed = (st.hexT ?? 0) > 0;
        const r = new THREE.Mesh(this.fxRing(STAMBHA_RADIUS - 0.14, STAMBHA_RADIUS, 36), this.fxMat(0xd4a4ff, hexed ? 0.2 : 0.55));
        r.rotation.x = -Math.PI / 2;
        r.position.set(st.x + st.size / 2, 0.06, st.y + st.size / 2);
        this.fxGroup.add(r);
      }
      if (b.stage === "scout" && !b.commander.dead) {
        const g = new THREE.Mesh(this.fxRing(COMMANDER_GUARD - 0.12, COMMANDER_GUARD, 36), this.fxMat(0xff9d66, 0.5));
        g.rotation.x = -Math.PI / 2;
        g.position.set(b.commander.homeX, 0.06, b.commander.homeY);
        this.fxGroup.add(g);
      }
    }

    if (b.focusTargetId != null) {
      const focus = b.buildings.find((x) => x.id === b.focusTargetId && !x.destroyed);
      if (focus) {
        const pulse = 0.55 + 0.45 * Math.sin(time * 8);
        const rad = Math.max(0.7, focus.size * 0.55);
        const ring = new THREE.Mesh(this.fxRing(rad, rad + 0.18 + pulse * 0.08, 28), this.fxMat(0xff5c40, 0.55 + pulse * 0.35));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(focus.x + focus.size / 2, 0.12, focus.y + focus.size / 2);
        this.fxGroup.add(ring);
      }
    }
    if (b.rallyPoint && b.rallyPoint.t > 0) {
      const pole = new THREE.Mesh(this.trackFrameGeo(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6)), this.fxMat(0xfff4d0, 0.95));
      pole.position.set(b.rallyPoint.x, 0.55, b.rallyPoint.y);
      this.fxGroup.add(pole);
      const flag = new THREE.Mesh(this.trackFrameGeo(new THREE.ConeGeometry(0.22, 0.38, 3)), this.fxMat(0xffd24a, 0.95));
      flag.rotation.z = Math.PI / 2;
      flag.position.set(b.rallyPoint.x + 0.18, 0.95, b.rallyPoint.y);
      this.fxGroup.add(flag);
    }

    // Hover tile ring
    if (hoverTile && hoverTile.x >= 0 && hoverTile.y >= 0 && hoverTile.x < GRID && hoverTile.y < GRID && b.stage !== "over") {
      if (mirroring) this.drawMirrorAim(b, hoverTile);
      const ok = b.selected.kind === "spell" || b.canDeploy(hoverTile.x, hoverTile.y);
      const rad = b.selected.kind === "spell" ? SPELLS[b.selected.id].radius : 0.65;
      if (!mirroring) {
        const ring = new THREE.Mesh(this.fxRing(Math.max(0.1, rad - 0.12), rad, 28), this.fxMat(ok ? 0xffe066 : 0xff5a45, 0.78));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(hoverTile.x, 0.09, hoverTile.y);
        this.fxGroup.add(ring);
      }
    }

    this.sky?.follow(this.camera);
    this.renderer.render(this.scene, this.camera);
    this.sceneDraws = this.renderer.info.render.calls;
  }

  /** Queue VFX for events: RaidView consumes them before the 3D draw, so it forwards them here. */
  noteEvent(ev: RaidEvent, b: RaidBattle): void {
    if (ev.type === "burst" && isRaidMotionEnabled()) {
      this.strikeFx.push({ x: ev.x, z: ev.y, life: 0.28, max: 0.28, kind: "vanara" });
    }
    if (ev.type === "mantra_hex") {
      this.hexBursts.push({ x: ev.x, z: ev.y, life: 0.7, max: 0.7 });
    } else if (ev.type === "pratibimba_spawn" || ev.type === "pratibimba_expire") {
      const life = ev.type === "pratibimba_spawn" ? 0.65 : 0.5;
      this.mirrorBursts.push({ x: ev.x, z: ev.y, life, max: life, spawn: ev.type === "pratibimba_spawn" });
    } else if (ev.type === "turret_astra") {
      this.impacts.push({ x: ev.x, z: ev.y, astra: (ev.kind as TurretAstra | undefined) ?? turretAstraFor(b.chapter), life: 0.85, max: 0.85 });
    } else if (ev.type === "vayu_gust" && ev.allied) {
      // The phantom that blew it has only just fired.
      const from = b.alliedTurrets.filter((at) => at.kind === "vayu_stambha").sort((p, q) => p.sinceShot - q.sinceShot)[0];
      this.gusts.push({ x: ev.x, z: ev.y, ox: from?.x ?? ev.x, oz: from?.y ?? ev.y, life: 0.55, max: 0.55 });
    } else if (ev.type === "vayu_gust") {
      let ox = ev.x;
      let oz = ev.y;
      let best = Infinity;
      for (const bd of b.buildings) {
        if (bd.destroyed || bd.kind !== "vayu_stambha") continue;
        const cx = bd.x + bd.size / 2;
        const cz = bd.y + bd.size / 2;
        const d = Math.hypot(cx - ev.x, cz - ev.y);
        if (d < best) {
          best = d;
          ox = cx;
          oz = cz;
        }
      }
      this.gusts.push({ x: ev.x, z: ev.y, ox, oz, life: 0.55, max: 0.55 });
    }
  }

  /** Contact accents from the motion tracker. Called once per frame from RaidView. */
  noteStruck(b: RaidBattle, motion: RaidMotionTracker): void {
    if (!isRaidMotionEnabled()) return;
    for (const t of b.troops) {
      const pose = motion.troopPose(t);
      if (!pose.struck) continue;
      const x = t.target ? t.target.x + t.target.size / 2 : t.x;
      const z = t.target ? t.target.y + t.target.size / 2 : t.y;
      const kind = t.heroDef?.style === "giant" || t.def.id === "gaja" || t.def.id === "mahagaja" ? "heavy"
        : t.def.id === "dhanurdhara" || t.heroDef?.style === "bow" ? "bow"
        : t.def.id === "mantrika" ? "staff"
        : t.def.id === "garuda" ? "gust"
        : t.def.id === "vanara" ? "vanara"
        : "melee";
      if (kind === "vanara") continue;
      this.strikeFx.push({ x: kind === "bow" || kind === "staff" ? t.x : x, z: kind === "bow" || kind === "staff" ? t.y : z, life: 0.22, max: 0.22, kind });
      if (this.strikeFx.length > 48) this.strikeFx.splice(0, this.strikeFx.length - 48);
    }
    if (!b.commander.dead && motion.commanderPose(b.commander).struck) {
      this.strikeFx.push({
        x: b.commander.x, z: b.commander.y, life: 0.24, max: 0.24,
        kind: b.commander.def.style === "giant" ? "heavy" : b.commander.def.style === "bow" ? "bow" : "melee",
      });
    }
  }

  private drawStrikeFx(dt: number): void {
    const calm = settings().reducedMotion ? 0.55 : 1;
    let count = 0;
    for (let i = this.strikeFx.length - 1; i >= 0; i--) {
      const fx = this.strikeFx[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.strikeFx.splice(i, 1);
        continue;
      }
      if (!this.strikeRingMesh) {
        if (!this.fxRingGeo) this.fxRingGeo = this.registerSharedGeo(new THREE.RingGeometry(0.88, 1, 28));
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
        this.shared.add(mat);
        this.strikeRingMesh = new THREE.InstancedMesh(this.fxRingGeo, mat, 48);
        this.strikeRingMesh.frustumCulled = false;
        this.strikeRingMesh.count = 0;
        this.burstGroup.add(this.strikeRingMesh);
      }
      if (count >= 48) continue;
      const a = fx.life / fx.max;
      const heavy = fx.kind === "heavy";
      const col = fx.kind === "staff" ? 0xe5a8ff : fx.kind === "bow" ? 0xfff4c8 : fx.kind === "gust" ? 0xd9f4ff : 0xffe0a0;
      const sc = (heavy ? 0.85 : 0.42) * calm * (1.15 - a * 0.3);
      this.strikeM4.compose(this.strikeV.set(fx.x, 0.08, fx.z), this.strikeQ, this.strikeS.set(sc, sc, sc));
      this.strikeRingMesh.setMatrixAt(count, this.strikeM4);
      this.strikeCol.setHex(col).multiplyScalar(0.35 + 0.65 * a);
      this.strikeRingMesh.setColorAt(count, this.strikeCol);
      count++;
    }
    if (this.strikeRingMesh) {
      this.strikeRingMesh.count = count;
      if (count > 0) {
        this.strikeRingMesh.instanceMatrix.needsUpdate = true;
        if (this.strikeRingMesh.instanceColor) this.strikeRingMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  /** Fallback when 3D missed a consumed event: hexT jumps and Vayu-Stambha sinceShot restarts. */
  private updateBatch2Fx(b: RaidBattle, dt: number): void {
    for (const bd of b.buildings) {
      const hex = bd.hexT ?? 0;
      const prev = this.hexSeen.get(bd.id) ?? 0;
      if (hex > prev + 0.4 && !this.hexBursts.some((h) => Math.hypot(h.x - (bd.x + bd.size / 2), h.z - (bd.y + bd.size / 2)) < 0.4 && h.life > h.max - 0.08)) {
        this.hexBursts.push({ x: bd.x + bd.size / 2, z: bd.y + bd.size / 2, life: 0.7, max: 0.7 });
      }
      this.hexSeen.set(bd.id, hex);
      if (bd.kind !== "vayu_stambha" || bd.destroyed) continue;
      const shotPrev = this.vayuShot.get(bd.id) ?? 9;
      if (bd.sinceShot < 0.08 && shotPrev > 0.25) {
        const cx = bd.x + bd.size / 2;
        const cz = bd.y + bd.size / 2;
        const reach = bd.def.range ?? 5.2;
        const tx = cx + Math.cos(bd.aim) * reach * 0.7;
        const tz = cz + Math.sin(bd.aim) * reach * 0.7;
        if (!this.gusts.some((g) => Math.hypot(g.ox - cx, g.oz - cz) < 0.3 && g.life > g.max - 0.08)) {
          this.gusts.push({ x: tx, z: tz, ox: cx, oz: cz, life: 0.55, max: 0.55 });
        }
      }
      this.vayuShot.set(bd.id, bd.sinceShot);
    }
    for (let i = this.hexBursts.length - 1; i >= 0; i--) {
      this.hexBursts[i].life -= dt;
      if (this.hexBursts[i].life <= 0) this.hexBursts.splice(i, 1);
    }
    for (let i = this.gusts.length - 1; i >= 0; i--) {
      this.gusts[i].life -= dt;
      if (this.gusts[i].life <= 0) this.gusts.splice(i, 1);
    }
  }

  private drawBatch2Fx(b: RaidBattle, time: number): void {
    if (!this.fxSphereGeo) return;
    for (const bd of b.buildings) {
      if (bd.destroyed || (bd.hexT ?? 0) <= 0) continue;
      const pulse = 0.16 + Math.sin(time * 7 + bd.id) * 0.06;
      const tint = new THREE.Mesh(this.fxBoxGeo!, this.fxMat(0x8a3dff, pulse));
      tint.scale.set(bd.size * 0.92, 1.35, bd.size * 0.92);
      tint.position.set(bd.x + bd.size / 2, 0.7, bd.y + bd.size / 2);
      this.fxGroup.add(tint);
    }
    for (const hit of this.hexBursts) {
      const f = Math.max(0, hit.life / hit.max);
      const burst = new THREE.Mesh(this.fxSphereGeo, this.fxMat(0xc77dff, 0.55 * f));
      burst.scale.setScalar(0.45 + (1 - f) * 1.3);
      burst.position.set(hit.x, 0.85, hit.z);
      this.fxGroup.add(burst);
      const ring = new THREE.Mesh(this.fxRing(0.4, 0.62, 6), this.fxMat(0xe5a8ff, 0.9 * f));
      ring.scale.setScalar(0.8 + (1 - f) * 1.6);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(hit.x, 0.14, hit.z);
      this.fxGroup.add(ring);
    }
    for (const g of this.gusts) {
      const f = Math.max(0, g.life / g.max);
      const dx = g.x - g.ox;
      const dz = g.z - g.oz;
      const len = Math.max(0.4, Math.hypot(dx, dz));
      const yaw = -Math.atan2(dz, dx);
      const cone = new THREE.Mesh(this.fxBoxGeo!, this.fxMat(0x9ef0ea, 0.42 * f));
      cone.position.set((g.ox + g.x) / 2, 0.85, (g.oz + g.z) / 2);
      cone.scale.set(len, 0.18 + (1 - f) * 0.55, 0.35 + (1 - f) * 1.4);
      cone.rotation.y = yaw;
      this.fxGroup.add(cone);
      const core = new THREE.Mesh(this.fxBoxGeo!, this.fxMat(0xf4fbff, 0.55 * f));
      core.position.set((g.ox + g.x) / 2, 0.95, (g.oz + g.z) / 2);
      core.scale.set(len * 0.92, 0.08, 0.12);
      core.rotation.y = yaw;
      this.fxGroup.add(core);
      for (let i = 0; i < 7; i++) {
        const q = (i + 1) / 8;
        const spark = new THREE.Mesh(this.fxSphereGeo, this.fxMat(i % 2 ? 0xffffff : 0x7ee8e0, 0.7 * f));
        spark.scale.setScalar(0.07 + (1 - f) * 0.05);
        spark.position.set(g.ox + dx * q, 0.55 + Math.sin(time * 14 + i) * 0.18, g.oz + dz * q);
        this.fxGroup.add(spark);
      }
    }
  }

  /** Ages the Divya Astra impacts queued by noteEvent. */
  private updateTurretFx(dt: number): void {
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      this.impacts[i].life -= dt;
      if (this.impacts[i].life <= 0) this.impacts.splice(i, 1);
    }
  }

  private drawAstraField(b: RaidBattle, time: number): void {
    const live = b.isTriggerActive();
    const triggers = b.buildings.filter((bd) => bd.kind === "trigger_peetha" && !bd.destroyed);
    const turrets = b.buildings.filter((bd) => bd.kind === "astra_turret" && !bd.destroyed);
    const hot = this.fxMat(0xff5a28, 0.92);
    const gold = this.fxMat(0xffd24a, 0.78);
    const cold = this.fxMat(0x7a9aaa, 0.45);
    for (const turret of turrets) {
      let nearest: (typeof triggers)[0] | null = null;
      let best = Infinity;
      const tx = turret.x + turret.size / 2;
      const tz = turret.y + turret.size / 2;
      for (const tr of triggers) {
        const d = Math.hypot(tr.x + tr.size / 2 - tx, tr.y + tr.size / 2 - tz);
        if (d < best) {
          best = d;
          nearest = tr;
        }
      }
      if (!nearest) continue;
      const on = live && !nearest.captured;
      const px = nearest.x + nearest.size / 2;
      const pz = nearest.y + nearest.size / 2;
      const dx = tx - px;
      const dz = tz - pz;
      const len = Math.max(0.2, Math.hypot(dx, dz));
      const yaw = -Math.atan2(dz, dx);
      const ribbon = new THREE.Mesh(this.fxBoxGeo!, on ? hot : cold);
      ribbon.position.set((px + tx) / 2, 0.14, (pz + tz) / 2);
      ribbon.scale.set(len, 0.05, on ? 0.22 : 0.12);
      ribbon.rotation.y = yaw;
      ribbon.renderOrder = 3;
      this.fxGroup.add(ribbon);
      if (on) {
        const core = new THREE.Mesh(this.fxBoxGeo!, gold);
        core.position.set((px + tx) / 2, 0.18, (pz + tz) / 2);
        core.scale.set(len, 0.04, 0.08);
        core.rotation.y = yaw;
        core.renderOrder = 4;
        this.fxGroup.add(core);
      }
    }
    for (const tr of triggers) {
      const cx = tr.x + tr.size / 2;
      const cz = tr.y + tr.size / 2;
      const ring = new THREE.Mesh(
        this.fxRing(TRIGGER_CAPTURE_RADIUS - 0.1, TRIGGER_CAPTURE_RADIUS, 36),
        this.fxMat(tr.captured ? 0x7ab8d0 : 0xffb24a, tr.captured ? 0.4 : 0.55),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(cx, 0.12, cz);
      ring.renderOrder = 3;
      this.fxGroup.add(ring);
      const raw = tr.captureProgress ?? (tr.captured ? 1 : 0);
      const prog = Math.max(0, Math.min(1, raw > 1 ? raw / 100 : raw));
      if (prog > 0.01) {
        const geo = this.trackFrameGeo(new THREE.RingGeometry(TRIGGER_CAPTURE_RADIUS - 0.18, TRIGGER_CAPTURE_RADIUS + 0.04, 36, 1, -Math.PI / 2, prog * Math.PI * 2));
        const mesh = new THREE.Mesh(geo, this.fxMat(tr.captured ? 0x8ed4f0 : 0xffe066, 0.9));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(cx, 0.09, cz);
        this.fxGroup.add(mesh);
      }
      const pulse = 0.55 + Math.sin(time * 4 + tr.id) * 0.15;
      const core = new THREE.Mesh(this.fxSphereGeo!, this.fxMat(tr.captured ? 0x7ec8e8 : 0xff8a3a, pulse));
      core.scale.setScalar(0.16);
      core.position.set(cx, 1.15, cz);
      this.fxGroup.add(core);
    }
  }

  private drawTurretImpacts(): void {
    if (!this.fxSphereGeo) return;
    for (const hit of this.impacts) {
      const f = Math.max(0, hit.life / hit.max);
      if (hit.astra === "agni") {
        const burst = new THREE.Mesh(this.fxSphereGeo, this.fxMat(0xff7a22, 0.55 * f));
        burst.scale.setScalar(0.6 + (1 - f) * 1.6);
        burst.position.set(hit.x, 0.7, hit.z);
        this.fxGroup.add(burst);
        const ring = new THREE.Mesh(this.fxRingGeo!, this.fxMat(0xffc14a, 0.8 * f));
        ring.scale.setScalar(1.2 + (1 - f) * 1.8);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(hit.x, 0.1, hit.z);
        this.fxGroup.add(ring);
      } else if (hit.astra === "vajra") {
        const bolt = this.trackFrameGeo(new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(hit.x, 6.4, hit.z),
          new THREE.Vector3(hit.x + 0.18, 4.2, hit.z - 0.12),
          new THREE.Vector3(hit.x - 0.14, 2.4, hit.z + 0.1),
          new THREE.Vector3(hit.x, 0.3, hit.z),
        ]));
        this.fxGroup.add(new THREE.Line(bolt, this.fxMat(0xfff4b0, 0.95 * f, true)));
        const flash = new THREE.Mesh(this.fxSphereGeo, this.fxMat(0xfff6c8, 0.7 * f));
        flash.scale.setScalar(0.35 + (1 - f) * 0.55);
        flash.position.set(hit.x, 0.55, hit.z);
        this.fxGroup.add(flash);
      } else if (hit.astra === "naga_pasha") {
        const ring = new THREE.Mesh(this.fxRing(1.1, 1.45, 28), this.fxMat(0x2fbf6a, 0.85 * f));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(hit.x, 0.12, hit.z);
        ring.scale.setScalar(0.7 + (1 - f) * 0.6);
        this.fxGroup.add(ring);
      } else if (hit.astra === "soma_freeze") {
        const ring = new THREE.Mesh(this.fxRing(1.2, 1.7, 28), this.fxMat(0xb8f0ff, 0.8 * f));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(hit.x, 0.1, hit.z);
        ring.scale.setScalar(0.8 + (1 - f) * 0.7);
        this.fxGroup.add(ring);
        const mist = new THREE.Mesh(this.fxSphereGeo, this.fxMat(0xd8f6ff, 0.35 * f));
        mist.scale.setScalar(1.1);
        mist.position.set(hit.x, 0.55, hit.z);
        this.fxGroup.add(mist);
      } else {
        const ring = new THREE.Mesh(this.fxRingGeo!, this.fxMat(hit.astra === "parvata" ? 0xc4b49a : 0xffd24a, 0.75 * f));
        ring.scale.setScalar(1.1 + (1 - f) * 1.4);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(hit.x, 0.1, hit.z);
        this.fxGroup.add(ring);
      }
    }
  }

  /** Free every GPU resource the view made. It cannot draw again afterwards. */
  dispose(): void {
    this.clearFxGroup();
    this.clearGroup(this.phantomGroup);
    this.phantoms.clear();
    this.mirrorBursts.length = 0;
    this.impacts.length = 0;
    this.gusts.length = 0;
    this.clearGroup(this.buildingGroup);
    this.disposeCrystalClones();
    this.clearGroup(this.unitGroup);
    this.clearGroup(this.burstGroup);
    this.clearGroup(this.terrainGroup);
    this.units.dispose();
    for (const m of [this.debrisMesh, this.emberMesh, this.hpBack, this.hpFill, this.strikeRingMesh]) m?.dispose();
    for (const m of this.reflective) m.envMap = null;
    this.sky?.dispose();
    this.sky = null;
    this.sun.dispose(); // also frees its shadow map
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.shared) m.dispose();
    this.surfaces?.dispose();
    this.surfaces = null;
    this.texWater?.dispose();
    this.sharedTextures.clear();
    this.renderer?.dispose();
    this.renderer = null;
    this.available = false;
  }
}

/** Lateral rank of a Sahasra-Dhanush shaft inside a simultaneous volley, else 0. */
function volleyFan(s: Shot, shots: Shot[]): number {
  if (s.kind !== "arrow") return 0;
  const pack = shots.filter((o) => o.kind === "arrow" && Math.abs(o.x0 - s.x0) < 0.2 && Math.abs(o.y0 - s.y0) < 0.2 && Math.abs(o.t - s.t) < 0.12);
  if (pack.length < 4) return 0;
  pack.sort((a, b) => a.id - b.id);
  return pack.findIndex((o) => o.id === s.id) - (pack.length - 1) / 2;
}

/** Ground-plane shot position, fanned sideways and converging on the target. */
function shotPoint(s: Shot, q: number, fan: number): { x: number; z: number } {
  const dx = s.x1 - s.x0;
  const dz = s.y1 - s.y0;
  const len = Math.hypot(dx, dz) || 1;
  const spread = fan * 0.28 * (1 - q);
  return { x: s.x0 + dx * q + (-dz / len) * spread, z: s.y0 + dz * q + (dx / len) * spread };
}
