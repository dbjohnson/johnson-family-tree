"""Word-level caption alignment for Johnson_Family_History.mp4 using faster-whisper.

Run via:
    uv run --with faster-whisper --with numpy python3 video/align_captions.py
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VIDEO_DIR = Path(__file__).resolve().parent
FAMILY_TREE_APP = ROOT.parent / "family-tree-app"
if str(FAMILY_TREE_APP) not in sys.path:
    sys.path.insert(0, str(FAMILY_TREE_APP))

from video_kit.align_captions import (
    MAX_CHUNK_CHARS,
    align_all_chapters as _align_all_chapters,
    align_script_to_asr,
    chunk_sentence,
    expand_asr_tokens,
    load_audio_16k,
    load_cache as _load_cache,
    normalize_token,
    probe_duration,
    run_cli,
    save_cache as _save_cache,
    transcribe_words_cached as _transcribe_words_cached,
)

NARR_META = VIDEO_DIR / "narration" / "meta.json"
SCRATCH = ROOT / ".cache" / "video_build"
NARR_WAV = SCRATCH / "narration_wav"
CACHE_PATH = SCRATCH / "word_align_cache.json"
ALIGNED_OUT = SCRATCH / "aligned_captions.json"


def load_cache() -> dict:
    return _load_cache(CACHE_PATH)


def save_cache(cache: dict) -> None:
    _save_cache(CACHE_PATH, cache)


def transcribe_words_cached(path: Path, model_holder: list, cache: dict) -> list[dict]:
    return _transcribe_words_cached(path, model_holder, cache, cache_path=CACHE_PATH)


def align_all_chapters() -> dict:
    return _align_all_chapters(NARR_META, NARR_WAV, CACHE_PATH, ALIGNED_OUT, key_width=22)


def main() -> None:
    run_cli(
        NARR_META,
        NARR_WAV,
        CACHE_PATH,
        ALIGNED_OUT,
        description="Word-level caption alignment for Johnson_Family_History.mp4 using faster-whisper.",
        key_width=22,
    )


if __name__ == "__main__":
    main()
