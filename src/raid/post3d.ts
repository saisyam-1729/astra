/**
 * The finish of the 3D raid view, on the high tier only: selective bloom, light grading and a soft vignette.
 *
 * The scene is drawn once, as linear light, into a multisampled half-float target. three.js does not tone map
 * into render targets, so OutputPass, last in line, is the only place where tone mapping and sRGB are applied.
 * What may bloom is settled by the materials themselves; see tone3d.ts.
 */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { BLOOM_THRESHOLD } from "./tone3d";

export const BLOOM_STRENGTH = 0.32;
export const BLOOM_RADIUS = 0.35;
const MSAA_SAMPLES = 4;

export interface Grade {
  /** Multiplied into the darks and the lights. */
  shadow: readonly [number, number, number];
  highlight: readonly [number, number, number];
  saturation: number;
  /** Around middle grey, which stays put. */
  contrast: number;
  /** Share of light lost in the extreme corners. */
  vignette: number;
}

export const NORMAL_GRADE: Grade = {
  shadow: [0.985, 0.995, 1.02], highlight: [1.03, 1, 0.955], saturation: 1.04, contrast: 1.04, vignette: 0.12,
};

export const LANKA_GRADE: Grade = {
  shadow: [0.97, 0.965, 1.07], highlight: [1.05, 0.985, 0.93], saturation: 1.06, contrast: 1.08, vignette: 0.14,
};

const GRADE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const GRADE_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec3 uShadow;
uniform vec3 uHighlight;
uniform float uSaturation;
uniform float uContrast;
uniform float uVignette;
varying vec2 vUv;
void main() {
  vec3 c = max(texture2D(tDiffuse, vUv).rgb, vec3(0.0));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, uSaturation), vec3(0.0));
  c *= mix(uShadow, uHighlight, smoothstep(0.02, 0.8, l));
  c = 0.18 * pow(c / 0.18, vec3(uContrast));
  // 0 at the centre, 1 in the corners.
  vec2 q = vUv * 2.0 - 1.0;
  c *= 1.0 - uVignette * smoothstep(0.3, 1.0, dot(q, q) * 0.5);
  gl_FragColor = vec4(c, 1.0);
}`;

/** Whether this GPU can draw into half-float targets at all. */
export function postSupported(renderer: THREE.WebGLRenderer): boolean {
  return renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
}

export class RaidPost {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  readonly grade: THREE.ShaderMaterial;
  private readonly sceneTarget: THREE.WebGLRenderTarget;
  private readonly workTarget: THREE.WebGLRenderTarget;
  private readonly size = new THREE.Vector2();

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    renderer.getDrawingBufferSize(this.size);
    this.sceneTarget = new THREE.WebGLRenderTarget(Math.max(1, this.size.x), Math.max(1, this.size.y), {
      type: THREE.HalfFloatType,
      samples: Math.min(MSAA_SAMPLES, (renderer.capabilities as { maxSamples?: number }).maxSamples ?? 0),
    });
    this.composer = new EffectComposer(renderer, this.sceneTarget);
    // Sizes given to the composer are real pixels already, the canvas's own rounding included.
    this.composer.setPixelRatio(1);
    // The other target only ever holds a finished picture: no edges to smooth, and no depth.
    this.workTarget = this.composer.renderTarget2;
    this.workTarget.samples = 0;
    this.workTarget.depthBuffer = false;

    this.bloom = new UnrealBloomPass(this.size.clone(), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD);
    this.grade = new THREE.ShaderMaterial({
      vertexShader: GRADE_VERTEX,
      fragmentShader: GRADE_FRAGMENT,
      uniforms: {
        tDiffuse: { value: null },
        uShadow: { value: new THREE.Vector3() },
        uHighlight: { value: new THREE.Vector3() },
        uSaturation: { value: 1 },
        uContrast: { value: 1 },
        uVignette: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    for (const pass of [new RenderPass(scene, camera), this.bloom, new ShaderPass(this.grade), new OutputPass()]) this.composer.addPass(pass);
    this.setMood(false);
  }

  setMood(lanka: boolean): void {
    const g = lanka ? LANKA_GRADE : NORMAL_GRADE;
    const u = this.grade.uniforms;
    u.uShadow.value.fromArray(g.shadow);
    u.uHighlight.value.fromArray(g.highlight);
    u.uSaturation.value = g.saturation;
    u.uContrast.value = g.contrast;
    u.uVignette.value = g.vignette;
  }

  /** Match the canvas. Keeps every target, and only gives it new dimensions. */
  resize(): void {
    this.renderer.getDrawingBufferSize(this.size);
    this.composer.setSize(Math.max(1, this.size.x), Math.max(1, this.size.y));
  }

  /** Draw one frame to the canvas. Returns its draw calls, those of the scene, its shadows and every pass. */
  render(): number {
    const { info } = this.renderer;
    // Passes swap the two targets as they go; the scene must always land in the multisampled one.
    this.composer.readBuffer = this.sceneTarget;
    this.composer.writeBuffer = this.workTarget;
    // Otherwise each pass starts the count again, and only the last one's single draw is left.
    info.autoReset = false;
    info.reset();
    try {
      this.composer.render(0);
      return info.render.calls;
    } finally {
      info.autoReset = true;
    }
  }

  dispose(): void {
    for (const pass of this.composer.passes) pass.dispose();
    // Not every three.js version frees this one with its pass. Freeing it twice does no harm.
    (this.bloom as unknown as { materialHighPassFilter?: THREE.Material }).materialHighPassFilter?.dispose();
    this.composer.dispose();
  }
}
