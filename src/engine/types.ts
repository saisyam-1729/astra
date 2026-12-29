export type Side = "left" | "right";
export type Mode = "duel" | "local" | "practice";
export type AstraId =
  | "basic"
  | "agni"
  | "varuna"
  | "vayu"
  | "parjanya"
  | "naga"
  | "garuda"
  | "parvata"
  | "sammohana"
  | "twashtra"
  | "indra"
  | "vajra"
  | "surya"
  | "bhargava"
  | "brahma"
  | "narayana"
  | "pashupata"
  | "somastra"
  | "shabdavedhi"
  | "nagapasha"
  | "vasavi"
  | "vaishnava"
  | "brahmashira";

export type BowId = "default" | "raudra" | "pushpa" | "mahendra" | "pinaka" | "sharnga";

export type WarriorId =
  | "arjuna"
  | "ekalavya"
  | "bhagadatta"
  | "kumbhakarna"
  | "karna"
  | "indrajit"
  | "drona"
  | "bhishma"
  | "ashwatthama"
  | "ravana";

export type Phase = "menu" | "help" | "ashram" | "feats" | "loadout" | "banner" | "play" | "end" | "vyuha" | "chronicle";
export type Difficulty = "easy" | "normal" | "hard";

export interface Vec {
  x: number;
  y: number;
}

export interface AstraDef {
  id: AstraId;
  name: string;
  callout: string;
  cost: number;
  key: string;
  damage: number;
  radius: number;
  speedMul: number;
  gravityScale: number;
  windScale: number;
  color: string;
  glow: string;
  aoe: number;
  aoeDamage: number;
  burn: number;
  burnTime: number;
  poison: number;
  poisonTime: number;
  knockback: number;
  blurb: string;
  /** Maximum uses per warrior across an entire campaign run (e.g. 1 for supreme astras). */
  campaignLimit?: number;
  /** Supreme astras cannot be negated except by releasing the exact same astra in response. */
  supreme?: boolean;
  /** Sanskrit invocation mantra chanted during the pre-astra cut-in. */
  mantra?: { text: string; devanagari: string };
}

export interface HitCircle {
  x: number;
  y: number;
  r: number;
  kind: "head" | "torso" | "limb";
}

export interface Pose {
  hip: Vec;
  chest: Vec;
  head: Vec;
  shoulder: Vec;
  elbow: Vec;
  bow: Vec;
  hand: Vec;
  kneeL: Vec;
  kneeR: Vec;
  footL: Vec;
  footR: Vec;
  tipA: Vec;
  tipB: Vec;
  bowCtrl: Vec;
  hits: HitCircle[];
}

export interface RagdollPart {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export interface Archer {
  side: Side;
  name: string;
  title: string;
  tint: string;
  hp: number;
  maxHp: number;
  tapas: number;
  x: number;
  y: number;
  anchor: number;
  facing: 1 | -1;
  alive: boolean;
  selected: AstraId;
  aimAngle: number;
  aimPower: number;
  drawing: boolean;
  stringVib: number;
  recoil: number;
  burn: number;
  burnDps: number;
  poison: number;
  poisonDps: number;
  wheel: number;
  damaged: boolean;
  ragdoll: RagdollPart[] | null;
  skill: number;
  diff: number;
  aura: number;
  warriorId: WarriorId | "none";
  stun: number;
  veil: number;
  blind: number;
  icchaUsed: boolean;
  basicCount: number;
  regenAcc: number;
  narayana: number;
  bowed: boolean;
  enraged: boolean;
  shotLock: number;
  /** Horses and chariot can be shot apart; archers keep fighting, but not as well. */
  horseHp: number;
  chariotHp: number;
  horsesDown: boolean;
  wrecked: boolean;
  /** Seconds until the next sidestep, and where the current one is heading. */
  dodgeCd: number;
  dodgeTo: number | null;
  /** Kavacha: Karna's breakable armour. */
  armor: number;
  /** Brief 0..1 pulses used by the renderer when each part is struck. */
  horseHit: number;
  chariotHit: number;
  /** Positive kick from loosing a bow (kept separate from hit recoil so the chariot reacts cleanly). */
  fireRecoil: number;
  /** Brief white hit-flash timer (seconds) on body impact. */
  hitFlash: number;
  /** Brief invulnerability grace (e.g. after Bhishma's Iccha Mrityu revival or peak dodge). */
  grace: number;
  /** Remaining follow-up shots in the current turn (Ekalavya's rapid double-loose). */
  extraShots: number;
  /** AI aggression (0..1) from OpponentDef. */
  aggression: number;
  /** Equipped divine bow (default = warrior's signature bow). */
  bowId: BowId;
}

export interface Projectile {
  id: number;
  owner: Side;
  astra: AstraId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  age: number;
  radius: number;
  damage: number;
  gravityScale: number;
  windScale: number;
  child: boolean;
  split: boolean;
  diving: boolean;
  diveX: number;
  trail: Vec[];
  credited: boolean;
  /** Bit 1: has hit the horses, bit 2: the chariot (piercing shafts only hurt each once). */
  struck?: number;
  phantom: boolean;
  pierce: boolean;
  disc: boolean;
  spent: number;
  /** Loosed by a tap-intercept (so a clash earns the perfect-block bonus). */
  assist?: boolean;
  /** Remaining capability fraction (1 = full power; drops after a non-counter mid-air breakthrough). */
  capability: number;
}

export interface FireZone {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  dps: number;
  owner: Side;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
  crit: boolean;
  color: string;
  /** Font size in px; defaults by crit. */
  size?: number;
}

export interface Callout {
  text: string;
  sub: string;
  life: number;
  max: number;
  color: string;
}

export interface Ring {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  color: string;
  width: number;
  /** Painted effect to play over the ring: a row of the effects sheet and its size in world px. */
  fx?: { row: number; size: number; sheet?: "effects2"; angle?: number; ax?: number };
  /** When true, render behind warriors so impact bursts frame the silhouette instead of hiding reactions. */
  behind?: boolean;
}

export interface Decal {
  x: number;
  y: number;
  angle: number;
  life: number;
  color: string;
  astra: AstraId;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  g: number;
  drag: number;
}

export interface Hotspot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OpponentDef {
  /** Warrior whose passive and bow this opponent uses; "none" for ordinary archers. */
  warriorId: WarriorId | "none";
  name: string;
  title: string;
  tint: string;
  skill: number;
  diff: number;
  tapas: number;
  aggression: number;
  /** Story chapter / arc label shown before the duel. */
  arc?: string;
  /** Short narrative line setting the stakes of the duel. */
  story?: string;
}
