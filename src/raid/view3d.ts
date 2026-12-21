/**
 * ASTRA — Vyuha War: Fortress Raid. Three.js 3D PBR Renderer.
 *
 * Renders the 24x24 isometric fortress simulation (RaidBattle) in real-time 3D with
 * ACES Filmic tone mapping, soft sun shadows, PBR sandstone/gold/bronze/water materials,
 * Kurukshetra vs. Lanka lighting moods, 3D arcing projectiles, and exact raycast picking.
 */
import * as THREE from "three";
import type { Building, Commander, RaidBattle } from "./engine";
import {
  COMMANDER_GUARD,
  GRID,
  MANDIR_HEAL_RADIUS,
  SPELLS,
  STAMBHA_RADIUS,
  TERRAIN_MOAT,
  TERRAIN_SLOPE,
} from "./model";

const SLOPE_H = 0.44;

interface BuildingEntry {
  group: THREE.Group;
  body: THREE.Group;
  rubble: THREE.Group;
  turret?: THREE.Object3D;
  crystal?: THREE.Object3D;
  cauldron?: THREE.Mesh;
  statusRing: THREE.Mesh;
}

interface UnitEntry {
  group: THREE.Group;
  aura?: THREE.Mesh;
}

export class Raid3DView {
  readonly canvas: HTMLCanvasElement;
  available: boolean;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.5, 160);
  private sun = new THREE.DirectionalLight(0xfff1d0, 2.2);
  private hemi = new THREE.HemisphereLight(0xdbeaff, 0x4b5c38, 0.85);
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private worldGroup = new THREE.Group();
  private terrainGroup = new THREE.Group();
  private buildingGroup = new THREE.Group();
  private unitGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  private buildingMap = new Map<number, BuildingEntry>();
  private troopMap = new Map<number, UnitEntry>();
  private commanderEntry: UnitEntry | null = null;
  private builtFor: RaidBattle | null = null;
  private terrainSig = "";
  private lankaMode: boolean | null = null;
  private width = 1;
  private height = 1;

  // Shared materials
  private matSand = new THREE.MeshStandardMaterial({ color: 0xe2c088, roughness: 0.82, metalness: 0.05 });
  private matSandDark = new THREE.MeshStandardMaterial({ color: 0xb99460, roughness: 0.88, metalness: 0.04 });
  private matWall = new THREE.MeshStandardMaterial({ color: 0xd4b686, roughness: 0.85, metalness: 0.05 });
  private matGold = new THREE.MeshStandardMaterial({ color: 0xffcf4a, roughness: 0.28, metalness: 0.78 });
  private matBronze = new THREE.MeshStandardMaterial({ color: 0x6b4f33, roughness: 0.35, metalness: 0.75 });
  private matWood = new THREE.MeshStandardMaterial({ color: 0x6b3e1f, roughness: 0.86, metalness: 0.05 });
  private matRoof = new THREE.MeshStandardMaterial({ color: 0xc85528, roughness: 0.75, metalness: 0.08 });
  private matSaffron = new THREE.MeshStandardMaterial({ color: 0xe87b28, roughness: 0.7, metalness: 0.05 });
  private matStone = new THREE.MeshStandardMaterial({ color: 0x5c534c, roughness: 0.9, metalness: 0.08 });
  private matRubble = new THREE.MeshStandardMaterial({ color: 0x8f7c64, roughness: 0.95, metalness: 0.02 });
  private matViolet = new THREE.MeshStandardMaterial({ color: 0x63487c, roughness: 0.6, metalness: 0.2 });
  private matCrystal = new THREE.MeshStandardMaterial({
    color: 0xe6b8ff,
    emissive: 0x8a3dff,
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.35,
  });
  private matWater = new THREE.MeshStandardMaterial({
    color: 0x2c82b8,
    roughness: 0.18,
    metalness: 0.35,
    transparent: true,
    opacity: 0.92,
  });
  private matSlope = new THREE.MeshStandardMaterial({ color: 0x6a9a42, roughness: 0.9, metalness: 0.02 });
  private matSlopeLanka = new THREE.MeshStandardMaterial({ color: 0x3a6f46, roughness: 0.9, metalness: 0.02 });

  /** Materials made once and shared by many meshes: never disposed with a mesh. */
  private shared = new Set<THREE.Material>();

  /** Detach every child of a group and free its GPU buffers (geometry, own materials and their textures). */
  private clearGroup(g: THREE.Object3D): void {
    for (const ch of [...g.children]) {
      g.remove(ch);
      this.disposeTree(ch);
    }
  }

  private disposeTree(o: THREE.Object3D): void {
    o.traverse((n) => {
      const m = n as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
      for (const mat of mats) {
        if (this.shared.has(mat)) continue;
        const map = (mat as THREE.MeshStandardMaterial).map;
        if (map) map.dispose();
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
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        this.renderer = renderer;
        ok = true;
      } catch {
        this.renderer = null;
      }
    }
    this.available = ok;
    if (!ok) return;
    for (const v of Object.values(this)) if (v instanceof THREE.Material) this.shared.add(v);
    // If the browser takes the GPU back, fall back to the 2D field rather than drawing black.
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.available = false;
    });

    this.sun.position.set(22, 30, 14);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 6;
    this.sun.shadow.camera.far = 75;
    const d = 20;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.sun.target.position.set(GRID / 2, 0, GRID / 2);
    this.scene.add(this.hemi);

    this.worldGroup.add(this.terrainGroup);
    this.worldGroup.add(this.buildingGroup);
    this.worldGroup.add(this.unitGroup);
    this.worldGroup.add(this.fxGroup);
    this.scene.add(this.worldGroup);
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
    if (lanka) {
      this.scene.background = new THREE.Color(0x281322);
      this.scene.fog = new THREE.FogExp2(0x281322, 0.011);
      this.sun.color.setHex(0xffb578);
      this.sun.intensity = 2.35;
      this.hemi.color.setHex(0xd992a8);
      this.hemi.groundColor.setHex(0x2a3328);
    } else {
      this.scene.background = new THREE.Color(0x274724);
      this.scene.fog = new THREE.FogExp2(0x274724, 0.009);
      this.sun.color.setHex(0xfff1d0);
      this.sun.intensity = 2.2;
      this.hemi.color.setHex(0xdbeaff);
      this.hemi.groundColor.setHex(0x4b5c38);
    }
  }

  private rebuildTerrain(b: RaidBattle, apron: Set<number>, lanka: boolean): void {
    this.clearGroup(this.terrainGroup);

    // Outer ground meadow
    const outerMat = new THREE.MeshStandardMaterial({
      color: lanka ? 0x2f5e3b : 0x5c9a3d,
      roughness: 0.94,
      metalness: 0.02,
    });
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(GRID * 3.2, GRID * 3.2), outerMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(GRID / 2, -0.04, GRID / 2);
    outer.receiveShadow = true;
    this.terrainGroup.add(outer);

    // 24x24 tiled battlefield using InstancedMesh for 1-draw-call speed
    const tileGeo = new THREE.BoxGeometry(0.98, 0.08, 0.98);
    const tileMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.02 });
    const inst = new THREE.InstancedMesh(tileGeo, tileMat, GRID * GRID);
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    let idx = 0;
    const slopeGeo = new THREE.BoxGeometry(1.0, SLOPE_H, 1.0);
    const moatGeo = new THREE.BoxGeometry(1.0, 0.12, 1.0);
    const slopeMat = lanka ? this.matSlopeLanka : this.matSlope;

    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const cell = y * GRID + x;
        const even = (x + y) % 2 === 0;
        const inApron = apron.has(cell);
        const tk = b.terrain[cell];
        dummy.position.set(x + 0.5, tk === TERRAIN_MOAT ? -0.14 : -0.04, y + 0.5);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        if (tk === TERRAIN_MOAT) {
          c.setHex(0x1f4f73);
        } else if (inApron) {
          c.setHex(lanka ? (even ? 0xd6a85c : 0xc99a4d) : even ? 0xc9a46a : 0xbe985e);
        } else {
          c.setHex(lanka ? (even ? 0x3e7a4c : 0x366e43) : even ? 0x77b84b : 0x6fae45);
        }
        inst.setColorAt(idx, c);
        idx++;

        if (tk === TERRAIN_SLOPE) {
          const m = new THREE.Mesh(slopeGeo, slopeMat);
          m.position.set(x + 0.5, SLOPE_H / 2, y + 0.5);
          m.castShadow = true;
          m.receiveShadow = true;
          this.terrainGroup.add(m);
        } else if (tk === TERRAIN_MOAT) {
          const w = new THREE.Mesh(moatGeo, this.matWater);
          w.position.set(x + 0.5, -0.05, y + 0.5);
          w.receiveShadow = true;
          this.terrainGroup.add(w);
        }
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.terrainGroup.add(inst);

    // Perimeter trees (tropical palms in Lanka, lush trees in Kurukshetra)
    const trunkGeo = new THREE.CylinderGeometry(0.1, 0.15, 0.9, 6);
    const crownGeo = lanka ? new THREE.ConeGeometry(0.75, 0.5, 6) : new THREE.DodecahedronGeometry(0.55, 0);
    const leafMat = new THREE.MeshStandardMaterial({ color: lanka ? 0x2e7d3b : 0x3c8a32, roughness: 0.85 });
    for (let i = 0; i < 26; i++) {
      const side = i % 4;
      const t = ((i * 37) % 100) / 100;
      const px = side === 0 ? -1.4 : side === 1 ? GRID + 1.4 : t * GRID;
      const pz = side === 2 ? -1.4 : side === 3 ? GRID + 1.4 : t * GRID;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, this.matWood);
      trunk.position.y = 0.45;
      trunk.castShadow = true;
      const crown = new THREE.Mesh(crownGeo, leafMat);
      crown.position.y = 1.05;
      crown.castShadow = true;
      tree.add(trunk, crown);
      tree.position.set(px, 0, pz);
      this.terrainGroup.add(tree);
    }
  }

  private buildBuildingMesh(b: Building): BuildingEntry {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const rubble = new THREE.Group();
    const s = b.size;
    let turret: THREE.Object3D | undefined;
    let crystal: THREE.Object3D | undefined;
    let cauldron: THREE.Mesh | undefined;

    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      body.add(m);
      return m;
    };

    switch (b.kind) {
      case "rajmahal": {
        addBox(s - 0.2, 0.45, s - 0.2, 0, 0.225, 0, this.matSandDark);
        addBox(s - 0.7, 1.35, s - 0.7, 0, 1.12, 0, this.matSand);
        // Central golden onion dome
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), this.matGold);
        dome.position.set(0, 1.75, 0);
        dome.castShadow = true;
        body.add(dome);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.75, 8), this.matGold);
        spire.position.set(0, 3.05, 0);
        body.add(spire);
        // 4 corner chhatri turrets
        for (const cx of [-1.25, 1.25]) {
          for (const cz of [-1.25, 1.25]) {
            addBox(0.55, 1.65, 0.55, cx, 1.0, cz, this.matSand);
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), this.matGold);
            cap.position.set(cx, 1.95, cz);
            cap.castShadow = true;
            body.add(cap);
          }
        }
        break;
      }
      case "dhanush_burj": {
        addBox(1.5, 0.4, 1.5, 0, 0.2, 0, this.matSandDark);
        addBox(1.15, 2.1, 1.15, 0, 1.45, 0, this.matSand);
        addBox(1.45, 0.28, 1.45, 0, 2.55, 0, this.matWood);
        // Sentinel archer on top
        const sent = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.55, 8), this.matRoof);
        sent.position.set(0, 2.95, 0);
        body.add(sent);
        break;
      }
      case "shataghni": {
        addBox(1.8, 0.55, 1.8, 0, 0.275, 0, this.matSandDark);
        const pivot = new THREE.Group();
        pivot.position.set(0, 0.85, 0);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.35, 10), this.matBronze);
        barrel.rotation.z = -Math.PI / 2;
        barrel.position.set(0.32, 0.1, 0);
        barrel.castShadow = true;
        pivot.add(barrel);
        body.add(pivot);
        turret = pivot;
        break;
      }
      case "agni_kund": {
        addBox(1.9, 0.5, 1.9, 0, 0.25, 0, this.matStone);
        addBox(1.4, 0.55, 1.4, 0, 0.75, 0, this.matStone);
        const fireMat = new THREE.MeshStandardMaterial({
          color: 0xff7b22,
          emissive: 0xff4500,
          emissiveIntensity: 1.1,
          roughness: 0.3,
        });
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.45, 0.4, 10), fireMat);
        pot.position.set(0, 1.12, 0);
        body.add(pot);
        cauldron = pot;
        break;
      }
      case "tapa_stambha": {
        addBox(1.4, 0.35, 1.4, 0, 0.175, 0, this.matViolet);
        addBox(0.85, 1.1, 0.85, 0, 0.9, 0, this.matViolet);
        const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), this.matCrystal);
        cr.position.set(0, 2.1, 0);
        cr.castShadow = true;
        body.add(cr);
        crystal = cr;
        break;
      }
      case "mandir": {
        addBox(1.6, 0.3, 1.6, 0, 0.15, 0, this.matSandDark);
        addBox(1.25, 0.65, 1.25, 0, 0.62, 0, this.matSand);
        addBox(0.95, 0.5, 0.95, 0, 1.18, 0, this.matSaffron);
        addBox(0.65, 0.45, 0.65, 0, 1.64, 0, this.matRoof);
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 8), this.matGold);
        fin.position.set(0, 2.1, 0);
        body.add(fin);
        break;
      }
      case "kosha": {
        addBox(1.9, 0.35, 1.9, 0, 0.175, 0, this.matSandDark);
        addBox(1.5, 0.75, 1.5, 0, 0.72, 0, this.matSand);
        const mound = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.55, 8), this.matGold);
        mound.position.set(0, 1.35, 0);
        mound.castShadow = true;
        body.add(mound);
        break;
      }
      case "anna": {
        addBox(1.9, 0.85, 1.6, 0, 0.425, 0, this.matWood);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.85, 4), this.matSaffron);
        roof.rotation.y = Math.PI / 4;
        roof.position.set(0, 1.25, 0);
        roof.castShadow = true;
        body.add(roof);
        break;
      }
      case "shivir": {
        const tent = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.35, 6), this.matRoof);
        tent.position.set(0, 0.68, 0);
        tent.castShadow = true;
        body.add(tent);
        break;
      }
      case "kantaka": {
        addBox(0.92, 1.15, 0.92, 0, 0.575, 0, this.matWood);
        addBox(0.96, 0.2, 0.96, 0, 1.22, 0, this.matSandDark);
        break;
      }
      default: {
        // Wall
        addBox(0.94, 0.95, 0.94, 0, 0.475, 0, this.matWall);
        addBox(0.45, 0.25, 0.45, 0, 1.05, 0, this.matSand);
        break;
      }
    }

    // Rubble heap shown after destruction
    const rCount = b.def.role === "wall" ? 3 : 6;
    for (let i = 0; i < rCount; i++) {
      const a = (i / rCount) * Math.PI * 2 + b.id;
      const rr = (0.15 + ((b.id + i * 7) % 10) * 0.04) * s;
      const blk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.06, 0), this.matRubble);
      blk.position.set(Math.cos(a) * rr, 0.12, Math.sin(a) * rr);
      blk.scale.set(1.2, 0.6, 1.0);
      blk.receiveShadow = true;
      rubble.add(blk);
    }
    rubble.visible = false;

    const ringGeo = new THREE.RingGeometry(s * 0.42, s * 0.52, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 });
    const statusRing = new THREE.Mesh(ringGeo, ringMat);
    statusRing.rotation.x = -Math.PI / 2;
    statusRing.position.y = 0.07;
    statusRing.visible = false;

    group.add(body, rubble, statusRing);
    group.position.set(b.x + s / 2, 0, b.y + s / 2);
    this.buildingGroup.add(group);
    return { group, body, rubble, turret, crystal, cauldron, statusRing };
  }

  private buildUnitMesh(id: string, colorHex: string, trimHex: string, isHero: boolean, isCommander: boolean, isGiant: boolean): UnitEntry {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex), roughness: 0.65, metalness: 0.15 });
    const trimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(trimHex), roughness: 0.35, metalness: 0.6 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b27a, roughness: 0.7 });

    if (id === "gaja" && !isHero && !isCommander) {
      // 3D War Elephant!
      const elMat = new THREE.MeshStandardMaterial({ color: 0x7d7a88, roughness: 0.82 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.62, 1.05), elMat);
      body.position.set(0, 0.56, 0);
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), elMat);
      head.position.set(0, 0.76, 0.56);
      head.castShadow = true;
      const howdah = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.54), trimMat);
      howdah.position.set(0, 1.02, -0.05);
      howdah.castShadow = true;
      const tuskMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, roughness: 0.3 });
      for (const sx of [-0.15, 0.15]) {
        const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.34, 6), tuskMat);
        tusk.rotation.x = Math.PI * 0.42;
        tusk.position.set(sx, 0.64, 0.85);
        group.add(tusk);
      }
      group.add(body, head, howdah);
    } else if (id === "ashvarohi" && !isHero && !isCommander) {
      // Mounted cavalry
      const horseMat = new THREE.MeshStandardMaterial({ color: 0x7a4b28, roughness: 0.8 });
      const horse = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.4, 0.78), horseMat);
      horse.position.set(0, 0.38, 0);
      horse.castShadow = true;
      const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.48, 8), bodyMat);
      rider.position.set(0, 0.76, 0);
      rider.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), skinMat);
      head.position.set(0, 1.08, 0);
      group.add(horse, rider, head);
    } else {
      const scale = isCommander ? (isGiant ? 1.65 : 1.35) : isHero ? 1.32 : 0.92;
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.22 * scale, 0.62 * scale, 8), bodyMat);
      torso.position.y = 0.34 * scale;
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.15 * scale, 10, 8), skinMat);
      head.position.y = 0.74 * scale;
      head.castShadow = true;
      group.add(torso, head);
      if (isHero || isCommander) {
        const crown = new THREE.Mesh(new THREE.ConeGeometry(0.16 * scale, 0.26 * scale, 6), this.matGold);
        crown.position.y = 0.96 * scale;
        group.add(crown);
      } else {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 8, 6), trimMat);
        cap.position.y = 0.82 * scale;
        group.add(cap);
      }
    }

    let aura: THREE.Mesh | undefined;
    if (isHero || isCommander) {
      const aMat = new THREE.MeshBasicMaterial({
        color: isHero ? 0xffe066 : 0xff7043,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      });
      aura = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.65, 24), aMat);
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.05;
      group.add(aura);
    }

    this.unitGroup.add(group);
    return { group, aura };
  }

  private resetSceneFor(b: RaidBattle, apron: Set<number>): void {
    this.clearGroup(this.buildingGroup);
    this.buildingMap.clear();
    this.clearGroup(this.unitGroup);
    this.troopMap.clear();
    this.commanderEntry = null;
    const lanka = b.chapter >= 7;
    this.applyMood(lanka);
    this.rebuildTerrain(b, apron, lanka);
    for (const bd of b.buildings) {
      this.buildingMap.set(bd.id, this.buildBuildingMesh(bd));
    }
    const cmd = b.commander;
    this.commanderEntry = this.buildUnitMesh(cmd.def.style, cmd.def.color, cmd.def.trim, false, true, cmd.def.style === "giant");
    this.builtFor = b;
    this.terrainSig = b.terrain.join("");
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
    hoverTile: { x: number; y: number } | null
  ): void {
    if (!this.renderer || !this.available) return;
    const rw = Math.max(1, Math.floor(w));
    const rh = Math.max(1, Math.floor(h));
    if (rw !== this.width || rh !== this.height) {
      this.width = rw;
      this.height = rh;
      this.renderer.setSize(rw, rh, false);
    }

    if (this.builtFor !== b) {
      this.resetSceneFor(b, apron);
    } else {
      const sig = b.terrain.join("");
      if (sig !== this.terrainSig) {
        this.terrainSig = sig;
        this.rebuildTerrain(b, apron, b.chapter >= 7);
      }
    }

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
          entry.crystal.position.y = 2.05 + Math.sin(time * 4 + bd.id) * 0.14;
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
        // Persistent status rings
        const ringMat = entry.statusRing.material as THREE.MeshBasicMaterial;
        if ((bd.sleepT ?? 0) > 0) {
          entry.statusRing.visible = true;
          ringMat.color.setHex(0xd4a8ff);
        } else if ((bd.quenchT ?? 0) > 0) {
          entry.statusRing.visible = true;
          ringMat.color.setHex(0x78e2ff);
        } else if ((bd.burnT ?? 0) > 0) {
          entry.statusRing.visible = true;
          ringMat.color.setHex(0xff7b22);
        } else {
          entry.statusRing.visible = false;
        }
      }
    }

    // Sync troops & Hero
    const aliveIds = new Set<number>();
    for (const t of b.troops) {
      aliveIds.add(t.id);
      let entry = this.troopMap.get(t.id);
      if (!entry) {
        entry = this.buildUnitMesh(
          t.def.id,
          t.heroDef?.color ?? t.def.color,
          t.heroDef?.trim ?? t.def.trim,
          Boolean(t.heroId),
          false,
          t.heroDef?.style === "giant"
        );
        this.troopMap.set(t.id, entry);
      }
      const lift = b.terrainAt(t.x, t.y) === TERRAIN_SLOPE ? SLOPE_H : 0;
      const bob = !t.attacking ? Math.abs(Math.sin(t.walkPhase)) * 0.12 : 0;
      entry.group.position.set(t.x, lift + bob, t.y);
      entry.group.rotation.y = t.facing > 0 ? Math.PI * 0.25 : -Math.PI * 0.75;
      entry.group.visible = (t.cloakedT ?? 0) <= 0 || Math.sin(time * 16) > 0;
    }
    for (const [id, entry] of this.troopMap.entries()) {
      if (!aliveIds.has(id)) {
        this.unitGroup.remove(entry.group);
        this.disposeTree(entry.group);
        this.troopMap.delete(id);
      }
    }

    // Sync defending Commander
    if (this.commanderEntry) {
      const c: Commander = b.commander;
      this.commanderEntry.group.visible = !c.dead;
      if (!c.dead) {
        const lift = b.terrainAt(c.x, c.y) === TERRAIN_SLOPE ? SLOPE_H : 0;
        const bob = !c.attacking ? Math.abs(Math.sin(c.walkPhase)) * 0.1 : 0;
        this.commanderEntry.group.position.set(c.x, lift + bob, c.y);
        if (this.commanderEntry.aura) {
          const s = c.rageT > 0 ? 1.25 + Math.sin(time * 12) * 0.12 : 1;
          this.commanderEntry.aura.scale.set(s, s, 1);
        }
      }
    }

    // Dynamic FX layer (projectiles, active Astra zones, Mandir heal beams, ward/guard rings, hover preview)
    this.clearGroup(this.fxGroup);

    // 3D Parabolic shots
    for (const s of b.shots) {
      const f = Math.min(1, s.t / Math.max(0.01, s.dur));
      const x = s.x0 + (s.x1 - s.x0) * f;
      const z = s.y0 + (s.y1 - s.y0) * f;
      const y0 = s.kind === "arrow" ? 2.6 : 1.0;
      const y = y0 * (1 - f) + 0.35 * f + s.arc * 3.2 * f * (1 - f);
      const col = s.kind === "fireball" ? 0xff9b28 : s.kind === "ball" ? 0x2f2a26 : 0xf4e4b8;
      const rad = s.kind === "fireball" ? 0.24 : s.kind === "ball" ? 0.16 : 0.1;
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(rad, 8, 6),
        new THREE.MeshBasicMaterial({ color: col })
      );
      m.position.set(x, y, z);
      this.fxGroup.add(m);
    }

    // Active Astra zones
    for (const z of b.zones) {
      const col = new THREE.Color(SPELLS[z.spell].color);
      const disc = new THREE.Mesh(
        new THREE.RingGeometry(z.radius * 0.88, z.radius, 32),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(z.x, 0.08, z.y);
      this.fxGroup.add(disc);
    }

    // Mandir golden heal beams in 3D
    if (b.stage === "battle") {
      const beamMat = new THREE.LineBasicMaterial({ color: 0xffe078, transparent: true, opacity: 0.85 });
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
            const geo = new THREE.BufferGeometry().setFromPoints([from, new THREE.Vector3(dx, 1.1, dz)]);
            this.fxGroup.add(new THREE.Line(geo, beamMat));
          }
        }
        if (!b.commander.dead && b.commander.hp < b.commander.maxHp && Math.hypot(b.commander.x - mx, b.commander.y - mz) <= MANDIR_HEAL_RADIUS) {
          const geo = new THREE.BufferGeometry().setFromPoints([from, new THREE.Vector3(b.commander.x, 1.1, b.commander.y)]);
          this.fxGroup.add(new THREE.Line(geo, beamMat));
        }
      }
    }

    // Scouting rings (Tapa-Stambha wards + Commander guard ring + hover preview)
    if (b.stage === "scout") {
      for (const st of b.buildings) {
        if (st.destroyed || st.kind !== "tapa_stambha") continue;
        const r = new THREE.Mesh(
          new THREE.RingGeometry(STAMBHA_RADIUS - 0.14, STAMBHA_RADIUS, 36),
          new THREE.MeshBasicMaterial({ color: 0xd4a4ff, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
        );
        r.rotation.x = -Math.PI / 2;
        r.position.set(st.x + st.size / 2, 0.06, st.y + st.size / 2);
        this.fxGroup.add(r);
      }
      if (!b.commander.dead) {
        const g = new THREE.Mesh(
          new THREE.RingGeometry(COMMANDER_GUARD - 0.12, COMMANDER_GUARD, 36),
          new THREE.MeshBasicMaterial({ color: 0xff9d66, side: THREE.DoubleSide, transparent: true, opacity: 0.5 })
        );
        g.rotation.x = -Math.PI / 2;
        g.position.set(b.commander.homeX, 0.06, b.commander.homeY);
        this.fxGroup.add(g);
      }
    }

    // Hover tile ring
    if (hoverTile && hoverTile.x >= 0 && hoverTile.y >= 0 && hoverTile.x < GRID && hoverTile.y < GRID && b.stage !== "over") {
      const ok = b.selected.kind === "spell" || b.canDeploy(hoverTile.x, hoverTile.y);
      const rad = b.selected.kind === "spell" ? SPELLS[b.selected.id].radius : 0.65;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(0.1, rad - 0.12), rad, 28),
        new THREE.MeshBasicMaterial({ color: ok ? 0xffe066 : 0xff5a45, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(hoverTile.x, 0.09, hoverTile.y);
      this.fxGroup.add(ring);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
