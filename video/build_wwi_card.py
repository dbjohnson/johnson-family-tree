"""Render the 4-panel archival WWI Draft Registration Cards slide for Ch 10B2."""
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

LINES = {
    "johnson": ("PATERNAL · JOHNSON", "#1A362B", "#68C49C", "#BCF2DA", "#36161E"),
    "evans":   ("PATERNAL · EVANS",   "#192F40", "#6CB5DF", "#C5E8FC", "#2D1623"),
    "goodwin": ("MATERNAL · GOODWIN", "#3A2C16", "#E5B75B", "#FCE5B2", "#361D17"),
    "young":   ("MATERNAL · YOUNG",   "#3D201E", "#E38472", "#FCD5CD", "#3D191B"),
}


def hex_rgb(h: str):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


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


def draw_line_pill(ctx: cairo.Context, line_key: str, cx: float, y: float):
    label, bg, border, fg, _ = LINES[line_key]
    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(12.0)
    ext = ctx.text_extents(label)
    pill_h = 25
    pill_w = ext.width + 38
    px = cx - pill_w / 2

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
    ctx.move_to(px + 24, y + 16.8)
    ctx.show_text(label)


def load_cropped_card(src_jpg: Path, crop_box: tuple[int, int, int, int], tag: str) -> cairo.ImageSurface:
    x0, y0, cw, ch = crop_box
    out_png = TMP / f"wwi_crop_{tag}.png"
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(src_jpg),
            "-vf", f"crop={cw}:{ch}:{x0}:{y0},eq=contrast=1.08:brightness=0.02",
            str(out_png), "-loglevel", "error",
        ],
        check=True,
    )
    return cairo.ImageSurface.create_from_png(str(out_png))


def build_wwi_draft_cards():
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)

    # Background & gold frame
    ctx.set_source_rgb(*hex_rgb("#241115"))
    ctx.paint()
    ctx.set_source_rgba(*hex_rgb("#C9B382"), 0.34)
    ctx.set_line_width(1.5)
    ctx.rectangle(32, 32, W - 64, H - 64)
    ctx.stroke()

    # Eyebrow & title
    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(17)
    ctx.set_source_rgb(*hex_rgb("#D5BA82"))
    draw_centered_text(ctx, "ACT IV   |   WORLD WAR I DRAFT REGISTRATIONS (1917 TO 1918)", W / 2, 94)

    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(46)
    ctx.set_source_rgb(*hex_rgb("#FAF6EE"))
    draw_centered_text(ctx, "All Four Great-Grandfathers Register for the Draft", W / 2, 152)

    ctx.set_source_rgba(*hex_rgb("#C9B382"), 0.36)
    ctx.set_line_width(1.3)
    ctx.move_to(560, 174)
    ctx.line_to(1360, 174)
    ctx.stroke()

    panels = [
        {
            "key": "johnson",
            "src": MEDIA / "005152393_00920.jpg",
            "crop": (38, 18, 632, 812),
            "tag": "floyd",
            "name": "Floyd Johnson (Age 18)",
            "line1": "Bath Springs, Decatur County, TN",
            "line2": "September 12, 1918 · Farmer (wife Maynard)",
        },
        {
            "key": "evans",
            "src": MEDIA / "005152393_00521.jpg",
            "crop": (38, 24, 632, 810),
            "tag": "clint",
            "name": "Clint Columbus Evans (Age 38)",
            "line1": "Darden, Decatur County, TN",
            "line2": "September 12, 1918 · Farmer (wife Lina)",
        },
        {
            "key": "goodwin",
            "src": MEDIA / "wwi_draft_I11_robert_taylor_goodwin.jpg",
            "crop": (38, 70, 638, 836),
            "tag": "robert",
            "name": "Robert Taylor Goodwin (Age 27)",
            "line1": "Enville, Chester County, TN",
            "line2": "June 5, 1917 · Farmer (wife & 1 child)",
        },
        {
            "key": "young",
            "src": MEDIA / "005152451_05496.jpg",
            "crop": (24, 21, 654, 818),
            "tag": "hugh",
            "name": "Hugh Calvin Young (Age 29)",
            "line1": "Finger, McNairy County, TN",
            "line2": "June 5, 1917 · Farmer (wife & 3 children)",
        },
    ]

    panel_w = 420
    panel_h = 656
    gap = 22
    start_x = (W - (4 * panel_w + 3 * gap)) / 2
    panel_y = 200

    for idx, p in enumerate(panels):
        px = start_x + idx * (panel_w + gap)
        cx = px + panel_w / 2
        _, _, border_hex, _, tint_hex = LINES[p["key"]]

        # Card panel
        draw_rounded_rect(ctx, px, panel_y, panel_w, panel_h, 14)
        ctx.set_source_rgb(*hex_rgb(tint_hex))
        ctx.fill_preserve()
        ctx.set_source_rgba(*hex_rgb(border_hex), 0.55)
        ctx.set_line_width(1.4)
        ctx.stroke()

        # Top colored accent bar inside card
        draw_rounded_rect(ctx, px + 16, panel_y, panel_w - 32, 5, 2.5)
        ctx.set_source_rgb(*hex_rgb(border_hex))
        ctx.fill()

        # Line pill
        draw_line_pill(ctx, p["key"], cx, panel_y + 18)

        # Cropped front draft card
        im = load_cropped_card(p["src"], p["crop"], p["tag"])
        iw, ih = im.get_width(), im.get_height()
        max_w = panel_w - 46
        max_h = 468
        scale = min(max_w / iw, max_h / ih)
        dw, dh = iw * scale, ih * scale
        ix = cx - dw / 2
        iy = panel_y + 56 + (max_h - dh) / 2

        # Soft drop shadow
        ctx.set_source_rgba(0, 0, 0, 0.35)
        ctx.rectangle(ix - 5, iy - 4, dw + 14, dh + 14)
        ctx.fill()

        # Warm archival mat
        mat = 7
        ctx.set_source_rgb(*hex_rgb("#F2EAD9"))
        ctx.rectangle(ix - mat, iy - mat, dw + 2 * mat, dh + 2 * mat)
        ctx.fill()

        # Draw crisp scanned card
        ctx.save()
        ctx.translate(ix, iy)
        ctx.scale(scale, scale)
        pat = cairo.SurfacePattern(im)
        pat.set_filter(cairo.FILTER_BEST)
        ctx.set_source(pat)
        ctx.rectangle(0, 0, iw, ih)
        ctx.fill()
        ctx.restore()

        # Captions below card
        cap_y = panel_y + 560
        ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(21.5)
        ctx.set_source_rgb(*hex_rgb("#FAF6EE"))
        draw_centered_text(ctx, p["name"], cx, cap_y)

        ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
        ctx.set_font_size(15.5)
        ctx.set_source_rgb(*hex_rgb("#E2DCD0"))
        draw_centered_text(ctx, p["line1"], cx, cap_y + 29)

        ctx.set_font_size(14.5)
        ctx.set_source_rgb(*hex_rgb("#C9C3B6"))
        draw_centered_text(ctx, p["line2"], cx, cap_y + 54)

    out_path = CARDS / "wwi_draft_cards.png"
    surf.write_to_png(str(out_path))
    print(f"Rendered {out_path.name}")


if __name__ == "__main__":
    build_wwi_draft_cards()
