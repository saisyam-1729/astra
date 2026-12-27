/**
 * Golden-hour light for the 3D raid view: the two moods (Kurukshetra and Lanka), their sky, the reflections
 * baked from it, the ground haze, and the sun's shadow box.
 */
import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { GRID } from "./model";
import { inverseToneMap, type RaidTone } from "./tone3d";

export interface LightMood {
  /** Sky colours from the horizon up. The horizon is also the fog and haze colour. */
  horizon: number;
  glow: number;
  upper: number;
  zenith: number;
  /** Earth below the horizon, seen only in reflections. */
  earth: number;
  /** Sun height in the sky, in degrees. */
  skySunElevation: number;
  rayleigh: number;
  turbidity: number;
  /** Height of the shadow-casting light, in degrees: a little above the sky's sun, so shadows stay readable. */
  sunElevation: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  envIntensity: number;
  exposure: number;
  /** Fog density close up; see fogDensityAt. */
  fogDensity: number;
}

export const NORMAL_MOOD: LightMood = {
  horizon: 0xdcae70, glow: 0xf0c98c, upper: 0x7397ae, zenith: 0x416a88, earth: 0x7a5c3a,
  skySunElevation: 14, rayleigh: 1.8, turbidity: 6,
  sunElevation: 25, sunColor: 0xffcb7d, sunIntensity: 2.15,
  hemiSky: 0x6f96c0, hemiGround: 0x5a432c, hemiIntensity: 0.26,
  envIntensity: 0.42, exposure: 0.92, fogDensity: 0.0085,
};

export const LANKA_MOOD: LightMood = {
  horizon: 0xa65c46, glow: 0xd98048, upper: 0x5a345e, zenith: 0x261c40, earth: 0x4a3028,
  skySunElevation: 8, rayleigh: 2.6, turbidity: 9,
  sunElevation: 22, sunColor: 0xff9d55, sunIntensity: 2.10,
  hemiSky: 0x635596, hemiGround: 0x3a2420, hemiIntensity: 0.22,
  envIntensity: 0.48, exposure: 0.94, fogDensity: 0.0095,
};

/**
 * The overview camera stands at +X +Z. From here the sun rakes across its view: +X walls catch it, +Z walls
 * fall into the cool fill, and shadows run across the screen.
 */
const SUN_AZIMUTH = THREE.MathUtils.degToRad(12);

/** Unit vector from the field toward the sun. */
export function sunDirection(elevationDeg: number, out = new THREE.Vector3()): THREE.Vector3 {
  const e = THREE.MathUtils.degToRad(elevationDeg);
  return out.set(Math.cos(e) * Math.cos(SUN_AZIMUTH), Math.sin(e), Math.cos(e) * Math.sin(SUN_AZIMUTH));
}

// --- Shadow box --------------------------------------------------------------------------------------

export interface ShadowBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  near: number;
  far: number;
}

/** How far casters reach past the field's edge (the ring of trees), and the tallest thing standing on it. */
export const CASTER_MARGIN = 2.2;
export const CASTER_HEIGHT = 4.8;

/** World points the shadow box must hold: the corners of the caster volume, and where the top ones' shadows land. */
export function shadowPoints(toSun: THREE.Vector3): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  for (const x of [-CASTER_MARGIN, GRID + CASTER_MARGIN]) {
    for (const z of [-CASTER_MARGIN, GRID + CASTER_MARGIN]) {
      const top = new THREE.Vector3(x, CASTER_HEIGHT, z);
      points.push(new THREE.Vector3(x, 0, z), top, top.clone().addScaledVector(toSun, -CASTER_HEIGHT / toSun.y));
    }
  }
  return points;
}

/** The smallest orthographic box, in the sun's own axes, that holds the field and every shadow it casts. */
export function fitShadowBox(sunPos: THREE.Vector3, target: THREE.Vector3): ShadowBox {
  // Same axes as the shadow camera's lookAt.
  const z = sunPos.clone().sub(target).normalize();
  const x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
  const y = z.clone().cross(x);
  const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity, near: Infinity, far: -Infinity };
  for (const p of shadowPoints(z)) {
    p.sub(sunPos);
    const depth = -p.dot(z);
    box.left = Math.min(box.left, p.dot(x));
    box.right = Math.max(box.right, p.dot(x));
    box.bottom = Math.min(box.bottom, p.dot(y));
    box.top = Math.max(box.top, p.dot(y));
    box.near = Math.min(box.near, depth);
    box.far = Math.max(box.far, depth);
  }
  const pad = 0.4;
  return {
    left: box.left - pad, right: box.right + pad, bottom: box.bottom - pad, top: box.top + pad,
    near: Math.max(0.1, box.near - pad), far: box.far + pad,
  };
}

