import json
import math
import shutil
import subprocess

from concurrent.futures import ThreadPoolExecutor
import os as _os
import threading as _threading

VIDEO_WORKERS = max(1, int(_os.environ.get("VIDEO_WORKERS") or min(4, max(1, (_os.cpu_count() or 4) // 2))))
CLIP_PRESET = _os.environ.get("CLIP_PRESET", "superfast")
CLIP_FFMPEG_THREADS = max(1, int(_os.environ.get("CLIP_FFMPEG_THREADS", "2")))
_CLIP_POOL: ThreadPoolExecutor | None = None
_PENDING_CLIPS: list = []


def _get_clip_pool() -> ThreadPoolExecutor:
    global _CLIP_POOL
    if _CLIP_POOL is None:
        _CLIP_POOL = ThreadPoolExecutor(max_workers=VIDEO_WORKERS)
    return _CLIP_POOL


def _submit_clip(fn, *args, **kwargs):
    if VIDEO_WORKERS <= 1:
        fn(*args, **kwargs)
        return
    _PENDING_CLIPS.append(_get_clip_pool().submit(fn, *args, **kwargs))


def flush_pending_clips():
    if not _PENDING_CLIPS:
        return
    pending = list(_PENDING_CLIPS)
    _PENDING_CLIPS.clear()
    for fut in pending:
        fut.result()


def _captions_up_to_date(aligned_path: Path, wav_dir: Path, script_path: Path) -> bool:
    if not aligned_path.exists() or aligned_path.stat().st_size < 100:
        return False
    target_mtime = aligned_path.stat().st_mtime_ns
    if script_path.exists() and script_path.stat().st_mtime_ns > target_mtime:
        return False
    wavs = list(wav_dir.glob("*.wav"))
    if not wavs:
        return False
    return all(w.stat().st_mtime_ns <= target_mtime for w in wavs)

import sys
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
LIBRARY_MUSIC_MP3 = VIDEO_DIR / "johnson_library_score.mp3"
SCORE_BUILDER = VIDEO_DIR / "build_johnson_library_score.py"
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


def probe_duration(path: Path) -> float:
    if _PENDING_CLIPS and _threading.current_thread() is _threading.main_thread():
        flush_pending_clips()
    """Return exact video stream duration (falling back to format duration) via ffprobe."""
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=duration", "-of", "default=nw=1:nk=1", str(path),
    ]).decode().strip()
    if out and out != "N/A":
        return float(out)
    return float(
        subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=nw=1:nk=1", str(path),
        ]).decode().strip()
    )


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
    <rect x="0" y="0" width="{plaque_w}" height="{plaque_h}" rx="10" fill="#221014" fill-opacity="0.90" stroke="{stroke_col}" stroke-opacity="0.60" stroke-width="1.4"/>
    {accent_bar}
    <text x="28" y="30" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.4" fill="#D5BA82">{esc_xml(tag)}</text>
    <text x="28" y="62" font-family="Liberation Serif" font-size="27" font-weight="700" fill="#FAF6EE">{esc_xml(title)}</text>
    {sub_svg}
  </g>
  {pill_svg}
