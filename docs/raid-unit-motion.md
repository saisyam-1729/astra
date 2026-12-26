# Raid unit motion

`src/raid/unitMotion.ts` works out how each raid unit's body should be posed on each frame: the troops, the deployed hero and the fortress commander. It only reads the battle. It draws nothing, changes nothing in the simulation and uses no randomness.

Nothing calls it yet. Connecting it to the 2D and 3D renderers is step 2 (Cursor).

## Using it

```ts
const motion = new RaidMotionTracker();          // one, owned by RaidView

// In RaidView.update(dt, b, ...), with the dt it already receives (scaled by raid speed and slow motion):
const events = b.consumeEvents();                // keep the array: it can only be read once
motion.update(dt, b, events);
for (const ev of events) { /* existing onEvent and view3d.noteEvent */ }

// While drawing:
const p = motion.troopPose(t);                   // also for the hero, who is a Troop
const c = motion.commanderPose(b.commander);
for (const g of motion.corpses()) { const fall = corpsePose(g); /* draw it */ }
```

- **One update per rendered frame**, for both renderers. Do not update again in the 3D view.
- **Poses are reused objects.** Read them while drawing; copy them if you need to keep one.
- **A new battle resets the tracker by itself.** `reset()` is there for anything else.
- **Pausing:** `RaidView.update` is not called while paused, so units and corpses hold still.

### The flag

`isRaidMotionEnabled()`, `setRaidMotionEnabled(v)` and the override `globalThis.__ASTRA_RAID_MOTION__`. On by default.

**When it is off, skip this layer and run the existing code** (`bob`, `sq`, `swing`, `draw` and `thrust` in `art.ts`; `gait()` and `airGait()` in `units3d.ts`). The getters then return `NEUTRAL_POSE`, which is a unit standing still, not today's animation. Keep calling `update()` while it is off, so that switching it on mid-raid starts clean.

## The pose

Lengths are fractions of the unit's height. Angles are radians. Everything is 0 at rest, except `squashX`, `squashY` and `alpha`, which are 1.

| Field | Meaning |
|---|---|
| `state`, `stateTime` | `spawn`, `idle`, `walk`, `attack`, `hit`, `stunned`, `rooted`, `slowed`, `ability` or `dead`, and the seconds spent in it |
| `bob` | Height off the ground. Includes walk bounce, the Vanara's leap, and the Garuda's hover and dive (which goes negative) |
| `lean` | Tip toward the way the unit faces (+) or back (-) |
| `roll` | Side to side |
| `squashX`, `squashY` | Stretch and squash, including the touchdown after deployment |
| `offsetX` | Step forward (+) or knocked back (-) along the way it faces |
| `swing` | Weapon arm angle, in the units `art.ts` already uses: -1.7 wound up, 0.9 at contact, 0 at rest |
| `strike` | The same attack as a plain curve: -1 wound up, +1 at contact. For heads, trunks, lances and talons. Always 0 for archers' normal shots |
| `draw` | Bow draw or staff charge, 0 to 1 |
| `shieldBrace` | 0 to 1, Padati, Narayani and blade champions |
| `stride` | Leg phase: `walkPhase` plus a per-unit offset. Use it in place of `walkPhase` |
| `wing` | Garuda wings: -1 down, +1 up, held near -0.7 through the talon strike |
| `secondary`, `swayAmp` | For tails, capes, ears and banners: `Math.sin(secondary) * swayAmp` |
| `impact` | 1 at contact, then fades |
| `struck` | True for exactly one update per blow, at visual contact |
| `flash`, `alpha` | Hit flash passed through; alpha falls to 0.5 while cloaked |

**Use `struck` to spawn one-shot effects** (sparks, dust, a bowstring glint) and `impact` for anything that glows or fades. Starting particles from `impact > x` would repeat them on every frame.

### The strike now lands on the damage

The simulation deals damage at the moment `sinceBlow` returns to 0. The existing swing starts at that moment, so the weapon arrives up to 0.2 s after the hit. Here the wind-up and strike run on the cooldown before the blow, and contact falls on it.

Each unit shows its blow up to 0.04 s late, by an amount fixed by its id, so a squad does not strike as one. Champions and Vanaras have no delay.

## Timing

Seconds, in the order they play. Contact is between *strike* and *follow*. If a unit's interval is too short for its timing, the whole attack shrinks to fit. Under haste the wind-up speeds up with the cooldown and cuts the recovery short.

| Unit | Interval | Wind-up | Hold | Strike | Follow | Recover | What it does |
|---|---|---|---|---|---|---|---|
| padati | 0.9 | 0.20 | 0.05 | 0.07 | 0.08 | 0.24 | Braces the shield, steps in and chops |
| dhanurdhara | 1.0 | 0.42 | 0.14 | - | 0.06 | 0.22 | Draws, holds, looses, kicks back |
| ashvarohi | 0.8 | 0.18 | 0.03 | 0.07 | 0.07 | 0.26 | Rears, then thrusts; rocks as it gallops |
| gaja | 1.6 | 0.50 | 0.10 | 0.12 | 0.14 | 0.50 | Rocks back, slams with the head |
| vanara | 1.0 | 0.13 | 0.03 | 0.14 | 0.06 | 0.20 | Crouches and leaps; dies on landing |
| garuda | 1.0 | 0.28 | 0.04 | 0.12 | 0.08 | 0.32 | Climbs, folds its wings, dives, pulls up |
| mahagaja | 1.75 | 0.60 | 0.14 | 0.13 | 0.16 | 0.58 | As the gaja, slower and heavier |
| mantrika | 1.4 | 0.60 | 0.12 | 0.08 | 0.10 | 0.34 | Charges the staff, flicks the hex; floats when still |
| narayani | 0.85 | 0.18 | 0.06 | 0.07 | 0.07 | 0.24 | Full shield brace and a spear thrust |
| setu_vanara | 0.9 | 0.20 | 0.04 | 0.08 | 0.07 | 0.26 | Swings the mallet; hammers every 0.4 s while building a causeway |
| blade champion | 0.9-1.0 | 0.20 | 0.06 | 0.06 | 0.09 | 0.26 | A crisper, larger sword blow |
| bow champion | 0.85-1.15 | 0.40 | 0.12 | - | 0.05 | 0.22 | A crisper draw and release |
| giant champion | 1.2-1.7 | 0.42 | 0.09 | 0.11 | 0.12 | 0.40 | An overhead slam |

