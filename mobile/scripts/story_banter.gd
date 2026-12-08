class_name StoryBanter
extends RefCounted
## Two epic lines exchanged before each chapter's duel. Each entry is [speaker_id, speaker name, text].
## Portraits are optional drop-ins: res://assets/portraits/<speaker_id>_front.webp.

const LINES := {
	"Susharma": [["none", "Susharma", "The Samsaptakas have sworn to die or win. Draw your bow, Partha, and draw me away from your king."], ["arjuna", "Arjuna", "Then you will have your oath fulfilled, King of Trigarta. I do not run from a vow."]],
	"Jayadratha": [["none", "Jayadratha", "The sun still stands high. A king of Sindhu does not fall before dusk."], ["arjuna", "Arjuna", "Dusk will come, Jayadratha. And with it, the answer for Abhimanyu."]],
	"Bhagadatta": [["bhagadatta", "Bhagadatta", "My elephant has crushed armies. What can one chariot do against Supratika?"], ["arjuna", "Arjuna", "Teach me what Krishna would teach: even a mountain may be moved by the right arrow."]],
	"Ashvatthama": [["ashwathama", "Ashvatthama", "The gem on my brow does not forget. Strike me and I rise, Arjuna."], ["arjuna", "Arjuna", "Then I shall strike until the gem forgets how to heal."]],
	"Dronacharya": [["drona", "Dronacharya", "I taught you the bow, Arjuna. I know every shaft before you loose it."], ["arjuna", "Arjuna", "Then, Guru, let me show you the one you never taught."]],
	"Bhishma": [["bhishma", "Bhishma", "Death waits on my word, child. Ask me for it, if you can reach me."], ["arjuna", "Arjuna", "Grandsire, forgive me. I will not ask twice."]],
	"Karna": [["karna", "Karna", "Vijaya against Gandiva at last. No Kavacha will save me, and none is needed."], ["arjuna", "Arjuna", "Surya's son, I have waited for this day with sorrow and with resolve."]],
	"Kumbhakarna": [["kumbhakarna", "Kumbhakarna", "Who wakes me? Six months of sleep and still the war calls..."], ["arjuna", "Arjuna", "A war that was never yours, giant. Yet I must end it."]],
	"Indrajit": [["indrajit", "Indrajit", "You will not see me, archer. You will only feel the storm that I am."], ["arjuna", "Arjuna", "Then I will listen for you, Meghnad. Sound carries through any cloud."]],
	"Ravana": [["ravana", "Ravana", "Ten heads, ten bows, and a kingdom of gold. Kneel, mortal."], ["arjuna", "Arjuna", "I kneel only to Dharma. Loose your arrows, lord of Lanka."]],
}


static func lines_for(chapter_name: String) -> Array:
	return LINES.get(chapter_name, [])
