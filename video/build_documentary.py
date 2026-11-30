import json
import math
import subprocess
from pathlib import Path
import cairo

ROOT = Path(__file__).resolve().parent.parent
VIDEO_DIR = Path(__file__).resolve().parent
MEDIA = ROOT / "media"
CARDS = VIDEO_DIR / "cards"
MAPS = VIDEO_DIR / "maps"
NARR = VIDEO_DIR / "narration"
SCRATCH = ROOT / ".cache" / "video_build"
CLIPS = SCRATCH / "clips_v3"
NARR_WAV = SCRATCH / "narration_wav"
MUSIC_MP3 = VIDEO_DIR / "shenandoah.mp3"
OUT_VIDEO = ROOT / "Johnson_Family_History.mp4"
PARA_PAUSE = 0.85

CLIPS.mkdir(parents=True, exist_ok=True)
NARR_WAV.mkdir(parents=True, exist_ok=True)

W_OUT, H_OUT = 1920, 1080
FPS = 30
XFADE = 0.75


def run(cmd, desc=""):
    if desc:
        print(f"-> {desc}", flush=True)
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print("FAILED CMD:", " ".join(str(c) for c in cmd))
        print("STDERR:", res.stderr[-2500:])
        raise RuntimeError(f"Command failed: {desc}")
    return res.stdout


