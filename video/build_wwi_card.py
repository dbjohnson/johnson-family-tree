"""Render the 4-panel archival WWI Draft Registration Cards slide for Ch 10B2."""
import subprocess
import sys
from pathlib import Path
import cairo

VIDEO_DIR = Path(__file__).resolve().parent
if str(VIDEO_DIR) not in sys.path:
    sys.path.insert(0, str(VIDEO_DIR))

from lib.cairo_cards import (
    CARDS,
    H,
    LINES,
    MEDIA,
    TMP,
    W,
    draw_base_frame,
    draw_centered_text,
    draw_line_pill,
    draw_matted_scan,
    draw_rounded_rect,
    hex_rgb,
)


def load_cropped_card(src_jpg: Path, crop_box: tuple[int, int, int, int], tag: str) -> cairo.ImageSurface:
    TMP.mkdir(parents=True, exist_ok=True)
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
    draw_base_frame(
        ctx,
        "ACT IV   |   WORLD WAR I DRAFT REGISTRATIONS (1917 TO 1918)",
        "World War I Draft Cards Across All Four Branches",
        border_width=1.5,
        eyebrow_size=17,
        eyebrow_y=94,
        title_size=46,
        title_y=152,
        rule_x0=560,
        rule_x1=1360,
        rule_y=174,
        rule_alpha=0.36,
    )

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
        draw_line_pill(ctx, p["key"], cx, panel_y + 18, centered=True, pill_h=25, text_dy=16.8)

        # Cropped front draft card
        im = load_cropped_card(p["src"], p["crop"], p["tag"])
        draw_matted_scan(
            ctx,
            im,
            px + 23,
            panel_y + 56,
            panel_w - 46,
            468,
            mat=7,
            mat_hex="#F2EAD9",
            shadow_alpha=0.35,
            shadow_dx=-5,
            shadow_dy=-4,
            shadow_pad=14,
        )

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
