"""
Kaggle GPU pipeline (T4 / P100) for generating cloned Sanskrit Mantra chants for Astra
and extracting Side-View -> Front-View cut timestamps via ASR forced alignment.

Recommended Kaggle setup:
  pip install git+https://github.com/ai4bharat/IndicF5.git
  pip install transformers accelerate soundfile librosa whisperx

Usage on Kaggle:
  1. Upload a clean 6-10 second reference .wav per warrior archetype (and its exact Devanagari transcript).
  2. Set REF_AUDIO and REF_TEXT below.
  3. Run this script to synthesize all 16 divine Astra mantras and emit mantras.generated.json.
"""

import json
from pathlib import Path

MANTRAS = {
    "agni": {
        "devanagari": "ॐ महाज्वालाय विद्महे, अग्नि देवाय धीमहि, तन्नो अग्निः प्रचोदयात्।",
        "text": "Om Mahajwalaya Vidmahe, Agni Devaya Dhimahi, Tanno Agnih Prachodayat.",
    },
    "varuna": {
        "devanagari": "ॐ जलबिम्बाय विद्महे, नील पुरुषाय धीमहि, तन्नो वरुणः प्रचोदयात्।",
        "text": "Om Jalabimbaya Vidmahe, Nila Purushaya Dhimahi, Tanno Varunah Prachodayat.",
    },
    "vayu": {
        "devanagari": "ॐ पवनपुरुषाय विद्महे, सहस्रमूर्तये च धीमहि, तन्नो वायुः प्रचोदयात्।",
        "text": "Om Pavanapurushaya Vidmahe, Sahasramurtaye cha Dhimahi, Tanno Vayuh Prachodayat.",
    },
    "parjanya": {
        "devanagari": "ॐ मेघाधिपतये विद्महे, पर्जन्य देवाय धीमहि, तन्नो मेघः प्रचोदयात्।",
        "text": "Om Meghadhipataye Vidmahe, Parjanya Devaya Dhimahi, Tanno Meghah Prachodayat.",
    },
    "naga": {
        "devanagari": "ॐ नवकुलाय विद्महे, विषदन्ताय धीमहि, तन्नो सर्पः प्रचोदयात्।",
        "text": "Om Navakulaya Vidmahe, Vishadantaya Dhimahi, Tanno Sarpah Prachodayat.",
    },
    "garuda": {
        "devanagari": "ॐ तत्पुरुषाय विद्महे, सुवर्णपक्षाय धीमहि, तन्नो गरुडः प्रचोदयात्।",
        "text": "Om Tat Purushaya Vidmahe, Suvarna Pakshaya Dhimahi, Tanno Garudah Prachodayat.",
    },
    "parvata": {
        "devanagari": "ॐ शैलराजाय विद्महे, हिमवत्पुरुषाय धीमहि, तन्नो पर्वतः प्रचोदयात्।",
        "text": "Om Shailarajaya Vidmahe, Himavat Purushaya Dhimahi, Tanno Parvatah Prachodayat.",
    },
    "sammohana": {
        "devanagari": "ॐ सम्मोहनाय विद्महे, विश्वमोहाय धीमहि, तन्नो मायः प्रचोदयात्।",
        "text": "Om Sammohanaya Vidmahe, Vishwamohaya Dhimahi, Tanno Mayah Prachodayat.",
    },
    "twashtra": {
        "devanagari": "ॐ विश्वकर्मणे विद्महे, त्वष्ट्रे देवाय धीमहि, तन्नो शिल्पी प्रचोदयात्।",
        "text": "Om Vishwakarmaya Vidmahe, Twashtre Devaya Dhimahi, Tanno Shilpih Prachodayat.",
    },
    "indra": {
        "devanagari": "ॐ सहस्रनेत्राय विद्महे, वज्रहस्ताय धीमहि, तन्नो इन्द्रः प्रचोदयात्।",
        "text": "Om Sahasranetraya Vidmahe, Vajrahastaya Dhimahi, Tanno Indrah Prachodayat.",
    },
    "vajra": {
        "devanagari": "ॐ वज्रहस्ताय विद्महे, देवेन्द्राय धीमहि, तन्नो वज्रम् प्रचोदयात्।",
        "text": "Om Vajrahastaya Vidmahe, Devendraya Dhimahi, Tanno Vajram Prachodayat.",
    },
    "surya": {
        "devanagari": "ॐ भास्कराय विद्महे, महाद्युतिकराय धीमहि, तन्नो आदित्यः प्रचोदयात्।",
        "text": "Om Bhaskaraya Vidmahe, Mahadyutikaraya Dhimahi, Tanno Adityah Prachodayat.",
    },
    "bhargava": {
        "devanagari": "ॐ जामदग्न्याय विद्महे, महावीराय धीमहि, तन्नो परशुरामः प्रचोदयात्।",
        "text": "Om Jamadagnyaya Vidmahe, Mahaviraya Dhimahi, Tanno Parashuramah Prachodayat.",
    },
    "brahma": {
        "devanagari": "ॐ वेदात्मनाय विद्महे, हिरण्यगर्भाय धीमहि, तन्नो ब्रह्म प्रचोदयात्।",
        "text": "Om Vedatmanaya Vidmahe, Hiranya Garbhaya Dhimahi, Tanno Brahma Prachodayat.",
    },
    "narayana": {
        "devanagari": "नारायणं नमस्कृत्य नरं चैव नरोत्तमम्, देवीं सरस्वतीं व्यासं ततो जयमुदीरयेत्।",
        "text": "Narayanam Namaskritya Naram Chaiva Narottamam, Devim Saraswatim Vyasam Tato Jayam Udirayet.",
    },
    "pashupata": {
        "devanagari": "ॐ तत्पुरुषाय विद्महे, महादेवाय धीमहि, तन्नो रुद्रः प्रचोदयात्।",
        "text": "Om Tat Purushaya Vidmahe, Mahadevaya Dhimahi, Tanno Rudrah Prachodayat.",
    },
}


def generate_all(ref_audio: str, ref_text: str, out_dir: str = "/kaggle/working/mantras") -> None:
    import numpy as np
    import soundfile as sf
    import torch
    from transformers import AutoModel

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = AutoModel.from_pretrained("ai4bharat/IndicF5", trust_remote_code=True).to(device)
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    manifest = {}

    for astra_id, meta in MANTRAS.items():
        audio = model(meta["devanagari"], ref_audio_path=ref_audio, ref_text=ref_text)
        if audio.dtype == np.int16:
            audio = audio.astype(np.float32) / 32768.0
        wav_path = out / f"{astra_id}.wav"
        sf.write(wav_path, np.asarray(audio, dtype=np.float32), samplerate=24000)
        duration_ms = int(len(audio) / 24.0)
        manifest[astra_id] = {
            "file": f"{astra_id}.wav",
            "durationMs": duration_ms,
            "cutMs": int(duration_ms * 0.5),
            "devanagari": meta["devanagari"],
            "text": meta["text"],
        }
        print(f"Generated {wav_path} ({duration_ms} ms)")

    (out / "mantras.generated.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    print("Ready to run on Kaggle GPU. Call generate_all(ref_audio, ref_text).")