def esc_xml(s: str) -> str:
    return (
        s.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def render_svg_png(svg_str: str, out_png: Path, w=W_OUT, h=H_OUT):
    svg_path = out_png.with_suffix(".svg")
    svg_path.write_text(svg_str, encoding="utf-8")
    run(["rsvg-convert", "-w", str(w), "-h", str(h), str(svg_path), "-o", str(out_png)])


LINE_STYLES = {
    "johnson": ("PATERNAL · JOHNSON", "#1A362B", "#68C49C", "#BCF2DA"),
    "evans":   ("PATERNAL · EVANS",   "#192F40", "#6CB5DF", "#C5E8FC"),
    "goodwin": ("MATERNAL · GOODWIN", "#3A2C16", "#E5B75B", "#FCE5B2"),
    "young":   ("MATERNAL · YOUNG",   "#3D201E", "#E38472", "#FCD5CD"),
}


def make_plaque_overlay(out_png: Path, tag: str, title: str, subtitle: str = "", line_key: str = None):
    """Crisp static 1920x1080 top-left archival plaque with optional color-coded line accent & top-right pill."""
    sub_svg = (
        f'<text x="28" y="86" font-family="Liberation Serif" font-size="18" font-style="italic" fill="#D8CFBE">{esc_xml(subtitle)}</text>'
        if subtitle
        else ""
    )
    plaque_h = 104 if subtitle else 80
    plaque_w = max(460, min(1040, 100 + max(len(title) * 15, len(subtitle) * 10, len(tag) * 12)))
    accent_bar = ""
    stroke_col = "#C9B382"
    pill_svg = ""
    if line_key and line_key in LINE_STYLES:
        label, bg, border, fg = LINE_STYLES[line_key]
        stroke_col = border
        accent_bar = f'<rect x="0" y="10" width="6" height="{plaque_h - 20}" rx="3" fill="{border}"/>'
        pw = int(round(len(label) * 9.5 + 34))
        px = W_OUT - 56 - pw
        pill_svg = (
            f'<g transform="translate({px}, 56)">'
            f'<rect x="0" y="0" width="{pw}" height="28" rx="14" fill="{bg}" stroke="{border}" stroke-width="1.3"/>'
            f'<circle cx="13" cy="14" r="4" fill="{border}"/>'
            f'<text x="24" y="18.5" font-family="Noto Sans" font-size="12" font-weight="700" letter-spacing="1.0" fill="{fg}">{esc_xml(label)}</text>'
            f'</g>'
        )
    svg = f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{W_OUT}" height="{H_OUT}" viewBox="0 0 {W_OUT} {H_OUT}">
  <rect x="28" y="28" width="{W_OUT-56}" height="{H_OUT-56}" fill="none" stroke="#DFCFA9" stroke-opacity="0.24" stroke-width="1.5"/>
  <g transform="translate(56, 52)">
    <rect x="0" y="0" width="{plaque_w}" height="{plaque_h}" rx="10" fill="#151E19" fill-opacity="0.90" stroke="{stroke_col}" stroke-opacity="0.60" stroke-width="1.4"/>
    {accent_bar}
    <text x="28" y="30" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.4" fill="#D5BA82">{esc_xml(tag)}</text>
    <text x="28" y="62" font-family="Liberation Serif" font-size="27" font-weight="700" fill="#FAF6EE">{esc_xml(title)}</text>
    {sub_svg}
  </g>
  {pill_svg}
</svg>"""
    render_svg_png(svg, out_png, W_OUT, H_OUT)


def static_card_clip(src_png: Path, out_mp4: Path, dur: float):
    """Rock-steady 1920x1080 static card or framed document image (composites *_overlay.png if present)."""
    if out_mp4.exists() and out_mp4.stat().st_size > 40_000:
        return
    overlay_path = src_png.with_name(f"{src_png.stem}_overlay.png")
    if overlay_path.exists():
        run([
            "ffmpeg", "-y",
            "-loop", "1", "-i", str(src_png),
            "-loop", "1", "-i", str(overlay_path),
            "-t", f"{dur:.3f}",
            "-filter_complex",
            f"[0:v]scale={W_OUT}:{H_OUT}:flags=lanczos[bg];"
            f"[1:v]scale={W_OUT}:{H_OUT}:flags=lanczos[ov];"
            f"[bg][ov]overlay=0:0,fps={FPS},format=yuv420p[v]",
            "-map", "[v]",
            "-c:v", "libx264", "-preset", "fast", "-crf", "17",
            "-pix_fmt", "yuv420p", "-an",
            str(out_mp4),
        ], f"Static doc {out_mp4.name} ({dur:.2f}s)")
    else:
        run([
            "ffmpeg", "-y", "-loop", "1", "-i", str(src_png),
            "-t", f"{dur:.3f}",
            "-vf", f"scale={W_OUT}:{H_OUT}:flags=lanczos,fps={FPS},format=yuv420p",
            "-c:v", "libx264", "-preset", "fast", "-crf", "17",
            "-pix_fmt", "yuv420p", "-an",
            str(out_mp4),
        ], f"Static card {out_mp4.name} ({dur:.2f}s)")


def cairo_motion_clip(src_png: Path, out_mp4: Path, dur: float, mode="zoom_in"):
    """Silky subpixel-interpolated Ken Burns motion via pycairo FILTER_BILINEAR -> ffmpeg stdin."""
    if out_mp4.exists() and out_mp4.stat().st_size > 100_000:
        return
    print(f"-> Cairo {mode} {out_mp4.name} ({dur:.2f}s)", flush=True)
    img_surf = cairo.ImageSurface.create_from_png(str(src_png))
    iw, ih = img_surf.get_width(), img_surf.get_height()
    overlay_path = src_png.with_name(f"{src_png.stem}_overlay.png")
    ov_surf = cairo.ImageSurface.create_from_png(str(overlay_path)) if overlay_path.exists() else None

    out_surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W_OUT, H_OUT)
    ctx = cairo.Context(out_surf)

    base_scale = max(W_OUT / iw, H_OUT / ih)
    total_frames = max(2, int(round(dur * FPS)))

    proc = subprocess.Popen(
        [
            "ffmpeg", "-y",
            "-f", "rawvideo", "-pix_fmt", "bgra",
            "-s", f"{W_OUT}x{H_OUT}", "-r", str(FPS),
            "-i", "-",
            "-c:v", "libx264", "-preset", "fast", "-crf", "18",
            "-pix_fmt", "yuv420p", "-an",
            str(out_mp4),
        ],
        stdin=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    pat = cairo.SurfacePattern(img_surf)
    pat.set_filter(cairo.FILTER_BILINEAR)
    pat.set_extend(cairo.EXTEND_PAD)

    for f in range(total_frames):
        t = f / (total_frames - 1) if total_frames > 1 else 1.0
        e = 0.5 - 0.5 * math.cos(math.pi * t)

        if mode == "zoom_in":
            z = 1.0 + 0.065 * e
            fx, fy = 0.5, 0.5
        elif mode == "zoom_out":
            z = 1.065 - 0.065 * e
            fx, fy = 0.5, 0.5
        elif mode == "pan_right":
            z = 1.07
            fx = 0.46 + 0.08 * e
            fy = 0.5
        elif mode == "pan_down":
            z = 1.07
            fx = 0.5
            fy = 0.45 + 0.10 * e
        else:
            z = 1.0 + 0.05 * e
            fx, fy = 0.5, 0.5

        s = base_scale * z
        tx = min(0.0, max(W_OUT - iw * s, W_OUT / 2.0 - (iw * fx) * s))
        ty = min(0.0, max(H_OUT - ih * s, H_OUT / 2.0 - (ih * fy) * s))

        ctx.save()
        ctx.translate(tx, ty)
        ctx.scale(s, s)
        ctx.set_source(pat)
        ctx.paint()
        ctx.restore()

        if ov_surf is not None:
            ctx.set_source_surface(ov_surf, 0, 0)
            ctx.paint()

        proc.stdin.write(out_surf.get_data())

    proc.stdin.close()
    _, err = proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(f"Cairo ffmpeg failed for {out_mp4.name}: {err.decode()[-1500:]}")


def frame_2002_video(src_mp4: Path, out_mp4: Path, ss: float, dur: float, tag: str, title: str, subtitle: str, keep_audio=True, full_bleed=False, denoise_nf=-24, line_key=None):
    if out_mp4.exists() and out_mp4.stat().st_size > 100_000:
        return
    plaque_png = SCRATCH / f"_v3_vplaque_{out_mp4.stem}.png"
    make_plaque_overlay(plaque_png, tag, title, subtitle, line_key=line_key)

    if full_bleed:
        fc = (
            "[0:v]yadif=0:-1:0,scale=1920:1080:force_original_aspect_ratio=increase,"
            "crop=1920:1080,eq=contrast=1.06:saturation=0.92:brightness=-0.02,"
            "fps=30,format=rgba[v0];"
            "[v0][1:v]overlay=0:0,format=yuv420p[vout]"
        )
    else:
        fc = (
            "[0:v]yadif=0:-1:0,fps=30,split=2[bg][fg];"
            "[bg]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,"
            "boxblur=24:4,eq=brightness=-0.26:saturation=0.65[bg2];"
            "[fg]scale=1200:900,eq=contrast=1.05:saturation=0.95,"
            "pad=1216:916:8:8:color=#EFE7D6[fg2];"
            "[bg2][fg2]overlay=(W-w)/2:(H-h)/2-10[comp];"
            "[comp][1:v]overlay=0:0,format=yuv420p[vout]"
        )

    cmd = [
        "ffmpeg", "-y",
        "-ss", f"{ss:.3f}", "-t", f"{dur:.3f}", "-i", str(src_mp4),
        "-loop", "1", "-t", f"{dur:.3f}", "-i", str(plaque_png),
        "-filter_complex", fc,
        "-map", "[vout]",
    ]
    if keep_audio:
        cmd += [
            "-map", "0:a:0",
            "-af", f"highpass=f=95,lowpass=f=6800,afftdn=nf={denoise_nf},loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.25,afade=t=out:st={max(0, dur-0.35):.3f}:d=0.35",
            "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "192k",
        ]
    else:
        cmd += ["-an"]

    cmd += [
        "-c:v", "libx264", "-preset", "fast", "-crf", "18",
        "-pix_fmt", "yuv420p", "-shortest",
        str(out_mp4),
    ]
    run(cmd, f"2002 clip {out_mp4.name} ({dur:.2f}s)")


def trim_map_clip(src_mp4: Path, out_mp4: Path, dur: float):
    if out_mp4.exists() and out_mp4.stat().st_size > 100_000:
        return
    cur = float(
        subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=nw=1:nk=1", str(src_mp4)
        ]).decode().strip()
    )
    if cur >= dur:
        vf = f"fps={FPS},format=yuv420p"
    else:
        max_stretch = min(1.25, dur / cur)
        stretched = cur * max_stretch
        pad = max(0.0, dur - stretched + 0.1)
        vf = f"setpts={max_stretch:.4f}*PTS,tpad=stop_mode=clone:stop_duration={pad:.3f},fps={FPS},format=yuv420p"
    run([
        "ffmpeg", "-y", "-i", str(src_mp4),
        "-t", f"{dur:.3f}", "-vf", vf,
        "-c:v", "libx264", "-preset", "fast", "-crf", "18",
        "-pix_fmt", "yuv420p", "-an",
        str(out_mp4),
    ], f"Map clip {out_mp4.name} ({dur:.2f}s)")


def join_video_xfade(clip_paths, clip_durs, out_mp4: Path, fade=0.7):
    total_dur = sum(clip_durs) - fade * (len(clip_paths) - 1)
    if out_mp4.exists() and out_mp4.stat().st_size > 100_000:
        return total_dur
    if len(clip_paths) == 1:
        run(["cp", str(clip_paths[0]), str(out_mp4)])
        return clip_durs[0]
    cmd = ["ffmpeg", "-y"]
    for p in clip_paths:
        cmd += ["-i", str(p)]
    filters = []
    prev_label = "[0:v]"
    offset = clip_durs[0] - fade
    for i in range(1, len(clip_paths)):
        out_label = f"[v{i}]" if i < len(clip_paths) - 1 else "[vout]"
        filters.append(
            f"{prev_label}[{i}:v]xfade=transition=fade:duration={fade:.3f}:offset={offset:.3f}{out_label}"
        )
        prev_label = out_label
        offset += clip_durs[i] - fade
    total_dur = sum(clip_durs) - fade * (len(clip_paths) - 1)
    cmd += [
        "-filter_complex", ";".join(filters),
        "-map", "[vout]",
        "-c:v", "libx264", "-preset", "fast", "-crf", "18",
        "-pix_fmt", "yuv420p", "-an",
        str(out_mp4),
    ]
    run(cmd, f"Join {out_mp4.name} ({total_dur:.2f}s)")
    return total_dur


def beats_from_cuts(total_dur: float, cut_times, fade=0.7):
    """
    Exact beat durations so the crossfade midpoint between beat k and beat k+1
    lands directly on cut_times[k] (within 0.01s), and total duration equals total_dur.
    """
    if not cut_times:
        return [round(total_dur, 2)]
    cuts = [float(t) for t in cut_times]
    durs = [cuts[0] + fade / 2.0]
    for i in range(1, len(cuts)):
        durs.append((cuts[i] - cuts[i - 1]) + fade)
    durs.append((total_dur - cuts[-1]) + fade / 2.0)
    return [round(x, 2) for x in durs]


def split_long_caption(st: float, en: float, txt: str, max_chars=82):
    if len(txt) <= max_chars:
        return [(st, en, txt)]
    words = txt.split()
    n_chunks = max(2, math.ceil(len(txt) / max_chars))
    target = len(txt) / n_chunks
    chunks, cur, cur_len = [], [], 0
    for idx, w in enumerate(words):
        cur.append(w)
        cur_len += len(w) + (1 if cur_len > 0 else 0)
        rem_w = len(words) - idx - 1
        rem_c = n_chunks - len(chunks) - 1
        if rem_c > 0 and rem_w >= rem_c:
            at_comma = w.endswith((",", ";", ":")) and cur_len >= target * 0.65
            if at_comma or cur_len >= target:
                chunks.append(" ".join(cur))
                cur, cur_len = [], 0
    if cur:
        chunks.append(" ".join(cur))
    total_c = sum(len(c) for c in chunks) or 1
    dur = en - st
    out, t = [], st
    for i, c in enumerate(chunks):
        seg_d = dur * (len(c) / total_c)
        t_next = en if i == len(chunks) - 1 else t + seg_d
        out.append((t, t_next, c))
        t = t_next
    return out


def wrap_two_lines(text: str, max_line=54) -> str:
    if len(text) <= max_line:
        return text
    words = text.split()
    best_split, best_diff = len(words) // 2, 9999
    for i in range(1, len(words)):
        diff = abs(len(" ".join(words[:i])) - len(" ".join(words[i:])))
        if diff < best_diff:
            best_diff = diff
            best_split = i
    return " ".join(words[:best_split]) + "\\N" + " ".join(words[best_split:])


def fmt_ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    cs = min(99, int(round((sec - math.floor(sec)) * 100)))
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def ensure_chapter_wav(ch_key: str, info: dict) -> Path:
    """Assemble and loudness-normalize a chapter narration WAV from repo MP3 parts into .cache/video_build."""
    out_wav = NARR_WAV / f"{ch_key}.wav"
    if out_wav.exists() and out_wav.stat().st_size > 100_000:
        return out_wav
    parts = info.get("parts") or [f"{ch_key}_p0.mp3"]
    para_wavs = []
    for idx, mp3_name in enumerate(parts):
        p_mp3 = NARR / mp3_name
        p_wav = NARR_WAV / f"{Path(mp3_name).stem}.wav"
        run(["ffmpeg", "-y", "-i", str(p_mp3), "-ar", "44100", "-ac", "2", str(p_wav)], f"Decode {mp3_name}")
        para_wavs.append(p_wav)
        if idx < len(parts) - 1:
            sil_wav = NARR_WAV / f"_sil_{ch_key}_{idx}.wav"
            run([
                "ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
                "-t", f"{PARA_PAUSE:.3f}", str(sil_wav),
            ])
            para_wavs.append(sil_wav)
    concat_list = NARR_WAV / f"_{ch_key}_list.txt"
    concat_list.write_text("\n".join(f"file '{w}'" for w in para_wavs), encoding="utf-8")
    raw_ch = NARR_WAV / f"{ch_key}_raw.wav"
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_list), "-c", "copy", str(raw_ch)])
    run([
        "ffmpeg", "-y", "-i", str(raw_ch),
        "-af", "highpass=f=60,loudnorm=I=-16:TP=-1.5:LRA=11",
        "-ar", "44100", "-ac", "2", str(out_wav),
    ], f"Normalize narration {ch_key}.wav")
    raw_ch.unlink(missing_ok=True)
    return out_wav


def ensure_shenandoah_score() -> Path:
    """Decode and seamlessly loop shenandoah.mp3 across 5 passes (~30.5 min) into .cache/video_build."""
    out_wav = SCRATCH / "score_shenandoah_user.wav"
    if out_wav.exists() and out_wav.stat().st_size > 100_000_000:
        return out_wav
    clean_wav = SCRATCH / "shenandoah_user_clean.wav"
    run([
        "ffmpeg", "-y", "-i", str(MUSIC_MP3),
        "-map", "0:a:0", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le",
        str(clean_wav),
    ], "Decode shenandoah.mp3")
    run([
        "ffmpeg", "-y", "-i", str(clean_wav),
        "-filter_complex", (
            "[0:a]atrim=0:368.2,asetpts=PTS-STARTPTS,asplit=5[s0][s1][s2][s3][s4];"
            "[s0][s1]acrossfade=d=2.2:c1=tri:c2=tri[a1];"
            "[a1][s2]acrossfade=d=2.2:c1=tri:c2=tri[a2];"
            "[a2][s3]acrossfade=d=2.2:c1=tri:c2=tri[a3];"
            "[a3][s4]acrossfade=d=2.2:c1=tri:c2=tri[out]"
        ),
        "-map", "[out]", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le",
        str(out_wav),
    ], "Loop shenandoah.mp3 seamlessly across 5 passes")
    return out_wav


def main():
    meta = json.loads((NARR / "meta.json").read_text(encoding="utf-8"))
    print("=== Rendering precision-synced v3 chapters (flat slides + 10 grandmother clips) ===", flush=True)

    def cap_start(seg_key: str, prefix: str) -> float:
        return next(c["start"] for c in meta[seg_key]["captions"] if c["text"].startswith(prefix))

    # --- Ch 01: June 2002 Opening Hook (Maye, 23.8s — completes "You want to go get that?" / "Yeah." / "Okay.") ---
    c01_dur = 23.8
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch01_open.mp4",
        ss=21.7, dur=c01_dur,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Bryan Johnson & Ruby Maye Goodwin",
        subtitle="Home camcorder interview",
        keep_audio=True, line_key="young",
    )

    # --- Ch 01B: Title Card (5.2s) + Short Overview Roadmap (synced to ch01b_overview) ---
    ov_pad = 5.2
    ov_total = ov_pad + meta["ch01b_overview"]["duration"] + 1.8
    b = beats_from_cuts(ov_total, [4.9])
    static_card_clip(CARDS / "title_card.png", CLIPS / "b01b_1.mp4", b[0])
    static_card_clip(CARDS / "overview_card.png", CLIPS / "b01b_2.mp4", b[1])
    c01b_dur = join_video_xfade([CLIPS / "b01b_1.mp4", CLIPS / "b01b_2.mp4"], b, CLIPS / "ch01b.mp4")

    # --- Ch 02: Prologue & Reach of All Four Lines (four_lines_mosaic -> west_tn_pedigree -> four_lines_europe_origins) ---
    d = meta["ch02_prologue"]["duration"] + 2.4
    b = beats_from_cuts(d, [
        1.0 + cap_start("ch02_prologue", "Nearly every branch"),
        1.0 + cap_start("ch02_prologue", "While the Huguenot Brasseuir"),
    ])
    static_card_clip(CARDS / "four_lines_mosaic.png", CLIPS / "b02_1.mp4", b[0])
    static_card_clip(CARDS / "west_tn_pedigree_card.png", CLIPS / "b02_2.mp4", b[1])
    static_card_clip(CARDS / "four_lines_europe_origins_card.png", CLIPS / "b02_3.mp4", b[2])
    c02_dur = join_video_xfade([CLIPS / "b02_1.mp4", CLIPS / "b02_2.mp4", CLIPS / "b02_3.mp4"], b, CLIPS / "ch02.mp4")

    # --- Ch 03: Huguenot Exodus & Colonial Maryland (pure unbroken 1620s to 1740s chronology) ---
    # 1620s France -> 1640s-1658 Atlantic/VA/MD map -> 1662 Calvert Denization & Bible -> 1650s-1740s Chesapeake tobacco planters
    d = meta["ch03_colonial_md"]["duration"] + 2.4
    c03_bible = cap_start("ch03_colonial_md", "In December 1662")
    c03_md4 = cap_start("ch03_colonial_md", "Beside the Brashears")
    b = beats_from_cuts(d, [
        1.0 + cap_start("ch03_colonial_md", "By the 1640s"),
        1.0 + c03_bible,
        1.0 + c03_bible + (c03_md4 - c03_bible) * 0.50,
        1.0 + c03_md4,
    ])
    static_card_clip(CARDS / "huguenot_context_card.png", CLIPS / "b03_0.mp4", b[0])
    trim_map_clip(MAPS / "map_01_chesapeake.mp4", CLIPS / "b03_1.mp4", b[1])
    static_card_clip(CARDS / "chesapeake_bible.png", CLIPS / "b03_2.mp4", b[2])
    static_card_clip(CARDS / "bible_closeup.png", CLIPS / "b03_3.mp4", b[3])
    static_card_clip(CARDS / "md_planters_card.png", CLIPS / "b03_4.mp4", b[4])
    c03_dur = join_video_xfade(
        [CLIPS / "b03_0.mp4", CLIPS / "b03_1.mp4", CLIPS / "b03_2.mp4", CLIPS / "b03_3.mp4", CLIPS / "b03_4.mp4"],
        b, CLIPS / "ch03.mp4",
    )

    # --- Ch 04: Colonial Virginia & NC Regulators (ch04_va_regulators, pad_in=1.0) ---
    d = meta["ch04_va_regulators"]["duration"] + 2.4
    b = beats_from_cuts(d, [
        1.0 + cap_start("ch04_va_regulators", "By 1746"),
        1.0 + cap_start("ch04_va_regulators", "Soon the Nicks"),
    ])
    static_card_clip(CARDS / "virginia_roots_card.png", CLIPS / "b04_1.mp4", b[0])
    trim_map_clip(MAPS / "map_02_carolina_roane.mp4", CLIPS / "b04_2.mp4", b[1])
    static_card_clip(CARDS / "nc_regulators_card.png", CLIPS / "b04_3.mp4", b[2])
    c04_dur = join_video_xfade([CLIPS / f"b04_{i}.mp4" for i in range(1, 4)], b, CLIPS / "ch04.mp4")

    # --- Ch 05: American Revolution (highlights Jesse Hodges & Anthony Rains on "Remarkably, two direct ancestors...") ---
    d = meta["ch05_revolution"]["duration"] + 2.4
    c05_pension = cap_start("ch05_revolution", "Fifty years later")
    b = beats_from_cuts(d, [
        1.0 + cap_start("ch05_revolution", "Remarkably, two direct ancestors"),
        1.0 + cap_start("ch05_revolution", "In October 1780"),
        1.0 + c05_pension,
        1.0 + c05_pension + 12.04,
    ])
    static_card_clip(CARDS / "revolution_roster.png", CLIPS / "b05_1.mp4", b[0])
    static_card_clip(CARDS / "revolution_roster_guilford_hl.png", CLIPS / "b05_1b.mp4", b[1])
    static_card_clip(CARDS / "guilford_courthouse_card.png", CLIPS / "b05_2.mp4", b[2])
    static_card_clip(CARDS / "rev_pension_1831.png", CLIPS / "b05_3.mp4", b[3])
    static_card_clip(CARDS / "widow_pension_jackson.png", CLIPS / "b05_4.mp4", b[4])
    c05_dur = join_video_xfade(
        [CLIPS / "b05_1.mp4", CLIPS / "b05_1b.mp4", CLIPS / "b05_2.mp4", CLIPS / "b05_3.mp4", CLIPS / "b05_4.mp4"],
        b, CLIPS / "ch05.mp4",
    )

    # --- Ch 06: Roane County, War of 1812 & Chickasaw Cession (ch06_frontier_1818: 117.01s, pad_in=1.0) ---
    # 0..42.5s Roane 1794 & winter journey, 42.5..50.8s Headstone May 20 1731, 50.8..70.1s Sgt Joseph Adkisson War of 1812,
    # 70.1..83.6s Chickasaw Cession Map, 83.6..97.0s John Bailey & West TN woods B-roll, 97.0..117.0s Wilson Co. 1807 Tax List
    d = meta["ch06_frontier_1818"]["duration"] + 2.4
    b = beats_from_cuts(d, [1.0 + 42.5, 1.0 + 50.77, 1.0 + 70.09, 1.0 + 83.56, 1.0 + 97.2])
    cairo_motion_clip(CARDS / "roane_cemetery.png", CLIPS / "b06_1.mp4", b[0], "pan_right")
    cairo_motion_clip(CARDS / "roane_headstone.png", CLIPS / "b06_2.mp4", b[1], "zoom_in")
    static_card_clip(CARDS / "frontier_1812_card.png", CLIPS / "b06_3.mp4", b[2])
    trim_map_clip(MAPS / "map_03_west_tn.mp4", CLIPS / "b06_4.mp4", b[3])
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 1 Property Walk.mp4",
        CLIPS / "b06_5.mp4",
        ss=354.0, dur=b[4],
        tag="CHESTER COUNTY, TENNESSEE  |  JUNE 2002",
        title="West Tennessee Farmland & Timber",
        subtitle="Settled by all eight ancestral lines after the 1818 Chickasaw Cession",
        keep_audio=False, full_bleed=True,
    )
    static_card_clip(CARDS / "wilson_tax_1807.png", CLIPS / "b06_6.mp4", b[5])
    c06_dur = join_video_xfade([CLIPS / f"b06_{i}.mp4" for i in range(1, 7)], b, CLIPS / "ch06.mp4")

    # --- Ch 06B: Grandmother Clip 2, Lucille on North Carolina Covered Wagon Days (14.6s) ---
    c06b_dur = 14.6
    frame_2002_video(
        MEDIA / "2002.06 Lucille Johnson.mp4",
        CLIPS / "ch06b_lucille_nc.mp4",
        ss=250.7, dur=c06b_dur,
        tag="DECATUR COUNTY, TENNESSEE  |  JUNE 2002",
        title="Lucille Evans Johnson",
        subtitle="Remembering her family's move from North Carolina in covered wagon days",
        keep_audio=True, line_key="evans",
    )

    # --- Ch 07: Slavery Primary Records vs. Regional Context (ch07_slavery: 99.17s, pad_in=1.0) ---
    # 0..55.8s Samuel Brasher 1850/1860 schedules, 55.8..81.7s Jesse Hodges 1782 Pittsylvania (ONLY HERE!), 81.7..99.2s 1860 13% vs 60%+ divide
    d = meta["ch07_slavery"]["duration"] + 2.4
    b = beats_from_cuts(d, [1.0 + 55.81, 1.0 + 81.65])
    static_card_clip(CARDS / "slavery_schedules.png", CLIPS / "b07_1.mp4", b[0])
    static_card_clip(CARDS / "pittsylvania_1782.png", CLIPS / "b07_2.mp4", b[1])
    static_card_clip(CARDS / "regional_slavery_1860_card.png", CLIPS / "b07_3.mp4", b[2])
    c07_dur = join_video_xfade([CLIPS / f"b07_{i}.mp4" for i in range(1, 4)], b, CLIPS / "ch07.mp4")

    # --- Ch 08: Civil War (dynamic cap_start sync for updated narration, pad_in=1.0) ---
    # Secession vote -> Wiley Evans & Union City -> Andersonville map -> Andersonville Register Grave 848
    # -> Divided lines (Thomas R. Holley, Stephen Creasy, Moss brothers, Shiloh/Parkers) -> 1862 Direct Tax
    d = meta["ch08_civil_war"]["duration"] + 2.4
    c08_wiley = cap_start("ch08_civil_war", "Third great-grandfather Wiley Evans")
    c08_sent_south = cap_start("ch08_civil_war", "Sent south as a Southern Unionist")
    c08_divided = cap_start("ch08_civil_war", "Yet the war literally divided")
    c08_tax = cap_start("ch08_civil_war", "Union commissioners levied")
    b = beats_from_cuts(d, [
        1.0 + c08_wiley,
        1.0 + c08_sent_south,
        1.0 + c08_sent_south + (c08_divided - c08_sent_south) * 0.44,
        1.0 + c08_divided,
        1.0 + c08_tax,
    ])
    static_card_clip(CARDS / "secession_homefront_card.png", CLIPS / "b08_1.mp4", b[0])
    static_card_clip(CARDS / "wiley_andersonville_card.png", CLIPS / "b08_2.mp4", b[1])
    trim_map_clip(MAPS / "map_04_civil_war.mp4", CLIPS / "b08_3.mp4", b[2])
    static_card_clip(CARDS / "andersonville_register.png", CLIPS / "b08_4.mp4", b[3])
    static_card_clip(CARDS / "divided_lines_card.png", CLIPS / "b08_5.mp4", b[4])
    static_card_clip(CARDS / "direct_tax_1862.png", CLIPS / "b08_6.mp4", b[5])
    c08_dur = join_video_xfade([CLIPS / f"b08_{i}.mp4" for i in range(1, 7)], b, CLIPS / "ch08.mp4")

    # --- Ch 09: Civic Leadership & Six Faiths (community & faith grouped cleanly before naming!) ---
    d = meta["ch09_civic_faith"]["duration"] + 2.4
    b = beats_from_cuts(d, [1.0 + cap_start("ch09_civic_faith", "Across those same communities")])
    static_card_clip(CARDS / "civic_leadership_card.png", CLIPS / "b09_1.mp4", b[0])
    static_card_clip(CARDS / "six_faiths_card.png", CLIPS / "b09_2.mp4", b[1])
    c09_dur = join_video_xfade([CLIPS / "b09_1.mp4", CLIPS / "b09_2.mp4"], b, CLIPS / "ch09.mp4")

    # --- Ch 09A: 130 Years of Politics in Family Names (leads DIRECTLY into Maye on Martin Van Buren Young!) ---
    c09a_dur = round(meta["ch09b_political_names"]["duration"] + 2.4, 2)
    static_card_clip(CARDS / "political_naming_card.png", CLIPS / "ch09a_pol.mp4", c09a_dur)

    # --- Ch 09B: Grandmother Clip 3, Maye on Granddaddy Martin Van Buren Young (46.6s) ---
    c09b_dur = 46.6
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch09b_maye_mvb.mp4",
        ss=625.2, dur=c09b_dur,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Ruby Maye Young Goodwin",
        subtitle="Remembering Granddaddy Martin Van Buren Young (1856 to 1931)",
        keep_audio=True, denoise_nf=-20, line_key="young",
    )

    # --- Ch 09C: Going by Middle Names, a Southern Naming Tradition (ch09c_middle_names, pad_in=1.0) ---
    c09c_dur = round(meta["ch09c_middle_names"]["duration"] + 2.4, 2)
    static_card_clip(CARDS / "middle_names_card.png", CLIPS / "ch09c.mp4", c09c_dur)

    # --- Ch 10A: Chester County (1879 to 1882) & Robert & Parthenia Bailey (leads directly into Maye on Baileys!) ---
    d = meta["ch10a_chester_bailey"]["duration"] + 2.2
    b = beats_from_cuts(d, [1.0 + cap_start("ch10a_chester_bailey", "Near Reagan")])
    static_card_clip(CARDS / "goodwin_census_1920.png", CLIPS / "b10_1.mp4", b[0])
    static_card_clip(CARDS / "bailey_obits.png", CLIPS / "b10_2.mp4", b[1])
    c10a_dur = join_video_xfade([CLIPS / "b10_1.mp4", CLIPS / "b10_2.mp4"], b, CLIPS / "ch10a.mp4")

    # --- Ch 10B: Grandmother Clip 4A, Maye on Luvenia Bailey & Edgar Bailey Going Barefoot (44.0s) ---
    c10b_dur = 44.0
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch10b_maye_bailey.mp4",
        ss=738.8, dur=c10b_dur,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Ruby Maye Young Goodwin",
        subtitle="Remembering mother Luvenia Bailey & Great-Granddaddy Edgar Bailey",
        keep_audio=True, line_key="young",
    )

    # --- Ch 10B2: WWI Draft (Floyd Johnson, Clint Evans, Hugh Calvin Young) & Decatur County Creasys ---
    c10b2_dur = round(meta["ch10b_wwi_creasy"]["duration"] + 2.2, 2)
    static_card_clip(CARDS / "decatur_album.png", CLIPS / "ch10b2.mp4", c10b2_dur)

    # --- Ch 10C: Grandmother Clip 4B, Maye on Her Daddy Hugh Calvin Young (41.5s) ---
    c10c_dur = 41.5
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch10c_maye_hugh.mp4",
        ss=806.5, dur=c10c_dur,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Ruby Maye Young Goodwin",
        subtitle="Remembering her father Hugh Calvin Young (1888 to 1966)",
        keep_audio=True, line_key="young",
    )

    # --- Ch 10D: Grandmother Clip 5A, Lucille on Mam (Maynard Creasy) & Thomas Creasy (13.7s) ---
    c10d_dur = 13.7
    frame_2002_video(
        MEDIA / "2002.06 Lucille Johnson.mp4",
        CLIPS / "ch10d_lucille_mam.mp4",
        ss=15.6, dur=c10d_dur,
        tag="DECATUR COUNTY, TENNESSEE  |  JUNE 2002",
        title="Lucille Evans Johnson",
        subtitle='Remembering "Mam" (Maynard Creasy), Maggie Austin & Thomas Creasy',
        keep_audio=True, line_key="johnson",
    )

    # --- Ch 10E: Grandmother Clip 5B, Lucille on Pap Orphaned & Raised by Brashear Grandmother (27.2s) ---
    c10e_dur = 27.2
    frame_2002_video(
        MEDIA / "2002.06 Lucille Johnson.mp4",
        CLIPS / "ch10e_lucille_pap.mp4",
        ss=62.5, dur=c10e_dur,
        tag="DECATUR COUNTY, TENNESSEE  |  JUNE 2002",
        title="Lucille Evans Johnson",
        subtitle='How Floyd "Pap" Johnson was raised by his Brashear grandmother',
        keep_audio=True, line_key="johnson",
    )

    # --- Ch 11: Twentieth-Century Crossroads (ch11_crossroads: 28.96s, pad_in=1.0) ---
    # 0..13.5s Pap & O.C. Johnson, 13.5..20.7s O.C. & Lucille married Jan 1940, 20.7..31.4s Paul & Maye Goodwin diptych
    d = meta["ch11_crossroads"]["duration"] + 2.4
    b = beats_from_cuts(d, [1.0 + 12.5, 1.0 + 19.68])
    cairo_motion_clip(CARDS / "pap_oc_portrait.png", CLIPS / "b11_1.mp4", b[0], "zoom_in")
    static_card_clip(CARDS / "oc_lucille_diptych.png", CLIPS / "b11_2.mp4", b[1])
    static_card_clip(CARDS / "paul_maye_diptych.png", CLIPS / "b11_3.mp4", b[2])
    c11_dur = join_video_xfade([CLIPS / f"b11_{i}.mp4" for i in range(1, 4)], b, CLIPS / "ch11.mp4")

    # --- Ch 11B: Grandmother Clip 6, Lucille on Meeting O.C. at Parsons County Fair (47.8s) ---
    c11b_dur = 47.8
    frame_2002_video(
        MEDIA / "2002.06 Lucille Johnson.mp4",
        CLIPS / "ch11b_lucille_fair.mp4",
        ss=491.0, dur=c11b_dur,
        tag="DECATUR COUNTY, TENNESSEE  |  JUNE 2002",
        title="Lucille Evans Johnson",
        subtitle="How she met O.C. Johnson at the Parsons County Fair",
        keep_audio=True, line_key="evans",
    )

    # --- Ch 11C: Grandmother Clip 7, Maye on Meeting Paul at Church (46.0s) ---
    c11c_dur = 46.0
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch11c_maye_paul.mp4",
        ss=1198.2, dur=c11c_dur,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Ruby Maye Young Goodwin",
        subtitle="Remembering how she met Malcolm Paul Goodwin (married Feb 9, 1941)",
        keep_audio=True, line_key="goodwin",
    )

    # --- Ch 12A: Grandmother Clip 8, Maye on Jay & Linda Falling in Love (36.0s) ---
    c12a_dur = 36.0
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch12a_maye_jaylinda.mp4",
        ss=1287.2, dur=c12a_dur,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Ruby Maye Young Goodwin",
        subtitle="Remembering how Jay Johnson & Linda Goodwin fell in love",
        keep_audio=True, line_key="young",
    )

    # --- Ch 12B: Modern Era (ch12_modern: 57.04s, pad_in=1.0) ---
    # 0..13.92s Oct 15 1964 Jay & Linda bench portrait, 13.92..43.82s Map Act V (Knoxville -> Champaign -> Columbus -> Chelsea), 43.82..57.04s Full Extended Family Gallery
    d = meta["ch12_modern"]["duration"] + 2.6
    b = beats_from_cuts(d, [1.0 + 13.92, 1.0 + 43.82])
    cairo_motion_clip(CARDS / "jay_linda_bench.png", CLIPS / "b12_1.mp4", b[0], "zoom_in")
    trim_map_clip(MAPS / "map_05_illinois.mp4", CLIPS / "b12_2.mp4", b[1])
    static_card_clip(CARDS / "modern_family_gallery.png", CLIPS / "b12_3.mp4", b[2])
    c12b_dur = join_video_xfade([CLIPS / f"b12_{i}.mp4" for i in range(1, 4)], b, CLIPS / "ch12b.mp4")

    # --- Ch 13: Flat Closing Card (9.5s) ---
    c13_dur = 9.5
    static_card_clip(CARDS / "closing_card.png", CLIPS / "ch13.mp4", c13_dur)

    chapters = [
        ("ch01",  CLIPS / "ch01_open.mp4",          c01_dur,  "video_audio", None),
        ("ch01b", CLIPS / "ch01b.mp4",              c01b_dur, "narr",        ("ch01b_overview", ov_pad)),
        ("ch02",  CLIPS / "ch02.mp4",               c02_dur,  "narr",        ("ch02_prologue", 1.0)),
        ("ch03",  CLIPS / "ch03.mp4",               c03_dur,  "narr",        ("ch03_colonial_md", 1.0)),
        ("ch04",  CLIPS / "ch04.mp4",               c04_dur,  "narr",        ("ch04_va_regulators", 1.0)),
        ("ch05",  CLIPS / "ch05.mp4",               c05_dur,  "narr",        ("ch05_revolution", 1.0)),
        ("ch06",  CLIPS / "ch06.mp4",               c06_dur,  "narr",        ("ch06_frontier_1818", 1.0)),
        ("ch06b", CLIPS / "ch06b_lucille_nc.mp4",   c06b_dur, "video_audio", None),
        ("ch07",  CLIPS / "ch07.mp4",               c07_dur,  "narr",        ("ch07_slavery", 1.0)),
        ("ch08",  CLIPS / "ch08.mp4",               c08_dur,  "narr",        ("ch08_civil_war", 1.0)),
        ("ch09",  CLIPS / "ch09.mp4",               c09_dur,  "narr",        ("ch09_civic_faith", 1.0)),
        ("ch09a", CLIPS / "ch09a_pol.mp4",          c09a_dur, "narr",        ("ch09b_political_names", 1.0)),
        ("ch09b", CLIPS / "ch09b_maye_mvb.mp4",     c09b_dur, "video_audio", None),
        ("ch09c", CLIPS / "ch09c.mp4",              c09c_dur, "narr",        ("ch09c_middle_names", 1.0)),
        ("ch10a", CLIPS / "ch10a.mp4",              c10a_dur, "narr",        ("ch10a_chester_bailey", 1.0)),
        ("ch10b", CLIPS / "ch10b_maye_bailey.mp4",  c10b_dur, "video_audio", None),
        ("ch10c", CLIPS / "ch10c_maye_hugh.mp4",    c10c_dur, "video_audio", None),
        ("ch10b2",CLIPS / "ch10b2.mp4",             c10b2_dur,"narr",        ("ch10b_wwi_creasy", 1.0)),
        ("ch10d", CLIPS / "ch10d_lucille_mam.mp4",  c10d_dur, "video_audio", None),
        ("ch10e", CLIPS / "ch10e_lucille_pap.mp4",  c10e_dur, "video_audio", None),
        ("ch11",  CLIPS / "ch11.mp4",               c11_dur,  "narr",        ("ch11_crossroads", 1.0)),
        ("ch11b", CLIPS / "ch11b_lucille_fair.mp4", c11b_dur, "video_audio", None),
        ("ch11c", CLIPS / "ch11c_maye_paul.mp4",    c11c_dur, "video_audio", None),
        ("ch12a", CLIPS / "ch12a_maye_jaylinda.mp4",c12a_dur, "video_audio", None),
        ("ch12b", CLIPS / "ch12b.mp4",              c12b_dur, "narr",        ("ch12_modern", 1.0)),
        ("ch13",  CLIPS / "ch13.mp4",               c13_dur,  "none",        None),
    ]

    starts = {}
    t_cur = 0.0
    for idx, (cid, _, dur_v, _, _) in enumerate(chapters):
        starts[cid] = t_cur
        t_cur += dur_v - XFADE if idx < len(chapters) - 1 else dur_v
    total_video_dur = t_cur
    print(f"=== Master v3 timeline duration: {total_video_dur:.2f}s ({total_video_dur/60:.2f} min) ===", flush=True)

    # Save chapter starts for verification
    (VIDEO_DIR / "v3_chapter_starts.json").write_text(json.dumps(starts, indent=2), encoding="utf-8")

    # 1) Master silent video timeline (join in two balanced halves to keep memory/filtergraph fast, then xfade halves!)
    mid = len(chapters) // 2
    half1_mp4 = SCRATCH / "master_v3_h1.mp4"
    half2_mp4 = SCRATCH / "master_v3_h2.mp4"
    h1_dur = join_video_xfade([c[1] for c in chapters[:mid]], [c[2] for c in chapters[:mid]], half1_mp4, fade=XFADE)
    h2_dur = join_video_xfade([c[1] for c in chapters[mid:]], [c[2] for c in chapters[mid:]], half2_mp4, fade=XFADE)

    master_vid = SCRATCH / "master_v3_nosub.mp4"
    run([
        "ffmpeg", "-y",
        "-i", str(half1_mp4), "-i", str(half2_mp4),
        "-filter_complex", (
            f"[0:v][1:v]xfade=transition=fade:duration={XFADE:.3f}:offset={h1_dur - XFADE:.3f},"
            f"fade=t=in:st=0:d=0.8,fade=t=out:st={total_video_dur - 1.8:.3f}:d=1.8,format=yuv420p[vout]"
        ),
        "-map", "[vout]",
        "-c:v", "libx264", "-preset", "fast", "-crf", "18",
        "-pix_fmt", "yuv420p", "-an",
        str(master_vid),
    ], "Assemble master v3 video timeline")

    # 2) Master Voice Bus (ElevenLabs v4 narration + 10 grandmother interview clips)
    voice_inputs, voice_delays = [], []
    for cid, pv, _, kind, narr_info in chapters:
        st = starts[cid]
        if kind == "video_audio":
            voice_inputs.append(str(pv))
            voice_delays.append(int(round(st * 1000)))
        elif kind == "narr" and narr_info:
            seg_key, pad_in = narr_info
            voice_inputs.append(str(ensure_chapter_wav(seg_key, meta[seg_key])))
            voice_delays.append(int(round((st + pad_in) * 1000)))

    voice_bus = SCRATCH / "voice_bus_v3.wav"
    cmd_v = ["ffmpeg", "-y"]
    for vi in voice_inputs:
        cmd_v += ["-i", vi]
    v_fc, v_labels = [], []
    for idx, d_ms in enumerate(voice_delays):
        v_fc.append(f"[{idx}:a]aresample=44100,aformat=channel_layouts=stereo,adelay={d_ms}|{d_ms}[va{idx}]")
        v_labels.append(f"[va{idx}]")
    v_fc.append(
        f"{''.join(v_labels)}amix=inputs={len(voice_inputs)}:duration=longest:normalize=0,"
        f"apad=whole_dur={total_video_dur:.3f},atrim=0:{total_video_dur:.3f}[vbus]"
    )
    cmd_v += ["-filter_complex", ";".join(v_fc), "-map", "[vbus]", "-ar", "44100", "-ac", "2", str(voice_bus)]
    run(cmd_v, "Build master ElevenLabs + 10-interview voice bus")

    # 3) Mix User's "shenandoah.mp3" Track (Looped Cleanly) + Gentle Sidechain Ducking
    # Start "Oh Shenandoah" gently on the opening pickup into the Title Card
    music_start = round(c01_dur - 1.2, 2)
    music_delay_ms = int(round(music_start * 1000))
    master_audio = SCRATCH / "master_audio_v3.m4a"
    score_fc = (
        f"[1:a]adelay={music_delay_ms}|{music_delay_ms},atrim=0:{total_video_dur:.3f},asetpts=PTS-STARTPTS,"
        f"afade=t=in:st={music_start:.2f}:d=1.0,"
        f"afade=t=out:st={total_video_dur - 4.2:.3f}:d=4.0,"
        f"volume=0.33[music_base];"
        f"[0:a]asplit=2[v_main][v_sc];"
        f"[music_base][v_sc]sidechaincompress=threshold=0.016:ratio=3.2:attack=80:release=650:makeup=1[music_ducked];"
        f"[v_main][music_ducked]amix=inputs=2:duration=first:normalize=0,"
        f"alimiter=limit=0.92[aout]"
    )
    run([
        "ffmpeg", "-y",
        "-i", str(voice_bus),
        "-i", str(ensure_shenandoah_score()),
        "-filter_complex", score_fc,
        "-map", "[aout]",
        "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "192k",
        str(master_audio),
    ], "Mix ElevenLabs narration + 10 interviews + ducked shenandoah.mp3")

    # 4) Exact per-sentence .ass subtitles for all narration & all 10 grandmother interview clips
    sub_events = []

    def add_quotes(cid, items):
        base = starts[cid]
        for s0, s1, txt in items:
            sub_events.append((base + s0, base + s1, txt, "Quote"))

    add_quotes("ch01", [
        (0.4, 5.2, 'Bryan (2002): "I want to know what you know about the family history,"'),
        (5.3, 12.2, '"about who came from who and any relatives... I don\'t know anything past great-grandma."'),
        (13.6, 20.3, 'Maye Goodwin: "Well, I would have to get my paper to tell you all of that."'),
        (20.4, 23.4, 'Bryan: "Okay. You want to go get that?"   Maye: "Yeah."   Bryan: "Okay."'),
    ])
    add_quotes("ch06b", [
        (0.2, 4.8, 'Bryan (2002): "Now what about your family? You said they came from North Carolina?"'),
        (5.0, 9.6, 'Lucille Johnson: "My mama and daddy come from North Carolina."'),
        (9.7, 14.2, '"They come back when it was in covered wagon days."'),
    ])
    add_quotes("ch09b", [
        (0.2, 2.5, 'Bryan (2002): "So what can you tell me, Grandma?"'),
        (2.8, 9.2, 'Maye Goodwin: "Well, my granddaddy Young was Martin Van Buren Young."'),
        (9.5, 14.5, '"You know we had a president named Van Buren."'),
        (15.0, 23.5, '"He was born August 15, 1856, and died in 1931."'),
        (24.0, 31.5, '"And I can just remember, that\'s as far back as I can remember,"'),
        (32.0, 40.5, '"he lived with his son out in the country, and they had his funeral out under a big mulberry tree."'),
        (40.8, 46.2, '"That\'s just about as far back as I can remember."'),
    ])
    add_quotes("ch10b", [
        (0.3, 5.0, 'Maye Goodwin: "And my mother, Luvenia, was a Bailey."'),
        (5.5, 10.5, '"And her granddaddy was Edgar Bailey..."'),
        (11.0, 18.5, '"born October 24, 1857, and died in June 1945."'),
        (19.0, 27.5, '"And that\'s where your mama gets going barefooted, he\'d go barefooted when the ground was froze!"'),
        (28.5, 36.0, '"Of course you know Linda does! I\'ve seen her go out when it\'d be cold, go out barefoot."'),
        (36.5, 43.2, '"And that\'s where she gets it."'),
    ])
    add_quotes("ch10c", [
        (0.2, 4.5, 'Maye Goodwin: "My daddy was Hugh Calvin Young."'),
        (4.8, 13.5, '"He was born February 3, 1888, and died February 16, 1966."'),
        (14.5, 22.0, '"He always farmed... well, my daddy wasn\'t no big man in society,"'),
        (22.5, 36.5, '"but he was about as honest and down to earth as they come."'),
        (37.0, 40.8, 'Bryan: "Well, I believe it."'),
    ])
    add_quotes("ch10d", [
        (0.1, 2.2, 'Lucille Johnson: "Her mother was Austin..."'),
        (2.8, 8.1, '"and that\'s all that I know about that, she died \'fore Mam was ever married."'),
        (9.2, 13.0, '"And her daddy was Thomas Creasy."'),
    ])
    add_quotes("ch10e", [
        (0.2, 5.8, 'Lucille Johnson: "Her and Pap married. When they married, his mama and daddy was dead."'),
        (6.2, 13.5, '"His daddy died when he was little, and then his mama married a Montgomery."'),
        (13.8, 18.8, '"And he was about four year old when his mama died."'),
        (19.0, 26.8, '"And his grandmother on the Brashear side raised him."'),
    ])
    add_quotes("ch11b", [
        (0.2, 2.8, 'Bryan (2002): "How\'d you and O.C. meet?"'),
        (3.0, 9.5, 'Lucille Johnson: "You\'ll be surprised! We was at the county fair at Parsons, and I\'d never seen him before."'),
        (9.8, 17.0, '"Me and my cousin Dorothy Hill was going down through there, and I said, \'I wonder what time it is?\'"'),
        (17.5, 25.0, '"And O.C. was behind us. He had a little pocket watch, got him in trouble! He said, \'It\'s seven o\'clock!\'"'),
        (25.5, 32.5, '"And then he come on up and went to talking to us, and that\'s how we got together."'),
        (33.0, 40.5, '"That was on Saturday, and the next Sunday he come down to see me. We didn\'t know each other over three or four months,"'),
        (40.8, 47.2, '"and we married and stayed together forty-five years. He died in \'95."'),
    ])
    add_quotes("ch11c", [
        (0.2, 3.0, 'Bryan (2002): "Now how did you and Papaw meet?"'),
        (3.5, 13.5, 'Maye Goodwin: "Oh, used to there wasn\'t anywhere to go but to church, or maybe a party at somebody\'s house."'),
        (14.0, 20.0, '"I think we met at church somewhere."'),
        (21.5, 30.0, '"That was a good long while ago, Bryan, hard to remember!"'),
        (30.5, 39.5, '"That was in \'41, February the 9th, 1941."'),
    ])
    add_quotes("ch12a", [
        (0.2, 6.5, 'Maye Goodwin: "Oh, they were going to school together, that\'s how they met."'),
        (7.0, 15.5, '"I don\'t know if Jay was like Linda, but Linda just fell for Jay!"'),
        (16.0, 21.5, '"I don\'t know if she\'d have lived if she hadn\'t got him!"'),
        (22.0, 28.5, '"He\'s always been a nice guy, and we\'ve always loved him just like we do Linda."'),
        (29.0, 35.0, 'Bryan: "Found a good match."'),
    ])

    for cid, _, _, kind, narr_info in chapters:
        if kind == "narr" and narr_info:
            seg_key, pad_in = narr_info
            offset = starts[cid] + pad_in
            for cap in meta[seg_key]["captions"]:
                for st, en, chunk in split_long_caption(offset + cap["start"], offset + cap["end"], cap["text"], max_chars=82):
                    sub_events.append((st, en, chunk, "Narrator"))

    sub_events.sort(key=lambda e: e[0])

    # Single unified rounded background box behind all lines (Layer 0) + crisp borderless text (Layer 1)
    # Eliminates libass BorderStyle=3 per-line overlapping box artifacts.
    measure_surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, 10, 10)
    measure_ctx = cairo.Context(measure_surf)

    def measure_ass_lines(lines, font_family, font_size, italic=False, spacing=0.4):
        slant = cairo.FONT_SLANT_ITALIC if italic else cairo.FONT_SLANT_NORMAL
        measure_ctx.select_font_face(font_family, slant, cairo.FONT_WEIGHT_NORMAL)
        measure_ctx.set_font_size(100.0)
        ascent, descent, _, _, _ = measure_ctx.font_extents()
        em_for_ass = font_size * (100.0 / (ascent + descent))
        measure_ctx.set_font_size(em_for_ass)
        a2, d2, _, _, _ = measure_ctx.font_extents()
        max_w = 0.0
        for ln in lines:
            ext = measure_ctx.text_extents(ln)
            w = ext.x_advance + max(0, len(ln) - 1) * spacing
            if w > max_w:
                max_w = w
        return max_w, a2 + d2

    def rounded_rect_ass(w, h, r=10.0):
        r = min(r, w / 2.0, h / 2.0)
        k = r * 0.55228475
        return (
            f"m {r:.1f} 0 "
            f"l {w-r:.1f} 0 "
            f"b {w-r+k:.1f} 0 {w:.1f} {r-k:.1f} {w:.1f} {r:.1f} "
            f"l {w:.1f} {h-r:.1f} "
            f"b {w:.1f} {h-r+k:.1f} {w-r+k:.1f} {h:.1f} {w-r:.1f} {h:.1f} "
            f"l {r:.1f} {h:.1f} "
            f"b {r-k:.1f} {h:.1f} 0 {h-r+k:.1f} 0 {h-r:.1f} "
            f"l 0 {r:.1f} "
            f"b 0 {r-k:.1f} {r-k:.1f} 0 {r:.1f} 0"
        )

    ass_header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Narrator,Noto Sans,36,&H00EEF6FA,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0.4,0,1,0,0,2,160,160,42,1
Style: Quote,Liberation Serif,38,&H00C6E4F2,&H000000FF,&H00000000,&H00000000,0,-1,0,0,100,100,0.4,0,1,0,0,2,160,160,42,1
Style: SubBox,Noto Sans,36,&H4A121814,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    ass_lines = [ass_header]
    prev_end = 0.0
    for st, en, txt, style in sub_events:
        st = max(st, prev_end)
        if en <= st + 0.05:
            continue
        prev_end = en
        wrapped = wrap_two_lines(txt, max_line=54)
        lines = wrapped.split("\\N")
        if style == "Narrator":
            w, lh = measure_ass_lines(lines, "Noto Sans", 36, italic=False, spacing=0.4)
            pad_x, alpha_hex = 26.0, "4A"
        else:
            w, lh = measure_ass_lines(lines, "Liberation Serif", 38, italic=True, spacing=0.4)
            pad_x, alpha_hex = 30.0, "42"
        text_h = len(lines) * lh
        pad_y_top, pad_y_bot = 12.0, 12.0
        box_w = min(1760.0, w + 2.0 * pad_x)
        box_h = text_h + pad_y_top + pad_y_bot
        bx = (1920.0 - box_w) / 2.0
        by = 1080.0 - 42.0 - text_h - pad_y_top + 1.0
        box_path = rounded_rect_ass(box_w, box_h, r=10.0)
        st_s, en_s = fmt_ass_time(st), fmt_ass_time(en)
        ass_lines.append(
            f"Dialogue: 0,{st_s},{en_s},SubBox,,0,0,0,,"
            f"{{\\an7\\pos({bx:.1f},{by:.1f})\\1c&H121814&\\1a&H{alpha_hex}&\\p1}}{box_path}{{\\p0}}"
        )
        ass_lines.append(
            f"Dialogue: 1,{st_s},{en_s},{style},,0,0,0,,{wrapped}"
        )
    ass_path = VIDEO_DIR / "documentary_v3.ass"
    ass_path.write_text("\n".join(ass_lines) + "\n", encoding="utf-8")

    ass_esc = str(ass_path).replace("\\", "\\\\").replace(":", "\\:")
    run([
        "ffmpeg", "-y",
        "-i", str(master_vid),
        "-i", str(master_audio),
        "-vf", f"ass={ass_esc}",
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "fast", "-crf", "18",
        "-c:a", "copy",
        "-movflags", "+faststart",
        "-pix_fmt", "yuv420p",
        str(OUT_VIDEO),
    ], f"Final render -> {OUT_VIDEO.name}")
    print("SUCCESS:", OUT_VIDEO, flush=True)


if __name__ == "__main__":
    main()
