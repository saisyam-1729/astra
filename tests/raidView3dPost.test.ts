import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { FIRE_ALPHA, FIRE_CORE, FIRE_EDGE } from "../src/raid/life3d";
import { createSkyPainter, LANKA_MOOD, NORMAL_MOOD, sunDirection } from "../src/raid/light3d";
import { LANKA_GRADE, NORMAL_GRADE, RaidPost } from "../src/raid/post3d";
import {
  BLOOM_THRESHOLD, capRadiance, GLINT_CEILING, glowRadiance, inverseToneMap, luminance, MATTE_CEILING, RaidTone, toneMap,
} from "../src/raid/tone3d";
import { Raid3DView } from "../src/raid/view3d";

const SCENE_DRAWS = 40;
const flags = globalThis as { __ASTRA_RAID_POST_ACTIVE__?: boolean };

interface Draw {
  scene: THREE.Object3D;
  target: THREE.WebGLRenderTarget | null;
}

/** Stands in for WebGLRenderer: no GPU, but it keeps three.js's draw-call bookkeeping and notes where each draw went. */
class FakeRenderer {
  draws: Draw[] = [];
  autoClear = true;
  toneMapping: THREE.ToneMapping = THREE.ACESFilmicToneMapping;
  toneMappingExposure = 0.92;
  outputColorSpace: string = THREE.SRGBColorSpace;
  capabilities = { maxSamples: 4 };
  extensions = { has: () => true };
  xr = { enabled: false };
  info = {
    autoReset: true,
    render: { calls: 0 },
    reset(): void { this.render.calls = 0; },
  };
  private target: THREE.WebGLRenderTarget | null = null;
  private size = new THREE.Vector2(800, 450);
  private ratio = 1;

  constructor(readonly scene: THREE.Scene) {}

  getPixelRatio(): number { return this.ratio; }
  setPixelRatio(r: number): void { this.ratio = r; }
  getSize(out: THREE.Vector2): THREE.Vector2 { return out.copy(this.size); }
  setSize(w: number, h: number): void { this.size.set(w, h); }
  getDrawingBufferSize(out: THREE.Vector2): THREE.Vector2 { return out.copy(this.size).multiplyScalar(this.ratio).floor(); }
  getRenderTarget(): THREE.WebGLRenderTarget | null { return this.target; }
  setRenderTarget(t: THREE.WebGLRenderTarget | null): void { this.target = t; }
  getClearColor(out: THREE.Color): THREE.Color { return out; }
  getClearAlpha(): number { return 1; }
  setClearColor(): void {}
  setClearAlpha(): void {}
  clear(): void {}
  clearDepth(): void {}
  dispose(): void {}
  render(scene: THREE.Object3D): void {
    if (this.info.autoReset) this.info.reset();
    this.info.render.calls += scene === this.scene ? SCENE_DRAWS : 1;
    this.draws.push({ scene, target: this.target });
  }
}

function openPost(): { post: RaidPost; fake: FakeRenderer; scene: THREE.Scene } {
  const scene = new THREE.Scene();
  const fake = new FakeRenderer(scene);
  return { post: new RaidPost(fake as never, scene, new THREE.PerspectiveCamera()), fake, scene };
}

/** The parts of the view these tests reach into. */
interface Inside {
  renderer: unknown;
  scene: THREE.Scene;
  sky: unknown;
  post: RaidPost | null;
  tone: RaidTone;
  governor: { sample(ms: number): boolean };
  applyQuality(q: "high" | "low"): void;
  watchFrameTime(): void;
  drawFrame(): void;
}

function openView(): { view: Raid3DView; inside: Inside; fake: FakeRenderer; skyPost: ReturnType<typeof vi.fn> } {
  const view = new Raid3DView();
  const inside = view as unknown as Inside;
  const fake = new FakeRenderer(inside.scene);
  const skyPost = vi.fn();
  inside.renderer = fake;
  inside.sky = { setHeightHaze() {}, setPost: skyPost, dispose() {} };
  return { view, inside, fake, skyPost };
}

const views: Raid3DView[] = [];
const open = (): ReturnType<typeof openView> => {
  const o = openView();
  views.push(o.view);
  return o;
};

