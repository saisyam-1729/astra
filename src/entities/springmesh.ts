/**
 * A grid of spring-driven points that deforms a flat sprite.
 *
 * Each node stores a displacement from its rest position. Nodes are pulled back to rest by a
 * spring, coupled to their neighbours so a disturbance travels through the body as a wave, and
 * can be pushed by impulses (a hit, a recoil), wind and an idle flutter. Feet are pinned, the
 * torso follows a stiff spring, and "cloth" regions (hems, cape edge, plume) are loose.
 *
 * Purely cosmetic and independent of the game simulation: it never affects hitboxes or
 * outcomes, so it is free to use Math.sin and real frame time.
 */

const SUBSTEP = 1 / 120;
const MAX_STEPS = 6;
const MAX_OFFSET = 16;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export class SpringMesh {
  readonly n: number;
  readonly ox: Float32Array;
  readonly oy: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  /** How strongly an impulse moves each node (0 at the pinned feet, largest at the head). */
  readonly body: Float32Array;
  /** How loose each node is, for wind and flutter (0 = rigid, 1 = free cloth). */
  readonly cloth: Float32Array;
  readonly pinned: Uint8Array;
  private readonly tx: Float32Array;
  private readonly ty: Float32Array;

  constructor(
    readonly cols: number,
    readonly rows: number,
  ) {
    this.n = cols * rows;
    this.ox = new Float32Array(this.n);
    this.oy = new Float32Array(this.n);
    this.vx = new Float32Array(this.n);
    this.vy = new Float32Array(this.n);
    this.tx = new Float32Array(this.n);
    this.ty = new Float32Array(this.n);
    this.body = new Float32Array(this.n);
    this.cloth = new Float32Array(this.n);
    this.pinned = new Uint8Array(this.n);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const u = cols > 1 ? c / (cols - 1) : 0;
        const v = rows > 1 ? r / (rows - 1) : 0;
        if (r === rows - 1) this.pinned[i] = 1;
        this.body[i] = this.pinned[i] ? 0 : Math.pow(1 - v, 1.3) + 0.1;
        // Skirt and hem sway most on the trailing (left, u small) side; the head carries a plume.
        const skirt = smoothstep(0.38, 0.8, v) * (0.35 + 0.65 * (1 - u));
        const plume = smoothstep(0.26, 0.02, v) * 0.4 * (1 - 0.5 * u);
        this.cloth[i] = this.pinned[i] ? 0 : Math.min(1, skirt + plume);
      }
    }
  }

  /** Adds velocity to every node, weighted by `body`, e.g. a hit or the kick of loosing a shaft. */
  kick(ix: number, iy = 0): void {
    for (let i = 0; i < this.n; i++) {
      this.vx[i] += ix * this.body[i];
      this.vy[i] += iy * this.body[i];
    }
  }

  /**
   * Advances the mesh by `dt` seconds.
   * @param wind sideways acceleration in the sprite's own frame (positive pushes toward +x)
   * @param time seconds, used to phase the idle flutter
   * @param flutter 0..1 scale on idle flutter and wind (reduced motion lowers it)
   */
  step(dt: number, wind: number, time: number, flutter = 1): void {
    const steps = Math.min(MAX_STEPS, Math.max(1, Math.ceil(dt / SUBSTEP)));
    const h = Math.min(dt, SUBSTEP * MAX_STEPS) / steps;
    if (h <= 0) return;
    const { cols, rows, ox, oy, vx, vy, tx, ty, cloth, pinned } = this;
    for (let s = 0; s < steps; s++) {
      tx.set(ox);
      ty.set(oy);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          if (pinned[i]) continue;
          const cl = cloth[i];
          // Neighbour average: the wave-carrying coupling between nodes.
          let ax = 0;
          let ay = 0;
          let cnt = 0;
          if (c > 0) { ax += tx[i - 1]; ay += ty[i - 1]; cnt++; }
          if (c < cols - 1) { ax += tx[i + 1]; ay += ty[i + 1]; cnt++; }
          if (r > 0) { ax += tx[i - cols]; ay += ty[i - cols]; cnt++; }
          if (r < rows - 1) { ax += tx[i + cols]; ay += ty[i + cols]; cnt++; }
          ax /= cnt;
          ay /= cnt;
          const k = 95 * (1 - 0.75 * cl);
          const damp = 8 * (1 - 0.5 * cl);
          const couple = 40 * (0.4 + cl);
          const phase = time * 3.1 + c * 1.3 + r * 0.7;
          const gust = cl * flutter * (wind * 2.5 + Math.sin(phase) * 70 + Math.sin(phase * 0.43 + 1.7) * 35);
          const lift = cl * flutter * Math.sin(phase * 0.8 + 0.9) * 28;
          vx[i] += (-k * tx[i] - damp * vx[i] + couple * (ax - tx[i]) + gust) * h;
          vy[i] += (-k * ty[i] - damp * vy[i] + couple * (ay - ty[i]) + lift) * h;
          ox[i] = Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, tx[i] + vx[i] * h));
          oy[i] = Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, ty[i] + vy[i] * h));
        }
      }
    }
  }

  /** Largest displacement of any node, in pixels. */
  maxOffset(): number {
    let m = 0;
    for (let i = 0; i < this.n; i++) m = Math.max(m, Math.hypot(this.ox[i], this.oy[i]));
    return m;
  }
}
