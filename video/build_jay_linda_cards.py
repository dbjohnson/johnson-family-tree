"""Render framed archival documentary cards for Jay & Linda Johnson's chapter."""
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


def load_surface(img_path: Path) -> cairo.ImageSurface:
    if img_path.suffix.lower() == ".png":
        return cairo.ImageSurface.create_from_png(str(img_path))
    tmp_png = TMP / f"{img_path.stem}.png"
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(img_path), str(tmp_png), "-loglevel", "error"],
        check=True,
    )
    return cairo.ImageSurface.create_from_png(str(tmp_png))


def draw_rounded_rect(ctx: cairo.Context, x: float, y: float, w: float, h: float, r: float):
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def draw_base_frame(ctx: cairo.Context, eyebrow: str, title: str):
    # Tudor oxblood archival background (#241115)
    ctx.set_source_rgb(0x24 / 255, 0x11 / 255, 0x15 / 255)
    ctx.paint()

    # Outer gold hairline border
    ctx.set_source_rgba(0xC9 / 255, 0xB3 / 255, 0x82 / 255, 0.34)
    ctx.set_line_width(1.6)
    ctx.rectangle(32, 32, W - 64, H - 64)
    ctx.stroke()

    # Centered eyebrow
    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(18)
    ctx.set_source_rgb(0xD5 / 255, 0xBA / 255, 0x82 / 255)
    spaced = "  ".join(list(eyebrow.upper()))
    # Use clean standard kerning instead of huge letter spacing
    ext = ctx.text_extents(eyebrow.upper())
    ctx.move_to((W - ext.width) / 2 - ext.x_bearing, 96)
    ctx.show_text(eyebrow.upper())

    # Centered serif title
    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(46)
    ctx.set_source_rgb(0xFA / 255, 0xF6 / 255, 0xEE / 255)
    ext2 = ctx.text_extents(title)
    ctx.move_to((W - ext2.width) / 2 - ext2.x_bearing, 152)
    ctx.show_text(title)

    # Subtle divider rule
    ctx.set_source_rgba(0xC9 / 255, 0xB3 / 255, 0x82 / 255, 0.38)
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
    subcaption: str = "",
    cover: bool = False,
    focus_y: float = 0.5,
):
    """Draw a dark card panel with cream-matted photo (letterbox-fit or cover-crop) and crisp caption below."""
    # Panel backdrop
    draw_rounded_rect(ctx, box_x, box_y, box_w, box_h, 14)
    ctx.set_source_rgb(0x31 / 255, 0x17 / 255, 0x1D / 255)
    ctx.fill_preserve()
    ctx.set_source_rgba(0xC9 / 255, 0xB3 / 255, 0x82 / 255, 0.42)
    ctx.set_line_width(1.4)
    ctx.stroke()

    cap_area_h = 84 if subcaption else 56
    pad = 22
    avail_w = box_w - 2 * pad
    avail_h = box_h - pad - cap_area_h - 10

    im = load_surface(img_path)
    iw, ih = im.get_width(), im.get_height()

    if cover:
        draw_w, draw_h = avail_w, avail_h
        scale = max(draw_w / iw, draw_h / ih)
        px = box_x + pad
        py = box_y + pad
    else:
        scale = min(avail_w / iw, avail_h / ih)
        draw_w, draw_h = iw * scale, ih * scale
        px = box_x + (box_w - draw_w) / 2
        py = box_y + pad + (avail_h - draw_h) / 2

    # Cream archival photo mat
    mat = 8
    ctx.set_source_rgb(0xF4 / 255, 0xEE / 255, 0xE0 / 255)
    ctx.rectangle(px - mat, py - mat, draw_w + 2 * mat, draw_h + 2 * mat)
    ctx.fill()

    # Photo clipped cleanly inside mat
    ctx.save()
    ctx.rectangle(px, py, draw_w, draw_h)
    ctx.clip()
    pat = cairo.SurfacePattern(im)
    pat.set_filter(cairo.FILTER_BEST)
    if cover:
        tx = px + (draw_w - iw * scale) * 0.5
        ty = py + (draw_h - ih * scale) * focus_y
    else:
        tx, ty = px, py
    ctx.translate(tx, ty)
    ctx.scale(scale, scale)
    ctx.set_source(pat)
    ctx.paint()
    ctx.restore()

    # Caption centered below photo
    cap_y = box_y + box_h - (50 if subcaption else 24)
    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(24)
    ctx.set_source_rgb(0xFA / 255, 0xF6 / 255, 0xEE / 255)
    ext = ctx.text_extents(caption)
    ctx.move_to(box_x + (box_w - ext.width) / 2 - ext.x_bearing, cap_y)
    ctx.show_text(caption)

    if subcaption:
        ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
        ctx.set_font_size(17)
        ctx.set_source_rgb(0xC9 / 255, 0xC2 / 255, 0xB4 / 255)
        ext_s = ctx.text_extents(subcaption)
        ctx.move_to(box_x + (box_w - ext_s.width) / 2 - ext_s.x_bearing, cap_y + 28)
        ctx.show_text(subcaption)


