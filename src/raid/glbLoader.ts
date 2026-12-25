/**
 * Lazy GLB model loader for Fortress Raid 3D units (and buildings).
 *
 * Loads binary `.glb` meshes via Three.js `GLTFLoader`, extracts and merges vertex-colored
 * or textured BufferGeometry, centers the pivot cleanly at the unit's feet (y = 0),
 * and scales to the requested target height so models drop straight into `Units3D.setUnitModel()`.
 */
import * as THREE from "three";
import type { TroopId } from "./model";
import gajaGlbUrl from "../assets/models/gaja.glb?url";
import padatiGlbUrl from "../assets/models/padati.glb?url";
import dhanurdharaGlbUrl from "../assets/models/dhanurdhara.glb?url";
import ashvarohiGlbUrl from "../assets/models/ashvarohi.glb?url";
import vanaraGlbUrl from "../assets/models/vanara.glb?url";
import mahagajaGlbUrl from "../assets/models/mahagaja.glb?url";
import mantrikaGlbUrl from "../assets/models/mantrika.glb?url";
import narayaniGlbUrl from "../assets/models/narayani.glb?url";

export interface LoadedUnitModel {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/** Sculpted Kaggle-generated `.glb` URLs & target world heights for each troop kind. */
export const RAID_UNIT_GLBS: Partial<Record<TroopId, { url: string; height: number }>> = {
  gaja: { url: gajaGlbUrl, height: 1.55 },
  padati: { url: padatiGlbUrl, height: 1.0 },
  dhanurdhara: { url: dhanurdharaGlbUrl, height: 1.0 },
  ashvarohi: { url: ashvarohiGlbUrl, height: 1.35 },
  vanara: { url: vanaraGlbUrl, height: 0.95 },
  mahagaja: { url: mahagajaGlbUrl, height: 1.85 },
  mantrika: { url: mantrikaGlbUrl, height: 1.0 },
  narayani: { url: narayaniGlbUrl, height: 1.15 },
};

/**
 * Desktop TripoSR troop GLBs are fragmented marching-cubes meshes, so the swap is
 * opt-in until clean models exist. Compact / mobile already keeps procedural figurines.
 * The swap runs only when `window.__ASTRA_RAID_GLB_TROOPS__ === true` on a non-compact screen.
 */
export function raidGlbTroopsEnabled(): boolean {
  if (typeof window === "undefined") return false;
  const flag = (window as Window & { __ASTRA_RAID_GLB_TROOPS__?: boolean }).__ASTRA_RAID_GLB_TROOPS__;
  if (flag !== true) return false;
  // On compact / touch phone screens, 30k-60k-triangle marching-cubes GLBs alias into fuzzy sub-pixel blobs;
  // keep the crisp flat-shaded low-poly Units3D figurines on mobile for sharp silhouettes and faster load.
  const isCompactMobile =
    Boolean(window.matchMedia?.("(pointer: coarse)").matches) ||
    Math.min(window.innerWidth, window.innerHeight) < 600;
  return !isCompactMobile;
}

/**
 * Lazily loads all available sculpted `.glb` troop models and invokes `onLoaded`
 * as each one becomes ready (safe to call in browser; no-ops in headless tests).
 * No-ops unless `raidGlbTroopsEnabled()` is true, so desktop stays on procedural meshes by default.
 */
export function loadRaidUnitModels(onLoaded: (id: TroopId, model: LoadedUnitModel) => void): void {
  if (!raidGlbTroopsEnabled()) return;
  for (const [id, spec] of Object.entries(RAID_UNIT_GLBS) as [TroopId, { url: string; height: number }][]) {
    void loadUnitGlb(spec.url, spec.height).then((m) => {
      if (m) onLoaded(id, m);
    });
  }
}

const cache = new Map<string, Promise<LoadedUnitModel | null>>();

/**
 * Loads a `.glb` URL once, normalizes its pivot (feet at y = 0, centered XZ) and height,
 * and returns a ready-to-instance `{ geometry, material }` pair. Returns `null` on failure.
 */
export function loadUnitGlb(url: string, targetHeight: number): Promise<LoadedUnitModel | null> {
  const key = `${url}|${targetHeight}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const p = (async (): Promise<LoadedUnitModel | null> => {
    try {
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);

      let firstMesh: THREE.Mesh | null = null;
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((obj) => {
        if (!firstMesh && (obj as THREE.Mesh).isMesh) {
          firstMesh = obj as THREE.Mesh;
        }
      });
      if (!firstMesh) return null;

      const mesh = firstMesh as THREE.Mesh;
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(mesh.matrixWorld);
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      if (bb) {
        const size = new THREE.Vector3();
        bb.getSize(size);
        const h = size.y > 1e-4 ? size.y : 1;
        const s = targetHeight / h;
        const cx = (bb.min.x + bb.max.x) * 0.5;
        const cz = (bb.min.z + bb.max.z) * 0.5;
        geo.translate(-cx, -bb.min.y, -cz);
        geo.scale(s, s, s);
      }
      geo.computeVertexNormals();

      const hasVertexColors = Boolean(geo.getAttribute("color"));
      const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const material = hasVertexColors
        ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.08, flatShading: true })
        : srcMat
          ? srcMat.clone()
          : new THREE.MeshStandardMaterial({ color: 0xe0c090, roughness: 0.7, metalness: 0.08, flatShading: true });
      if (material instanceof THREE.MeshStandardMaterial) {
        material.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `{
              float ndv = saturate(dot(normalize(normal), normalize(vViewPosition)));
              float rim = pow(1.0 - ndv, 2.6);
              outgoingLight += vec3(1.0, 0.9, 0.68) * rim * 0.32;
            }
            #include <opaque_fragment>`,
          );
        };
        material.customProgramCacheKey = () => "raid-glb-unit-rim";
      }

      return { geometry: geo, material };
    } catch {
      return null;
    }
  })();

  cache.set(key, p);
  return p;
}
