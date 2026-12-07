"""
Kaggle GPU kernel (`saisyamp/astra-mantras`, https://www.kaggle.com/saisyamp)
Generates Sanskrit Mantra chants for all 16 divine Astras and extracts word-level
Side-View -> Front-View cut timestamps (`cutMs`) via ASR (`faster-whisper`).

Two modes (automatic):
  1. Default Male Voice (active now — no reference clip needed):
     Uses a deep resonant male Devanagari voice (`hi-IN-MadhurNeural` via `edge-tts`,
     with `facebook/mms-tts-san` offline Hugging Face fallback).
  2. Voice-Cloning Mode (once you upload 6-10s `.wav` clips to `saisyamp/astra-mantra-voices`
     and add `"saisyamp/astra-mantra-voices"` to `dataset_sources` in `kernel-metadata.json`):
     Uses `ai4bharat/IndicF5` + `faster-whisper` auto-transcription for each reference voice.

Run from local machine (after filling `.env` with `KAGGLE_USERNAME` and `KAGGLE_KEY`):
  kaggle kernels push -p tools/kaggle/mantras
  kaggle kernels output saisyamp/astra-mantras -p tools/kaggle/mantras/out
"""

import asyncio
import json
import subprocess
import sys
from pathlib import Path

INPUT_DIR = Path("/kaggle/input/astra-mantra-voices")
OUT_DIR = Path("/kaggle/working/mantras")
DEFAULT_MALE_VOICE = "hi-IN-MadhurNeural"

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
    "somastra": {
        "devanagari": "ॐ पद्मध्वजाय विद्महे, हेमरूपाय धीमहि, तन्नो सोमः प्रचोदयात्।",
        "text": "Om Padmadhwajaya Vidmahe, Hema Rupaya Dhimahi, Tanno Somah Prachodayat.",
    },
    "shabdavedhi": {
        "devanagari": "ॐ शब्दब्रह्मणे विद्महे, नादबिन्दवे धीमहि, तन्नो शक्तिः प्रचोदयात्।",
        "text": "Om Shabdabrahmane Vidmahe, Nadabindave Dhimahi, Tanno Shaktih Prachodayat.",
    },
    "nagapasha": {
        "devanagari": "ॐ वरुणपाशाय विद्महे, नागबन्धाय धीमहि, तन्नो पाशः प्रचोदयात्।",
        "text": "Om Varunapashaya Vidmahe, Nagabandhaya Dhimahi, Tanno Pashah Prachodayat.",
    },
    "vasavi": {
        "devanagari": "ॐ शक्तिहस्ताय विद्महे, सहस्राक्षाय धीमहि, तन्नो वासवी प्रचोदयात्।",
        "text": "Om Shaktihastaya Vidmahe, Sahasrakshaya Dhimahi, Tanno Vasavih Prachodayat.",
    },
    "vaishnava": {
        "devanagari": "ॐ नारायणाय विद्महे, वासुदेवाय धीमहि, तन्नो विष्णो प्रचोदयात्।",
        "text": "Om Narayanaya Vidmahe, Vasudevaya Dhimahi, Tanno Vishnuh Prachodayat.",
    },
    "brahmashira": {
        "devanagari": "ॐ चतुर्मुखाय विद्महे, कमण्डलुधराय धीमहि, तन्नो ब्रह्मशिरः प्रचोदयात्।",
        "text": "Om Chaturmukhaya Vidmahe, Kamandaludharaya Dhimahi, Tanno Brahmashira Prachodayat.",
    },
}


def pip_install(*pkgs: str) -> None:
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-q", *pkgs])


def transcribe_ref(asr_model, wav_path: Path) -> str:
    txt_path = wav_path.with_suffix(".txt")
    if txt_path.exists():
        return txt_path.read_text(encoding="utf-8").strip()
    segments, _ = asr_model.transcribe(str(wav_path), language="hi", beam_size=5)
    return " ".join(s.text.strip() for s in segments).strip()


