#!/usr/bin/env python3
"""Build a chapter-anchored, loudness-normalized Americana and chamber music bed
for Johnson_Family_History.mp4 with Bill Frisell's "Shenandoah" as the central
recurring motif, paired with tracks cached from nas.local:/volume1/music.

Reads video/v3_chapter_starts.json and adapts every cue boundary automatically
whenever narration, slides, or interview timings change.
Produces video/johnson_library_score.mp3 (spanning ch01b - 1.0s to end).
"""

import hashlib
import json
import math
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VIDEO_DIR = Path(__file__).resolve().parent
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


def run(cmd, desc=""):
    if desc:
        print(f"-> {desc}", flush=True)
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print("FAILED:", " ".join(str(c) for c in cmd), file=sys.stderr)
        print(res.stderr[-2000:], file=sys.stderr)
        raise RuntimeError(f"Command failed: {desc}")
    return res


def probe_duration(path: Path) -> float:
    return float(
        subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=nw=1:nk=1", str(path),
        ]).decode().strip()
    )


def ensure_cached_tracks():
    NAS_MUSIC.mkdir(parents=True, exist_ok=True)
    for key, (fname, source_path) in TRACK_SOURCES.items():
        local = NAS_MUSIC / fname
        if local.exists() and local.stat().st_size > 0:
            continue
        src_local = Path(source_path)
        if src_local.exists():
            print(f"-> Caching local track {key} from {src_local}", flush=True)
            local.write_bytes(src_local.read_bytes())
            continue
        print(f"-> Fetching {key} from nas.local:{source_path}", flush=True)
        quoted = source_path.replace("'", "'\"'\"'")
        with open(local, "wb") as out_f:
            res = subprocess.run(
                ["ssh", "-o", "BatchMode=yes", "nas.local", f"cat '{quoted}'"],
                stdout=out_f,
                stderr=subprocess.PIPE,
            )
        if res.returncode != 0 or local.stat().st_size == 0:
            raise RuntimeError(f"Failed to fetch {source_path} from nas.local: {res.stderr.decode()}")


def normalize_track(key: str, src: Path, dst: Path):
    """Two-pass EBU R128 loudness normalization to -18.0 LUFS + gentle bed EQ."""
    eq = TRACK_EQ[key]
    meta_path = dst.with_suffix(".meta.json")
    expected_meta = {"src_size": src.stat().st_size, "eq": eq, "sr": SR}
    if dst.exists() and dst.stat().st_size > 1_000_000 and meta_path.exists():
        try:
            if json.loads(meta_path.read_text(encoding="utf-8")) == expected_meta:
                return
        except Exception:
            pass
    p1 = run(
        [
            "ffmpeg", "-y", "-i", str(src), "-vn",
            "-af", f"{eq},loudnorm=I=-18.0:TP=-2.0:LRA=11:print_format=json",
            "-f", "null", "-",
        ],
        f"Measure loudness: {key}",
    )
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", p1.stderr, re.S)
    if not m:
        raise RuntimeError(f"Could not parse loudnorm JSON for {key}")
    stats = json.loads(m.group(0))
    ln_filter = (
        f"{eq},"
        f"loudnorm=I=-18.0:TP=-2.0:LRA=11:linear=true:"
        f"measured_I={stats['input_i']}:"
        f"measured_TP={stats['input_tp']}:"
        f"measured_LRA={stats['input_lra']}:"
        f"measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']},"
        f"aresample={SR},aformat=channel_layouts=stereo"
    )
    run(
        ["ffmpeg", "-y", "-i", str(src), "-vn", "-af", ln_filter, "-c:a", "pcm_s16le", str(dst)],
        f"Normalize + EQ: {key} ({stats['input_i']} -> -18.0 LUFS)",
    )
    meta_path.write_text(json.dumps(expected_meta, sort_keys=True), encoding="utf-8")


def get_total_video_duration() -> float:
    for i, arg in enumerate(sys.argv[1:]):
        if arg == "--duration" and i + 2 < len(sys.argv):
            return float(sys.argv[i + 2])
    for candidate in (CACHE_DIR / "voice_bus_v3.wav", CACHE_DIR / "master_v3_nosub.mp4", ROOT / "Johnson_Family_History.mp4"):
        if candidate.exists():
            return probe_duration(candidate)
    return FALLBACK_TOTAL_DUR


def resolve_cues(starts: dict, total_video_dur: float):
    """Compute exact per-cue durations from chapter_starts.json so crossfades center on anchor chapters."""
    music_origin = round(max(0.0, starts["ch01b"] - 1.0), 3)
    score_dur = max(60.0, total_video_dur - music_origin)

    anchors = [0.0]
    for _, _, anchor_key, _, _ in CUE_PLAN[1:]:
        if anchor_key not in starts:
            raise KeyError(f"Anchor chapter '{anchor_key}' missing from {CHAPTER_STARTS_JSON}")
        anchors.append(max(anchors[-1] + XFADE + 5.0, starts[anchor_key] - music_origin))
    anchors.append(score_dur)

    n = len(CUE_PLAN)
    resolved = []
    for i, (key, st_spec, anchor_key, gdb, lbl) in enumerate(CUE_PLAN):
        if i == 0:
            dur = (anchors[1] - anchors[0]) + XFADE / 2.0
        elif i == n - 1:
            dur = (anchors[n] - anchors[n - 1]) + XFADE / 2.0
        else:
            dur = (anchors[i + 1] - anchors[i]) + XFADE
        resolved.append((key, st_spec, round(dur, 3), gdb, lbl, anchor_key))
    return music_origin, score_dur, resolved