def render_diptych(out_name: str, eyebrow: str, title: str, left: dict, right: dict):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    draw_base_frame(ctx, eyebrow, title)

    # Keep bottom at y=912 so subtitles at bottom never touch the panels
    box_y = 202
    box_h = 710
    gap = 44
    margin_x = 96
    box_w = (W - 2 * margin_x - gap) / 2

    draw_matted_photo(ctx, left["path"], margin_x, box_y, box_w, box_h, left["cap"], left.get("sub", ""), left.get("cover", False), left.get("focus_y", 0.5))
    draw_matted_photo(ctx, right["path"], margin_x + box_w + gap, box_y, box_w, box_h, right["cap"], right.get("sub", ""), right.get("cover", False), right.get("focus_y", 0.5))

    out_path = CARDS / out_name
    surf.write_to_png(str(out_path))
    print(f"Rendered {out_path.name}")


def render_single_feature(out_name: str, eyebrow: str, title: str, img_path: Path, caption: str, subcaption: str):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    draw_base_frame(ctx, eyebrow, title)

    box_w = 1140
    box_h = 720
    box_x = (W - box_w) / 2
    box_y = 198
    draw_matted_photo(ctx, img_path, box_x, box_y, box_w, box_h, caption, subcaption, cover=False)

    out_path = CARDS / out_name
    surf.write_to_png(str(out_path))
    print(f"Rendered {out_path.name}")


def main():
    render_diptych(
        "jay_linda_wedding_1964.png",
        "HENDERSON COUNTY, TENNESSEE  |  OCTOBER 15, 1964",
        "Jay Johnson & Linda Goodwin",
        {
            "path": MEDIA / "Jay and Linda Johnson Wedding - Save0019.jpg",
            "cap": "Wedding Day",
            "sub": "October 15, 1964 · Henderson County, Tennessee",
        },
        {
            "path": MEDIA / "Jay and Linda Johnson - Save0038.jpg",
            "cap": "Early Years Together",
            "sub": "Jay and Linda in the 1970s",
        },
    )

    render_diptych(
        "jay_linda_young_family.png",
        "TENNESSEE, ILLINOIS & OHIO  |  1969 TO 1979",
        "A Growing Family on the Move",
        {
            "path": MEDIA / "Brent and Baby Bryan Johnson - 1.jpg",
            "cap": "Brent & Baby Bryan (1974)",
            "sub": "Four-year-old Brent holding his newborn brother",
        },
        {
            "path": MEDIA / "Jay, Linda, Brent, and Bryan Johnson - Save0039.jpg",
            "cap": "The Johnson Family in Columbus (about 1979)",
            "sub": "Bryan, Brent, Linda & Jay by the pond",
        },
    )

    render_diptych(
        "jay_linda_columbus_roots.png",
        "COLUMBUS, OHIO & BEYOND  |  1970s TO 1980s",
        "College Dreams & Family Ties",
        {
            "path": MEDIA / "Paulette, Maye, and Linda Goodwin - 00001046.jpg",
            "cap": "Paulette, Maye & Linda Goodwin",
            "sub": "After sister Paulette entered college, Linda studied at Ohio State",
        },
        {
            "path": MEDIA / "Linda, Brent, and Bryan in Hawaii - brentbryanmomhawaii.jpg",
            "cap": "Linda with Brent & Bryan",
            "sub": "Family travels from their home base in Columbus",
        },
    )

    render_single_feature(
        "granny_zada_1979.png",
        "CHESTER COUNTY, TENNESSEE  |  DECEMBER 1979",
        "Four Generations Around Granny's Stove",
        MEDIA / "granny.png",
        "Zada Smith Goodwin (1895 to 1992)",
        "With great-grandchildren Kevin & Loretta Watson and Brent & Bryan Johnson",
    )

    render_diptych(
        "jay_linda_grandparents.png",
        "COLUMBUS, OHIO & CHELSEA, MICHIGAN  |  THE NEXT GENERATION",
        "Jay & Linda as Grandparents",
        {
            "path": MEDIA / "Jay and Linda Johnson Portrait - 00001068.jpg",
            "cap": "Linda & Jay Johnson",
            "sub": "From West Tennessee classrooms to decades together",
        },
        {
            "path": MEDIA / "Jay Johnson with Sarah and Casey - 00001023.jpg",
            "cap": "Grandpa Jay with Sarah & Casey",
            "sub": "Welcoming the first of seven grandchildren",
        },
    )


if __name__ == "__main__":
    main()
