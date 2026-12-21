export type RaidSfx =
  | "deploy"
  | "hit"
  | "release"
  | "boom"
  | "crumble"
  | "thunder"
  | "star"
  | "spell"
  | "deny"
  | "shankha"
  | "dundubhi"
  | "trumpet";

interface ToneOpts {
  freq: number;
  slideTo?: number;
  dur: number;
  type: OscillatorType;
  gain: number;
  delay?: number;
  attack?: number;
}

interface NoiseOpts {
  dur: number;
  freq: number;
  slideTo?: number;
  gain: number;
  type: BiquadFilterType;
  q?: number;
  delay?: number;
  attack?: number;
}

const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const cached = noiseBuffers.get(ctx);
  if (cached) return cached;
  const length = Math.max(1, Math.floor(ctx.sampleRate));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffers.set(ctx, buffer);
  return buffer;
}

function applyEnvelope(gainParam: AudioParam, peak: number, start: number, dur: number, attack = 0): void {
  const safePeak = Math.max(0.0002, peak);
  if (attack > 0 && attack < dur) {
    gainParam.setValueAtTime(0.0001, start);
    gainParam.exponentialRampToValueAtTime(safePeak, start + attack);
  } else {
    gainParam.setValueAtTime(safePeak, start);
  }
  gainParam.exponentialRampToValueAtTime(0.0001, start + dur);
}

function tone(ctx: AudioContext, dest: AudioNode, opts: ToneOpts): void {
  const start = ctx.currentTime + (opts.delay ?? 0);
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = opts.type;
  o.frequency.setValueAtTime(Math.max(20, opts.freq), start);
  if (opts.slideTo !== undefined) {
    o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), start + opts.dur);
  }
  applyEnvelope(g.gain, opts.gain, start, opts.dur, opts.attack);
  o.connect(g);
  g.connect(dest);
  o.start(start);
  o.stop(start + opts.dur + 0.02);
}

function noise(ctx: AudioContext, dest: AudioNode, opts: NoiseOpts): void {
  const start = ctx.currentTime + (opts.delay ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = opts.type;
  filter.frequency.setValueAtTime(Math.max(20, opts.freq), start);
  if (opts.slideTo !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), start + opts.dur);
  }
  if (opts.q !== undefined) {
    filter.Q.value = opts.q;
  }
  const g = ctx.createGain();
  applyEnvelope(g.gain, opts.gain, start, opts.dur, opts.attack);
  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(start);
  src.stop(start + opts.dur + 0.02);
}

