import os
import io
import re
import uuid
import asyncio
import logging
from flask import Flask, request, jsonify, send_file, render_template, abort

import edge_tts

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("kairozen-tts")

app = Flask(__name__)

MAX_CHARS = 3000

# ---------------------------------------------------------------------------
# Voice catalogue
# Khmer voices are listed first since this app is built for a Khmer audience.
# Each entry: code -> (edge-tts voice name, display label, flag emoji)
# ---------------------------------------------------------------------------
VOICES = {
    "km-female": {"voice": "km-KH-SreymomNeural", "label": "ខ្មែរ — ស្រីមុំ (ស្រី)", "lang": "km", "flag": "🇰🇭"},
    "km-male":   {"voice": "km-KH-PisethNeural",  "label": "ខ្មែរ —ពិសិដ្ឋ (ប្រុស)", "lang": "km", "flag": "🇰🇭"},
    "en-female": {"voice": "en-US-AvaNeural",     "label": "English (US) — Ava",      "lang": "en", "flag": "🇺🇸"},
    "en-male":   {"voice": "en-US-GuyNeural",     "label": "English (US) — Guy",      "lang": "en", "flag": "🇺🇸"},
    "en-gb":     {"voice": "en-GB-SoniaNeural",   "label": "English (UK) — Sonia",    "lang": "en", "flag": "🇬🇧"},
    "th":        {"voice": "th-TH-PremwadeeNeural","label": "ไทย — Premwadee",         "lang": "th", "flag": "🇹🇭"},
    "vi":        {"voice": "vi-VN-HoaiMyNeural",  "label": "Tiếng Việt — Hoài My",    "lang": "vi", "flag": "🇻🇳"},
    "zh":        {"voice": "zh-CN-XiaoxiaoNeural","label": "中文 — 晓晓",              "lang": "zh", "flag": "🇨🇳"},
    "ja":        {"voice": "ja-JP-NanamiNeural",  "label": "日本語 — Nanami",          "lang": "ja", "flag": "🇯🇵"},
    "ko":        {"voice": "ko-KR-SunHiNeural",   "label": "한국어 — SunHi",           "lang": "ko", "flag": "🇰🇷"},
    "fr":        {"voice": "fr-FR-DeniseNeural",  "label": "Français — Denise",       "lang": "fr", "flag": "🇫🇷"},
}

DEFAULT_VOICE_KEY = "km-female"


def detect_language(text: str) -> str:
    """Lightweight script-range detection, falling back to langdetect for
    Latin-script text. Returns a language code matching VOICES[*]['lang']."""
    sample = text.strip()
    if not sample:
        return "km"

    ranges = {
        "km": (0x1780, 0x17FF),   # Khmer
        "th": (0x0E00, 0x0E7F),   # Thai
        "ja": (0x3040, 0x30FF),   # Hiragana/Katakana
        "ko": (0xAC00, 0xD7A3),   # Hangul
        "zh": (0x4E00, 0x9FFF),   # CJK Unified Ideographs
    }
    counts = {code: 0 for code in ranges}
    for ch in sample:
        cp = ord(ch)
        for code, (lo, hi) in ranges.items():
            if lo <= cp <= hi:
                counts[code] += 1
                break

    best_code = max(counts, key=counts.get)
    if counts[best_code] > 0:
        return best_code

    # Latin-script text: try langdetect for finer-grained guess
    try:
        from langdetect import detect, DetectorFactory
        DetectorFactory.seed = 0
        guess = detect(sample)
        supported = {"en", "vi", "fr"}
        if guess in supported:
            return guess
        if guess.startswith("en"):
            return "en"
    except Exception as exc:
        logger.info("langdetect fallback failed: %s", exc)

    return "en"


def pick_voice_key_for_lang(lang_code: str) -> str:
    for key, meta in VOICES.items():
        if meta["lang"] == lang_code:
            return key
    return DEFAULT_VOICE_KEY


def sanitize_text(text: str) -> str:
    text = text.strip()
    if len(text) > MAX_CHARS:
        text = text[:MAX_CHARS]
    return text


async def synthesize(text: str, voice: str, rate: str, pitch: str) -> bytes:
    communicate = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
    buf = io.BytesIO()
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            buf.write(chunk["data"])
    buf.seek(0)
    return buf.read()


def run_async(coro):
    try:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        return loop.run_until_complete(coro)
    finally:
        loop.close()


@app.route("/")
def index():
    return render_template("index.html", voices=VOICES, default_voice=DEFAULT_VOICE_KEY, max_chars=MAX_CHARS)


@app.route("/api/detect", methods=["POST"])
def api_detect():
    data = request.get_json(silent=True) or {}
    text = sanitize_text(data.get("text", ""))
    lang = detect_language(text)
    voice_key = pick_voice_key_for_lang(lang)
    return jsonify({"lang": lang, "voice_key": voice_key, "voice_label": VOICES[voice_key]["label"]})


@app.route("/api/speak", methods=["POST"])
def api_speak():
    data = request.get_json(silent=True) or {}
    text = sanitize_text(data.get("text", ""))
    voice_key = data.get("voice_key", "").strip()
    rate = data.get("rate", "+0%")
    pitch = data.get("pitch", "+0Hz")

    if not text:
        return jsonify({"error": "សូមបញ្ចូលអក្សរសិន (please enter some text)"}), 400

    if not re.fullmatch(r"[+-]\d{1,3}%", rate):
        rate = "+0%"
    if not re.fullmatch(r"[+-]\d{1,3}Hz", pitch):
        pitch = "+0Hz"

    if voice_key == "auto" or voice_key not in VOICES:
        lang = detect_language(text)
        voice_key = pick_voice_key_for_lang(lang)

    voice_name = VOICES[voice_key]["voice"]

    try:
        audio_bytes = run_async(synthesize(text, voice_name, rate, pitch))
    except Exception as exc:
        logger.exception("TTS synthesis failed")
        return jsonify({"error": f"មានបញ្ហាក្នុងការបង្កើតសំឡេង: {exc}"}), 500

    if not audio_bytes:
        return jsonify({"error": "មិនអាចបង្កើតសំឡេងបានទេ សូមព្យាយាមម្តងទៀត"}), 500

    filename = f"kairozen-tts-{uuid.uuid4().hex[:8]}.mp3"
    return send_file(
        io.BytesIO(audio_bytes),
        mimetype="audio/mpeg",
        as_attachment=False,
        download_name=filename,
    )


@app.route("/healthz")
def healthz():
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