// --- Fog ---------------------------------------------------------------------------------------------

/**
 * Fog density for a camera this far from the field's centre. A phone in portrait has to stand over 100 tiles
 * back, where a fixed density would bury the fort, so the fog at the centre is held to about 5%.
 */
export function fogDensityAt(base: number, distance: number): number {
  return Math.min(base, 0.225 / Math.max(1, distance));
}

// --- Sky ---------------------------------------------------------------------------------------------

const smooth = THREE.MathUtils.smoothstep;

/** Paints a mood's sky for a unit direction. At and below the horizon it is exactly the fog colour. */
export function createSkyPainter(mood: LightMood): (dir: THREE.Vector3, out: THREE.Color) => THREE.Color {
  const horizon = new THREE.Color(mood.horizon);
  const glow = new THREE.Color(mood.glow);
  const upper = new THREE.Color(mood.upper);
  const zenith = new THREE.Color(mood.zenith);
  const sun = sunDirection(mood.skySunElevation);
  return (dir, out) => {
    out.copy(horizon);
    if (dir.y <= 0) return out;
    out.lerp(glow, smooth(dir.y, 0, 0.14));
    out.lerp(upper, smooth(dir.y, 0.1, 0.5));
    out.lerp(zenith, smooth(dir.y, 0.45, 1));
    // Warmth spreading out from the sun, faded at the horizon so that it still meets the fog.
    const near = Math.max(0, dir.dot(sun));
    return out.lerp(glow, Math.pow(near, 6) * 0.7 * smooth(dir.y, 0, 0.12));
  };
}

/**
 * The dome is a backdrop, not a shell: it is centred on the camera, drawn first and without depth, so whatever
 * is drawn after it covers it at any distance. Its radius only has to lie between the camera's near and far.
 */
export const SKY_DOME_RADIUS = 10;
export const SKY_DOME_ORDER = -1000;

export function createSkyDomeMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
  });
}

/** Give a geometry an RGBA vertex colour per vertex. */
function paintVertices(geo: THREE.BufferGeometry, paint: (p: THREE.Vector3, rgba: THREE.Vector4) => void): void {
  const pos = geo.getAttribute("position");
  const data = new Float32Array(pos.count * 4);
  const p = new THREE.Vector3();
  const rgba = new THREE.Vector4();
  for (let i = 0; i < pos.count; i++) {
    p.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    rgba.set(1, 1, 1, 1);
    paint(p, rgba);
    rgba.toArray(data, i * 4);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(data, 4));
}

/**
 * Bake one mood's reflections. The atmospheric Sky gives the light its shape; a painted dome over it pulls
 * the colours to the mood and puts earth, not sky, below the horizon.
 */
function bakeEnvironment(pmrem: THREE.PMREMGenerator, mood: LightMood): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  const sky = new Sky();
  const skyMat = sky.material as THREE.ShaderMaterial;
  sky.scale.setScalar(90);
  const sun = sunDirection(mood.skySunElevation);
  skyMat.uniforms.sunPosition.value.copy(sun);
  const settings: Record<string, number> = {
    turbidity: mood.turbidity, rayleigh: mood.rayleigh, mieCoefficient: 0.005, mieDirectionalG: 0.8,
    // The sun light draws its own highlight, and a sharp disc bakes into speckles. Newer Sky versions only.
    showSunDisc: 0, cloudCoverage: 0, cloudDensity: 0,
  };
  for (const [name, value] of Object.entries(settings)) {
    if (skyMat.uniforms[name]) skyMat.uniforms[name].value = value;
  }
  scene.add(sky);

  const paint = createSkyPainter(mood);
  const earth = new THREE.Color(mood.earth);
  const color = new THREE.Color();
  const geo = new THREE.SphereGeometry(40, 48, 32);
  paintVertices(geo, (p, rgba) => {
    const dir = p.normalize();
    paint(dir, color);
    const below = smooth(-dir.y, 0, 0.16);
    color.lerp(earth, below);
    // Brighter than white near the sun, so brass and gold catch a real highlight.
    const gain = 1 + 2.2 * Math.pow(Math.max(0, dir.dot(sun)), 12) * (1 - below);
    rgba.set(color.r * gain, color.g * gain, color.b * gain, 0.65 + 0.35 * below);
  });
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false,
  });
  scene.add(new THREE.Mesh(geo, mat));

  const target = pmrem.fromScene(scene, 0, 0.1, 100);
  geo.dispose();
  mat.dispose();
  sky.geometry.dispose();
  skyMat.dispose();
  return target;
}

