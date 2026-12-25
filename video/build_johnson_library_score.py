#!/usr/bin/env python3
"""Build a chapter-anchored, loudness-normalized Americana and chamber music bed
for Johnson_Family_History.mp4 with Bill Frisell's "Shenandoah" as the central
recurring motif, paired with tracks cached from nas.local:/volume1/music.

Reads video/v3_chapter_starts.json and adapts every cue boundary automatically
whenever narration, slides, or interview timings change.
Produces video/johnson_library_score.mp3 (spanning ch01b - 1.0s to end).
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VIDEO_DIR = Path(__file__).resolve().parent
FAMILY_TREE_APP = ROOT.parent / "family-tree-app"
if str(FAMILY_TREE_APP) not in sys.path:
    sys.path.insert(0, str(FAMILY_TREE_APP))

from video_kit.score_pipeline import (
    assemble_score,
    build_cache_key,
    ensure_cached_tracks as _ensure_cached_tracks,
    ensure_long_enough,
    get_total_video_duration as _get_total_video_duration,
    is_score_cached,
    normalize_track as _normalize_track,
    probe_duration,
    resolve_cues as _resolve_cues,
    run,
)
CACHE_DIR = ROOT / ".cache" / "video_build"
NAS_MUSIC = CACHE_DIR / "nas_music"
NORM_DIR = CACHE_DIR / "nas_music_norm"
CHAPTER_STARTS_JSON = VIDEO_DIR / "v3_chapter_starts.json"
OUT_MP3 = VIDEO_DIR / "johnson_library_score.mp3"
CACHE_KEY_JSON = CACHE_DIR / "johnson_library_score.cachekey.json"

FALLBACK_TOTAL_DUR = 1678.40
XFADE = 5.0
SR = 44100

TRACK_SOURCES = {
    "shenandoah": (
        "01_shenandoah.mp3",
        str(VIDEO_DIR / "shenandoah.mp3"),
    ),
    "bach_sheep": (
        "02_bach_sheep_may_safely_graze.mp3",
        "/volume1/music/Johann Sebastian Bach/Bach at Bedtime_ Lullabies for the Still of the Night/01 Sheep May Safely Graze.mp3",
    ),
    "lage_gardens": (
        "03_lage_gardens.mp3",
        "/volume1/music/Julian Lage/World's Fair/06 Gardens.mp3",
    ),
    "frisell_mr_memory": (
        "04_frisell_mr_memory.mp3",
        "/volume1/music/Bill Frisell/Nashville/04 Mr. Memory.mp3",
    ),
    "bach_cello5": (
        "05_bach_cello5_sarabande.mp3",
        "/volume1/music/Johann Sebastian Bach/Suites for Solo Cello/55 Suite No. 5 in C minor, BWV 1011 IV-Sarabande.mp3",
    ),
    "lage_missouri": (
        "06_lage_missouri.mp3",
        "/volume1/music/Julian Lage/World's Fair/09 Missouri.mp3",
    ),
    "frisell_dogwood": (
        "07_frisell_dogwood_acres.mp3",
        "/volume1/music/Bill Frisell/Nashville/11 Dogwood Acres.mp3",
    ),
}

# Natural musical cadence timestamps (seconds) for tracks anchored with track_start="end"
NATURAL_ENDS = {
    "shenandoah": 367.8,
}

# Per-track gentle voicing so real studio recordings sit cleanly under narration and 2002 interviews.
# Integrated loudness target is -18.0 LUFS for every normalized track before cue gain.
TRACK_EQ = {
    "shenandoah": "highpass=f=45,equalizer=f=2400:t=q:w=1.0:g=-2.5,highshelf=f=8000:g=-2.0",
    "bach_sheep": "highpass=f=50,equalizer=f=2400:t=q:w=1.0:g=-2.5,highshelf=f=7500:g=-2.0",
    "lage_gardens": "highpass=f=55,equalizer=f=2400:t=q:w=1.0:g=-2.5,highshelf=f=7500:g=-2.0",
    "frisell_mr_memory": "highpass=f=50,equalizer=f=2400:t=q:w=1.0:g=-2.5,highshelf=f=7500:g=-2.0",
    "bach_cello5": "highpass=f=50,equalizer=f=2400:t=q:w=1.0:g=-2.0,highshelf=f=8000:g=-1.5",
    "lage_missouri": "highpass=f=55,equalizer=f=2400:t=q:w=1.0:g=-2.5,highshelf=f=7500:g=-2.0",
    "frisell_dogwood": "highpass=f=50,equalizer=f=2400:t=q:w=1.0:g=-2.5,highshelf=f=7500:g=-2.0",
}

# Chapter-anchored cue plan: (track_key, track_start_sec_or_"end", chapter_anchor_key, gain_db, label)
# Cue 0 starts at music_origin (starts["ch01b"] - 1.0s); each subsequent cue's 5s crossfade
# is centered squarely on starts[chapter_anchor_key].
CUE_PLAN = [
    ("shenandoah",        0.30, "ch01b", -0.5, "Overview & Prologue (Shenandoah - Bill Frisell)"),
    ("bach_sheep",        0.30, "act1",  -0.5, "Act I Ch03 Huguenot France & Colonial Maryland (Sheep May Safely Graze - Bach)"),
    ("lage_gardens",      0.30, "ch04",  -0.5, "Act I Ch04-05 Virginia, Regulators & Revolution (Gardens - Julian Lage)"),
    ("frisell_mr_memory", 0.30, "act2",  -1.0, "Act II Ch06-06b Appalachians & 1818 West Tennessee (Mr. Memory - Bill Frisell)"),
    ("bach_cello5",       0.30, "act3",   0.0, "Act III Ch07 Primary Records of Slavery (Cello Suite No. 5 Sarabande - Bach)"),
    ("shenandoah",       70.00, "ch08",  -0.5, "Act III Ch08 Civil War & Andersonville (Shenandoah central return)"),
    ("lage_missouri",     0.30, "act4",  -0.5, "Act IV Ch09-10a Civic Life, Faith, Names & Maye's Memories (Missouri - Julian Lage)"),
    ("frisell_dogwood",   0.30, "ch10b", -1.0, "Act IV Ch10b-11c 2002 Grandmother Interviews & Crossroads (Dogwood Acres - Bill Frisell)"),
    ("shenandoah",       "end", "ch12a", -0.5, "Act IV Ch12a-13 Jay & Linda, Modern Family & Closing Card (Shenandoah finale)"),
]


def ensure_cached_tracks():
    _ensure_cached_tracks(NAS_MUSIC, TRACK_SOURCES, hosts=("nas.local", "nas"))


def normalize_track(key: str, src: Path, dst: Path):
    _normalize_track(key, src, dst, TRACK_EQ[key], sr=SR)


def get_total_video_duration() -> float:
    return _get_total_video_duration(
        sys.argv,
        (CACHE_DIR / "voice_bus_v3.wav", CACHE_DIR / "master_v3_nosub.mp4", ROOT / "Johnson_Family_History.mp4"),
        fallback=FALLBACK_TOTAL_DUR,
    )


def resolve_cues(starts: dict, total_video_dur: float):
    music_origin = round(max(0.0, starts["ch01b"] - 1.0), 3)
    score_dur = max(60.0, total_video_dur - music_origin)
    resolved = _resolve_cues(
        CUE_PLAN,
        starts,
        total_video_dur,
        CHAPTER_STARTS_JSON,
        xfade=XFADE,
        origin_offset=music_origin,
    )
    return music_origin, score_dur, resolved


def main():
    force = "--force" in sys.argv
    starts = json.loads(CHAPTER_STARTS_JSON.read_text(encoding="utf-8"))
    total_video_dur = get_total_video_duration()
    music_origin, score_dur, resolved_cues = resolve_cues(starts, total_video_dur)

    cache_key = build_cache_key(
        Path(__file__),
        score_dur,
        resolved_cues,
        extra={"music_origin": music_origin, "score_dur": round(score_dur, 2)},
    )
    if not force and is_score_cached(OUT_MP3, CACHE_KEY_JSON, cache_key):
        print(f"-> {OUT_MP3.name} already synced to {CHAPTER_STARTS_JSON.name} ({score_dur:.2f}s)", flush=True)
        return

    ensure_cached_tracks()
    NORM_DIR.mkdir(parents=True, exist_ok=True)

    norm_paths = {}
    for key, (fname, _) in TRACK_SOURCES.items():
        src = NAS_MUSIC / fname
        dst = NORM_DIR / f"{key}.wav"
        normalize_track(key, src, dst)
        norm_paths[key] = dst

    out_dur = assemble_score(
        resolved_cues,
        lambda key: norm_paths[key],
        OUT_MP3,
        CACHE_KEY_JSON,
        cache_key,
        f"Assemble chapter-anchored Johnson library score -> {OUT_MP3.name}",
        natural_ends=NATURAL_ENDS,
        xfade=XFADE,
        sr=SR,
        loop_desc_suffix="for extended chapter",
        timeline_heading=f"Cue timeline (film clock, music starts at {int(music_origin // 60):02d}:{music_origin % 60:05.2f}):",
        timeline_origin=music_origin,
    )
    print(f"\nBuilt {OUT_MP3} ({out_dur:.2f}s / {out_dur / 60:.2f} min; film total {total_video_dur:.2f}s)")


if __name__ == "__main__":
    main()
