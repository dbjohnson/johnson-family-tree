"""Render newly integrated family photograph cards for build_documentary.py."""
import math
import subprocess
from pathlib import Path
import cairo

ROOT = Path(__file__).resolve().parent.parent
MEDIA = ROOT / "media"
CARDS = ROOT / "video" / "cards"
TMP = ROOT / ".cache" / "video_build" / "card_tmp"
TMP.mkdir(parents=True, exist_ok=True)

W, H = 1920, 1080


def hex_rgb(h: str):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


def esc_xml(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def draw_rounded_rect(ctx: cairo.Context, x: float, y: float, w: float, h: float, r: float):
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def draw_centered_text(ctx: cairo.Context, text: str, cx: float, y: float):
    ext = ctx.text_extents(text)
    ctx.move_to(cx - ext.width / 2 - ext.x_bearing, y)
    ctx.show_text(text)


def load_surface(img_path: Path) -> cairo.ImageSurface:
    if img_path.suffix.lower() == ".png":
        return cairo.ImageSurface.create_from_png(str(img_path))
    tmp_png = TMP / f"fam_{img_path.stem}.png"
    subprocess.run(["ffmpeg", "-y", "-i", str(img_path), str(tmp_png), "-loglevel", "error"], check=True)
    return cairo.ImageSurface.create_from_png(str(tmp_png))


def draw_base_frame(ctx: cairo.Context, eyebrow: str, title: str):
    ctx.set_source_rgb(*hex_rgb("#241115"))
    ctx.paint()
    ctx.set_source_rgba(*hex_rgb("#C9B382"), 0.34)
    ctx.set_line_width(1.6)
    ctx.rectangle(32, 32, W - 64, H - 64)
    ctx.stroke()

    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(18)
    ctx.set_source_rgb(*hex_rgb("#D5BA82"))
    draw_centered_text(ctx, eyebrow.upper(), W / 2, 96)

    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(46)
    ctx.set_source_rgb(*hex_rgb("#FAF6EE"))
    draw_centered_text(ctx, title, W / 2, 152)

    ctx.set_source_rgba(*hex_rgb("#C9B382"), 0.38)
    ctx.set_line_width(1.3)
    ctx.move_to(620, 174)
    ctx.line_to(1300, 174)
    ctx.stroke()


def draw_matted_photo(
    ctx: cairo.Context,
    img_path: Path,
    box_x: float,
    box_y: float,
    box_w: float,
    box_h: float,
    caption: str,
    subcaption: str,
    panel_bg: str = "#31171D",
    border_col: str = "#C9B382",
    pill: tuple[str, str, str, str] | None = None,
):
    draw_rounded_rect(ctx, box_x, box_y, box_w, box_h, 14)
    ctx.set_source_rgb(*hex_rgb(panel_bg))
    ctx.fill_preserve()
    ctx.set_source_rgba(*hex_rgb(border_col), 0.48)
    ctx.set_line_width(1.4)
    ctx.stroke()

    top_pad = 58 if pill else 22
    if pill:
        label, pbg, pborder, pfg = pill
        ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(12.0)
        ext = ctx.text_extents(label)
        pw = ext.width + 38
        ph = 26
        px = box_x + (box_w - pw) / 2
        py = box_y + 18
        draw_rounded_rect(ctx, px, py, pw, ph, ph / 2)
        ctx.set_source_rgb(*hex_rgb(pbg))
        ctx.fill_preserve()
        ctx.set_source_rgb(*hex_rgb(pborder))
        ctx.set_line_width(1.2)
        ctx.stroke()
        ctx.arc(px + 13, py + ph / 2, 3.8, 0, 2 * math.pi)
        ctx.set_source_rgb(*hex_rgb(pborder))
        ctx.fill()
        ctx.set_source_rgb(*hex_rgb(pfg))
        ctx.move_to(px + 24, py + 17.5)
        ctx.show_text(label)

    cap_area_h = 84
    pad_x = 26
    avail_w = box_w - 2 * pad_x
    avail_h = box_h - top_pad - cap_area_h - 14

    im = load_surface(img_path)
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

    cap_y = box_y + box_h - 50
    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(24)
    ctx.set_source_rgb(*hex_rgb("#FAF6EE"))
    draw_centered_text(ctx, caption, box_x + box_w / 2, cap_y)

    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(17)
    ctx.set_source_rgb(*hex_rgb("#C9C2B4"))
    draw_centered_text(ctx, subcaption, box_x + box_w / 2, cap_y + 28)


def build_paul_maye_diptych():
    """Upgrade paul_maye_diptych.png using M386 (Paul & Maye studio portrait) and M338 (Paul & Bryan, Jan 1983)."""
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    draw_base_frame(
        ctx,
        "CHESTER COUNTY, TENNESSEE  |  MARRIED FEBRUARY 9, 1941",
        'Malcolm "Paul" Goodwin & Ruby "Maye" Young',
    )
    box_y, box_h, gap, margin_x = 202, 710, 44, 96
    box_w = (W - 2 * margin_x - gap) / 2

    draw_matted_photo(
        ctx,
        MEDIA / "Maye Goodwin Obituary Gallery 12.jpg",
        margin_x, box_y, box_w, box_h,
        "Malcolm Paul & Ruby Maye Goodwin",
        "1915 to 1986 & 1923 to 2022 · Chester & McNairy Counties",
        panel_bg="#361D17",
        border_col="#E5B75B",
        pill=("MATERNAL · GOODWIN", "#3A2C16", "#E5B75B", "#FCE5B2"),
    )
    draw_matted_photo(
        ctx,
        MEDIA / "Paul Goodwin and Bryan Johnson with Puppy - Save0003.jpg",
        margin_x + box_w + gap, box_y, box_w, box_h,
        "Papaw Paul Goodwin & Young Bryan",
        "January 1983 · Chester County family visits",
        panel_bg="#3D191B",
        border_col="#E38472",
        pill=("MATERNAL · YOUNG & GOODWIN", "#3D201E", "#E38472", "#FCD5CD"),
    )
    out = CARDS / "paul_maye_diptych.png"
    surf.write_to_png(str(out))
    print(f"Rendered {out.name}")


def build_jay_linda_grandparents():
    """Upgrade jay_linda_grandparents.png with M346 (Brent & Tori 1992 Wedding Family Group) and M336 (Jay with Sarah & Casey)."""
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    draw_base_frame(
        ctx,
        "COLUMBUS, OHIO & CHELSEA, MICHIGAN  |  THE NEXT GENERATION",
        "Expanding the Family Across Generations",
    )
    box_y, box_h, gap, margin_x = 202, 710, 44, 96
    box_w = (W - 2 * margin_x - gap) / 2

    draw_matted_photo(
        ctx,
        MEDIA / "Brent and Tori Johnson Wedding Family - Save0036.jpg",
        margin_x, box_y, box_w, box_h,
        "Brent & Tori's Wedding Family (June 6, 1992)",
        "With grandmothers Lucille Johnson & Maye Goodwin, Jay, Linda & Bryan",
    )
    draw_matted_photo(
        ctx,
        MEDIA / "Jay Johnson with Sarah and Casey - 00001023.jpg",
        margin_x + box_w + gap, box_y, box_w, box_h,
        "Grandpa Jay with Sarah & Casey",
        "Welcoming the first of seven grandchildren",
    )
    out = CARDS / "jay_linda_grandparents.png"
    surf.write_to_png(str(out))
    print(f"Rendered {out.name}")


def build_bryan_two_grandmothers():
    """Render full-bleed Ken Burns photo + archival overlay for M345 (Maye, Bryan, and Lucille, June 7, 1992)."""
    src = MEDIA / "Maye, Bryan, and Lucille Graduation - Save0035.jpg"
    out_png = CARDS / "family_bryan_grandmothers_1992.png"
    # Crop slightly off the bottom-right orange camera timestamp ("6 7 92")? Keep it clean or trim 5% bottom to frame nicely!
    subprocess.run([
        "ffmpeg", "-y", "-i", str(src),
        "-vf", "crop=iw:ih*0.92:0:0,scale=2100:-2:flags=lanczos",
        str(out_png), "-loglevel", "error",
    ], check=True)

    tag = "FAMILY ARCHIVE  |  JUNE 7, 1992"
    title = "Maye Goodwin, Bryan Johnson & Lucille Johnson"
    subtitle = "Both grandmothers whose June 2002 memories open this history"
    plaque_w = 820
    svg = f"""<?xml version="1.0" encoding="UTF-8"?>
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
    <rect x="0" y="0" width="{plaque_w}" height="104" rx="10" fill="#221014" fill-opacity="0.88" stroke="#C9B382" stroke-opacity="0.54" stroke-width="1.3"/>
    <text x="26" y="30" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.2" fill="#D5BA82">{esc_xml(tag)}</text>
    <text x="26" y="62" font-family="Liberation Serif" font-size="27" font-weight="700" fill="#FAF6EE">{esc_xml(title)}</text>
    <text x="26" y="86" font-family="Liberation Serif" font-size="18" font-style="italic" fill="#D8CFBE">{esc_xml(subtitle)}</text>
  </g>
</svg>
"""
    ov_svg = CARDS / "family_bryan_grandmothers_1992_overlay.svg"
    ov_png = CARDS / "family_bryan_grandmothers_1992_overlay.png"
    ov_svg.write_text(svg, encoding="utf-8")
    subprocess.run(["rsvg-convert", "-w", str(W), "-h", str(H), str(ov_svg), "-o", str(ov_png)], check=True)
    print("Rendered family_bryan_grandmothers_1992.png + overlay")


def main():
    build_paul_maye_diptych()
    build_jay_linda_grandparents()
    build_bryan_two_grandmothers()


if __name__ == "__main__":
    main()