Amplitudes for each unit are in the `CHOREO` table, the one place to tune them.

### Abilities

| Move | Length | Used by |
|---|---|---|
| `volley` | 0.95 s, three quick draws | Arjuna, Ekalavya, Indrajit; volley commanders |
| `slam` | 0.95 s, contact at 0.24 s | Bhagadatta, Kumbhakarna, Ashvatthama; quake commanders |
| `roar` | 0.9 s | Ravana; rage commanders |
| `raise` | 0.8 s | Karna, Bhishma, Drona |

The simulation applies a slam's damage as the ability fires, so its wind-up is kept short.

### Hits

A hit leans the unit back, pushes it back a little and squashes it, then springs back within about 0.3 s. Weight decides how far: a Padati moves fully, a Gaja 30% and a Mahagaja 20%. Under constant fire a unit flinches at most every 0.12 s.

### Corpses

A troop that leaves `b.troops` becomes a `CorpseGhost` where it fell, with the pose it died in. At most 48 are kept; the oldest go first. They last 0.8 to 1.4 s, depending on the unit.

`corpsePose(g)` returns `topple` (radians, away from the way it faced), `slide` (tiles back), `drop` (0 to 1, for flyers falling to the ground), `sink` and `alpha`. Fade `g.pose` out over the first 0.1 s of the fall so the body does not snap upright.

`g.troopId` names the sprite or mesh to lay down. It is null for the hero (use `g.heroId` and `g.style`) and the commander (use `b.commander.def`).

### Reduced motion

`bob`, `lean`, `roll`, `offsetX`, squash and `swayAmp` are already scaled to 35%. Do not scale them again. Weapons, draw, brace and wings keep their full range, because they show what a unit is doing.

## Notes for the 2D view

- Order in `drawTroopAt`: translate to the feet, move up by `bob` and along `facing` by `offsetX`, rotate by `lean * face + roll`, then `scale(squashX, squashY)`.
- Unit heights to use: about 32k for foot soldiers, 40k for riders and 50k for elephants, where `k` is the camera scale.
- These replace `bob`, `sq`, `squashLand`, `swing` and the archer `draw`. **Keep the landing `drop`**, which still comes from `spawnT`.
- Elephants: use `strike` for the head and trunk in place of `thrust`.
- Pass the pose as an optional field on `TroopPose`. Icons do not pass it, so they stay as they are.
- Do not add `AIR_LIFT`'s own sine bob on top for Garudas: `bob` already hovers.
- Shadows: shrink and soften them as `bob` rises. The shadow stays under the unit's true position, not its `offsetX`.
- The hero is drawn as a base troop sprite today. Pass him the same pose.

## Notes for the 3D view

- Position: `x + sin(heading) * offsetX * h`, `y + bob * h`, `z + cos(heading) * offsetX * h`, with `h` the model's height in tiles.
- Rotation: `(lean, heading, roll)` in `YXZ` order, as `sync()` does today. `lean` replaces `gait().pitch`.
- Scale: `(size * squashX, size * squashY, size * squashX)`.
- The meshes are rigid, so `swing`, `draw`, `shieldBrace` and `wing` have nothing to move. `lean`, `offsetX` and `bob` already carry the attack. For archers and mystics, brighten the instance colour a little with `draw`.
- Garudas in 3D can roll by `wing * 0.3` to suggest the flap, as `airGait()` does.
- Cloaking: instances cannot fade one by one. Keep the existing flicker.
- Corpses need one more instanced mesh per kind, sharing the kind's geometry. That adds at most one draw call per kind that has fallen troops.

## For the Godot port, later

The sprite cache key would need `strike` or `swing`, `draw`, `shieldBrace`, `wing` and `state`. `bob`, `lean`, `roll`, `offsetX`, squash and `alpha` can be applied when a cached sprite is drawn, so they do not need to be in the key. `secondary` would multiply the cache; leave tails and capes still, or draw them separately.

## Changes from the plan

- Added to the pose: `strike`, `swayAmp` and `struck`. `secondary` is a phase, so it needed an amplitude that reduced motion could scale.
- Added to `CorpseGhost`: `troopId`, `style`, `heroId` and `pose`. Added `corpsePose()`.
- `UnitMotionInput` has `hp`, `raging`, `abilityMove` and `abilityAge` in place of `abilityPulse`. It has no `speed`, since `walkPhase` already carries the cadence.

## Seen in the engine, not changed

In `stepTroops`, `stunT`, `rootT` and `slowT` only count down while a troop is walking, and none of them stops or slows its attacks. A troop hit by a Vajra stun while striking a building keeps striking, and keeps its stun mark until it next walks. The pose shows `attack` with a wobble in that case. If a stun is meant to interrupt attacks, that is a gameplay change for Sai to decide.
