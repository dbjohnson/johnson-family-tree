"""Word-level caption alignment for Johnson_Family_History.mp4 using faster-whisper.

Run via:
    uv run --with faster-whisper --with numpy python3 video/align_captions.py

Outputs:
    - Updates `.cache/video_build/word_align_cache.json` (keyed by file path + size + mtime_ns)
    - Writes `.cache/video_build/aligned_captions.json` with exact word-aligned
      sentence timestamps AND wrapped <=82-char caption chunk timestamps for every
      chapter narration WAV, plus raw ASR word streams for inspection/interview sync.
"""

from __future__ import annotations

import difflib
import json
import math
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent.parent
VIDEO_DIR = Path(__file__).resolve().parent
NARR_META = VIDEO_DIR / "narration" / "meta.json"
SCRATCH = ROOT / ".cache" / "video_build"
NARR_WAV = SCRATCH / "narration_wav"
CACHE_PATH = SCRATCH / "word_align_cache.json"
ALIGNED_OUT = SCRATCH / "aligned_captions.json"

MAX_CHUNK_CHARS = 82

# Small word-level normalization helpers so written numbers/initials align cleanly
# with Whisper's spoken transcription tokens.
_NUM_MAP = {
    "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four",
    "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine",
    "10": "ten", "11": "eleven", "12": "twelve", "13": "thirteen",
    "14": "fourteen", "15": "fifteen", "16": "sixteen", "17": "seventeen",
    "18": "eighteen", "19": "nineteen", "20": "twenty", "24": "twenty four",
    "30": "thirty", "40": "forty", "50": "fifty", "60": "sixty",
    "70": "seventy", "80": "eighty", "90": "ninety",
}


def load_audio_16k(path: Path) -> np.ndarray:
    """Decode any audio/video file to 16 kHz mono float32 via ffmpeg (avoids PyAV issues)."""
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path),
        "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "1", "-ar", "16000", "-"
    ])
    return np.frombuffer(raw, dtype=np.float32)


def probe_duration(path: Path) -> float:
    return float(
        subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=nw=1:nk=1", str(path),
        ]).decode().strip()
    )


def normalize_token(tok: str) -> list[str]:
    """Normalize one orthographic token into 1+ lowercase alphanumeric sub-tokens."""
    s = tok.lower().replace("'", "").replace("\u2019", "").replace('"', "")
    # Split hyphenated words so "seventeenth-century" matches ["seventeenth", "century"]
    parts = re.split(r"[^a-z0-9]+", s)
    out: list[str] = []
    for p in parts:
        if not p:
            continue
        out.append(p)
    return out


def chunk_sentence(txt: str, max_chars: int = MAX_CHUNK_CHARS) -> list[str]:
    """Split a long sentence into balanced readable <=max_chars chunks without guessing timestamps."""
    if len(txt) <= max_chars:
        return [txt]
    words = txt.split()
    chunks: list[str] = []
    start = 0
    while start < len(words):
        rem_words = words[start:]
        rem_str = " ".join(rem_words)
        if len(rem_str) <= max_chars:
            chunks.append(rem_str)
            break
        n_rem = max(2, math.ceil(len(rem_str) / max_chars))
        target = len(rem_str) / n_rem
        cur: list[str] = []
        cur_len = 0
        split_idx = start + 1
        for i in range(start, len(words)):
            w = words[i]
            cur.append(w)
            cur_len += len(w) + (1 if cur_len > 0 else 0)
            left_after = len(words) - i - 1
            if left_after < n_rem - 1:
                break
            rem_after_len = len(" ".join(words[i + 1:]))
            at_punct = w.endswith((",", ";", ":")) and cur_len >= target * 0.65 and rem_after_len <= max_chars * (n_rem - 1)
            if at_punct or cur_len >= target:
                split_idx = i + 1
                break
            split_idx = i + 1
        chunks.append(" ".join(words[start:split_idx]))
        start = split_idx
    return chunks


def load_cache() -> dict:
    if CACHE_PATH.exists():
        try:
            return json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_cache(cache: dict) -> None:
    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    CACHE_PATH.write_text(json.dumps(cache, indent=2) + "\n", encoding="utf-8")


