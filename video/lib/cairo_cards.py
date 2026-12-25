"""Shared Cairo and SVG card-rendering helpers for Johnson family-tree documentary cards."""
from __future__ import annotations

import html
import math
import subprocess
from pathlib import Path
import cairo

ROOT = Path(__file__).resolve().parent.parent.parent
MEDIA = ROOT / "media"
CARDS = ROOT / "video" / "cards"
TMP = ROOT / ".cache" / "video_build" / "card_tmp"

W, H = 1920, 1080

LINES: dict[str, tuple[str, str, str, str, str]] = {
    "johnson": ("PATERNAL · JOHNSON", "#1A362B", "#68C49C", "#BCF2DA", "#36161E"),
    "evans":   ("PATERNAL · EVANS",   "#192F40", "#6CB5DF", "#C5E8FC", "#2D1623"),
    "goodwin": ("MATERNAL · GOODWIN", "#3A2C16", "#E5B75B", "#FCE5B2", "#361D17"),
    "young":   ("MATERNAL · YOUNG",   "#3D201E", "#E38472", "#FCD5CD", "#3D191B"),
}


def hex_rgb(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


def esc_xml(s: str) -> str:
    return html.escape(s, quote=True)


def draw_rounded_rect(ctx: cairo.Context, x: float, y: float, w: float, h: float, r: float) -> None:
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def draw_centered_text(ctx: cairo.Context, text: str, cx: float, y: float) -> None:
    ext = ctx.text_extents(text)
    ctx.move_to(cx - ext.width / 2 - ext.x_bearing, y)
    ctx.show_text(text)


def draw_line_pill(
    ctx: cairo.Context,
    line_spec: str | tuple[str, str, str, str],
    x: float,
    y: float,
    centered: bool = False,
    pill_h: float = 26,
    text_dy: float = 17.5,
) -> float:
    if isinstance(line_spec, str):
        label, bg, border, fg, _ = LINES[line_spec]
    else:
        label, bg, border, fg = line_spec
    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(12.0)
    ext = ctx.text_extents(label)
    pill_w = ext.width + 38
    px = x - pill_w / 2 if centered else x

    draw_rounded_rect(ctx, px, y, pill_w, pill_h, pill_h / 2)
    ctx.set_source_rgb(*hex_rgb(bg))
    ctx.fill_preserve()
    ctx.set_source_rgb(*hex_rgb(border))
    ctx.set_line_width(1.2)
    ctx.stroke()

    ctx.arc(px + 13, y + pill_h / 2, 3.8, 0, 2 * math.pi)
    ctx.set_source_rgb(*hex_rgb(border))
    ctx.fill()

    ctx.set_source_rgb(*hex_rgb(fg))
    ctx.move_to(px + 24, y + text_dy)
    ctx.show_text(label)
    return pill_w


def load_surface(img_path: Path, max_dim: int | None = None, prefix: str = "") -> cairo.ImageSurface:
    if max_dim is None and img_path.suffix.lower() == ".png":
        return cairo.ImageSurface.create_from_png(str(img_path))
    TMP.mkdir(parents=True, exist_ok=True)
    if max_dim is not None:
        out_png = TMP / f"{img_path.stem}_s{max_dim}.png"
        vf = f"scale='min({max_dim},iw)':'min({max_dim},ih)':force_original_aspect_ratio=decrease"
        cmd = ["ffmpeg", "-y", "-i", str(img_path), "-vf", vf, str(out_png), "-loglevel", "error"]
    else:
        out_png = TMP / f"{prefix}{img_path.stem}.png"
        cmd = ["ffmpeg", "-y", "-i", str(img_path), str(out_png), "-loglevel", "error"]
    subprocess.run(cmd, check=True)
    return cairo.ImageSurface.create_from_png(str(out_png))


def draw_base_frame(
    ctx: cairo.Context,
    eyebrow: str,
    title: str,
    *,
    border_width: float = 1.6,
    eyebrow_size: float = 18,
    eyebrow_y: float = 96,
    title_size: float = 46,
    title_y: float = 152,
    rule_x0: float = 620,
    rule_x1: float = 1300,
    rule_y: float = 174,
    rule_alpha: float = 0.38,
) -> None:
    ctx.set_source_rgb(*hex_rgb("#241115"))
    ctx.paint()

    ctx.set_source_rgba(*hex_rgb("#C9B382"), 0.34)
    ctx.set_line_width(border_width)
    ctx.rectangle(32, 32, W - 64, H - 64)
    ctx.stroke()

    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(eyebrow_size)
    ctx.set_source_rgb(*hex_rgb("#D5BA82"))
    draw_centered_text(ctx, eyebrow.upper(), W / 2, eyebrow_y)

    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(title_size)
    ctx.set_source_rgb(*hex_rgb("#FAF6EE"))
    draw_centered_text(ctx, title, W / 2, title_y)

    ctx.set_source_rgba(*hex_rgb("#C9B382"), rule_alpha)
    ctx.set_line_width(1.3)
    ctx.move_to(rule_x0, rule_y)
    ctx.line_to(rule_x1, rule_y)
    ctx.stroke()


def draw_matted_scan(
    ctx: cairo.Context,
    im: cairo.ImageSurface,
    bx: float,
    by: float,
    bw: float,
    bh: float,
    *,
    mat: float = 8,
    mat_hex: str = "#F4EEE0",
    shadow_alpha: float = 0.38,
    shadow_dx: float = -6,
    shadow_dy: float = -5,
    shadow_pad: float = 16,
) -> None:
    iw, ih = im.get_width(), im.get_height()
    scale = min(bw / iw, bh / ih)
    dw, dh = iw * scale, ih * scale
    px = bx + (bw - dw) / 2
    py = by + (bh - dh) / 2

    ctx.set_source_rgba(0, 0, 0, shadow_alpha)
    ctx.rectangle(px + shadow_dx, py + shadow_dy, dw + shadow_pad, dh + shadow_pad)
    ctx.fill()

    ctx.set_source_rgb(*hex_rgb(mat_hex))
    ctx.rectangle(px - mat, py - mat, dw + 2 * mat, dh + 2 * mat)
    ctx.fill()

    ctx.save()
    ctx.translate(px, py)
    ctx.scale(scale, scale)
    pat = cairo.SurfacePattern(im)
    pat.set_filter(cairo.FILTER_BEST)
    ctx.set_source(pat)
    ctx.rectangle(0, 0, iw, ih)
    ctx.fill()
    ctx.restore()


def draw_matted_photo(
    ctx: cairo.Context,
    img_path: Path,
    box_x: float,
    box_y: float,
    box_w: float,
    box_h: float,
    caption: str,
    subcaption: str = "",
    *,
    panel_bg: str = "#31171D",
    border_col: str = "#C9B382",
    border_alpha: float = 0.42,
    pill: str | tuple[str, str, str, str] | None = None,
    pad_x: float = 22,
    load_prefix: str = "",
) -> None:
    """Draw a dark card panel with cream-matted photo and centered caption below."""
    draw_rounded_rect(ctx, box_x, box_y, box_w, box_h, 14)
    ctx.set_source_rgb(*hex_rgb(panel_bg))
    ctx.fill_preserve()
    ctx.set_source_rgba(*hex_rgb(border_col), border_alpha)
    ctx.set_line_width(1.4)
    ctx.stroke()

    top_pad = 58 if pill else 22
    if pill:
        draw_line_pill(ctx, pill, box_x + box_w / 2, box_y + 18, centered=True)

    cap_area_h = 84 if subcaption else 56
    avail_w = box_w - 2 * pad_x
    avail_h = box_h - top_pad - cap_area_h - (14 if pill or pad_x == 26 else 10)

    im = load_surface(img_path, prefix=load_prefix)
    iw, ih = im.get_width(), im.get_height()
    scale = min(avail_w / iw, avail_h / ih)
    draw_w, draw_h = iw * scale, ih * scale
    px = box_x + (box_w - draw_w) / 2
    py = box_y + top_pad + (avail_h - draw_h) / 2

    mat = 8
    ctx.set_source_rgb(*hex_rgb("#F4EEE0"))
    ctx.rectangle(px - mat, py - mat, draw_w + 2 * mat, draw_h + 2 * mat)
    ctx.fill()

    ctx.save()
    ctx.translate(px, py)
    ctx.scale(scale, scale)
    pat = cairo.SurfacePattern(im)
    pat.set_filter(cairo.FILTER_BEST)
    ctx.set_source(pat)
    ctx.rectangle(0, 0, iw, ih)
    ctx.fill()
    ctx.restore()

    cap_y = box_y + box_h - (50 if subcaption else 24)
    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(24)
    ctx.set_source_rgb(*hex_rgb("#FAF6EE"))
    draw_centered_text(ctx, caption, box_x + box_w / 2, cap_y)

    if subcaption:
        ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
        ctx.set_font_size(17)
        ctx.set_source_rgb(*hex_rgb("#C9C2B4"))
        draw_centered_text(ctx, subcaption, box_x + box_w / 2, cap_y + 28)


def render_diptych(
    out_name: str,
    eyebrow: str,
    title: str,
    left: dict,
    right: dict,
    *,
    border_alpha: float = 0.42,
    pad_x: float = 22,
    load_prefix: str = "",
) -> None:
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    draw_base_frame(ctx, eyebrow, title)

    box_y, box_h, gap, margin_x = 202, 710, 44, 96
    box_w = (W - 2 * margin_x - gap) / 2

    for idx, panel in enumerate((left, right)):
        draw_matted_photo(
            ctx,
            panel["path"],
            margin_x + idx * (box_w + gap),
            box_y,
            box_w,
            box_h,
            panel["cap"],
            panel.get("sub", ""),
            panel_bg=panel.get("panel_bg", "#31171D"),
            border_col=panel.get("border_col", "#C9B382"),
            border_alpha=panel.get("border_alpha", border_alpha),
            pill=panel.get("pill"),
            pad_x=pad_x,
            load_prefix=load_prefix,
        )

    out_path = CARDS / out_name
    surf.write_to_png(str(out_path))
    print(f"Rendered {out_path.name}")


def build_archival_overlay_svg(
    tag: str,
    title: str,
    subtitle: str,
    line_key: str | None = None,
    *,
    suppress_pill: bool = False,
    plaque_w: int | None = None,
) -> str:
    if plaque_w is None:
        plaque_w = max(620, min(1160, 76 + max(len(title) * 15, len(subtitle) * 10, len(tag) * 11)))
    stroke_col = "#C9B382"
    accent_bar = ""
    pill_svg = ""
    if line_key and line_key in LINES:
        label, bg, border, fg, _ = LINES[line_key]
        stroke_col = border
        accent_bar = f'\n    <rect x="0" y="10" width="6" height="84" rx="3" fill="{border}"/>'
        if not suppress_pill:
            pw = int(round(len(label) * 9.6 + 34))
            px = W - 56 - pw
            pill_svg = (
                f'  <g transform="translate({px}, 58)">'
                f'<rect x="0" y="0" width="{pw}" height="28" rx="14" fill="{bg}" stroke="{border}" stroke-width="1.3"/>'
                f'<circle cx="13" cy="14" r="4" fill="{border}"/>'
                f'<text x="24" y="18.5" font-family="Noto Sans" font-size="12" font-weight="700" letter-spacing="1.0" fill="{fg}">{esc_xml(label)}</text>'
                f"</g>\n"
            )
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
  <defs>
    <radialGradient id="vig" cx="50%" cy="50%" r="72%">
      <stop offset="65%" stop-color="#1A0B0E" stop-opacity="0"/>
      <stop offset="100%" stop-color="#1A0B0E" stop-opacity="0.52"/>
    </radialGradient>
    <linearGradient id="botGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1A0B0E" stop-opacity="0"/>
      <stop offset="100%" stop-color="#1A0B0E" stop-opacity="0.64"/>
    </linearGradient>
  </defs>
  <rect width="{W}" height="{H}" fill="url(#vig)"/>
  <rect x="0" y="860" width="{W}" height="220" fill="url(#botGrad)"/>
  <rect x="28" y="28" width="{W - 56}" height="{H - 56}" fill="none" stroke="#DFCFA9" stroke-opacity="0.22" stroke-width="1.5"/>
  <g transform="translate(56, 52)">
    <rect x="0" y="0" width="{plaque_w}" height="104" rx="10" fill="#221014" fill-opacity="0.88" stroke="{stroke_col}" stroke-opacity="0.54" stroke-width="1.3"/>{accent_bar}
    <text x="26" y="30" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.2" fill="#D5BA82">{esc_xml(tag)}</text>
    <text x="26" y="62" font-family="Liberation Serif" font-size="27" font-weight="700" fill="#FAF6EE">{esc_xml(title)}</text>
    <text x="26" y="86" font-family="Liberation Serif" font-size="18" font-style="italic" fill="#D8CFBE">{esc_xml(subtitle)}</text>
  </g>
{pill_svg}</svg>
"""


def render_overlay_svg_png(svg: str, out_svg: Path, out_png: Path) -> None:
    out_svg.write_text(svg, encoding="utf-8")
    subprocess.run(["rsvg-convert", "-w", str(W), "-h", str(H), str(out_svg), "-o", str(out_png)], check=True)
