import { ASTRAS } from "../astras/catalog";
import type { AstraId, WarriorId } from "../engine/types";

export interface WarriorDef {
  id: WarriorId;
  name: string;
  title: string;
  bow: string;
  passive: string;
  blurb: string;
  tint: string;
  hp: number;
  wins: number;
  minutes: number;
  xp: number;
}

export const WARRIOR_ORDER: WarriorId[] = [
  "arjuna",
  "ekalavya",
  "abhimanyu",
  "lakshmana",
  "karna",
  "indrajit",
  "drona",
  "bhishma",
  "ashwatthama",
  "rama",
];

export const WARRIORS: Record<WarriorId, WarriorDef> = {
  arjuna: {
    id: "arjuna",
    name: "Arjuna",
    title: "Wielder of Gandiva",
    bow: "Gandiva",
    passive: "Savyasachi",
    blurb: "+20% draw speed, a longer preview, and every 3rd plain arrow flies with a twin.",
    tint: "#f0d78c",
    hp: 100,
    wins: 0,
    minutes: 0,
    xp: 0,
  },
  ekalavya: {
    id: "ekalavya",
    name: "Ekalavya",
    title: "The forest archer",
    bow: "Self-taught bow",
    passive: "Relentless",
    blurb: "The fastest loose in the field, and headshots cut deeper.",
    tint: "#d7b48a",
    hp: 95,
    wins: 2,
    minutes: 10,
    xp: 500,
  },
  abhimanyu: {
    id: "abhimanyu",
    name: "Abhimanyu",
    title: "Breaker of the chakra",
    bow: "Youthful bow",
    passive: "Chakravyuha Breaker",
    blurb: "+20 Tapas whenever he is struck or a shaft of his meets another in the air.",
    tint: "#ffb15a",
    hp: 100,
    wins: 4,
    minutes: 0,
    xp: 800,
  },
  lakshmana: {
    id: "lakshmana",
    name: "Lakshmana",
    title: "Shesha's vigil",
    bow: "War bow",
    passive: "Shesha's Vigil",
    blurb: "Immune to sleep and to Twashtrastra's phantoms.",
    tint: "#8fd18a",
    hp: 110,
    wins: 6,
    minutes: 20,
    xp: 1100,
  },
  karna: {
    id: "karna",
    name: "Karna",
    title: "Son of Surya",
    bow: "Vijaya",
    passive: "Kavacha-Kundala",
    blurb: "Torso hits lose a quarter of their force. Suryastra and Bhargavastra cost less.",
    tint: "#ffc14d",
    hp: 115,
    wins: 9,
    minutes: 30,
    xp: 1600,
  },
  indrajit: {
    id: "indrajit",
    name: "Indrajit",
    title: "Meghanada",
    bow: "Cloud bow",
    passive: "Mayavi",
    blurb: "After an astra, he vanishes into cloud for a short while.",
    tint: "#b9c7e6",
    hp: 100,
    wins: 12,
    minutes: 0,
    xp: 2000,
  },
  drona: {
    id: "drona",
    name: "Dronacharya",
    title: "Acharya of the bow",
    bow: "Sage bow",
    passive: "Acharya",
    blurb: "Astras cost less, and mid-air clashes catch a wider target.",
    tint: "#e6d3b0",
    hp: 105,
    wins: 16,
    minutes: 45,
    xp: 2600,
  },
  bhishma: {
    id: "bhishma",
    name: "Bhishma",
    title: "Grandfather of the Kurus",
    bow: "War bow",
    passive: "Iccha Mrityu",
    blurb: "Once each match, a killing blow leaves him at 1 HP and grants Tapas.",
    tint: "#f4efe4",
    hp: 125,
    wins: 20,
    minutes: 60,
    xp: 3400,
  },
  ashwatthama: {
    id: "ashwatthama",
    name: "Ashwatthama",
    title: "The undying gem",
    bow: "Drona's legacy",
    passive: "Chiranjeevi",
    blurb: "Slowly knits wounds. Fire and venom do not cling to him.",
    tint: "#ff8a62",
    hp: 110,
    wins: 25,
    minutes: 0,
    xp: 4200,
  },
  rama: {
    id: "rama",
    name: "Rama",
    title: "Maryada Purushottam",
    bow: "Kodanda",
    passive: "Maryada",
    blurb: "Wind barely bends his arrows. A clash he wins returns half the Tapas.",
    tint: "#7ec8ff",
    hp: 115,
    wins: 30,
    minutes: 90,
    xp: 5200,
  },
};

export function tapasCost(warrior: WarriorId | "none", astra: AstraId): number {
  let cost = ASTRAS[astra].cost;
  if (warrior === "drona") cost *= 0.85;
  if (warrior === "karna" && (astra === "surya" || astra === "bhargava")) cost *= 0.8;
  return Math.round(cost);
}

export function immuneToSleep(id: WarriorId | "none"): boolean {
  return id === "lakshmana" || id === "drona" || id === "rama";
}

export function immuneToIllusion(id: WarriorId | "none"): boolean {
  return id === "lakshmana";
}
