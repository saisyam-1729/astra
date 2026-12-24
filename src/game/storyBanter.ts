/**
 * Two-line pre-duel exchanges, ported from mobile/scripts/story_banter.gd.
 * Shown before campaign and commander duels; tap or Space skips.
 */

export interface BanterLine {
  speakerId: string;
  speaker: string;
  text: string;
}

const LINES: Record<string, BanterLine[]> = {
  Susharma: [
    { speakerId: "none", speaker: "Susharma", text: "The Samsaptakas have sworn to die or win. Draw your bow, Partha, and draw me away from your king." },
    { speakerId: "arjuna", speaker: "Arjuna", text: "Then you will have your oath fulfilled, King of Trigarta. I do not run from a vow." },
  ],
  Jayadratha: [
    { speakerId: "none", speaker: "Jayadratha", text: "The sun still stands high. A king of Sindhu does not fall before dusk." },
    { speakerId: "arjuna", speaker: "Arjuna", text: "Dusk will come, Jayadratha. And with it, the answer for Abhimanyu." },
  ],
  Bhagadatta: [
    { speakerId: "bhagadatta", speaker: "Bhagadatta", text: "My elephant has crushed armies. What can one chariot do against Supratika?" },
    { speakerId: "arjuna", speaker: "Arjuna", text: "Teach me what Krishna would teach: even a mountain may be moved by the right arrow." },
  ],
  Ashvatthama: [
    { speakerId: "ashwathama", speaker: "Ashvatthama", text: "The gem on my brow does not forget. Strike me and I rise, Arjuna." },
    { speakerId: "arjuna", speaker: "Arjuna", text: "Then I shall strike until the gem forgets how to heal." },
  ],
  Dronacharya: [
    { speakerId: "drona", speaker: "Dronacharya", text: "I taught you the bow, Arjuna. I know every shaft before you loose it." },
    { speakerId: "arjuna", speaker: "Arjuna", text: "Then, Guru, let me show you the one you never taught." },
  ],
  Bhishma: [
    { speakerId: "bhishma", speaker: "Bhishma", text: "Death waits on my word, child. Ask me for it, if you can reach me." },
    { speakerId: "arjuna", speaker: "Arjuna", text: "Grandsire, forgive me. I will not ask twice." },
  ],
  Karna: [
    { speakerId: "karna", speaker: "Karna", text: "Vijaya against Gandiva at last. No Kavacha will save me, and none is needed." },
    { speakerId: "arjuna", speaker: "Arjuna", text: "Surya's son, I have waited for this day with sorrow and with resolve." },
  ],
  Kumbhakarna: [
    { speakerId: "kumbhakarna", speaker: "Kumbhakarna", text: "Who wakes me? Six months of sleep and still the war calls..." },
    { speakerId: "arjuna", speaker: "Arjuna", text: "A war that was never yours, giant. Yet I must end it." },
  ],
  Indrajit: [
    { speakerId: "indrajit", speaker: "Indrajit", text: "You will not see me, archer. You will only feel the storm that I am." },
    { speakerId: "arjuna", speaker: "Arjuna", text: "Then I will listen for you, Meghnad. Sound carries through any cloud." },
  ],
  Ravana: [
    { speakerId: "ravana", speaker: "Ravana", text: "Ten heads, ten bows, and a kingdom of gold. Kneel, mortal." },
    { speakerId: "arjuna", speaker: "Arjuna", text: "I kneel only to Dharma. Loose your arrows, lord of Lanka." },
  ],
};

export function banterFor(foeName: string): BanterLine[] {
  return LINES[foeName] ?? [];
}