describe("post-processing by quality tier", () => {
  beforeEach(() => { vi.stubGlobal("window", { devicePixelRatio: 1 }); });
  afterEach(() => {
    for (const v of views.splice(0)) v.dispose();
    vi.unstubAllGlobals();
    delete flags.__ASTRA_RAID_POST_ACTIVE__;
  });

  it("makes nothing at all on low, which draws straight to the canvas", () => {
    const { view, inside, fake } = open();
    inside.applyQuality("low");
    inside.drawFrame();
    expect(inside.post).toBeNull();
    expect(inside.tone.post.value).toBe(0);
    expect(fake.draws).toEqual([{ scene: inside.scene, target: null }]);
    expect(view.sceneDraws).toBe(SCENE_DRAWS);
    expect(flags.__ASTRA_RAID_POST_ACTIVE__).toBe(false);
  });

  it("goes through the composer on high, and counts every draw of the frame", () => {
    const { view, inside, fake, skyPost } = open();
    inside.applyQuality("high");
    inside.drawFrame();
    expect(inside.post).not.toBeNull();
    expect(inside.tone.post.value).toBe(1);
    expect(skyPost).toHaveBeenLastCalledWith(true);
    expect(flags.__ASTRA_RAID_POST_ACTIVE__).toBe(true);
    expect(fake.draws.filter((d) => d.scene === inside.scene)).toHaveLength(1);
    expect(view.sceneDraws).toBe(SCENE_DRAWS + fake.draws.length - 1);
    expect(view.sceneDraws).toBeGreaterThan(SCENE_DRAWS + 2);
    expect(fake.info.autoReset).toBe(true);
  });

  it("steps down in the same frame, to a direct picture that is still tone mapped", () => {
    const { inside, fake, skyPost } = open();
    inside.applyQuality("high");
    inside.drawFrame();
    const dispose = vi.spyOn(inside.post!, "dispose");
    fake.draws = [];

    inside.governor.sample = () => true;
    inside.watchFrameTime();
    expect(dispose).toHaveBeenCalledOnce();
    expect(inside.post).toBeNull();
    expect(flags.__ASTRA_RAID_POST_ACTIVE__).toBe(false);
    inside.drawFrame();
    // three.js tone maps materials itself exactly when the target is the canvas.
    expect(fake.draws).toEqual([{ scene: inside.scene, target: null }]);
    expect(fake.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(inside.tone.post.value).toBe(0);
    expect(skyPost).toHaveBeenLastCalledWith(false);
  });

  it("stays direct on a GPU that cannot draw half-float targets", () => {
    const { inside, fake } = open();
    fake.extensions.has = () => false;
    inside.applyQuality("high");
    inside.drawFrame();
    expect(inside.post).toBeNull();
    expect(flags.__ASTRA_RAID_POST_ACTIVE__).toBe(false);
  });
});

describe("the pipeline", () => {
  it("is scene, bloom, grade and output: no motion blur, no depth of field", () => {
    const { post } = openPost();
    expect(post.composer.passes.map((p) => p.constructor.name)).toEqual(["RenderPass", "UnrealBloomPass", "ShaderPass", "OutputPass"]);
    post.dispose();
  });

  it("draws the scene as multisampled linear light every frame, and tone maps once, onto the canvas", () => {
    const { post, fake, scene } = openPost();
    for (let frame = 0; frame < 3; frame++) {
      fake.draws = [];
      post.render();
      const drawn = fake.draws.filter((d) => d.scene === scene);
      expect(drawn).toHaveLength(1);
      expect(drawn[0].target?.texture.type).toBe(THREE.HalfFloatType);
      expect(drawn[0].target?.samples).toBe(4);
      expect(fake.draws.filter((d) => d.target === null)).toEqual([fake.draws[fake.draws.length - 1]]);
    }
    const output = post.composer.passes[3] as OutputPass;
    expect(output.material.defines).toHaveProperty("ACES_FILMIC_TONE_MAPPING");
    expect(output.uniforms.toneMappingExposure.value).toBe(fake.toneMappingExposure);
    expect(post.grade.toneMapped).toBe(false);
    expect(post.grade.fragmentShader).not.toMatch(/tonemapping|colorspace/);
    post.dispose();
  });

  it("restores the draw-call counter even when a pass throws", () => {
    const { post, fake } = openPost();
    vi.spyOn(post.composer, "render").mockImplementation(() => { throw new Error("lost"); });
    expect(() => post.render()).toThrow("lost");
    expect(fake.info.autoReset).toBe(true);
    post.dispose();
  });

  it("resizes the targets it has, in real pixels", () => {
    const { post, fake } = openPost();
    const { renderTarget1, renderTarget2 } = post.composer;
    fake.setPixelRatio(1.5);
    fake.setSize(1001, 601);
    post.resize();
    expect(post.composer.renderTarget1).toBe(renderTarget1);
    expect(post.composer.renderTarget2).toBe(renderTarget2);
    for (const t of [renderTarget1, renderTarget2]) expect([t.width, t.height]).toEqual([1501, 901]);
    post.dispose();
  });

  it("frees every target and the materials", () => {
    const { post } = openPost();
    const made = new Set<object>([post.composer.renderTarget1, post.composer.renderTarget2, post.grade, (post.composer.passes[3] as OutputPass).material]);
    for (const v of Object.values(post.bloom).flat()) if ((v as THREE.WebGLRenderTarget | null)?.isRenderTarget) made.add(v as object);
    expect(made.size).toBeGreaterThan(8);
    const freed = new Set<object>();
    for (const o of made) (o as THREE.EventDispatcher<{ dispose: object }>).addEventListener("dispose", () => freed.add(o));
    post.dispose();
    expect(freed.size).toBe(made.size);
  });
});

describe("mood grading", () => {
  it("switches between the two moods and back", () => {
    const { post } = openPost();
    const u = post.grade.uniforms;
    for (const [lanka, g] of [[true, LANKA_GRADE], [false, NORMAL_GRADE]] as const) {
      post.setMood(lanka);
      expect(u.uShadow.value.toArray()).toEqual([...g.shadow]);
      expect(u.uHighlight.value.toArray()).toEqual([...g.highlight]);
      expect([u.uSaturation.value, u.uContrast.value, u.uVignette.value]).toEqual([g.saturation, g.contrast, g.vignette]);
    }
    post.dispose();
  });

  it("stays light: warm highlights, cool shadows, unchanged brightness, a subtle vignette", () => {
    for (const g of [NORMAL_GRADE, LANKA_GRADE]) {
      expect(g.vignette).toBeGreaterThanOrEqual(0.1);
      expect(g.vignette).toBeLessThanOrEqual(0.15);
      expect(g.highlight[0]).toBeGreaterThan(g.highlight[2]);
      expect(g.shadow[2]).toBeGreaterThan(g.shadow[0]);
      for (const t of [g.shadow, g.highlight]) expect(Math.abs(luminance(new THREE.Color(...t)) - 1)).toBeLessThan(0.03);
      expect(g.saturation).toBeLessThan(1.1);
      expect(g.contrast).toBeLessThan(1.1);
    }
    expect(LANKA_GRADE.contrast).toBeGreaterThan(NORMAL_GRADE.contrast);
    expect(LANKA_GRADE.shadow[2]).toBeGreaterThan(NORMAL_GRADE.shadow[2]);
  });
});

describe.each([["normal", NORMAL_MOOD], ["lanka", LANKA_MOOD]] as const)("what blooms in the %s mood", (_name, mood) => {
  it("is never sunlit stone, grass or cloth", () => {
    const sun = new THREE.Color(mood.sunColor).multiplyScalar(mood.sunIntensity / Math.PI);
    const sky = new THREE.Color(mood.glow).multiplyScalar(mood.envIntensity);
    const hemi = new THREE.Color(mood.hemiSky).multiplyScalar(mood.hemiIntensity / Math.PI);
    for (const hex of [0xe2c088, 0xd4b686, 0x788f4a, 0x728846, 0xe87b28, 0xffffff]) {
      const lit = new THREE.Color(hex).multiply(sun.clone().add(sky).add(hemi));
      expect(luminance(lit)).toBeLessThan(MATTE_CEILING);
    }
    // Whatever the light does, the shader holds it under the threshold.
    expect(luminance(capRadiance(new THREE.Color(40, 30, 20), MATTE_CEILING))).toBeCloseTo(MATTE_CEILING);
    expect(MATTE_CEILING).toBeLessThan(BLOOM_THRESHOLD);
  });

  it("is never the sky, and the final tone mapping brings the sky back as painted", () => {
    const paint = createSkyPainter(mood);
    const sun = sunDirection(mood.skySunElevation);
    const painted = new THREE.Color();
    for (const y of [0, 0.1, 0.2, 0.4, 0.7, 1]) {
      for (const dir of [new THREE.Vector3(1, y, 0.3), new THREE.Vector3(-1, y, 0), sun.clone()]) {
        paint(dir.normalize(), painted);
        const light = inverseToneMap(painted.clone(), mood.exposure);
        expect(luminance(light)).toBeLessThan(MATTE_CEILING);
        const shown = toneMap(light, mood.exposure);
        for (const ch of ["r", "g", "b"] as const) expect(Math.abs(shown[ch] - painted[ch])).toBeLessThan(0.01);
      }
    }
  });
});

describe("what does bloom", () => {
  it("is the core of a flame, over the darkest ground, but not its edge", () => {
    expect(luminance(new THREE.Color(...FIRE_CORE)) * FIRE_ALPHA).toBeGreaterThan(BLOOM_THRESHOLD);
    expect(luminance(new THREE.Color(...FIRE_EDGE))).toBeLessThan(BLOOM_THRESHOLD);
  });

  it("is a fresh ember, until it cools", () => {
    // The colours RaidLife.updateEmbers writes for new and spent embers.
    expect(luminance(new THREE.Color(2.4, 1.35, 0.3))).toBeGreaterThan(BLOOM_THRESHOLD);
    expect(luminance(new THREE.Color(2.4, 0.35, 0.06))).toBeLessThan(BLOOM_THRESHOLD);
  });

  it("is every astra colour, dark ones too, without blinding", () => {
    for (const hex of [0xff6a28, 0xfff0a0, 0x3dcc78, 0x9fe6ff, 0xc4b49a, 0xffd24a, 0x8a3dff, 0xc77dff, 0x7ef0ff, 0x2fbf6a, 0x000000]) {
      const l = luminance(glowRadiance(new THREE.Color(hex)));
      expect(l).toBeGreaterThan(BLOOM_THRESHOLD);
      expect(l).toBeLessThanOrEqual(GLINT_CEILING + 1e-6);
    }
  });

  it("is a sun glint on gold, held to a ceiling, but not gold in plain light", () => {
    const gold = new THREE.Color(0xffc652);
    expect(luminance(capRadiance(gold.clone().multiplyScalar(30), GLINT_CEILING))).toBeCloseTo(GLINT_CEILING);
    expect(GLINT_CEILING).toBeGreaterThan(BLOOM_THRESHOLD);
    const plain = gold.clone().multiply(new THREE.Color(NORMAL_MOOD.glow)).multiplyScalar(1.85);
    expect(luminance(plain)).toBeLessThan(BLOOM_THRESHOLD);
  });
});

describe("material rules", () => {
  function compile(mat: THREE.Material, lib: "standard" | "basic") {
    const shader = {
      uniforms: {} as Record<string, { value: number }>,
      vertexShader: THREE.ShaderLib[lib].vertexShader,
      fragmentShader: THREE.ShaderLib[lib].fragmentShader,
    };
    mat.onBeforeCompile(shader as never, null as never);
    return shader;
  }

  it("act before three.js's own tone mapping, only while post-processing, on top of earlier hooks", () => {
    const tone = new RaidTone();
    const mat = new THREE.MeshStandardMaterial();
    mat.onBeforeCompile = (s) => { s.fragmentShader = `// earlier\n${s.fragmentShader}`; };
    const before = mat.customProgramCacheKey();
    tone.matte(mat);
    const { fragmentShader, uniforms } = compile(mat, "standard");
    expect(fragmentShader).toContain("// earlier");
    expect(fragmentShader).toMatch(/if \(uRaidPost > 0\.5\) \{\s*gl_FragColor\.rgb = raidCap[^}]*\}\s*#include <tonemapping_fragment>/);
    expect(uniforms.uRaidPost).toBe(tone.post);
    // Materials with other hooks must not share this one's program.
    expect(mat.customProgramCacheKey()).toContain(before);
    expect(mat.customProgramCacheKey()).not.toBe(before);
  });

  it("hook effect and backdrop materials too", () => {
    const tone = new RaidTone();
    const fx = tone.glow(new THREE.MeshBasicMaterial());
    const dome = new THREE.MeshBasicMaterial({ toneMapped: false });
    tone.display(dome);
    expect(compile(fx, "basic").fragmentShader).toContain("? raidGlow(gl_FragColor.rgb)");
    expect(compile(dome, "basic").fragmentShader).toContain("gl_FragColor.rgb = raidUntone(gl_FragColor.rgb);");
    expect(fx.customProgramCacheKey()).not.toBe(dome.customProgramCacheKey());
  });

  it("let one crystal or cauldron go dark without the others", () => {
    const tone = new RaidTone();
    const [a, b] = [tone.glow(new THREE.MeshStandardMaterial()), tone.glow(new THREE.MeshStandardMaterial())];
    const [ua, ub] = [compile(a, "standard").uniforms, compile(b, "standard").uniforms];
    tone.setGlow(a, false);
    expect([ua.uRaidGlow.value, ub.uRaidGlow.value]).toEqual([0, 1]);
  });
});