def transcribe_words_cached(path: Path, model_holder: list, cache: dict) -> list[dict]:
    """Return list of {w, s, e} dicts for path, using size+mtime_ns cache."""
    st = path.stat()
    key = str(path.resolve())
    entry = cache.get(key)
    if (
        entry
        and entry.get("size") == st.st_size
        and entry.get("mtime_ns") == st.st_mtime_ns
        and isinstance(entry.get("words"), list)
    ):
        return entry["words"]

    if not model_holder:
        print("-> Loading faster-whisper base.en (CPU int8)...", flush=True)
        model_holder.append(WhisperModel("base.en", device="cpu", compute_type="int8"))
    model = model_holder[0]

    print(f"-> Transcribing {path.name} with faster-whisper...", flush=True)
    audio = load_audio_16k(path)
    segs, _ = model.transcribe(audio, word_timestamps=True, vad_filter=False)
    words: list[dict] = []
    for seg in segs:
        if not seg.words:
            continue
        for w in seg.words:
            txt = w.word.strip()
            if not txt:
                continue
            words.append({
                "w": txt,
                "s": round(float(w.start), 3),
                "e": round(float(w.end), 3),
            })

    cache[key] = {
        "size": st.st_size,
        "mtime_ns": st.st_mtime_ns,
        "words": words,
    }
    save_cache(cache)
    return words


def expand_asr_tokens(asr_words: list[dict]) -> tuple[list[str], list[tuple[float, float]]]:
    """Expand ASR words into normalized sub-tokens with proportional time spans."""
    norms: list[str] = []
    spans: list[tuple[float, float]] = []
    for item in asr_words:
        sub = normalize_token(item["w"])
        if not sub:
            continue
        s0, e0 = float(item["s"]), float(item["e"])
        if len(sub) == 1:
            norms.append(sub[0])
            spans.append((s0, e0))
        else:
            tot = sum(len(x) for x in sub) or 1
            t = s0
            for idx, x in enumerate(sub):
                dt = (e0 - s0) * (len(x) / tot)
                t_next = e0 if idx == len(sub) - 1 else t + dt
                norms.append(x)
                spans.append((t, t_next))
                t = t_next
    return norms, spans