</svg>"""
    render_svg_png(svg, out_png, W_OUT, H_OUT)


def _file_sig(path: Path):
    if not path or not path.exists():
        return None
    st = path.stat()
    return [str(path.resolve()), st.st_mtime_ns, st.st_size]


def _cache_hit(out_path: Path, key_obj: dict, min_size: int = 40_000, expected_dur: float = None, tol: float = 0.04) -> bool:
    if not (out_path.exists() and out_path.stat().st_size > min_size):
        return False
    key_path = out_path.with_name(f"{out_path.name}.cachekey.json")
    if not key_path.exists():
        return False
    try:
        saved = json.loads(key_path.read_text(encoding="utf-8"))
    except Exception:
        return False
    if saved != key_obj:
        return False
    if expected_dur is not None and abs(probe_duration(out_path) - expected_dur) > tol:
        return False
    return True


def _write_cache(out_path: Path, key_obj: dict) -> None:
    key_path = out_path.with_name(f"{out_path.name}.cachekey.json")
    key_path.write_text(json.dumps(key_obj, sort_keys=True), encoding="utf-8")


def _static_card_clip_impl(src_png: Path, out_mp4: Path, dur: float):
    """Rock-steady 1920x1080 static card or framed document image (composites *_overlay.png if present)."""
    overlay_path = src_png.with_name(f"{src_png.stem}_overlay.png")
    cache_key = {
        "fn": "static_card_clip",
        "src": _file_sig(src_png),
        "overlay": _file_sig(overlay_path) if overlay_path.exists() else None,
        "dur": round(dur, 3),
    }
    if _cache_hit(out_mp4, cache_key, min_size=40_000, expected_dur=dur, tol=0.04):
        return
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
            "-c:v", "libx264", "-preset", CLIP_PRESET, "-crf", "17", "-threads", str(CLIP_FFMPEG_THREADS),
            "-pix_fmt", "yuv420p", "-an",
            str(out_mp4),
        ], f"Static doc {out_mp4.name} ({dur:.2f}s)")
    else:
        run([
            "ffmpeg", "-y", "-loop", "1", "-i", str(src_png),
            "-t", f"{dur:.3f}",
            "-vf", f"scale={W_OUT}:{H_OUT}:flags=lanczos,fps={FPS},format=yuv420p",
            "-c:v", "libx264", "-preset", CLIP_PRESET, "-crf", "17", "-threads", str(CLIP_FFMPEG_THREADS),
            "-pix_fmt", "yuv420p", "-an",
            str(out_mp4),
        ], f"Static card {out_mp4.name} ({dur:.2f}s)")
    _write_cache(out_mp4, cache_key)


def static_card_clip(*args, **kwargs):
    _submit_clip(_static_card_clip_impl, *args, **kwargs)


def _cairo_motion_clip_impl(src_png: Path, out_mp4: Path, dur: float, mode="zoom_in", lineage_overlay: Path = None):
    """Silky subpixel-interpolated Ken Burns motion via pycairo FILTER_BILINEAR -> ffmpeg stdin.
    Optionally composites a timed upper-right Option A lineage path overlay (fades in ~0.5s, holds ~6s, fades out).
    """
    overlay_path = src_png.with_name(f"{src_png.stem}_overlay.png")
    cache_key = {
        "fn": "cairo_motion_clip",
        "src": _file_sig(src_png),
        "overlay": _file_sig(overlay_path) if overlay_path.exists() else None,
        "lineage_overlay": _file_sig(lineage_overlay) if (lineage_overlay and lineage_overlay.exists()) else None,
        "dur": round(dur, 3),
        "mode": mode,
    }
    if _cache_hit(out_mp4, cache_key, min_size=100_000, expected_dur=dur, tol=0.04):
        return
    print(f"-> Cairo {mode} {out_mp4.name} ({dur:.2f}s)", flush=True)
    img_surf = cairo.ImageSurface.create_from_png(str(src_png))
    iw, ih = img_surf.get_width(), img_surf.get_height()
    ov_surf = cairo.ImageSurface.create_from_png(str(overlay_path)) if overlay_path.exists() else None
    lin_surf = (
        cairo.ImageSurface.create_from_png(str(lineage_overlay))
        if (lineage_overlay and lineage_overlay.exists())
        else None
    )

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
            "-c:v", "libx264", "-preset", CLIP_PRESET, "-crf", "18", "-threads", str(CLIP_FFMPEG_THREADS),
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

        if lin_surf is not None:
            sec = f / float(FPS)
            fade_in_start, fade_in_end = 0.45, 0.95
            fade_out_end = min(dur - 0.35, 7.20)
            fade_out_start = max(fade_in_end + 1.5, fade_out_end - 0.55)
            alpha = 0.0
            if fade_in_start <= sec < fade_in_end:
                u = (sec - fade_in_start) / (fade_in_end - fade_in_start)
                alpha = 0.5 - 0.5 * math.cos(math.pi * u)
            elif fade_in_end <= sec <= fade_out_start:
                alpha = 1.0
            elif fade_out_start < sec <= fade_out_end:
                u = (sec - fade_out_start) / (fade_out_end - fade_out_start)
                alpha = 0.5 + 0.5 * math.cos(math.pi * u)
            if alpha > 0.005:
                ctx.set_source_surface(lin_surf, 0, 0)
                ctx.paint_with_alpha(alpha)

        proc.stdin.write(out_surf.get_data())

    proc.stdin.close()
    _, err = proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(f"Cairo ffmpeg failed for {out_mp4.name}: {err.decode()[-1500:]}")
    _write_cache(out_mp4, cache_key)



def cairo_motion_clip(*args, **kwargs):
    _submit_clip(_cairo_motion_clip_impl, *args, **kwargs)

def _rounded_rect_path(ctx, x: float, y: float, w: float, h: float, r: float):
    r = min(r, w / 2.0, h / 2.0)
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2.0, 0.0)
    ctx.arc(x + w - r, y + h - r, r, 0.0, math.pi / 2.0)
    ctx.arc(x + r, y + h - r, r, math.pi / 2.0, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 1.5 * math.pi)
    ctx.close_path()


def highlighted_table_rows_clip(
    src_png: Path,
    out_mp4: Path,
    dur: float,
    row_boxes: list[tuple[int, int, int, int]],
    schedule: list[tuple[float, int | None]],
    trans_sec: float = 0.28,
):
    """Render a 1920x1080 static table card with smooth row-by-row gold highlight + inactive-row dimming synced to narration."""
    cache_key = {
        "fn": "highlighted_table_rows_clip",
        "src": _file_sig(src_png),
        "dur": round(dur, 3),
        "row_boxes": row_boxes,
        "schedule": [(round(t, 3), r) for t, r in schedule],
        "trans_sec": round(trans_sec, 3),
    }
    if _cache_hit(out_mp4, cache_key, min_size=100_000, expected_dur=dur, tol=0.04):
        return
    print(f"-> Highlighted rows {out_mp4.name} ({dur:.2f}s, {len(schedule)} cues)", flush=True)
    img_surf = cairo.ImageSurface.create_from_png(str(src_png))
    out_surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W_OUT, H_OUT)
    ctx = cairo.Context(out_surf)
    total_frames = max(2, int(round(dur * FPS)))

    proc = subprocess.Popen(
        [
            "ffmpeg", "-y",
            "-f", "rawvideo", "-pix_fmt", "bgra",
            "-s", f"{W_OUT}x{H_OUT}", "-r", str(FPS),
            "-i", "-",
            "-c:v", "libx264", "-preset", CLIP_PRESET, "-crf", "17", "-threads", str(CLIP_FFMPEG_THREADS),
            "-pix_fmt", "yuv420p", "-an",
            str(out_mp4),
        ],
        stdin=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    n_rows = len(row_boxes)
    sched = sorted(schedule, key=lambda x: x[0])

    def row_weights(sec: float) -> tuple[float, list[float]]:
        """Return (dim_strength, [highlight_weight per row]) with smooth cosine transitions."""
        cur_idx = 0
        for idx, (st, _) in enumerate(sched):
            if sec >= st:
                cur_idx = idx
            else:
                break
        st_cur, row_cur = sched[cur_idx]
        w_cur = [0.0] * n_rows
        dim_cur = 0.0
        if row_cur is not None:
            w_cur[row_cur] = 1.0
            dim_cur = 1.0
        if cur_idx > 0 and (sec - st_cur) < trans_sec:
            _, row_prev = sched[cur_idx - 1]
            w_prev = [0.0] * n_rows
            dim_prev = 0.0
            if row_prev is not None:
                w_prev[row_prev] = 1.0
                dim_prev = 1.0
            u = max(0.0, min(1.0, (sec - st_cur) / trans_sec))
            e = 0.5 - 0.5 * math.cos(math.pi * u)
            dim = dim_prev * (1.0 - e) + dim_cur * e
            ws = [w_prev[i] * (1.0 - e) + w_cur[i] * e for i in range(n_rows)]
            return dim, ws
        return dim_cur, w_cur

    for f in range(total_frames):
        sec = f / float(FPS)
        ctx.set_source_surface(img_surf, 0, 0)
        ctx.paint()

        dim_strength, weights = row_weights(sec)
        if dim_strength > 0.005:
            for i, (rx, ry, rw, rh) in enumerate(row_boxes):
                w = weights[i]
                inactive = max(0.0, dim_strength * (1.0 - w))
                if inactive > 0.005:
                    ctx.set_source_rgba(0.095, 0.035, 0.050, 0.56 * inactive)
                    ctx.rectangle(rx, ry, rw, rh)
                    ctx.fill()
            for i, (rx, ry, rw, rh) in enumerate(row_boxes):
                w = weights[i]
                if w > 0.005:
                    # Subtle warm gold highlight fill
                    _rounded_rect_path(ctx, rx + 2, ry + 2, rw - 4, rh - 4, 8.0)
                    ctx.set_source_rgba(0.84, 0.73, 0.51, 0.11 * w)
                    ctx.fill()
                    # Outer soft glow
                    _rounded_rect_path(ctx, rx + 1, ry + 1, rw - 2, rh - 2, 9.0)
                    ctx.set_source_rgba(0.90, 0.80, 0.56, 0.25 * w)
                    ctx.set_line_width(6.0)
                    ctx.stroke()
                    # Crisp gold border
                    _rounded_rect_path(ctx, rx + 2, ry + 2, rw - 4, rh - 4, 8.0)
                    ctx.set_source_rgba(0.90, 0.80, 0.56, 0.96 * w)
                    ctx.set_line_width(2.5)
                    ctx.stroke()
                    # Left gold accent bar
                    _rounded_rect_path(ctx, rx + 2, ry + 8, 5.5, rh - 16, 2.5)
                    ctx.set_source_rgba(0.92, 0.82, 0.58, 0.98 * w)
                    ctx.fill()

        proc.stdin.write(out_surf.get_data())

    proc.stdin.close()
    _, err = proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(f"Highlighted rows ffmpeg failed for {out_mp4.name}: {err.decode()[-1500:]}")
    _write_cache(out_mp4, cache_key)


def frame_2002_video(src_mp4: Path, out_mp4: Path, ss: float, dur: float, tag: str, title: str, subtitle: str, keep_audio=True, full_bleed=False, denoise_nf=-24, line_key=None, fade_in=0.35, lead_in_hold=0.0, tail_hold=0.0):
    total_dur = dur + lead_in_hold + tail_hold
    cache_key = {
        "fn": "frame_2002_video",
        "src": _file_sig(src_mp4),
        "ss": round(ss, 3),
        "dur": round(dur, 3),
        "tag": tag,
        "title": title,
        "subtitle": subtitle,
        "keep_audio": bool(keep_audio),
        "full_bleed": bool(full_bleed),
        "denoise_nf": denoise_nf,
        "line_key": line_key,
        "fade_in": round(fade_in, 3),
        "lead_in_hold": round(lead_in_hold, 3),
        "tail_hold": round(tail_hold, 3),
    }
    if _cache_hit(out_mp4, cache_key, min_size=100_000, expected_dur=total_dur, tol=0.04):
        return
    plaque_png = SCRATCH / f"_v3_vplaque_{out_mp4.stem}.png"
    make_plaque_overlay(plaque_png, tag, title, subtitle, line_key=line_key)
    tpad_opts = []
    if lead_in_hold > 0:
        tpad_opts.append(f"start_duration={lead_in_hold:.3f}:start_mode=clone")
    if tail_hold > 0:
        tpad_opts.append(f"stop_duration={tail_hold:.3f}:stop_mode=clone")
    tpad_f = f",tpad={':'.join(tpad_opts)},setpts=PTS-STARTPTS" if tpad_opts else ""

    if full_bleed:
        fc = (
            f"[0:v]yadif=0:-1:0,fps=30{tpad_f},scale=1920:1080:force_original_aspect_ratio=increase,"
            "crop=1920:1080,eq=contrast=1.06:saturation=0.92:brightness=-0.02,"
            "format=rgba[v0];"
            "[v0][1:v]overlay=0:0,format=yuv420p[vout]"
        )
    else:
        fc = (
            f"[0:v]yadif=0:-1:0,fps=30{tpad_f},split=2[bg][fg];"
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
        "-loop", "1", "-t", f"{total_dur:.3f}", "-i", str(plaque_png),
    ]
    if keep_audio and lead_in_hold > 0:
        cmd += ["-f", "lavfi", "-t", f"{lead_in_hold:.3f}", "-i", "anullsrc=r=44100:cl=stereo"]
        fc += (
            f";[0:a]highpass=f=95,lowpass=f=6800,afftdn=nf={denoise_nf},"
            f"loudnorm=I=-16:TP=-1.5:LRA=11,"
            f"aresample=44100,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,"
            f"afade=t=in:st=0:d={fade_in:.3f},"
            f"afade=t=out:st={max(0, dur - 0.35):.3f}:d=0.35[a0];"
            f"[2:a][a0]concat=n=2:v=0:a=1,apad=whole_dur={total_dur:.3f},atrim=0:{total_dur:.3f}[aout]"
        )
        cmd += [
            "-filter_complex", fc,
            "-map", "[vout]", "-map", "[aout]",
            "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "192k",
        ]
    elif keep_audio:
        af = (
            f"highpass=f=95,lowpass=f=6800,afftdn=nf={denoise_nf},"
            f"loudnorm=I=-16:TP=-1.5:LRA=11,"
            f"aresample=44100,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,"
            f"afade=t=in:st=0:d={fade_in:.3f},"
            f"afade=t=out:st={max(0, dur - 0.35):.3f}:d=0.35,"
            f"apad=whole_dur={total_dur:.3f},atrim=0:{total_dur:.3f}"
        )
        cmd += [
            "-filter_complex", fc,
            "-map", "[vout]", "-map", "0:a:0",
            "-af", af,
            "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "192k",
        ]
    else:
        cmd += ["-filter_complex", fc, "-map", "[vout]", "-an"]

    cmd += [
        "-t", f"{total_dur:.3f}",
        "-c:v", "libx264", "-preset", CLIP_PRESET, "-crf", "18", "-threads", str(CLIP_FFMPEG_THREADS),
        "-pix_fmt", "yuv420p",
        str(out_mp4),
    ]
    run(cmd, f"2002 clip {out_mp4.name} ({total_dur:.2f}s)")
    _write_cache(out_mp4, cache_key)


def trim_map_clip(src_mp4: Path, out_mp4: Path, dur: float, speed_fit: bool = False):
    cache_key = {
        "fn": "trim_map_clip",
        "src": _file_sig(src_mp4),
        "dur": round(dur, 3),
        "speed_fit": bool(speed_fit),
    }
    if _cache_hit(out_mp4, cache_key, min_size=100_000, expected_dur=dur, tol=0.04):
        return
    cur = float(
        subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=nw=1:nk=1", str(src_mp4)
        ]).decode().strip()
    )
    if cur >= dur:
        vf = f"setpts={dur / cur:.4f}*PTS,fps={FPS},format=yuv420p" if speed_fit else f"fps={FPS},format=yuv420p"
    else:
        max_stretch = min(1.25, dur / cur)
        stretched = cur * max_stretch
        pad = max(0.0, dur - stretched + 0.1)
        vf = f"setpts={max_stretch:.4f}*PTS,tpad=stop_mode=clone:stop_duration={pad:.3f},fps={FPS},format=yuv420p"
    run([
        "ffmpeg", "-y", "-i", str(src_mp4),
        "-t", f"{dur:.3f}", "-vf", vf,
        "-c:v", "libx264", "-preset", CLIP_PRESET, "-crf", "18", "-threads", str(CLIP_FFMPEG_THREADS),
        "-pix_fmt", "yuv420p", "-an",
        str(out_mp4),
    ], f"Map clip {out_mp4.name} ({dur:.2f}s)")
    _write_cache(out_mp4, cache_key)


def join_video_xfade(clip_paths, clip_durs, out_mp4: Path, fade=0.7):
    flush_pending_clips()
    actual_durs = [probe_duration(p) for p in clip_paths]
    expected_dur = sum(actual_durs) - fade * max(0, len(clip_paths) - 1)
    cache_key = {
        "fn": "join_video_xfade",
        "clips": [_file_sig(p) for p in clip_paths],
        "fade": round(fade, 3),
    }
    if _cache_hit(out_mp4, cache_key, min_size=100_000, expected_dur=expected_dur, tol=0.04):
        return probe_duration(out_mp4)
    if len(clip_paths) == 1:
        run(["cp", str(clip_paths[0]), str(out_mp4)])
        _write_cache(out_mp4, cache_key)
        return actual_durs[0]
    cmd = ["ffmpeg", "-y"]
    for p in clip_paths:
        cmd += ["-i", str(p)]
    filters = []
    prev_label = "[0:v]"
    offset = actual_durs[0] - fade
    for i in range(1, len(clip_paths)):
        out_label = f"[v{i}]" if i < len(clip_paths) - 1 else "[vout]"
        filters.append(
            f"{prev_label}[{i}:v]xfade=transition=fade:duration={fade:.3f}:offset={offset:.3f}{out_label}"
        )
        prev_label = out_label
        offset += actual_durs[i] - fade
    expected_dur = sum(actual_durs) - fade * (len(clip_paths) - 1)
    cmd += [
        "-filter_complex", ";".join(filters),
        "-map", "[vout]",
        "-c:v", "libx264", "-preset", CLIP_PRESET, "-crf", "18", "-threads", str(CLIP_FFMPEG_THREADS),
        "-pix_fmt", "yuv420p", "-an",
        str(out_mp4),
    ]
    run(cmd, f"Join {out_mp4.name} ({expected_dur:.2f}s)")
    _write_cache(out_mp4, cache_key)
    return probe_duration(out_mp4)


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
    parts = info.get("parts") or [f"{ch_key}_p0.mp3"]
    cache_key = {
        "fn": "ensure_chapter_wav",
        "parts": [_file_sig(NARR / mp3_name) for mp3_name in parts],
        "pause": PARA_PAUSE,
    }
    if _cache_hit(out_wav, cache_key, min_size=100_000):
        return out_wav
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
    _write_cache(out_wav, cache_key)
    return out_wav


def ensure_shenandoah_score() -> Path:
    """Decode and seamlessly loop shenandoah.mp3 across 5 passes (~30.5 min) into .cache/video_build."""
    out_wav = SCRATCH / "score_shenandoah_user.wav"
    cache_key = {"fn": "ensure_shenandoah_score", "src": _file_sig(MUSIC_MP3)}
    if _cache_hit(out_wav, cache_key, min_size=100_000_000):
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
    _write_cache(out_wav, cache_key)
    return out_wav


def ensure_johnson_score(total_video_dur: float) -> tuple[Path, bool]:
    """Ensure the chapter-anchored Johnson library score matches v3_chapter_starts.json,
    decode to stereo 44.1 kHz PCM WAV, or fall back to looped shenandoah.mp3.
    """
    if SCORE_BUILDER.exists() and (VIDEO_DIR / "v3_chapter_starts.json").exists():
        try:
            run(
                [sys.executable, str(SCORE_BUILDER), "--duration", f"{total_video_dur:.3f}"],
                "Sync chapter-anchored Johnson library score",
            )
        except Exception as e:
            print(f"WARNING: Could not refresh library score ({e}); using cached/fallback score.", flush=True)

    use_library = LIBRARY_MUSIC_MP3.exists() and LIBRARY_MUSIC_MP3.stat().st_size > 1_000_000
    if use_library:
        out_wav = SCRATCH / "score_johnson_library_v1.wav"
        cache_key = {"fn": "ensure_johnson_score_lib", "src": _file_sig(LIBRARY_MUSIC_MP3)}
        if _cache_hit(out_wav, cache_key, min_size=100_000_000):
            return out_wav, True
        run([
            "ffmpeg", "-y", "-i", str(LIBRARY_MUSIC_MP3),
            "-map", "0:a:0", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le",
            str(out_wav),
        ], f"Decode {LIBRARY_MUSIC_MP3.name} to PCM WAV")
        _write_cache(out_wav, cache_key)
        return out_wav, True
    return ensure_shenandoah_score(), False


def mix_master_audio(voice_bus: Path, total_video_dur: float, starts: dict, master_audio: Path) -> bool:
    """Mix ElevenLabs narration + 10 grandmother interviews with sidechain-ducked score."""
    score_wav, use_library_score = ensure_johnson_score(total_video_dur)
    music_start = round(starts["ch01b"] - 1.0, 2)
    music_delay_ms = int(round(music_start * 1000))
    if use_library_score:
        vol_expr = f"volume=0.40,volume=1.12:enable='between(t,{starts['ch11b']:.3f},{starts['ch11c']:.3f})'"
        sc_params = "threshold=0.016:ratio=3.6:attack=60:release=700:makeup=1"
    else:
        vol_expr = f"volume=0.33,volume=0.40:enable='between(t,{starts['ch11b']:.3f},{starts['ch11c']:.3f})'"
        sc_params = "threshold=0.016:ratio=3.2:attack=80:release=650:makeup=1"
    score_fc = (
        f"[1:a]adelay={music_delay_ms}|{music_delay_ms},atrim=0:{total_video_dur:.3f},asetpts=PTS-STARTPTS,"
        f"afade=t=in:st={music_start:.2f}:d=1.0,"
        f"afade=t=out:st={total_video_dur - 4.2:.3f}:d=4.0,"
        f"{vol_expr}[music_base];"
        f"[0:a]asplit=2[v_main][v_sc];"
        f"[music_base][v_sc]sidechaincompress={sc_params}[music_ducked];"
        f"[v_main][music_ducked]amix=inputs=2:duration=first:normalize=0,"
        f"alimiter=limit=0.92[aout]"
    )
    run([
        "ffmpeg", "-y",
        "-i", str(voice_bus),
        "-i", str(score_wav),
        "-filter_complex", score_fc,
        "-map", "[aout]",
        "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "192k",
        str(master_audio),
    ], f"Mix ElevenLabs narration + 10 interviews + ducked {'NAS library' if use_library_score else 'shenandoah.mp3'} score")
    return use_library_score


def main():
    if "--audio-only" in sys.argv:
        voice_bus = SCRATCH / "voice_bus_v3.wav"
        starts_path = VIDEO_DIR / "v3_chapter_starts.json"
        if not voice_bus.exists() or not OUT_VIDEO.exists() or not starts_path.exists():
            raise RuntimeError("--audio-only requires existing voice_bus_v3.wav, v3_chapter_starts.json, and Johnson_Family_History.mp4")
        starts = json.loads(starts_path.read_text(encoding="utf-8"))
        total_video_dur = probe_duration(OUT_VIDEO)
        master_audio = SCRATCH / "master_audio_v3.m4a"
        mix_master_audio(voice_bus, total_video_dur, starts, master_audio)
        backup_video = SCRATCH / "Johnson_Family_History.prev.mp4"
        shutil.copy2(OUT_VIDEO, backup_video)
        print(f"-> Preserved previous edition at {backup_video}", flush=True)
        tmp_out = SCRATCH / "Johnson_Family_History.remux.mp4"
        run([
            "ffmpeg", "-y",
            "-i", str(backup_video),
            "-i", str(master_audio),
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "copy", "-c:a", "copy",
            "-movflags", "+faststart",
            str(tmp_out),
        ], f"Remux existing video + new score -> {OUT_VIDEO.name}")
        tmp_out.replace(OUT_VIDEO)
        print("SUCCESS (audio-only remux):", OUT_VIDEO, flush=True)
        return

    from gen_narration_eleven import require_current_narration

    meta = json.loads((NARR / "meta.json").read_text(encoding="utf-8"))
    require_current_narration(meta)
    with ThreadPoolExecutor(max_workers=VIDEO_WORKERS) as _wav_pool:
        list(_wav_pool.map(lambda kv: ensure_chapter_wav(kv[0], kv[1]), meta.items()))
    if not _captions_up_to_date(SCRATCH / "aligned_captions.json", NARR_WAV, VIDEO_DIR / "align_captions.py"):
        run(
            ["uv", "run", "--with", "faster-whisper", "--with", "numpy", "python3", str(VIDEO_DIR / "align_captions.py")],
            "Align narration captions with faster-whisper",
        )
    aligned = json.loads((SCRATCH / "aligned_captions.json").read_text(encoding="utf-8"))["chapters"]
    word_cache = json.loads((SCRATCH / "word_align_cache.json").read_text(encoding="utf-8"))
    print("=== Rendering precision-synced v3 chapters (hybrid tree viz + 10 grandmother clips) ===", flush=True)

    def cap_start(seg_key: str, prefix: str) -> float:
        return next(c["start"] for c in aligned[seg_key]["sentences"] if c["text"].startswith(prefix))

    def cap_chunk_start(seg_key: str, substr: str) -> float:
        for c in aligned[seg_key]["chunks"]:
            if substr in c["text"]:
                return c["start"]
        raise KeyError(f"Chunk substring {substr!r} not found in {seg_key}")

    def cap_word_start(seg_key: str, phrase: str) -> float:
        import re as _re
        wav_key = str((NARR_WAV / f"{seg_key}.wav").resolve())
        words = word_cache.get(wav_key, {}).get("words") or []
        aliases = {"brian": "bryan", "maya": "maia", "zeta": "zada"}
        norm = lambda s: aliases.get(_re.sub(r"[^a-z0-9]", "", s.lower()), _re.sub(r"[^a-z0-9]", "", s.lower()))
        target = [norm(w) for w in phrase.split() if norm(w)]
        wnorms = [norm(w["w"]) for w in words]
        for i in range(len(wnorms) - len(target) + 1):
            if wnorms[i : i + len(target)] == target:
                return float(words[i]["s"])
        return cap_chunk_start(seg_key, phrase)

    PAD_IN = 1.5
    TAIL_PAD = 2.1
    SEG_PAD = PAD_IN + TAIL_PAD  # 3.6s total per narrated chapter -> ~2.85s calm breath between chapters
    ACT_DUR = 5.0
    SPOT_DUR = 7.0  # 5.5s full-opacity hold + 0.75s fade-in/out (6.25s cut-to-cut)
    PAUSE_DUR = 1.8

    static_card_clip(CARDS / "act1_intro_card.png", CLIPS / "act1_intro.mp4", ACT_DUR)
    static_card_clip(CARDS / "act2_intro_card.png", CLIPS / "act2_intro.mp4", ACT_DUR)
    static_card_clip(CARDS / "act3_intro_card.png", CLIPS / "act3_intro.mp4", ACT_DUR)
    static_card_clip(CARDS / "act4_intro_card.png", CLIPS / "act4_intro.mp4", ACT_DUR)
    static_card_clip(CARDS / "pause_card.png", CLIPS / "pause_breath.mp4", PAUSE_DUR)

    # Option B: 6 full-screen 4-generation 'Where We Are on the Tree' pedigree spotlight chapter openers
    static_card_clip(CARDS / "tree_spot_ch03_johnson.png", CLIPS / "spot_ch03.mp4", SPOT_DUR)
    static_card_clip(CARDS / "tree_spot_ch04_all_lines.png", CLIPS / "spot_ch04.mp4", SPOT_DUR)
    static_card_clip(CARDS / "tree_spot_ch06_frontier.png", CLIPS / "spot_ch06.mp4", SPOT_DUR)
    static_card_clip(CARDS / "tree_spot_ch08_evans_divided.png", CLIPS / "spot_ch08.mp4", SPOT_DUR)
    static_card_clip(CARDS / "tree_spot_ch10a_goodwin_young.png", CLIPS / "spot_ch10a.mp4", SPOT_DUR)
    static_card_clip(CARDS / "tree_spot_ch11_crossroads.png", CLIPS / "spot_ch11.mp4", SPOT_DUR)

    # --- Ch 01: June 2002 Opening Hook (Maye, 23.8s + 1.2s tail hold after "Okay.") ---
    c01_dur = 25.0
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch01_open.mp4",
        ss=21.7, dur=23.8,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Bryan Johnson & Ruby Maye Young Goodwin",
        subtitle="Home camcorder interview",
        keep_audio=True, line_key=None, tail_hold=1.2,
    )

    # --- Ch 01B: Title Card (5.4s) + Short Overview Roadmap + Bryan with Both Grandmothers (1992) ---
    ov_pad = 6.0
    ov_total = ov_pad + meta["ch01b_overview"]["duration"] + TAIL_PAD
    c01b_grandmothers = cap_start("ch01b_overview", "And there are some things only Maye and Lucille")
    b = beats_from_cuts(ov_total, [5.4, ov_pad + c01b_grandmothers])
    static_card_clip(CARDS / "title_card.png", CLIPS / "b01b_1.mp4", b[0])
    static_card_clip(CARDS / "overview_card.png", CLIPS / "b01b_2.mp4", b[1])
    cairo_motion_clip(CARDS / "family_bryan_grandmothers_1992.png", CLIPS / "b01b_3.mp4", b[2], "zoom_in")
    c01b_dur = join_video_xfade([CLIPS / "b01b_1.mp4", CLIPS / "b01b_2.mp4", CLIPS / "b01b_3.mp4"], b, CLIPS / "ch01b.mp4")

    # --- Ch 02: Prologue & Reach of All Four Lines (four_lines_mosaic -> west_tn_pedigree) ---
    d = meta["ch02_prologue"]["duration"] + SEG_PAD
    b = beats_from_cuts(d, [
        PAD_IN + cap_start("ch02_prologue", "Nearly every branch"),
    ])
    static_card_clip(CARDS / "four_lines_mosaic.png", CLIPS / "b02_1.mp4", b[0])
    static_card_clip(CARDS / "west_tn_pedigree_card.png", CLIPS / "b02_2.mp4", b[1])
    c02_dur = join_video_xfade([CLIPS / "b02_1.mp4", CLIPS / "b02_2.mp4"], b, CLIPS / "ch02.mp4")

    # --- Ch 03: European Origins (French Huguenots & British Isles), Push Forces, Settlement Trends & Colonial Maryland ---
    # 1620s France -> 1640s-1658 Atlantic/VA/MD map -> 1662 Calvert Denization & Bible
    # -> British Isles origins -> British Isles push forces -> Colonial settlement trends
    # -> 1650s-1740s Chesapeake tobacco planters -> St. James' Parish (Old Herring Creek Church, MD)
    d = meta["ch03_colonial_md"]["duration"] + SEG_PAD
    c03_bible = cap_start("ch03_colonial_md", "In December 1662")
    c03_british = cap_start("ch03_colonial_md", "For most of the families")
    c03_push = cap_start("ch03_colonial_md", "What brought people across the")
    c03_trends = cap_start("ch03_colonial_md", "The rivers help us follow")
    c03_md4 = cap_start("ch03_colonial_md", "Beside the Brashears")
    c03_tydings = cap_start("ch03_colonial_md", "One of them, Richard Tydings")
    b = beats_from_cuts(d, [
        PAD_IN + cap_start("ch03_colonial_md", "By the 1640s"),
        PAD_IN + c03_bible,
        PAD_IN + c03_british,
        PAD_IN + c03_push,
        PAD_IN + c03_trends,
        PAD_IN + c03_md4,
        PAD_IN + c03_tydings,
    ])
    static_card_clip(CARDS / "huguenot_context_card.png", CLIPS / "b03_0.mp4", b[0])
    trim_map_clip(MAPS / "map_01_chesapeake.mp4", CLIPS / "b03_1.mp4", b[1])
    static_card_clip(CARDS / "chesapeake_bible.png", CLIPS / "b03_2.mp4", b[2])
    static_card_clip(CARDS / "british_origins_card.png", CLIPS / "b03_3.mp4", b[3])
    static_card_clip(CARDS / "british_push_factors_card.png", CLIPS / "b03_4.mp4", b[4])
    static_card_clip(CARDS / "settlement_trends_card.png", CLIPS / "b03_5.mp4", b[5])
    cairo_motion_clip(
        CARDS / "hist_md_st_james_church_1936.png",
        CLIPS / "b03_6.mp4",
        b[6],
        "zoom_in",
        lineage_overlay=CARDS / "overlay_lineage_ch03_tydings.png",
    )
    static_card_clip(CARDS / "md_planters_card.png", CLIPS / "b03_7.mp4", b[7])
    c03_dur = join_video_xfade(
        [CLIPS / f"b03_{i}.mp4" for i in range(8)],
        b, CLIPS / "ch03.mp4",
    )

    # --- Ch 04: Colonial Virginia & NC Regulators (open on Belvoir tobacco warehouse, cut once to virginia_roots_card) ---
    d = meta["ch04_va_regulators"]["duration"] + SEG_PAD
    b = beats_from_cuts(d, [
        PAD_IN + cap_start("ch04_va_regulators", "Along Goose Creek in Bedford County"),
        PAD_IN + cap_start("ch04_va_regulators", "By 1746"),
        PAD_IN + cap_start("ch04_va_regulators", "Soon several more branches"),
    ])
    cairo_motion_clip(
        CARDS / "hist_va_belvoir_tobacco_warehouse.png",
        CLIPS / "b04_1.mp4",
        b[0],
        "pan_right",
        lineage_overlay=CARDS / "overlay_lineage_ch04_hodges.png",
    )
    static_card_clip(CARDS / "virginia_roots_card.png", CLIPS / "b04_1c.mp4", b[1])
    trim_map_clip(MAPS / "map_02_carolina_roane.mp4", CLIPS / "b04_2.mp4", b[2])
    static_card_clip(CARDS / "nc_regulators_card.png", CLIPS / "b04_3.mp4", b[3])
    c04_dur = join_video_xfade(
        [CLIPS / "b04_1.mp4", CLIPS / "b04_1c.mp4", CLIPS / "b04_2.mp4", CLIPS / "b04_3.mp4"],
        b, CLIPS / "ch04.mp4",
    )

    # --- Ch 05: American Revolution (highlights Jesse Hodges & Anthony Rains on "Two direct ancestors...") ---
    d = meta["ch05_revolution"]["duration"] + SEG_PAD
    c05_pension = cap_start("ch05_revolution", "More than fifty years later")
    c05_widow = cap_chunk_start("ch05_revolution", "and Anthony's widow")
    b = beats_from_cuts(d, [
        PAD_IN + cap_start("ch05_revolution", "Two men in Jay and"),
        PAD_IN + cap_start("ch05_revolution", "In October 1780"),
        PAD_IN + c05_pension,
        PAD_IN + c05_widow,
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

    # --- Ch 06: Roane County, War of 1812, Chickasaw Cession & Harwell/Smith Breakthrough (ch06_frontier_1818) ---
    d = meta["ch06_frontier_1818"]["duration"] + SEG_PAD
    b = beats_from_cuts(d, [
        PAD_IN + cap_start("ch06_frontier_1818", "His hand-carved headstone"),
        PAD_IN + cap_start("ch06_frontier_1818", "Twenty years after"),
        PAD_IN + cap_start("ch06_frontier_1818", "Then, on October 19, 1818"),
        PAD_IN + cap_start("ch06_frontier_1818", "Local tradition recalls"),
        PAD_IN + cap_start("ch06_frontier_1818", "An older family tradition tells it by water"),
        PAD_IN + cap_word_start("ch06_frontier_1818", "Jesse Hodges arrived"),
        PAD_IN + cap_start("ch06_frontier_1818", "On Linda's Goodwin line"),
        PAD_IN + cap_start("ch06_frontier_1818", "On Jay's side, Lucille"),
    ])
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
        subtitle="Settled by all four main ancestral lines after the 1818 Chickasaw Cession",
        keep_audio=False, full_bleed=True,
    )
    cairo_motion_clip(
        CARDS / "hist_tn_roane_ferry_1940.png",
        CLIPS / "b06_5b.mp4",
        b[5],
        "pan_right",
        lineage_overlay=CARDS / "overlay_lineage_ch06_brasher.png",
    )
    static_card_clip(CARDS / "wilson_tax_1807.png", CLIPS / "b06_6.mp4", b[6])
    static_card_clip(CARDS / "harwell_smith_1860_card.png", CLIPS / "b06_7.mp4", b[7])
    static_card_clip(CARDS / "evans_hays_nc_tn_card.png", CLIPS / "b06_8.mp4", b[8])
    c06_dur = join_video_xfade(
        [
            CLIPS / "b06_1.mp4", CLIPS / "b06_2.mp4", CLIPS / "b06_3.mp4", CLIPS / "b06_4.mp4",
            CLIPS / "b06_5.mp4", CLIPS / "b06_5b.mp4", CLIPS / "b06_6.mp4", CLIPS / "b06_7.mp4", CLIPS / "b06_8.mp4",
        ],
        b, CLIPS / "ch06.mp4",
    )

    # --- Ch 06B: Grandmother Clip 2, Lucille on North Carolina Covered Wagon Days (0.65s lead-in + 0.85s tail) ---
    c06b_dur = 16.10
    frame_2002_video(
        MEDIA / "2002.06 Lucille Johnson.mp4",
        CLIPS / "ch06b_lucille_nc.mp4",
        ss=250.7, dur=14.6,
        tag="DECATUR COUNTY, TENNESSEE  |  JUNE 2002",
        title="Lucille Evans Johnson",
        subtitle="Remembering the family's journey from North Carolina",
        keep_audio=True, line_key="evans", fade_in=0.18, lead_in_hold=0.65, tail_hold=0.85,
    )

    # --- Ch 07: Slavery Primary Records (Jackson/Harwell wills -> Brasher schedules -> Pittsylvania 1782 -> 1860 context) ---
    d = meta["ch07_slavery"]["duration"] + SEG_PAD
    b = beats_from_cuts(d, [
        PAD_IN + cap_start("ch07_slavery", "On Jay's side, Samuel Brasher"),
        PAD_IN + cap_start("ch07_slavery", "Other census pages give us"),
        PAD_IN + cap_start("ch07_slavery", "In 1860, unlike"),
    ])
    static_card_clip(CARDS / "harwell_wills_card.png", CLIPS / "b07_0.mp4", b[0])
    static_card_clip(CARDS / "slavery_schedules.png", CLIPS / "b07_1.mp4", b[1])
    static_card_clip(CARDS / "pittsylvania_1782.png", CLIPS / "b07_2.mp4", b[2])
    static_card_clip(CARDS / "regional_slavery_1860_card.png", CLIPS / "b07_3.mp4", b[3])
    c07_dur = join_video_xfade([CLIPS / f"b07_{i}.mp4" for i in range(0, 4)], b, CLIPS / "ch07.mp4")

    # --- Ch 08: Civil War (exact Grave 848 sync: map on raid -> stockade on reaching Andersonville -> register on Grave 848) ---
    d = meta["ch08_civil_war"]["duration"] + SEG_PAD
    c08_wiley = cap_start("ch08_civil_war", "Jay's second great-grandfather Wiley Evans")
    c08_raid_map = cap_start("ch08_civil_war", "On March 24, 1864")
    c08_sent_south = cap_start("ch08_civil_war", "Sent south as a Southern Unionist")
    c08_register = cap_word_start("ch08_civil_war", "died of pneumonia")
    c08_divided = cap_start("ch08_civil_war", "The war also divided families")
    c08_corinth = cap_start("ch08_civil_war", "Joseph Moss, a brother")
    c08_holley_bishop = cap_start("ch08_civil_war", "In 1890, a census taker")
    c08_shiloh = cap_start("ch08_civil_war", "Families at home farmed beside")
    c08_tax = cap_start("ch08_civil_war", "Union commissioners levied")
    b = beats_from_cuts(d, [
        PAD_IN + c08_wiley,
        PAD_IN + c08_raid_map,
        PAD_IN + c08_sent_south,
        PAD_IN + c08_register,
        PAD_IN + c08_divided,
        PAD_IN + c08_corinth,
        PAD_IN + c08_holley_bishop,
        PAD_IN + c08_shiloh,
        PAD_IN + c08_tax,
    ])
    static_card_clip(CARDS / "secession_homefront_card.png", CLIPS / "b08_1.mp4", b[0])
    static_card_clip(CARDS / "wiley_andersonville_card.png", CLIPS / "b08_2.mp4", b[1])
    trim_map_clip(MAPS / "map_04_civil_war.mp4", CLIPS / "b08_3.mp4", b[2])
    cairo_motion_clip(
        CARDS / "hist_andersonville_prison_1864.png",
        CLIPS / "b08_3b.mp4",
        b[3],
        "zoom_in",
        lineage_overlay=CARDS / "overlay_lineage_ch08_wiley_evans.png",
    )
    static_card_clip(CARDS / "andersonville_register.png", CLIPS / "b08_4.mp4", b[4])
    static_card_clip(CARDS / "divided_lines_card.png", CLIPS / "b08_5.mp4", b[5])
    cairo_motion_clip(
        CARDS / "hist_corinth_depot_1862.png",
        CLIPS / "b08_5b.mp4",
        b[6],
        "zoom_in",
        lineage_overlay=CARDS / "overlay_lineage_ch08_moss.png",
    )
    static_card_clip(CARDS / "holley_bishop_1890_card.png", CLIPS / "b08_6.mp4", b[7])
    cairo_motion_clip(CARDS / "hist_pittsburg_landing_1862.png", CLIPS / "b08_6b.mp4", b[8], "pan_right")
    static_card_clip(CARDS / "direct_tax_1862.png", CLIPS / "b08_7.mp4", b[9])
    c08_dur = join_video_xfade(
        [
            CLIPS / "b08_1.mp4", CLIPS / "b08_2.mp4", CLIPS / "b08_3.mp4", CLIPS / "b08_3b.mp4",
            CLIPS / "b08_4.mp4", CLIPS / "b08_5.mp4", CLIPS / "b08_5b.mp4", CLIPS / "b08_6.mp4",
            CLIPS / "b08_6b.mp4", CLIPS / "b08_7.mp4",
        ],
        b, CLIPS / "ch08.mp4",
    )

    # --- Ch 09: Cotton Economy, Civic Leadership & Six Faiths ---
    d = meta["ch09_civic_faith"]["duration"] + SEG_PAD
    b = beats_from_cuts(d, [
        PAD_IN + cap_start("ch09_civic_faith", "Some of the names we find on those farms"),
        PAD_IN + cap_start("ch09_civic_faith", "Across those same communities"),
        PAD_IN + cap_word_start("ch09_civic_faith", "eight generations"),
    ])
    cairo_motion_clip(CARDS / "hist_tn_valley_cotton_1937.png", CLIPS / "b09_0.mp4", b[0], "pan_right")
    static_card_clip(CARDS / "civic_leadership_card.png", CLIPS / "b09_1.mp4", b[1])
    static_card_clip(CARDS / "six_faiths_card.png", CLIPS / "b09_2.mp4", b[2])
    cairo_motion_clip(
        CARDS / "hist_tn_methodist_church_1933.png",
        CLIPS / "b09_3.mp4",
        b[3],
        "zoom_in",
        lineage_overlay=CARDS / "overlay_lineage_ch09_creasy.png",
    )
    c09_dur = join_video_xfade(
        [CLIPS / "b09_0.mp4", CLIPS / "b09_1.mp4", CLIPS / "b09_2.mp4", CLIPS / "b09_3.mp4"],
        b, CLIPS / "ch09.mp4",
    )

    # --- Ch 09A: 130 Years of Political Allegiances in Family Names (row-by-row synced highlight!) ---
    c09a_dur = round(meta["ch09b_political_names"]["duration"] + SEG_PAD, 2)
    pol_row_boxes = [(114, 270 + idx * 60, 1692, 60) for idx in range(10)]
    pol_schedule = [
        (0.0, None),
        (PAD_IN + cap_start("ch09b_political_names", "Around 1793"), 0),
        (PAD_IN + cap_start("ch09b_political_names", "In 1828"), 1),
        (PAD_IN + cap_start("ch09b_political_names", "In the 1830s"), 2),
        (PAD_IN + cap_start("ch09b_political_names", "In the 1840s"), 3),
        (PAD_IN + cap_start("ch09b_political_names", "In 1845"), 4),
        (PAD_IN + cap_start("ch09b_political_names", "In 1848 and 1856"), 5),
        (PAD_IN + cap_start("ch09b_political_names", "Between 1850 and 1856"), 6),
        (PAD_IN + cap_start("ch09b_political_names", "In December 1856"), 7),
        (PAD_IN + cap_start("ch09b_political_names", "Then came the Creasy"), 8),
        (PAD_IN + cap_start("ch09b_political_names", "And in November 1920"), 9),
        (PAD_IN + cap_start("ch09b_political_names", "And for Maye"), 5),
    ]
    highlighted_table_rows_clip(
        CARDS / "political_naming_card.png",
        CLIPS / "ch09a_pol.mp4",
        c09a_dur,
        pol_row_boxes,
        pol_schedule,
    )

    # --- Ch 09B: Grandmother Clip 3, Maye on Granddaddy Martin Van Buren Young (0.60s lead-in + 1.0s tail) ---
    c09b_dur = 47.8
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch09b_maye_mvb.mp4",
        ss=625.2, dur=46.2,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Ruby Maye Young Goodwin",
        subtitle="Remembering Granddaddy Martin Van Buren Young (1856 to 1931)",
        keep_audio=True, denoise_nf=-20, line_key="young", fade_in=0.25, lead_in_hold=0.60, tail_hold=1.0,
    )

    # --- Ch 09C: Going by Middle Names, a Southern Naming Tradition (ch09c_middle_names) ---
    c09c_dur = round(meta["ch09c_middle_names"]["duration"] + SEG_PAD, 2)
    static_card_clip(CARDS / "middle_names_card.png", CLIPS / "ch09c.mp4", c09c_dur)

    # --- Ch 10A: Chester County (1879 to 1882) & Robert & Parthenia Bailey (leads directly into Maye on Baileys!) ---
    d = meta["ch10a_chester_bailey"]["duration"] + SEG_PAD
    b = beats_from_cuts(d, [
        PAD_IN + cap_word_start("ch10a_chester_bailey", "shifting Goodwin"),
        PAD_IN + cap_start("ch10a_chester_bailey", "Near Reagan"),
    ])
    cairo_motion_clip(CARDS / "hist_tn_johnsonville_depot_1939.png", CLIPS / "b10_0.mp4", b[0], "zoom_in")
    static_card_clip(CARDS / "goodwin_census_1920.png", CLIPS / "b10_1.mp4", b[1])
    static_card_clip(CARDS / "bailey_obits.png", CLIPS / "b10_2.mp4", b[2])
    c10a_dur = join_video_xfade([CLIPS / "b10_0.mp4", CLIPS / "b10_1.mp4", CLIPS / "b10_2.mp4"], b, CLIPS / "ch10a.mp4")

    # --- Ch 10B: Grandmother Clip 4A, Maye on Luvenia Bailey & Edgar Bailey Going Barefoot (1.45s lead-in + 1.2s tail) ---
    c10b_dur = 46.0
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch10b_maye_bailey.mp4",
        ss=738.0, dur=44.8,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Ruby Maye Young Goodwin",
        subtitle="Edgar Bailey was Luvenia's father and Maye's grandfather",
        keep_audio=True, line_key="young", fade_in=0.5, tail_hold=1.2,
    )

    # --- Ch 10B2: WWI Draft (All Four Great-Grandfathers) & Decatur County Creasys (Parsons, TN 1940) ---
    d = meta["ch10b_wwi_creasy"]["duration"] + SEG_PAD
    b = beats_from_cuts(d, [
        PAD_IN + cap_start("ch10b_wwi_creasy", "Floyd married Elvie Maynard Creasy"),
    ])
    static_card_clip(CARDS / "wwi_draft_cards.png", CLIPS / "b10b2_1.mp4", b[0])
    cairo_motion_clip(
        CARDS / "hist_parsons_tn_rolling_store_1940.png",
        CLIPS / "b10b2_2.mp4",
        b[1],
        "zoom_in",
        lineage_overlay=CARDS / "overlay_lineage_ch10b2_floyd_maynard.png",
    )
    c10b2_dur = join_video_xfade([CLIPS / "b10b2_1.mp4", CLIPS / "b10b2_2.mp4"], b, CLIPS / "ch10b2.mp4")

    # --- Ch 10C: Grandmother Clip 4B, Maye on Her Daddy Hugh Calvin Young (1.50s live room-tone lead-in + 0.85s tail) ---
    c10c_dur = 47.65
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch10c_maye_hugh.mp4",
        ss=801.2, dur=46.8,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Ruby Maye Young Goodwin",
        subtitle="Remembering her father Hugh Calvin Young (1888 to 1966)",
        keep_audio=True, line_key="young", fade_in=0.6, tail_hold=0.85,
    )

    # --- Ch 10D: Grandmother Clip 5A, Lucille on Mam (Maynard Creasy) & Thomas Creasy (1.2s tail) ---
    c10d_dur = 14.6
    frame_2002_video(
        MEDIA / "2002.06 Lucille Johnson.mp4",
        CLIPS / "ch10d_lucille_mam.mp4",
        ss=14.7, dur=13.4,
        tag="DECATUR COUNTY, TENNESSEE  |  JUNE 2002",
        title="Lucille Evans Johnson",
        subtitle='Remembering "Mam" (Maynard Creasy), Maggie Austin & Thomas Creasy',
        keep_audio=True, line_key="johnson", fade_in=0.5, tail_hold=1.2,
    )

    # --- Ch 10E: Grandmother Clip 5B, Lucille on Pap Orphaned & Raised by Brashear Grandmother (1.2s tail) ---
    c10e_dur = 28.4
    frame_2002_video(
        MEDIA / "2002.06 Lucille Johnson.mp4",
        CLIPS / "ch10e_lucille_pap.mp4",
        ss=62.5, dur=27.2,
        tag="DECATUR COUNTY, TENNESSEE  |  JUNE 2002",
        title="Lucille Evans Johnson",
        subtitle='How Floyd "Pap" Johnson was raised by his Brashear grandmother',
        keep_audio=True, line_key="johnson", tail_hold=1.2,
    )

    # --- Ch 11: Twentieth-Century Crossroads (dynamic chunk & sentence sync) ---
    d = meta["ch11_crossroads"]["duration"] + SEG_PAD
    b = beats_from_cuts(d, [
        PAD_IN + cap_chunk_start("ch11_crossroads", "where he married"),
        PAD_IN + cap_start("ch11_crossroads", "Just west in Chester County"),
    ])
    cairo_motion_clip(CARDS / "pap_oc_portrait.png", CLIPS / "b11_1.mp4", b[0], "zoom_in")
    static_card_clip(CARDS / "decatur_album.png", CLIPS / "b11_2.mp4", b[1])
    static_card_clip(CARDS / "paul_maye_diptych.png", CLIPS / "b11_3.mp4", b[2])
    c11_dur = join_video_xfade([CLIPS / f"b11_{i}.mp4" for i in range(1, 4)], b, CLIPS / "ch11.mp4")

    # --- Ch 11B: Grandmother Clip 6, Lucille on Meeting O.C. at the County Fair in Parsons (+ 0.9s tail) ---
    c11b_dur = 49.25
    frame_2002_video(
        MEDIA / "2002.06 Lucille Johnson.mp4",
        CLIPS / "ch11b_lucille_fair.mp4",
        ss=490.35, dur=47.55,
        tag="DECATUR COUNTY, TENNESSEE  |  JUNE 2002",
        title="Lucille Evans Johnson",
        subtitle="How she met O.C. Johnson at the county fair in Parsons",
        keep_audio=True, line_key="evans", fade_in=0.15, lead_in_hold=0.80, tail_hold=0.9,
    )

    # --- Ch 11C: Grandmother Clip 7, Maye on Meeting Paul at Church (1.40s live lead-in, 1.0s tail) ---
    c11c_dur = 49.6
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch11c_maye_paul.mp4",
        ss=1197.1, dur=48.6,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Ruby Maye Young Goodwin",
        subtitle="Remembering how she met Malcolm Paul Goodwin (married February 9, 1941)",
        keep_audio=True, line_key="goodwin", fade_in=0.5, tail_hold=1.0,
    )

    # --- Ch 12A: Grandmother Clip 8, Maye on Jay & Linda Falling in Love (0.90s lead-in + 1.2s tail) ---
    c12a_dur = 42.75
    frame_2002_video(
        MEDIA / "2002.06 Maye Goodwin - Part 2 Interview.mp4",
        CLIPS / "ch12a_maye_jaylinda.mp4",
        ss=1282.55, dur=40.65,
        tag="HENDERSON, TENNESSEE  |  JUNE 2002",
        title="Ruby Maye Young Goodwin",
        subtitle="Remembering how Jay Johnson & Linda Goodwin fell in love",
        keep_audio=True, line_key=None, fade_in=0.15, lead_in_hold=0.90, tail_hold=1.2,
    )

    # --- Ch 12B: Modern Era — Jay & Linda's Family Through Historical Photos (ch12_modern) ---
    d = meta["ch12_modern"]["duration"] + SEG_PAD + 5.0
    c12_move = cap_start("ch12_modern", "After more than a century")
    c12_mid_move = cap_start("ch12_modern", "Then they moved north")
    c12_columbus = cap_start("ch12_modern", "Later that same year")
    c12_granny = cap_start("ch12_modern", "Even from Ohio")
    c12_kids = cap_start("ch12_modern", "In time, Brent")
    c12_bench = cap_word_start("ch12_modern", "while Bryan and his wife")
    c12_gallery = meta["ch12_modern"]["duration"] + 0.4
    b = beats_from_cuts(d, [
        PAD_IN + c12_move,
        PAD_IN + c12_mid_move,
        PAD_IN + c12_columbus,
        PAD_IN + c12_granny,
        PAD_IN + c12_kids,
        PAD_IN + c12_bench,
        PAD_IN + c12_gallery,
    ])
    static_card_clip(CARDS / "jay_linda_wedding_1964.png", CLIPS / "b12_1.mp4", b[0])
    trim_map_clip(MAPS / "map_05_illinois.mp4", CLIPS / "b12_2.mp4", b[1], speed_fit=True)
    static_card_clip(CARDS / "jay_linda_young_family.png", CLIPS / "b12_3.mp4", b[2])
    static_card_clip(CARDS / "jay_linda_columbus_roots.png", CLIPS / "b12_4.mp4", b[3])
    static_card_clip(CARDS / "granny_zada_1979.png", CLIPS / "b12_5.mp4", b[4])
    static_card_clip(CARDS / "jay_linda_grandparents.png", CLIPS / "b12_6.mp4", b[5])
    cairo_motion_clip(CARDS / "jay_linda_bench.png", CLIPS / "b12_7.mp4", b[6], "zoom_in")
    static_card_clip(CARDS / "modern_family_gallery.png", CLIPS / "b12_8.mp4", b[7])
    c12b_dur = join_video_xfade([CLIPS / f"b12_{i}.mp4" for i in range(1, 9)], b, CLIPS / "ch12b.mp4")

    # --- Ch 13: Flat Closing Card (9.5s) ---
    c13_dur = 9.5
    static_card_clip(CARDS / "closing_card.png", CLIPS / "ch13.mp4", c13_dur)

    chapters = [
        ("ch01",     CLIPS / "ch01_open.mp4",          c01_dur,   "video_audio", None),
        ("ch01b",    CLIPS / "ch01b.mp4",              c01b_dur,  "narr",        ("ch01b_overview", ov_pad)),
        ("ch02",     CLIPS / "ch02.mp4",               c02_dur,   "narr",        ("ch02_prologue", PAD_IN)),
        ("act1",     CLIPS / "act1_intro.mp4",         ACT_DUR,   "none",        None),
        ("spot03",   CLIPS / "spot_ch03.mp4",          SPOT_DUR,  "none",        None),
        ("ch03",     CLIPS / "ch03.mp4",               c03_dur,   "narr",        ("ch03_colonial_md", PAD_IN)),
        ("spot04",   CLIPS / "spot_ch04.mp4",          SPOT_DUR,  "none",        None),
        ("ch04",     CLIPS / "ch04.mp4",               c04_dur,   "narr",        ("ch04_va_regulators", PAD_IN)),
        ("ch05",     CLIPS / "ch05.mp4",               c05_dur,   "narr",        ("ch05_revolution", PAD_IN)),
        ("act2",     CLIPS / "act2_intro.mp4",         ACT_DUR,   "none",        None),
        ("spot06",   CLIPS / "spot_ch06.mp4",          SPOT_DUR,  "none",        None),
        ("ch06",     CLIPS / "ch06.mp4",               c06_dur,   "narr",        ("ch06_frontier_1818", PAD_IN)),
        ("ch06b",    CLIPS / "ch06b_lucille_nc.mp4",   c06b_dur,  "video_audio", None),
        ("act3",     CLIPS / "act3_intro.mp4",         ACT_DUR,   "none",        None),
        ("ch07",     CLIPS / "ch07.mp4",               c07_dur,   "narr",        ("ch07_slavery", PAD_IN)),
        ("spot08",   CLIPS / "spot_ch08.mp4",          SPOT_DUR,  "none",        None),
        ("ch08",     CLIPS / "ch08.mp4",               c08_dur,   "narr",        ("ch08_civil_war", PAD_IN)),
        ("act4",     CLIPS / "act4_intro.mp4",         ACT_DUR,   "none",        None),
        ("ch09",     CLIPS / "ch09.mp4",               c09_dur,   "narr",        ("ch09_civic_faith", PAD_IN)),
        ("ch09a",    CLIPS / "ch09a_pol.mp4",          c09a_dur,  "narr",        ("ch09b_political_names", PAD_IN)),
        ("ch09b",    CLIPS / "ch09b_maye_mvb.mp4",     c09b_dur,  "video_audio", None),
        ("ch09c",    CLIPS / "ch09c.mp4",              c09c_dur,  "narr",        ("ch09c_middle_names", PAD_IN)),
        ("spot10a",  CLIPS / "spot_ch10a.mp4",         SPOT_DUR,  "none",        None),
        ("ch10a",    CLIPS / "ch10a.mp4",              c10a_dur,  "narr",        ("ch10a_chester_bailey", PAD_IN)),
        ("ch10b",    CLIPS / "ch10b_maye_bailey.mp4",  c10b_dur,  "video_audio", None),
        ("p_10bc",   CLIPS / "pause_breath.mp4",       PAUSE_DUR, "none",        None),
        ("ch10c",    CLIPS / "ch10c_maye_hugh.mp4",    c10c_dur,  "video_audio", None),
        ("ch10b2",   CLIPS / "ch10b2.mp4",             c10b2_dur, "narr",        ("ch10b_wwi_creasy", PAD_IN)),
        ("ch10d",    CLIPS / "ch10d_lucille_mam.mp4",  c10d_dur,  "video_audio", None),
        ("p_10de",   CLIPS / "pause_breath.mp4",       PAUSE_DUR, "none",        None),
        ("ch10e",    CLIPS / "ch10e_lucille_pap.mp4",  c10e_dur,  "video_audio", None),
        ("spot11",   CLIPS / "spot_ch11.mp4",          SPOT_DUR,  "none",        None),
        ("ch11",     CLIPS / "ch11.mp4",               c11_dur,   "narr",        ("ch11_crossroads", PAD_IN)),
        ("ch11b",    CLIPS / "ch11b_lucille_fair.mp4", c11b_dur,  "video_audio", None),
        ("p_11bc",   CLIPS / "pause_breath.mp4",       PAUSE_DUR, "none",        None),
        ("ch11c",    CLIPS / "ch11c_maye_paul.mp4",    c11c_dur,  "video_audio", None),
        ("p_11c12a", CLIPS / "pause_breath.mp4",       PAUSE_DUR, "none",        None),
        ("ch12a",    CLIPS / "ch12a_maye_jaylinda.mp4",c12a_dur,  "video_audio", None),
        ("ch12b",    CLIPS / "ch12b.mp4",              c12b_dur,  "narr",        ("ch12_modern", PAD_IN)),
        ("ch13",     CLIPS / "ch13.mp4",               c13_dur,   "none",        None),
    ]

    # Replace requested durations with exact ffprobe durations of every rendered chapter clip
    chapters = [
        (cid, pv, probe_duration(pv), kind, narr_info)
        for cid, pv, _, kind, narr_info in chapters
    ]

    # 1) Master silent video timeline (join in two balanced halves to keep memory/filtergraph fast, then xfade halves!)
    mid = len(chapters) // 2
    half1_mp4 = SCRATCH / "master_v3_h1.mp4"
    half2_mp4 = SCRATCH / "master_v3_h2.mp4"
    h1_dur = join_video_xfade([c[1] for c in chapters[:mid]], [c[2] for c in chapters[:mid]], half1_mp4, fade=XFADE)
    h2_dur = join_video_xfade([c[1] for c in chapters[mid:]], [c[2] for c in chapters[mid:]], half2_mp4, fade=XFADE)

    h1_offset = h1_dur - XFADE
    starts = {}
    t_cur = 0.0
    for cid, _, dur_v, _, _ in chapters[:mid]:
        starts[cid] = round(t_cur, 4)
        t_cur += dur_v - XFADE
    t_cur = h1_offset
    for idx, (cid, _, dur_v, _, _) in enumerate(chapters[mid:]):
        starts[cid] = round(t_cur, 4)
        t_cur += dur_v - XFADE if idx < len(chapters[mid:]) - 1 else dur_v

    est_total_dur = h1_offset + h2_dur
    flush_pending_clips()
    master_vid = SCRATCH / "master_v3_nosub.mp4"
    run([
        "ffmpeg", "-y",
        "-i", str(half1_mp4), "-i", str(half2_mp4),
        "-filter_complex", (
            f"[0:v][1:v]xfade=transition=fade:duration={XFADE:.3f}:offset={h1_offset:.3f},"
            f"fade=t=in:st=0:d=0.8,fade=t=out:st={est_total_dur - 1.8:.3f}:d=1.8,format=yuv420p[vout]"
        ),
        "-map", "[vout]",
        "-c:v", "libx264", "-preset", CLIP_PRESET, "-crf", "18", "-threads", str(CLIP_FFMPEG_THREADS),
        "-pix_fmt", "yuv420p", "-an",
        str(master_vid),
    ], "Assemble master v3 video timeline")
    total_video_dur = probe_duration(master_vid)
    print(f"=== Master v3 timeline duration: {total_video_dur:.2f}s ({total_video_dur/60:.2f} min) ===", flush=True)

    # Save chapter starts for verification
    (VIDEO_DIR / "v3_chapter_starts.json").write_text(json.dumps(starts, indent=2), encoding="utf-8")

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

    # 3) Mix chapter-anchored Johnson library score (or fallback shenandoah.mp3) + Sidechain Ducking
    master_audio = SCRATCH / "master_audio_v3.m4a"
    mix_master_audio(voice_bus, total_video_dur, starts, master_audio)

    # 4) Exact per-sentence .ass subtitles for all narration & all 10 grandmother interview clips
    sub_events = []

    def add_quotes(cid, items):
        base = starts[cid]
        for s0, s1, txt in items:
            sub_events.append((base + s0, base + s1, txt, "Quote"))

    add_quotes("ch01", [
        (0.05, 2.55, 'Bryan (2002): "I want to know what you know about the family history,"'),
        (2.55, 12.35, '"about who came from who and any relatives... I don\'t know anything past great-grandma."'),
        (15.80, 20.55, 'Maye Goodwin: "Well, I would have to get my paper to tell you all of that."'),
        (20.75, 23.60, 'Bryan: "Okay. You want to go get that?"   Maye: "Yeah."   Bryan: "Okay."'),
    ])
    add_quotes("ch06b", [
        (1.00, 5.05, 'Bryan (2002): "Now what about your family? You said they came from North Carolina?"'),
        (5.10, 9.55, 'Lucille Johnson: "My mama and daddy come from North Carolina."'),
        (10.30, 14.00, '"They come back when it was in covered wagon days."'),
    ])
    add_quotes("ch09b", [
        (1.30, 3.25, 'Bryan (2002): "So what can you tell me, Grandma?"'),
        (3.45, 9.10, 'Maye Goodwin: "Well, my granddaddy Young was Martin Van Buren Young."'),
        (9.90, 13.35, '"You know we had a president named Van Buren."'),
        (15.00, 25.20, '"He was born August 15, 1856, and died in 1931."'),
        (26.50, 31.10, '"And I can just remember, that\'s as far back as I can remember,"'),
        (31.70, 42.00, '"he lived with his son out in the country, and they had his funeral out under a big mulberry tree."'),
        (43.50, 46.40, '"That\'s just about as far back as I can remember."'),
    ])
    add_quotes("ch10b", [
        (1.40, 5.00, 'Maye Goodwin: "And my mother, Luvenia, was a Bailey."'),
        (7.50, 12.65, '"And her granddaddy was Edgar Bailey..."'),
        (13.40, 22.10, '"He was born October 24, 1857, and died in June 1945."'),
        (23.00, 30.20, '"And that\'s where your mama gets going barefooted, he\'d go barefooted when the ground was froze!"'),
        (32.50, 42.75, '"Of course you know Linda does! I\'ve seen her go out when it\'d be cold, go out barefoot."'),
        (43.20, 44.60, '"And that\'s where she gets it."'),
    ])
    add_quotes("ch10c", [
        (1.50, 7.20, 'Maye Goodwin: "My daddy was Hugh Calvin Young."'),
        (9.30, 19.20, '"He was born February 3, 1888, and died February 16, 1966."'),
        (20.95, 26.35, '"He always farmed..."'),
        (30.75, 38.65, '"Well, my daddy wasn\'t no big man in society,"'),
        (38.65, 44.00, '"but he was about as honest and down to earth as they come."'),
        (44.20, 45.80, 'Bryan: "Well, I believe it."'),
    ])
    add_quotes("ch10d", [
        (0.75, 2.75, 'Lucille Johnson: "Her mother was Austin..."'),
        (3.35, 9.15, '"and that\'s all that I know about that, she died \'fore Mam was ever married."'),
        (10.55, 13.25, '"And her daddy was Thomas Creasy."'),
    ])
    add_quotes("ch10e", [
        (1.45, 7.85, 'Lucille Johnson: "Her and Pap married. When they married, his mama and daddy was dead."'),
        (8.90, 15.05, '"His daddy died when he was little, and then his mama married a Montgomery."'),
        (16.10, 18.70, '"And he was about four year old when his mama died."'),
        (19.30, 26.85, '"And his grandmother on the Brashear side raised him."'),
    ])
    add_quotes("ch11b", [
        (0.95, 2.20, 'Bryan (2002): "How\'d you and O.C. meet?"'),
        (3.85, 7.60, 'Lucille Johnson: "You\'d be surprised! We was at the county fair at Parsons."'),
        (7.65, 13.40, '"And I\'d never seen or heard tell of him before. And he hadn\'t me."'),
        (13.70, 17.65, '"And me and Dorothy Hill, a cousin of mine, was going down through there."'),
        (17.70, 19.95, '"I said, \'I wonder what time it is?\'"'),
        (20.55, 24.10, '"And O.C. and [name unclear] was behind us. I didn\'t know him."'),
        (24.15, 27.55, '"He had a little pocket watch, got him in trouble."'),
        (27.60, 29.50, '"He said, \'It\'s seven o\'clock!\'"'),
        (29.70, 34.70, '"And then he come on up and went to talking to us, and that\'s how we got together."'),
        (35.25, 42.60, '"That was on Saturday, and the next Sunday he come down to see me."'),
        (43.40, 48.20, '"We didn\'t know each other over three or four months."'),
    ])
    add_quotes("ch11c", [
        (1.35, 3.40, 'Bryan (2002): "Now how did you and Papaw meet?"'),
        (8.60, 21.65, 'Maye Goodwin: "Oh, used to there wasn\'t anywhere to go but to church, or maybe a party at somebody\'s house."'),
        (25.10, 28.30, '"I think we met at church somewhere."'),
        (34.35, 38.90, '"That was a good long while ago, Bryan, hard to remember!"'),
        (40.45, 42.10, '"That was in \'41."'),
        (42.55, 45.20, 'Bryan: "That\'s when you got married, in \'41?"   Maye: "Mm-hmm."'),
        (46.25, 48.35, 'Maye: "February the 9th, \'41."'),
    ])
    add_quotes("ch12a", [
        (1.05, 4.75, 'Bryan (2002): "How\'d Mom and Dad meet, and how\'d they court and get married?"'),
        (5.85, 12.85, 'Maye Goodwin: "Oh, they were going to school together, that\'s how they met."'),
        (13.85, 20.45, '"I don\'t know if Jay was like Linda, but Linda just fell for Jay!"'),
        (21.55, 25.95, '"I don\'t know if she\'d have lived if she hadn\'t got him!"'),
        (27.75, 38.95, '"He\'s always been a nice guy, and we\'ve always loved him just like we do Linda."'),
        (40.35, 41.35, 'Bryan: "That\'s good."'),
    ])

    for cid, _, _, kind, narr_info in chapters:
        if kind == "narr" and narr_info:
            seg_key, pad_in = narr_info
            offset = starts[cid] + pad_in
            for ch in aligned[seg_key]["chunks"]:
                sub_events.append((offset + ch["start"], offset + ch["end"], ch["text"], "Narrator"))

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
Style: SubBox,Noto Sans,36,&H4A130F20,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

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
            pad_x, alpha_hex = 30.0, "00"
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
            f"{{\\an7\\pos({bx:.1f},{by:.1f})\\1c&H130F20&\\1a&H{alpha_hex}&\\p1}}{box_path}{{\\p0}}"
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
        "-vf", f"fps={FPS},ass={ass_esc}",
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