interface BuiltMood {
  mood: LightMood;
  env: THREE.WebGLRenderTarget;
  dome: THREE.BufferGeometry;
  fog: THREE.FogExp2;
}

/** Everything around the battlefield. Built once with the renderer and kept for every battle. */
export class RaidSky {
  private normal: BuiltMood;
  private lanka: BuiltMood;
  private active: BuiltMood;
  private dome: THREE.Mesh;
  private domeMat = createSkyDomeMaterial();
  // Fog is blended in after tone mapping, so the haze skips tone mapping too: that way their colours match.
  private hazeMat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false,
  });
  private wallMat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.BackSide,
  });
  private ground: THREE.Mesh;
  private wall: THREE.Mesh;

  constructor(renderer: THREE.WebGLRenderer, private scene: THREE.Scene, tone: RaidTone) {
    tone.display(this.domeMat, this.hazeMat, this.wallMat);
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.normal = this.build(pmrem, NORMAL_MOOD);
    this.lanka = this.build(pmrem, LANKA_MOOD);
    pmrem.dispose();
    this.active = this.normal;

    this.dome = new THREE.Mesh(this.normal.dome, this.domeMat);
    this.dome.renderOrder = SKY_DOME_ORDER;
    this.dome.frustumCulled = false;

    // Dust lying on the meadow: clear at the field, solid horizon colour before the meadow's edge.
    const ground = new THREE.RingGeometry(21, 58, 48, 10).rotateX(-Math.PI / 2);
    paintVertices(ground, (p, rgba) => {
      rgba.w = smooth(Math.hypot(p.x, p.z), 22, 46);
    });
    this.ground = new THREE.Mesh(ground, this.hazeMat);
    this.ground.position.set(GRID / 2, 0, GRID / 2);
    this.ground.renderOrder = -2;

    // Standing haze behind the field. Only its inner face is drawn, so it never veils the side nearest the camera.
    const H = 6;
    const wall = new THREE.CylinderGeometry(27, 27, H, 48, 4, true).translate(0, H / 2, 0);
    paintVertices(wall, (p, rgba) => {
      rgba.w = 0.30 * (1 - smooth(p.y, 0, H));
    });
    this.wall = new THREE.Mesh(wall, this.wallMat);
    this.wall.position.copy(this.ground.position);
    this.wall.renderOrder = -1;

    scene.add(this.dome, this.ground, this.wall);
  }

  private build(pmrem: THREE.PMREMGenerator, mood: LightMood): BuiltMood {
    const dome = new THREE.SphereGeometry(SKY_DOME_RADIUS, 48, 32);
    const paint = createSkyPainter(mood);
    const color = new THREE.Color();
    paintVertices(dome, (p, rgba) => {
      paint(p.normalize(), color);
      rgba.set(color.r, color.g, color.b, 1);
    });
    return { mood, env: bakeEnvironment(pmrem, mood), dome, fog: new THREE.FogExp2(mood.horizon, mood.fogDensity) };
  }

  /** The baked reflections of the mood now showing. */
  get environment(): THREE.Texture {
    return this.active.env.texture;
  }

  setMood(lanka: boolean): LightMood {
    this.active = lanka ? this.lanka : this.normal;
    const { mood, fog, dome } = this.active;
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = mood.envIntensity;
    this.scene.fog = fog;
    this.dome.geometry = dome;
    this.hazeMat.color.setHex(mood.horizon);
    this.wallMat.color.setHex(mood.horizon);
    return mood;
  }

  setHeightHaze(on: boolean): void {
    this.wall.visible = on;
  }

  /** Under post-processing fog is tone mapped with the rest, so it is undone in advance to still meet the horizon. */
  setPost(on: boolean): void {
    for (const { mood, fog } of [this.normal, this.lanka]) {
      fog.color.setHex(mood.horizon);
      if (on) inverseToneMap(fog.color, mood.exposure);
    }
  }

  /** Per frame: keep the dome on the camera, and the fog thin enough for the camera's distance. */
  follow(camera: THREE.Camera): void {
    this.dome.position.copy(camera.position);
    this.active.fog.density = fogDensityAt(this.active.mood.fogDensity, camera.position.distanceTo(this.ground.position));
  }

  dispose(): void {
    this.scene.remove(this.dome, this.ground, this.wall);
    this.scene.environment = null;
    this.scene.fog = null;
    for (const m of [this.normal, this.lanka]) {
      m.env.dispose();
      m.dome.dispose();
    }
    this.ground.geometry.dispose();
    this.wall.geometry.dispose();
    this.domeMat.dispose();
    this.hazeMat.dispose();
    this.wallMat.dispose();
  }
}