def align_script_to_asr(
    sentences: list[str],
    asr_words: list[dict],
    audio_dur: float,
) -> tuple[list[dict], list[dict]]:
    """Align script sentences and <=82-char caption chunks monotonically to ASR word timestamps.

    Returns:
        (aligned_sentences, aligned_chunks)
    """
    # Build flat list of script chunks and script normalized tokens, keeping chunk/sentence links
    chunks_meta: list[dict] = []
    script_norms: list[str] = []
    script_char_lens: list[int] = []
    sent_token_ranges: list[tuple[int, int]] = []

    for s_idx, sent in enumerate(sentences):
        s_tok_start = len(script_norms)
        for ch_txt in chunk_sentence(sent, MAX_CHUNK_CHARS):
            c_tok_start = len(script_norms)
            for raw_w in ch_txt.split():
                subs = normalize_token(raw_w)
                if not subs:
                    subs = ["x"]
                for sub in subs:
                    script_norms.append(sub)
                    script_char_lens.append(max(1, len(sub)))
            c_tok_end = len(script_norms) - 1
            chunks_meta.append({
                "text": ch_txt,
                "sent_idx": s_idx,
                "tok_start": c_tok_start,
                "tok_end": c_tok_end,
            })
        s_tok_end = len(script_norms) - 1
        sent_token_ranges.append((s_tok_start, s_tok_end))

    n_scr = len(script_norms)
    asr_norms, asr_spans = expand_asr_tokens(asr_words)
    n_asr = len(asr_norms)

    # Map each script token index -> (start, end) or None
    tok_times: list[tuple[float, float] | None] = [None] * n_scr

    if n_scr > 0 and n_asr > 0:
        # Pass 1: exact sequence match (autojunk=False is critical on long chapters!)
        sm = difflib.SequenceMatcher(None, script_norms, asr_norms, autojunk=False)
        opcodes = sm.get_opcodes()
        for tag, i1, i2, j1, j2 in opcodes:
            if tag == "equal":
                for k in range(i2 - i1):
                    tok_times[i1 + k] = asr_spans[j1 + k]
            elif tag == "replace":
                # Pass 2: local fuzzy match inside replace blocks (catches rare surnames/numbers)
                s_len = i2 - i1
                a_len = j2 - j1
                if s_len == a_len:
                    for k in range(s_len):
                        tok_times[i1 + k] = asr_spans[j1 + k]
                else:
                    # Greedy monotonic fuzzy match for similar words inside the small replace window
                    a_pos = j1
                    for si in range(i1, i2):
                        sw = script_norms[si]
                        best_j = None
                        best_r = 0.58
                        # Search a bounded lookahead within this replace block
                        for aj in range(a_pos, min(j2, a_pos + max(4, a_len - s_len + 3))):
                            aw = asr_norms[aj]
                            r = difflib.SequenceMatcher(None, sw, aw).ratio()
                            if r > best_r:
                                best_r = r
                                best_j = aj
                        if best_j is not None:
                            tok_times[si] = asr_spans[best_j]
                            a_pos = best_j + 1
                    # If the entire replace block had a clear audio span [asr_spans[j1][0], asr_spans[j2-1][1]]
                    # and some tokens remained unmatched, anchor the block endpoints using the block's audio span
                    # when both block neighbors are matched or at boundaries.
                    if all(tok_times[si] is None for si in range(i1, i2)):
                        b_start = asr_spans[j1][0]
                        b_end = asr_spans[j2 - 1][1]
                        tot_c = sum(script_char_lens[i1:i2]) or 1
                        t = b_start
                        for si in range(i1, i2):
                            dt = max(0.0, b_end - b_start) * (script_char_lens[si] / tot_c)
                            t_next = b_end if si == i2 - 1 else t + dt
                            tok_times[si] = (t, t_next)
                            t = t_next

    # Pass 3: Monotonic interpolation for any remaining unmatched script tokens
    matched_idxs = [i for i, v in enumerate(tok_times) if v is not None]
    if not matched_idxs:
        # Fallback if ASR produced nothing
        tot_c = sum(script_char_lens) or 1
        t = 0.0
        for i in range(n_scr):
            dt = audio_dur * (script_char_lens[i] / tot_c)
            tok_times[i] = (t, t + dt)
            t += dt
    else:
        # Leading unmatched tokens before first anchor
        first_m = matched_idxs[0]
        if first_m > 0:
            t_end = tok_times[first_m][0]
            t_start = max(0.0, min(asr_spans[0][0] if asr_spans else 0.0, t_end - 0.15 * first_m))
            tot_c = sum(script_char_lens[:first_m]) or 1
            t = t_start
            for i in range(first_m):
                dt = max(0.0, t_end - t_start) * (script_char_lens[i] / tot_c)
                t_next = t_end if i == first_m - 1 else t + dt
                tok_times[i] = (t, t_next)
                t = t_next

        # Interior gaps between matched anchors
        for m_pos in range(len(matched_idxs) - 1):
            a = matched_idxs[m_pos]
            b = matched_idxs[m_pos + 1]
            if b - a <= 1:
                continue
            t_start = tok_times[a][1]
            t_end = max(t_start, tok_times[b][0])
            tot_c = sum(script_char_lens[a + 1 : b]) or 1
            t = t_start
            for i in range(a + 1, b):
                dt = (t_end - t_start) * (script_char_lens[i] / tot_c)
                t_next = t_end if i == b - 1 else t + dt
                tok_times[i] = (t, t_next)
                t = t_next

        # Trailing unmatched tokens after last anchor
        last_m = matched_idxs[-1]
        if last_m < n_scr - 1:
            t_start = tok_times[last_m][1]
            t_end = max(t_start, asr_spans[-1][1] if asr_spans else audio_dur)
            tot_c = sum(script_char_lens[last_m + 1 :]) or 1
            t = t_start
            for i in range(last_m + 1, n_scr):
                dt = (t_end - t_start) * (script_char_lens[i] / tot_c)
                t_next = t_end if i == n_scr - 1 else t + dt
                tok_times[i] = (t, t_next)
                t = t_next

    # Enforce strict non-decreasing token timestamps
    for i in range(n_scr):
        s0, e0 = tok_times[i]
        if i > 0:
            prev_s, prev_e = tok_times[i - 1]
            s0 = max(s0, prev_s)
        e0 = max(e0, s0)
        tok_times[i] = (s0, e0)

    # Assemble aligned sentences
    aligned_sentences: list[dict] = []
    for s_idx, sent in enumerate(sentences):
        ts, te = sent_token_ranges[s_idx]
        s0 = tok_times[ts][0]
        e0 = tok_times[te][1]
        aligned_sentences.append({
            "start": round(s0, 3),
            "end": round(e0, 3),
            "text": sent,
        })

    # Assemble aligned caption chunks (start = exact spoken start of first word, never early!)
    aligned_chunks: list[dict] = []
    for idx, cm in enumerate(chunks_meta):
        raw_s = tok_times[cm["tok_start"]][0]
        raw_e = tok_times[cm["tok_end"]][1]
        # Small tail hold (+0.16s) when silence follows, never invading next chunk's spoken start
        next_s = tok_times[chunks_meta[idx + 1]["tok_start"]][0] if idx + 1 < len(chunks_meta) else audio_dur
        end_t = min(audio_dur, raw_e + 0.16)
        if idx + 1 < len(chunks_meta):
            end_t = min(end_t, max(raw_e, next_s - 0.02))
        start_t = max(0.0, raw_s)
        if aligned_chunks:
            prev_end = aligned_chunks[-1]["end"]
            if start_t < prev_end:
                # Never push the new chunk late; instead trim previous chunk's tail hold cleanly
                aligned_chunks[-1]["end"] = round(max(aligned_chunks[-1]["start"] + 0.08, start_t), 3)
                start_t = max(start_t, aligned_chunks[-1]["end"])
        end_t = max(end_t, start_t + 0.15)
        aligned_chunks.append({
            "start": round(start_t, 3),
            "end": round(min(audio_dur, end_t), 3),
            "text": cm["text"],
            "sent_idx": cm["sent_idx"],
        })

    return aligned_sentences, aligned_chunks


