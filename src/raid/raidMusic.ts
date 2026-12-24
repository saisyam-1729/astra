/**
 * Adaptive Web Audio music bed: a tanpura drone plus a mridangam / war-drum pulse.
 * Starts only after a user gesture, ducks under mantra chants, and follows the mute toggle.
 */

export type MusicMood = "calm" | "raid" | "boss";

export class RaidMusic {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private tanpura: GainNode | null = null;
  private drum: GainNode | null = null;
  private started = false;
  private muted = false;
  private ducked = false;
  private mood: MusicMood = "calm";
  private nextDrum = 0;
  private beat = 0;
  private timer: number | null = null;
  private voices: OscillatorNode[] = [];

  get running(): boolean {
    return this.started;
  }

  /** Call from a click/tap so the browser allows audio. */
  start(): void {
    if (this.started) {
      void this.ctx?.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.tanpura = this.ctx.createGain();
    this.drum = this.ctx.createGain();
    this.tanpura.connect(this.master);
    this.drum.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.startTanpura();
    this.started = true;
    this.nextDrum = this.ctx.currentTime + 0.2;
    this.applyGains();
    this.timer = window.setInterval(() => this.tick(), 80);
    void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGains();
  }

  setMood(mood: MusicMood): void {
    this.mood = mood;
    this.applyGains();
  }

  duck(on: boolean): void {
    this.ducked = on;
    this.applyGains();
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    for (const o of this.voices) {
      try { o.stop(); } catch { /* already stopped */ }
    }
    this.voices = [];
    void this.ctx?.close();
    this.ctx = null;
    this.started = false;
  }

  private applyGains(): void {
    if (!this.master || !this.tanpura || !this.drum || !this.ctx) return;
    const now = this.ctx.currentTime;
    const mute = this.muted ? 0 : 1;
    const duck = this.ducked ? 0.18 : 1;
    const tanpura = this.mood === "calm" ? 0.045 : this.mood === "raid" ? 0.055 : 0.06;
    const drum = this.mood === "calm" ? 0.012 : this.mood === "raid" ? 0.07 : 0.11;
    this.master.gain.setTargetAtTime(mute * duck, now, 0.08);
    this.tanpura.gain.setTargetAtTime(tanpura, now, 0.12);
    this.drum.gain.setTargetAtTime(drum, now, 0.12);
  }

  /** Four tanpura strings: Pa, Sa, Sa, low Sa, with a light jawari buzz. */
  private startTanpura(): void {
    if (!this.ctx || !this.tanpura) return;
    const strings = [196.0, 261.63, 261.63, 130.81];
    strings.forEach((freq, i) => {
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      o.type = i === 3 ? "triangle" : "sine";
      o.frequency.value = freq;
      g.gain.value = i === 0 ? 0.55 : 0.4;
      o.connect(g);
      g.connect(this.tanpura!);
      o.start();
      this.voices.push(o);
      const buzz = this.ctx!.createOscillator();
      const bg = this.ctx!.createGain();
      buzz.type = "sawtooth";
      buzz.frequency.value = freq * 2.01;
      bg.gain.value = 0.04;
      buzz.connect(bg);
      bg.connect(this.tanpura!);
      buzz.start();
      this.voices.push(buzz);
    });
  }

  private tick(): void {
    if (!this.ctx || !this.drum || this.muted) return;
    const t = this.ctx.currentTime;
    const step = this.mood === "boss" ? 0.28 : this.mood === "raid" ? 0.36 : 0.55;
    while (this.nextDrum <= t + 0.12) {
      this.hit(this.nextDrum, this.beat);
      this.nextDrum += step;
      this.beat = (this.beat + 1) % 8;
    }
  }

  /** Mridangam-like stroke; every fourth beat adds a deeper war-drum thud. */
  private hit(when: number, beat: number): void {
    if (!this.ctx || !this.drum) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const deep = beat % 4 === 0;
    o.type = "sine";
    o.frequency.setValueAtTime(deep ? 72 : beat % 2 === 0 ? 148 : 214, when);
    o.frequency.exponentialRampToValueAtTime(deep ? 42 : 90, when + 0.18);
    g.gain.setValueAtTime(deep ? 0.9 : 0.45, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + (deep ? 0.28 : 0.16));
    o.connect(g);
    g.connect(this.drum);
    o.start(when);
    o.stop(when + 0.32);
  }
}
