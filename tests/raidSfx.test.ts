import { describe, expect, it, vi } from "vitest";
import { playRaidSfx, type RaidSfx } from "../src/audio/raidSfx";

const ALL_SFX: readonly RaidSfx[] = [
  "deploy",
  "hit",
  "release",
  "boom",
  "crumble",
  "thunder",
  "star",
  "spell",
  "deny",
  "shankha",
  "dundubhi",
  "trumpet",
];

function createMockParam() {
  return {
    value: 0,
    setValueAtTime: vi.fn((value: number, time: number) => {
      if (!Number.isFinite(value) || !Number.isFinite(time)) {
        throw new RangeError("AudioParam value/time must be finite");
      }
    }),
    linearRampToValueAtTime: vi.fn((value: number, time: number) => {
      if (!Number.isFinite(value) || !Number.isFinite(time)) {
        throw new RangeError("AudioParam value/time must be finite");
      }
    }),
    exponentialRampToValueAtTime: vi.fn((value: number, time: number) => {
      if (value <= 0 || !Number.isFinite(value) || !Number.isFinite(time)) {
        throw new RangeError("exponentialRampToValueAtTime requires positive finite value");
      }
    }),
  };
}

function createMockAudio() {
  const dest = {} as AudioNode;
  const connectedToDest: unknown[] = [];
  const stopTimes: number[] = [];

  const ctx = {
    currentTime: 10,
    sampleRate: 44100,
    createOscillator: vi.fn(() => {
      const node = {
        type: "sine" as OscillatorType,
        frequency: createMockParam(),
        connect: vi.fn((target: unknown) => {
          if (target === dest) connectedToDest.push(node);
        }),
        start: vi.fn(),
        stop: vi.fn((when?: number) => {
          if (when !== undefined) stopTimes.push(when);
        }),
      };
      return node;
    }),
    createGain: vi.fn(() => {
      const node = {
        gain: createMockParam(),
        connect: vi.fn((target: unknown) => {
          if (target === dest) connectedToDest.push(node);
        }),
      };
      return node;
    }),
    createBiquadFilter: vi.fn(() => {
      const node = {
        type: "lowpass" as BiquadFilterType,
        frequency: createMockParam(),
        Q: createMockParam(),
        connect: vi.fn((target: unknown) => {
          if (target === dest) connectedToDest.push(node);
        }),
      };
      return node;
    }),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const data = new Float32Array(length);
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: vi.fn(() => data),
      };
    }),
    createBufferSource: vi.fn(() => {
      const node = {
        buffer: null as unknown,
        connect: vi.fn((target: unknown) => {
          if (target === dest) connectedToDest.push(node);
        }),
        start: vi.fn(),
        stop: vi.fn((when?: number) => {
          if (when !== undefined) stopTimes.push(when);
        }),
      };
      return node;
    }),
  };

  return {
    ctx: ctx as unknown as AudioContext,
    raw: ctx,
    dest,
    connectedToDest,
    stopTimes,
  };
}

describe("playRaidSfx", () => {
  it.each(ALL_SFX)("plays %s without throwing, routes to dest, and finishes within ~1 s", (name) => {
    const { ctx, raw, dest, connectedToDest, stopTimes } = createMockAudio();

    expect(() => playRaidSfx(ctx, dest, name)).not.toThrow();
    expect(connectedToDest.length).toBeGreaterThan(0);
    expect(stopTimes.length).toBeGreaterThan(0);

    for (const stopTime of stopTimes) {
      expect(stopTime).toBeGreaterThan(raw.currentTime);
      expect(stopTime - raw.currentTime).toBeLessThanOrEqual(1.05);
    }
  });

  it("supports custom volume and skips scheduling when volume is 0", () => {
    const { ctx, raw, dest, connectedToDest } = createMockAudio();

    expect(() => playRaidSfx(ctx, dest, "boom", 0)).not.toThrow();
    expect(connectedToDest.length).toBe(0);
    expect(raw.createOscillator).not.toHaveBeenCalled();
    expect(raw.createBufferSource).not.toHaveBeenCalled();

    expect(() => playRaidSfx(ctx, dest, "star", 0.5)).not.toThrow();
    expect(connectedToDest.length).toBeGreaterThan(0);
  });

  it("reuses the noise buffer per AudioContext across rapid calls", () => {
    const { ctx, raw, dest } = createMockAudio();

    for (let i = 0; i < 10; i++) {
      playRaidSfx(ctx, dest, "hit");
      playRaidSfx(ctx, dest, "crumble");
    }

    expect(raw.createBuffer).toHaveBeenCalledTimes(1);
  });
});