def align_all_chapters() -> dict:
    meta = json.loads(NARR_META.read_text(encoding="utf-8"))
    cache = load_cache()
    model_holder: list = []
    out: dict = {"chapters": {}}

    for ch_key, info in meta.items():
        wav_path = NARR_WAV / f"{ch_key}.wav"
        if not wav_path.exists():
            raise FileNotFoundError(f"Missing chapter WAV: {wav_path} (run gen_narration_eleven.py first)")
        wav_dur = probe_duration(wav_path)
        asr_words = transcribe_words_cached(wav_path, model_holder, cache)
        sentences = [c["text"] for c in info["captions"]]
        aligned_sents, aligned_chunks = align_script_to_asr(sentences, asr_words, wav_dur)
        out["chapters"][ch_key] = {
            "duration": round(wav_dur, 3),
            "sentences": aligned_sents,
            "chunks": aligned_chunks,
        }
        print(
            f"  aligned {ch_key:22s}: {len(sentences):2d} sents, {len(aligned_chunks):2d} chunks, "
            f"{len(asr_words):3d} ASR words (wav={wav_dur:.2f}s)",
            flush=True,
        )

    ALIGNED_OUT.parent.mkdir(parents=True, exist_ok=True)
    ALIGNED_OUT.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {ALIGNED_OUT}", flush=True)
    return out


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "--transcribe":
        # Utility mode: transcribe arbitrary audio/video paths with cache and print JSON
        cache = load_cache()
        model_holder: list = []
        res = {}
        for arg in sys.argv[2:]:
            p = Path(arg)
            res[str(p)] = transcribe_words_cached(p, model_holder, cache)
        print(json.dumps(res, indent=2))
    else:
        align_all_chapters()


if __name__ == "__main__":
    main()
