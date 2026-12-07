"""
Kaggle GPU kernel (`saisyamp/astra-mantras`, https://www.kaggle.com/saisyamp)
Generates cloned Sanskrit Mantra chants for all 16 divine Astras using `ai4bharat/IndicF5`
and auto-transcribes / timestamps clips using ASR (`faster-whisper`) for Side -> Front cut sync.

Dataset expected at `/kaggle/input/astra-mantra-voices/` (`saisyamp/astra-mantra-voices`):
  - One or more clean 6-10 s reference voice clips: e.g. `arjuna.wav`, `ravana.wav`, or `default.wav`
  - Optional matching `.txt` file containing the exact Devanagari transcript of the reference clip.
    (If omitted, `faster-whisper` automatically transcribes the reference clip for `ref_text`.)

Push & run from local machine with Kaggle CLI configured for `saisyamp`:
  kaggle datasets create -p tools/kaggle/mantras/ds   # once reference .wavs are placed in ds/
  kaggle kernels push -p tools/kaggle/mantras
  kaggle kernels output saisyamp/astra-mantras -p tools/kaggle/mantras/out
"""

import json
import subprocess
import sys
from pathlib import Path

INPUT_DIR = Path("/kaggle/input/astra-mantra-voices")
OUT_DIR = Path("/kaggle/working/mantras")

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


def ensure_deps() -> None:
    pkgs = [
        "git+https://github.com/ai4bharat/IndicF5.git",
        "faster-whisper",
        "soundfile",
    ]
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-q", *pkgs])


def transcribe_ref(asr_model, wav_path: Path) -> str:
    txt_path = wav_path.with_suffix(".txt")
    if txt_path.exists():
        return txt_path.read_text(encoding="utf-8").strip()
    segments, _ = asr_model.transcribe(str(wav_path), language="hi", beam_size=5)
    return " ".join(s.text.strip() for s in segments).strip()


def find_cut_ms(asr_model, wav_path: Path, duration_ms: int) -> int:
    """Finds the word-level midpoint (e.g. around 'Dhimahi' / 'Vyasam') for the Side -> Front cut."""
    try:
        segments, _ = asr_model.transcribe(str(wav_path), language="hi", word_timestamps=True)
        words = [w for seg in segments for w in (seg.words or [])]
        if words:
            mid = words[len(words) // 2]
            return int(mid.start * 1000)
    except Exception as exc:
        print(f"Alignment fallback for {wav_path.name}: {exc}")
    return int(duration_ms * 0.5)


def run() -> None:
    ensure_deps()
    import numpy as np
    import soundfile as sf
    import torch
    from faster_whisper import WhisperModel
    from transformers import AutoModel

    device = "cuda" if torch.cuda.is_available() else "cpu"
    compute = "float16" if device == "cuda" else "int8"
    print(f"Running saisyamp/astra-mantras on {device}")

    asr = WhisperModel("large-v3-turbo", device=device, compute_type=compute)
    tts = AutoModel.from_pretrained("ai4bharat/IndicF5", trust_remote_code=True).to(device)

    refs = sorted(INPUT_DIR.glob("*.wav")) if INPUT_DIR.exists() else []
    if not refs:
        raise FileNotFoundError(
            f"No reference .wav clips found in {INPUT_DIR}. "
            "Upload 6-10s voice clips to dataset `saisyamp/astra-mantra-voices`."
        )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, dict] = {}

    for ref_wav in refs:
        voice_id = ref_wav.stem
        ref_text = transcribe_ref(asr, ref_wav)
        print(f"[{voice_id}] ref_text = {ref_text}")
        voice_dir = OUT_DIR / voice_id
        voice_dir.mkdir(parents=True, exist_ok=True)
        manifest[voice_id] = {}

        for astra_id, meta in MANTRAS.items():
            audio = tts(meta["devanagari"], ref_audio_path=str(ref_wav), ref_text=ref_text)
            if audio.dtype == np.int16:
                audio = audio.astype(np.float32) / 32768.0
            wav_path = voice_dir / f"{astra_id}.wav"
            sf.write(wav_path, np.asarray(audio, dtype=np.float32), samplerate=24000)
            duration_ms = int(len(audio) / 24.0)
            cut_ms = find_cut_ms(asr, wav_path, duration_ms)
            manifest[voice_id][astra_id] = {
                "file": f"{voice_id}/{astra_id}.wav",
                "durationMs": duration_ms,
                "cutMs": cut_ms,
                "devanagari": meta["devanagari"],
                "text": meta["text"],
            }
            print(f"  -> {wav_path.name} ({duration_ms} ms, cut @ {cut_ms} ms)")

    (OUT_DIR / "mantras.generated.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"Done! Manifest written to {OUT_DIR / 'mantras.generated.json'}")


if __name__ == "__main__":
    run()