/** Synthesises a short, punchy Fortress Raid sound effect into `dest`. */
export function playRaidSfx(ctx: AudioContext, dest: AudioNode, name: RaidSfx, volume = 1): void {
  const vol = Number.isFinite(volume) ? Math.max(0, volume) : 1;
  if (vol <= 0) return;

  switch (name) {
    case "deploy":
      // Soft thump + airy whoosh
      tone(ctx, dest, { freq: 135, slideTo: 52, dur: 0.14, type: "sine", gain: 0.11 * vol, attack: 0.008 });
      noise(ctx, dest, { dur: 0.22, freq: 420, slideTo: 1500, gain: 0.07 * vol, type: "bandpass", q: 1.4, attack: 0.04 });
      return;

    case "hit":
      // Short wood/metal clank
      tone(ctx, dest, { freq: 320, slideTo: 130, dur: 0.07, type: "triangle", gain: 0.09 * vol });
      tone(ctx, dest, { freq: 1180, slideTo: 760, dur: 0.09, type: "square", gain: 0.045 * vol });
      noise(ctx, dest, { dur: 0.05, freq: 2400, gain: 0.08 * vol, type: "bandpass", q: 2.2 });
      return;

    case "release":
      // Bow twang + string snap
      noise(ctx, dest, { dur: 0.045, freq: 2200, gain: 0.06 * vol, type: "highpass" });
      tone(ctx, dest, { freq: 260, slideTo: 110, dur: 0.18, type: "sawtooth", gain: 0.065 * vol });
      tone(ctx, dest, { freq: 185, slideTo: 135, dur: 0.22, type: "triangle", gain: 0.06 * vol });
      return;

    case "boom":
      // Cannon boom with low rumble
      tone(ctx, dest, { freq: 150, slideTo: 36, dur: 0.34, type: "sine", gain: 0.16 * vol });
      tone(ctx, dest, { freq: 68, slideTo: 28, dur: 0.62, type: "triangle", gain: 0.1 * vol, delay: 0.02 });
      noise(ctx, dest, { dur: 0.52, freq: 950, slideTo: 160, gain: 0.14 * vol, type: "lowpass" });
      return;

    case "crumble":
      // Stone collapse (~0.6 s filtered noise + rubble bursts)
      noise(ctx, dest, { dur: 0.6, freq: 620, slideTo: 140, gain: 0.13 * vol, type: "lowpass", attack: 0.02 });
      noise(ctx, dest, { dur: 0.28, freq: 1200, slideTo: 450, gain: 0.08 * vol, type: "bandpass", q: 1.6, delay: 0.05 });
      noise(ctx, dest, { dur: 0.24, freq: 900, slideTo: 320, gain: 0.065 * vol, type: "bandpass", q: 1.8, delay: 0.22 });
      tone(ctx, dest, { freq: 95, slideTo: 38, dur: 0.22, type: "sine", gain: 0.09 * vol });
      return;

    case "thunder":
      // Sharp lightning crack + rolling rumble
      noise(ctx, dest, { dur: 0.11, freq: 2600, slideTo: 700, gain: 0.15 * vol, type: "highpass" });
      tone(ctx, dest, { freq: 920, slideTo: 140, dur: 0.09, type: "sawtooth", gain: 0.06 * vol });
      noise(ctx, dest, { dur: 0.85, freq: 420, slideTo: 95, gain: 0.14 * vol, type: "lowpass", delay: 0.05, attack: 0.06 });
      tone(ctx, dest, { freq: 64, slideTo: 28, dur: 0.72, type: "sine", gain: 0.11 * vol, delay: 0.06 });
      return;

    case "star":
      // Bright 3-note chime (C6 -> E6 -> G6)
      tone(ctx, dest, { freq: 1046.5, dur: 0.26, type: "sine", gain: 0.08 * vol, delay: 0 });
      tone(ctx, dest, { freq: 2093, dur: 0.14, type: "triangle", gain: 0.025 * vol, delay: 0 });
      tone(ctx, dest, { freq: 1318.5, dur: 0.28, type: "sine", gain: 0.085 * vol, delay: 0.09 });
      tone(ctx, dest, { freq: 2637, dur: 0.15, type: "triangle", gain: 0.025 * vol, delay: 0.09 });
      tone(ctx, dest, { freq: 1568, dur: 0.42, type: "sine", gain: 0.095 * vol, delay: 0.18 });
      tone(ctx, dest, { freq: 3136, dur: 0.22, type: "triangle", gain: 0.03 * vol, delay: 0.18 });
      return;

    case "spell":
      // Magical shimmer sweep
      tone(ctx, dest, { freq: 440, slideTo: 1320, dur: 0.48, type: "sine", gain: 0.075 * vol, attack: 0.04 });
      tone(ctx, dest, { freq: 660, slideTo: 1980, dur: 0.44, type: "triangle", gain: 0.05 * vol, delay: 0.05, attack: 0.04 });
      noise(ctx, dest, { dur: 0.42, freq: 1800, slideTo: 5200, gain: 0.045 * vol, type: "bandpass", q: 3, delay: 0.04, attack: 0.05 });
      return;

    case "deny":
      // Low double buzz
      tone(ctx, dest, { freq: 155, slideTo: 135, dur: 0.11, type: "sawtooth", gain: 0.075 * vol, delay: 0 });
      tone(ctx, dest, { freq: 125, slideTo: 98, dur: 0.14, type: "sawtooth", gain: 0.08 * vol, delay: 0.14 });
      return;

    case "shankha":
      // Resonant battle conch (Shankha): breathy swell + brassy harmonic overtones
      tone(ctx, dest, { freq: 232, slideTo: 246, dur: 0.92, type: "sawtooth", gain: 0.065 * vol, attack: 0.18 });
      tone(ctx, dest, { freq: 464, slideTo: 492, dur: 0.88, type: "triangle", gain: 0.055 * vol, delay: 0.04, attack: 0.16 });
      tone(ctx, dest, { freq: 696, slideTo: 738, dur: 0.78, type: "sine", gain: 0.03 * vol, delay: 0.08, attack: 0.14 });
      noise(ctx, dest, { dur: 0.72, freq: 920, slideTo: 1200, gain: 0.035 * vol, type: "bandpass", q: 2.5, attack: 0.16 });
      return;

    case "dundubhi":
      // Ancient Indian war-drum (Dundubhi): booming double strike
      tone(ctx, dest, { freq: 108, slideTo: 54, dur: 0.34, type: "sine", gain: 0.17 * vol, delay: 0, attack: 0.006 });
      tone(ctx, dest, { freq: 162, slideTo: 86, dur: 0.16, type: "triangle", gain: 0.08 * vol, delay: 0 });
      tone(ctx, dest, { freq: 122, slideTo: 58, dur: 0.44, type: "sine", gain: 0.19 * vol, delay: 0.18, attack: 0.006 });
      noise(ctx, dest, { dur: 0.12, freq: 480, slideTo: 180, gain: 0.07 * vol, type: "lowpass", delay: 0.18 });
      return;

    case "trumpet":
      // War-elephant (Gaja) trumpet: rising brassy swell with slight dip
      tone(ctx, dest, { freq: 340, slideTo: 690, dur: 0.32, type: "sawtooth", gain: 0.07 * vol, attack: 0.05 });
      tone(ctx, dest, { freq: 690, slideTo: 520, dur: 0.34, type: "sawtooth", gain: 0.065 * vol, delay: 0.28, attack: 0.02 });
      noise(ctx, dest, { dur: 0.48, freq: 1400, slideTo: 900, gain: 0.04 * vol, type: "bandpass", q: 2.0, attack: 0.06 });
      return;

    default: {
      const exhaustive: never = name;
      void exhaustive;
    }
  }
}