def ensure_long_enough(wav_path: Path, needed_end: float) -> Path:
    """If a chapter grows longer than its source track, seamlessly crossfade-loop the normalized WAV."""
    dur = probe_duration(wav_path)
    if needed_end <= dur - 0.25:
        return wav_path
    loop_xf = 4.0
    step = max(10.0, dur - loop_xf)
    passes = max(2, math.ceil((needed_end + 2.0) / step) + 1)
    looped = wav_path.with_name(f"{wav_path.stem}_loop{passes}.wav")
    if looped.exists() and looped.stat().st_mtime >= wav_path.stat().st_mtime:
        return looped
    fc = [f"[0:a]asplit={passes}" + "".join(f"[s{i}]" for i in range(passes))]
    prev = "s0"
    for i in range(1, passes):
        nxt = f"l{i}" if i < passes - 1 else "out"
        fc.append(f"[{prev}][s{i}]acrossfade=d={loop_xf:.2f}:c1=tri:c2=tri[{nxt}]")
        prev = nxt
    run(
        ["ffmpeg", "-y", "-i", str(wav_path), "-filter_complex", ";".join(fc), "-map", "[out]", "-c:a", "pcm_s16le", str(looped)],
        f"Loop {wav_path.name} x{passes} for extended chapter",
    )
    return looped


def main():
    force = "--force" in sys.argv
    starts = json.loads(CHAPTER_STARTS_JSON.read_text(encoding="utf-8"))
    total_video_dur = get_total_video_duration()
    music_origin, score_dur, resolved_cues = resolve_cues(starts, total_video_dur)

    script_hash = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    cache_key = {
        "script": script_hash,
        "music_origin": music_origin,
        "score_dur": round(score_dur, 2),
        "cues": [[k, str(st), round(d, 2), g] for k, st, d, g, _, _ in resolved_cues],
    }
    if not force and OUT_MP3.exists() and OUT_MP3.stat().st_size > 1_000_000 and CACHE_KEY_JSON.exists():
        try:
            if json.loads(CACHE_KEY_JSON.read_text(encoding="utf-8")) == cache_key:
                print(f"-> {OUT_MP3.name} already synced to {CHAPTER_STARTS_JSON.name} ({score_dur:.2f}s)", flush=True)
                return
        except Exception:
            pass

    ensure_cached_tracks()
    NORM_DIR.mkdir(parents=True, exist_ok=True)

    norm_paths = {}
    norm_durs = {}
    for key, (fname, _) in TRACK_SOURCES.items():
        src = NAS_MUSIC / fname
        dst = NORM_DIR / f"{key}.wav"
        normalize_track(key, src, dst)
        norm_paths[key] = dst
        norm_durs[key] = probe_duration(dst)

    cmd = ["ffmpeg", "-y"]
    fc = []
    final_cues = []
    for idx, (key, st_spec, dur, gdb, lbl, anchor_key) in enumerate(resolved_cues):
        if st_spec == "end":
            end_pt = min(NATURAL_ENDS.get(key, norm_durs[key]), norm_durs[key])
            st = max(0.0, round(end_pt - dur, 3))
        else:
            st = float(st_spec)
        in_wav = ensure_long_enough(norm_paths[key], st + dur)
        cmd += ["-i", str(in_wav)]
        fc.append(
            f"[{idx}:a]atrim=start={st:.3f}:duration={dur:.3f},asetpts=PTS-STARTPTS,"
            f"volume={gdb:+.1f}dB[c{idx}]"
        )
        final_cues.append((key, st, dur, gdb, lbl, anchor_key))

    prev = "c0"
    for idx in range(1, len(final_cues)):
        nxt = f"m{idx}"
        fc.append(f"[{prev}][c{idx}]acrossfade=d={XFADE:.2f}:c1=tri:c2=tri[{nxt}]")
        prev = nxt

    fc.append(f"[{prev}]alimiter=limit=0.95[out]")
    cmd += [
        "-filter_complex", ";".join(fc),
        "-map", "[out]",
        "-ar", str(SR), "-ac", "2", "-c:a", "libmp3lame", "-b:a", "256k",
        str(OUT_MP3),
    ]
    run(cmd, f"Assemble chapter-anchored Johnson library score -> {OUT_MP3.name}")

    t = music_origin
    print(f"\nCue timeline (film clock, music starts at {int(music_origin // 60):02d}:{music_origin % 60:05.2f}):")
    for key, st, dur, gdb, lbl, anchor_key in final_cues:
        end = t + dur
        print(
            f"  {int(t // 60):02d}:{t % 60:05.2f} - {int(end // 60):02d}:{end % 60:05.2f} "
            f"[{anchor_key:5s}] | {lbl} (src@{st:.1f}s, {gdb:+.1f} dB)"
        )
        t = end - XFADE

    out_dur = probe_duration(OUT_MP3)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_KEY_JSON.write_text(json.dumps(cache_key, indent=2, sort_keys=True), encoding="utf-8")
    print(f"\nBuilt {OUT_MP3} ({out_dur:.2f}s / {out_dur / 60:.2f} min; film total {total_video_dur:.2f}s)")


if __name__ == "__main__":
    main()
