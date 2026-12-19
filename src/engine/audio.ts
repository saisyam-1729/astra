import { playRaidSfx, type RaidSfx } from "../audio/raidSfx";
import { saveSettings, settings } from "./settings";

export class AudioBus {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private mantraEl: HTMLAudioElement | null = null;

  get muted(): boolean {
    return settings().muted;
  }

  get volume(): number {
    return settings().volume;
  }

  unlock(): void {
    const ctx = this.ensure();
    if (ctx.state === "suspended") void ctx.resume();
  }

  toggleMute(): void {
    settings().muted = !settings().muted;
    this.apply();
  }

  /** Sets master volume (0..1) and un-mutes so the change is audible. */
  setVolume(v: number): void {
    const s = settings();
    s.volume = Math.max(0, Math.min(1, Math.round(v * 10) / 10));
    if (s.volume > 0) s.muted = false;
    this.apply();
  }

  /** Silences output while the page is hidden or unfocused, without touching the saved mute setting. */
  setSuspended(suspended: boolean): void {
    if (suspended) this.stopMantra();
    if (!this.ctx) return;
    if (suspended) void this.ctx.suspend();
    else if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private apply(): void {
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
    if (this.mantraEl) this.mantraEl.volume = this.muted ? 0 : this.volume;
    saveSettings();
  }

  /** Plays the pre-generated Sanskrit mantra chant from `public/mantras/<voice>/<astra>.mp3`. */
  playMantra(astraId: string, voice = "default_male"): void {
    this.stopMantra();
    if (this.muted || typeof Audio === "undefined") return;
    try {
      const base = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");
      const el = new Audio(`${base}mantras/${voice}/${astraId}.mp3`);
      el.volume = this.volume;
      this.mantraEl = el;
      void el.play().catch(() => {
        /* clip not generated yet or blocked by autoplay */
      });
    } catch {
      /* audio unavailable */
    }
  }

  stopMantra(): void {
    if (!this.mantraEl) return;
    try {
      this.mantraEl.pause();
      this.mantraEl.currentTime = 0;
    } catch {
      /* ignore */
    }
    this.mantraEl = null;
  }

  playDraw(): void {
    const ctx = this.ensure();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(140, ctx.currentTime);
    o.frequency.linearRampToValueAtTime(220, ctx.currentTime + 0.18);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    o.connect(g);
    g.connect(this.master!);
    o.start();
    o.stop(ctx.currentTime + 0.24);
  }

  playRelease(kind: string): void {
    this.noiseBurst(0.09, 1800, 0.08, "highpass");
    this.tone(kind === "brahma" ? 90 : 210, kind === "brahma" ? 0.45 : 0.18, "sawtooth", 0.06, 80);
    if (kind === "agni") this.noiseBurst(0.35, 700, 0.07, "lowpass");
    if (kind === "varuna") this.noiseBurst(0.28, 500, 0.08, "lowpass");
    if (kind === "vayu") this.noiseBurst(0.22, 1400, 0.05, "bandpass");
    if (kind === "naga") this.tone(320, 0.3, "triangle", 0.05, 180);
    if (kind === "garuda") this.tone(520, 0.25, "square", 0.04, 140);
    if (kind === "indra") this.playThunder();
    if (kind === "brahma" || kind === "pashupata") {
      this.tone(kind === "pashupata" ? 52 : 60, 0.85, "sine", 0.11, 36);
      this.noiseBurst(0.6, 400, 0.1, "lowpass");
    }
  }

  playHit(crit: boolean): void {
    this.noiseBurst(crit ? 0.12 : 0.06, crit ? 900 : 1600, crit ? 0.1 : 0.07, "bandpass");
    this.tone(crit ? 180 : 120, 0.12, "sine", crit ? 0.08 : 0.05, 50);
  }

  /** A bright bell for a shaft met in mid-air: three partials, the highest dying first. */
  playBlock(): void {
    const ctx = this.ensure();
    const now = ctx.currentTime;
    [[880, 0.05, 0.9], [1320, 0.035, 0.6], [1760, 0.025, 0.4]].forEach(([f, gain, dur]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g);
      g.connect(this.master!);
      o.start(now);
      o.stop(now + dur + 0.02);
    });
    this.noiseBurst(0.05, 3500, 0.05, "highpass");
  }

  /** A metallic ting for a blow that the kavacha turns. */
  playArmor(): void {
    this.noiseBurst(0.05, 4200, 0.07, "highpass");
    this.tone(1900, 0.22, "triangle", 0.05, 1500);
    this.tone(1130, 0.3, "sine", 0.03, 1000);
  }

  /** A dull thud felt when the player takes a wound; heavier wounds are lower and longer. */
  playWound(weight: number): void {
    const w = Math.max(0.3, Math.min(1, weight));
    this.tone(95 - w * 30, 0.22 + w * 0.12, "sine", 0.06 + w * 0.08, 38);
    this.noiseBurst(0.08, 380, 0.04 + w * 0.05, "lowpass");
  }

  /** Two low beats, played while the player is near death. */
  playHeartbeat(): void {
    this.tone(62, 0.16, "sine", 0.09, 40);
    setTimeout(() => this.tone(54, 0.2, "sine", 0.07, 36), 170);
  }

  playSplash(): void {
    this.noiseBurst(0.32, 900, 0.09, "lowpass");
    this.tone(240, 0.2, "sine", 0.04, 90);
  }

  playThunder(): void {
    this.noiseBurst(0.55, 280, 0.12, "lowpass");
    this.tone(55, 0.5, "sine", 0.1, 32);
  }

  playClash(): void {
    this.noiseBurst(0.4, 600, 0.1, "bandpass");
    this.tone(140, 0.35, "triangle", 0.08, 60);
    this.tone(280, 0.3, "sine", 0.05, 100);
  }

  playShankha(): void {
    const ctx = this.ensure();
    const now = ctx.currentTime;
    const freqs = [196, 294, 392, 494, 587];
    for (const f of freqs) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f * 1.02, now);
      o.frequency.linearRampToValueAtTime(f, now + 1.3);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(400, now);
      filter.frequency.linearRampToValueAtTime(1800, now + 0.4);
      filter.frequency.linearRampToValueAtTime(700, now + 1.6);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.045, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.7);
      o.connect(filter);
      filter.connect(g);
      g.connect(this.master!);
      o.start(now);
      o.stop(now + 1.75);
    }
  }

  /** Fortress Raid effects, synthesised in src/audio/raidSfx.ts and routed through the master gain. */
  playRaid(name: RaidSfx): void {
    const ctx = this.ensure();
    playRaidSfx(ctx, this.master!, name);
  }

  playUi(): void {
    this.tone(660, 0.07, "sine", 0.04, 880);
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, slideTo: number): void {
    const ctx = this.ensure();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(this.master!);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  }

  private noiseBurst(dur: number, freq: number, gain: number, type: BiquadFilterType): void {
    const ctx = this.ensure();
    const length = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master!);
    src.start();
  }
}