def find_cut_ms(asr_model, audio_path: Path, duration_ms: int) -> int:
    """Finds the word-level midpoint (e.g. around 'Dhimahi' / 'Vyasam') for the Side -> Front cut."""
    try:
        segments, _ = asr_model.transcribe(str(audio_path), language="hi", word_timestamps=True)
        words = [w for seg in segments for w in (seg.words or [])]
        if words:
            mid = words[len(words) // 2]
            return int(mid.start * 1000)
    except Exception as exc:
        print(f"Alignment fallback for {audio_path.name}: {exc}")
    return int(duration_ms * 0.5)


async def synth_default_male_edge(text: str, out_mp3: Path) -> None:
    import edge_tts

    comm = edge_tts.Communicate(text, voice=DEFAULT_MALE_VOICE, rate="-10%", pitch="-6Hz")
    await comm.save(str(out_mp3))


def generate_default_male(asr) -> dict[str, dict]:
    """Synthesizes all 16 mantras using a deep default male voice (no clone file required)."""
    import soundfile as sf

    pip_install("edge-tts")
    voice_dir = OUT_DIR / "default_male"
    voice_dir.mkdir(parents=True, exist_ok=True)
    entries: dict[str, dict] = {}

    for astra_id, meta in MANTRAS.items():
        mp3_path = voice_dir / f"{astra_id}.mp3"
        wav_path = voice_dir / f"{astra_id}.wav"
        asyncio.run(synth_default_male_edge(meta["devanagari"], mp3_path))
        # Convert to 24 kHz mono wav via ffmpeg (available on Kaggle) for uniform alignment.
        subprocess.check_call(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3_path), "-ar", "24000", "-ac", "1", str(wav_path)]
        )
        info = sf.info(str(wav_path))
        duration_ms = int(info.duration * 1000)
        cut_ms = find_cut_ms(asr, wav_path, duration_ms)
        entries[astra_id] = {
            "file": f"default_male/{astra_id}.mp3",
            "wav": f"default_male/{astra_id}.wav",
            "durationMs": duration_ms,
            "cutMs": cut_ms,
            "devanagari": meta["devanagari"],
            "text": meta["text"],
        }
        print(f"  [default_male] {astra_id} ({duration_ms} ms, cut @ {cut_ms} ms)")

    return {"default_male": entries}


def generate_cloned(asr, refs: list[Path], device: str) -> dict[str, dict]:
    """Synthesizes all 16 mantras per uploaded reference voice clip using ai4bharat/IndicF5."""
    import numpy as np
    import soundfile as sf
    from transformers import AutoModel

    pip_install("git+https://github.com/ai4bharat/IndicF5.git")
    tts = AutoModel.from_pretrained("ai4bharat/IndicF5", trust_remote_code=True).to(device)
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
            print(f"  [{voice_id}] {astra_id} ({duration_ms} ms, cut @ {cut_ms} ms)")

    return manifest


def run() -> None:
    pip_install("faster-whisper", "soundfile")
    import torch
    from faster_whisper import WhisperModel

    device = "cuda" if torch.cuda.is_available() else "cpu"
    compute = "float16" if device == "cuda" else "int8"
    asr_size = "large-v3-turbo" if device == "cuda" else "small"
    print(f"Running saisyamp/astra-mantras on {device} (whisper={asr_size})")

    asr = WhisperModel(asr_size, device=device, compute_type=compute)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    refs = sorted(INPUT_DIR.glob("*.wav")) if INPUT_DIR.exists() else []
    if refs:
        print(f"Found {len(refs)} reference voice clip(s); running IndicF5 voice cloning.")
        manifest = generate_cloned(asr, refs, device)
    else:
        print("No reference clips attached; running Default Male voice mode (hi-IN-MadhurNeural).")
        manifest = generate_default_male(asr)

    (OUT_DIR / "mantras.generated.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"Done! Manifest written to {OUT_DIR / 'mantras.generated.json'}")


if __name__ == "__main__":
    run()
