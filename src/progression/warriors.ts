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
  "bhagadatta",
  "kumbhakarna",
  "karna",
  "indrajit",
  "drona",
  "bhishma",
  "ashwatthama",
  "ravana",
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
  bhagadatta: {
    id: "bhagadatta",
    name: "Bhagadatta",
    title: "King of Pragjyotisha",
    bow: "Vaishnava bow",
    passive: "Vaishnavastra",
    blurb: "Narayanastra costs a third less, and cannot touch him.",
    tint: "#8fa4c8",
    hp: 105,
    wins: 4,
    minutes: 0,
    xp: 800,
  },
  kumbhakarna: {
    id: "kumbhakarna",
    name: "Kumbhakarna",
    title: "The sleeping giant",
    bow: "Mountain bow",
    passive: "Mahakaya",
    blurb: "Immense and unmoved: sleep and phantoms fail, blows barely push him back.",
    tint: "#b5524a",
    hp: 140,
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
  ravana: {
    id: "ravana",
    name: "Ravana",
    title: "King of Lanka",
    bow: "Chandrahasa bow",
    passive: "Dashagriva",
    blurb: "Ten heads: a headshot lands for far less. Brahmastra costs a quarter less.",
    tint: "#d6a24a",
    hp: 125,
    wins: 30,
    minutes: 90,
    xp: 5200,
  },
};

export function tapasCost(warrior: WarriorId | "none", astra: AstraId): number {
  let cost = ASTRAS[astra].cost;
  if (warrior === "drona") cost *= 0.85;
  if (warrior === "karna" && (astra === "surya" || astra === "bhargava")) cost *= 0.8;
  if (warrior === "bhagadatta" && astra === "narayana") cost *= 0.67;
  if (warrior === "ravana" && astra === "brahma") cost *= 0.75;
  return Math.round(cost);
}

export function immuneToSleep(id: WarriorId | "none"): boolean {
  return id === "kumbhakarna" || id === "drona";
}

export function immuneToIllusion(id: WarriorId | "none"): boolean {
  return id === "kumbhakarna";
}
