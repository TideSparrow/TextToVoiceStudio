#!/usr/bin/env python3
"""
Text to Voice Studio — Managed Local Voice Cloning HTTP Server.

Exposes:
  GET  /health      -> {"status": "ok", "model_id": "...", "backend": "..."}
  POST /synthesize  -> JSON {text, ref_audio_path, ref_text, model_id, speed, format}
                       returns MP3 bytes with X-Audio-Duration-Secs header.
"""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import traceback
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


MODEL_ID = os.environ.get("LOCAL_TTS_MODEL_ID", "f5-tts-mlx")
FFMPEG_BIN = os.environ.get("LOCAL_TTS_FFMPEG", "") or shutil.which("ffmpeg") or "ffmpeg"

_MODEL_LOCK = threading.Lock()
_INFER_EXECUTOR = ThreadPoolExecutor(max_workers=1, thread_name_prefix="mlx-infer")
_F5_MLX_INSTANCE = None
_F5_TORCH_INSTANCE = None
_REF_AUDIO_CACHE: dict[str, tuple[float, object]] = {}


def wav_duration_secs(wav_path: str) -> float:
    try:
        with wave.open(wav_path, "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate()
            if rate > 0:
                return frames / float(rate)
    except Exception:
        pass
    return 1.0


def convert_wav_to_mp3(wav_path: str, mp3_path: str) -> None:
    """Encode WAV into raw 24kHz mono 48kbps CBR MP3 frames (no ID3/Xing headers)
    matching Edge TTS stream parameters so multi-block concatenation seeks accurately."""
    cmd = [
        FFMPEG_BIN,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        wav_path,
        "-ar",
        "24000",
        "-ac",
        "1",
        "-b:a",
        "48k",
        "-write_xing",
        "0",
        "-id3v2_version",
        "0",
        "-f",
        "mp3",
        mp3_path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg MP3 conversion failed: {res.stderr.strip()}")


_CN_DIGITS = "零一二三四五六七八九"


def _digits_verbatim(s: str) -> str:
    return "".join(_CN_DIGITS[int(ch)] for ch in s if ch.isdigit())


def _int_to_cn(n: int) -> str:
    """Convert a non-negative integer into natural Mandarin reading (e.g. 15 -> 十五, 4820 -> 四千八百二十)."""
    if n == 0:
        return "零"
    if n < 0:
        return "负" + _int_to_cn(-n)
    if n >= 100_000_000:
        yi = n // 100_000_000
        rem = n % 100_000_000
        if rem == 0:
            return _int_to_cn(yi) + "亿"
        sep = "零" if rem < 10_000_000 else ""
        return _int_to_cn(yi) + "亿" + sep + _int_to_cn(rem)
    if n >= 10_000:
        wan = n // 10_000
        rem = n % 10_000
        if rem == 0:
            return _int_to_cn(wan) + "万"
        sep = "零" if rem < 1_000 else ""
        return _int_to_cn(wan) + "万" + sep + _int_to_cn(rem)

    units = ["", "十", "百", "千"]
    digits = [int(d) for d in str(n)]
    length = len(digits)
    out: list[str] = []
    zero_pending = False
    for idx, d in enumerate(digits):
        pos = length - 1 - idx
        if d == 0:
            zero_pending = True
        else:
            if zero_pending and out:
                out.append("零")
            zero_pending = False
            if d == 1 and pos == 1 and length == 2:
                out.append("十")
            else:
                out.append(_CN_DIGITS[d] + units[pos])
    return "".join(out)


def _num_str_to_cn(num_str: str) -> str:
    if "." in num_str:
        int_part, frac_part = num_str.split(".", 1)
        int_cn = _int_to_cn(int(int_part)) if int_part else "零"
        return f"{int_cn}点{_digits_verbatim(frac_part)}"
    if len(num_str) > 1 and num_str.startswith("0"):
        return _digits_verbatim(num_str)
    val = int(num_str)
    if len(num_str) >= 9:
        return _digits_verbatim(num_str)
    return _int_to_cn(val)


def normalize_chinese_numbers(text: str) -> str:
    """Convert dates, times, percentages, decimals, and numbers inside Chinese text
    into natural Chinese words so bilingual F5-TTS never reads them in English."""
    if not re.search(r"[\u4e00-\u9fff]", text):
        return text

    s = text

    # 1. Year-Month-Day dates: 2024-12-22 / 2024.12.22 / 2024/12/22
    def _repl_ymd(m: re.Match) -> str:
        y, mo, d = m.group(1), int(m.group(2)), int(m.group(3))
        return f"{_digits_verbatim(y)}年{_int_to_cn(mo)}月{_int_to_cn(d)}日"

    s = re.sub(r"(?<!\d)((?:19|20)\d{2})[-./](0?[1-9]|1[0-2])[-./](0?[1-9]|[12]\d|3[01])(?!\d)", _repl_ymd, s)

    # 2. Year-Month ranges: 2025.01 - 2025.05 or 2025.01~2025.05
    def _repl_ym_range(m: re.Match) -> str:
        y1, m1, y2, m2 = m.group(1), int(m.group(2)), m.group(3), int(m.group(4))
        return f"{_digits_verbatim(y1)}年{_int_to_cn(m1)}月到{_digits_verbatim(y2)}年{_int_to_cn(m2)}月"

    s = re.sub(
        r"(?<!\d)((?:19|20)\d{2})[-./](0?[1-9]|1[0-2])\s*[-~～至到]\s*((?:19|20)\d{2})[-./](0?[1-9]|1[0-2])(?!\d)",
        _repl_ym_range,
        s,
    )

    # 3. Single Year-Month: 2024.12 / 2024-12 / 2024/12
    def _repl_ym(m: re.Match) -> str:
        y, mo = m.group(1), int(m.group(2))
        return f"{_digits_verbatim(y)}年{_int_to_cn(mo)}月"

    s = re.sub(r"(?<!\d)((?:19|20)\d{2})[-./](0?[1-9]|1[0-2])(?!\d)", _repl_ym, s)

    # 4. 4-digit Year followed by 年 (e.g. 2024年 -> 二零二四年)
    s = re.sub(r"(?<!\d)((?:19|20)\d{2})年", lambda m: f"{_digits_verbatim(m.group(1))}年", s)

    # 5. Clock times: 08:30 / 12:05
    def _repl_time(m: re.Match) -> str:
        hh, mm = int(m.group(1)), int(m.group(2))
        if mm == 0:
            return f"{_int_to_cn(hh)}点"
        mm_str = f"零{_int_to_cn(mm)}" if mm < 10 else _int_to_cn(mm)
        return f"{_int_to_cn(hh)}点{mm_str}分"

    s = re.sub(r"(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)", _repl_time, s)

    # 6. Percentages: 98.5% -> 百分之九十八点五
    s = re.sub(r"(\d+(?:\.\d+)?)%", lambda m: f"百分之{_num_str_to_cn(m.group(1))}", s)

    # 7. Numeric ranges: 5-10 / 3~5 (only when not preceded by ASCII letters like GPT-4)
    s = re.sub(
        r"(?<![A-Za-z0-9])(\d+(?:\.\d+)?)\s*[-~～]\s*(\d+(?:\.\d+)?)(?!\d)",
        lambda m: f"{_num_str_to_cn(m.group(1))}到{_num_str_to_cn(m.group(2))}",
        s,
    )

    # 8. Standalone numbers & decimals (skip numbers attached to English letters/versions like v0.6.2, MP3, H264)
    s = re.sub(
        r"(?<![A-Za-z0-9_.])(\d+(?:\.\d+)?)(?![A-Za-z0-9_.])",
        lambda m: _num_str_to_cn(m.group(1)),
        s,
    )

    return s


def split_cjk_en_sentences(text: str, max_chars: int = 120) -> list[str]:
    cleaned = text.strip()
    if len(cleaned) <= max_chars:
        return [cleaned] if cleaned else []
    parts = re.split(r"([。！？!?;；\n]+)", cleaned)
    sentences: list[str] = []
    cur = ""
    for i in range(0, len(parts), 2):
        seg = parts[i]
        punct = parts[i + 1] if i + 1 < len(parts) else ""
        piece = (seg + punct).strip()
        if not piece:
            continue
        if cur and len(cur) + len(piece) > max_chars:
            sentences.append(cur)
            cur = piece
        else:
            cur = f"{cur} {piece}".strip() if cur and piece[0].isascii() else f"{cur}{piece}"
    if cur:
        sentences.append(cur)
    return sentences or [cleaned]


def get_cached_f5_mlx():
    global _F5_MLX_INSTANCE
    if _F5_MLX_INSTANCE is None:
        import mlx.core as mx
        from f5_tts_mlx.cfm import F5TTS

        # Compatibility shim for MLX >= 0.25 where mx.random.normal strictly
        # requires Python ints in shape tuples (f5_tts_mlx passes a 0-D mx.array).
        if not getattr(mx.random.normal, "_ttvs_patched", False):
            _orig_normal = mx.random.normal

            def _compat_normal(shape=(), *args, **kwargs):
                if isinstance(shape, (tuple, list)):
                    shape = tuple(
                        int(d.item()) if hasattr(d, "item") else int(d) for d in shape
                    )
                return _orig_normal(shape, *args, **kwargs)

            _compat_normal._ttvs_patched = True  # type: ignore[attr-defined]
            mx.random.normal = _compat_normal

        # 8-bit MLX quantization cuts memory bandwidth in half on Apple Silicon
        # with virtually identical voice cloning quality.
        try:
            _F5_MLX_INSTANCE = F5TTS.from_pretrained(
                "lucasnewman/f5-tts-mlx",
                quantization_bits=8,
            )
        except Exception:
            _F5_MLX_INSTANCE = F5TTS.from_pretrained("lucasnewman/f5-tts-mlx")
    return _F5_MLX_INSTANCE


def get_cached_ref_audio_mlx(ref_audio_path: str):
    import mlx.core as mx
    import soundfile as sf

    mtime = os.path.getmtime(ref_audio_path)
    cached = _REF_AUDIO_CACHE.get(ref_audio_path)
    if cached is not None and cached[0] == mtime:
        return cached[1]

    audio, sr = sf.read(ref_audio_path)
    if sr != 24_000:
        raise ValueError(f"Reference audio must be 24kHz WAV (got {sr}Hz)")
    if getattr(audio, "ndim", 1) > 1:
        audio = audio.mean(axis=1)

    arr = mx.array(audio)
    rms = mx.sqrt(mx.mean(mx.square(arr)))
    if float(rms) < 0.1 and float(rms) > 1e-6:
        arr = arr * (0.1 / rms)
    mx.eval(arr)

    _REF_AUDIO_CACHE[ref_audio_path] = (mtime, arr)
    return arr


def synthesize_f5_tts_mlx(text: str, ref_audio: str, ref_text: str, speed: float, out_wav: str) -> None:
    import mlx.core as mx
    import numpy as np
    import soundfile as sf
    from f5_tts_mlx.utils import convert_char_to_pinyin

    with _MODEL_LOCK:
        f5tts = get_cached_f5_mlx()
        ref_arr = get_cached_ref_audio_mlx(ref_audio)
        ref_len = ref_arr.shape[0]
        ref_batch = mx.expand_dims(ref_arr, axis=0)

        norm_ref_text = normalize_chinese_numbers(ref_text)
        chunks = split_cjk_en_sentences(text, max_chars=120)
        ref_frames = ref_len / 256.0
        ref_utf8_len = max(1, len(norm_ref_text.encode("utf-8")))
        waves = []
        for chunk in chunks:
            norm_chunk = normalize_chinese_numbers(chunk)
            prompt_text = convert_char_to_pinyin([f"{norm_ref_text} {norm_chunk}"])
            gen_utf8_len = max(1, len(norm_chunk.encode("utf-8")))
            est_gen_frames = (ref_frames * (gen_utf8_len / ref_utf8_len)) / max(0.5, speed)
            target_duration = int(min(4096, ref_frames + max(est_gen_frames, 94.0)))
            wave_out, _ = f5tts.sample(
                ref_batch,
                text=prompt_text,
                duration=target_duration,
                steps=8,
                method="midpoint",
                speed=speed,
                cfg_strength=2.0,
                sway_sampling_coef=-1.0,
            )
            trimmed = wave_out[ref_len:]
            mx.eval(trimmed)
            np_wave = np.array(trimmed, dtype=np.float32)
            # Trim excess trailing silence so block duration matches actual spoken audio
            non_silent = np.where(np.abs(np_wave) > 0.012)[0]
            if len(non_silent) > 0:
                end_idx = min(len(np_wave), int(non_silent[-1]) + int(24_000 * 0.18))
                np_wave = np_wave[:end_idx]
            waves.append(np_wave)

        full_wave = np.concatenate(waves) if len(waves) > 1 else waves[0]
        sf.write(out_wav, full_wave, 24_000)


def synthesize_f5_tts_torch(text: str, ref_audio: str, ref_text: str, speed: float, out_wav: str) -> None:
    from f5_tts.api import F5TTS

    global _F5_TORCH_INSTANCE
    with _MODEL_LOCK:
        if _F5_TORCH_INSTANCE is None:
            _F5_TORCH_INSTANCE = F5TTS()
        _F5_TORCH_INSTANCE.infer(
            ref_file=ref_audio,
            ref_text=normalize_chinese_numbers(ref_text),
            gen_text=normalize_chinese_numbers(text),
            speed=speed,
            file_wave=out_wav,
        )


def run_synthesis(model_id: str, text: str, ref_audio: str, ref_text: str, speed: float) -> tuple[bytes, float]:
    # Always execute MLX / GPU inference on a single dedicated worker thread so
    # thread-local Metal GPU streams (Stream(gpu, 0)) remain valid across requests.
    return _INFER_EXECUTOR.submit(
        _run_synthesis_on_worker, model_id, text, ref_audio, ref_text, speed
    ).result()


def _run_synthesis_on_worker(model_id: str, text: str, ref_audio: str, ref_text: str, speed: float) -> tuple[bytes, float]:
    if not ref_audio or not os.path.isfile(ref_audio):
        raise FileNotFoundError(f"Reference audio file not found: {ref_audio}")

    with tempfile.TemporaryDirectory(prefix="ttvs-local-") as tmp:
        out_wav = os.path.join(tmp, "out.wav")
        out_mp3 = os.path.join(tmp, "out.mp3")

        if model_id == "f5-tts-mlx":
            synthesize_f5_tts_mlx(text, ref_audio, ref_text, speed, out_wav)
        elif model_id == "f5-tts":
            synthesize_f5_tts_torch(text, ref_audio, ref_text, speed, out_wav)
        else:
            raise ValueError(f"Unsupported managed model_id: {model_id}")

        dur = wav_duration_secs(out_wav)
        convert_wav_to_mp3(out_wav, out_mp3)
        with open(out_mp3, "rb") as f:
            mp3_bytes = f.read()
        return mp3_bytes, dur


class LocalTtsHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write(f"[local-tts] {fmt % args}\n")
        sys.stderr.flush()

    def _send_json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        if self.path.rstrip("/") == "/health":
            self._send_json(
                200,
                {
                    "status": "ok",
                    "model_id": MODEL_ID,
                    "ffmpeg": bool(shutil.which(FFMPEG_BIN) or os.path.isfile(FFMPEG_BIN)),
                },
            )
            return
        self._send_json(404, {"error": "not found"})

    def do_POST(self) -> None:
        if self.path.rstrip("/") != "/synthesize":
            self._send_json(404, {"error": "not found"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(length)
            req = json.loads(body.decode("utf-8"))
            text = str(req.get("text", "")).strip()
            ref_audio = str(req.get("ref_audio_path", "")).strip()
            ref_text = str(req.get("ref_text", "")).strip()
            model_id = str(req.get("model_id") or MODEL_ID).strip()
            speed = float(req.get("speed", 1.0))

            if not text:
                self._send_json(400, {"error": "empty text"})
                return

            mp3_bytes, duration_secs = run_synthesis(model_id, text, ref_audio, ref_text, speed)
            self.send_response(200)
            self.send_header("Content-Type", "audio/mpeg")
            self.send_header("Content-Length", str(len(mp3_bytes)))
            self.send_header("X-Audio-Duration-Secs", f"{duration_secs:.3f}")
            self.end_headers()
            self.wfile.write(mp3_bytes)
        except Exception as exc:
            traceback.print_exc(file=sys.stderr)
            self._send_json(500, {"error": str(exc)})


def main() -> None:
    global MODEL_ID
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=18923)
    parser.add_argument("--model-id", default=MODEL_ID)
    args = parser.parse_args()
    MODEL_ID = args.model_id

    class ReusableThreadingHTTPServer(ThreadingHTTPServer):
        allow_reuse_address = True

    server = ReusableThreadingHTTPServer((args.host, args.port), LocalTtsHandler)
    sys.stderr.write(f"[local-tts] Listening on http://{args.host}:{args.port} (model={MODEL_ID})\n")
    sys.stderr.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
