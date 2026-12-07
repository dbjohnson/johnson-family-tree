"""Render new primary-source documentary cards and patch Maye's 2022 death date on existing collages."""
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


def draw_line_pill(ctx: cairo.Context, line_key: str, x: float, y: float, centered: bool = False):
    label, bg, border, fg, _ = LINES[line_key]
    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(12.0)
    ext = ctx.text_extents(label)
    pill_h = 26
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
    ctx.move_to(px + 24, y + 17.5)
    ctx.show_text(label)
    return pill_w


def load_surface(img_path: Path, max_dim: int = 1800) -> cairo.ImageSurface:
    out_png = TMP / f"{img_path.stem}_s{max_dim}.png"
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(img_path),
            "-vf", f"scale='min({max_dim},iw)':'min({max_dim},ih)':force_original_aspect_ratio=decrease",
            str(out_png), "-loglevel", "error",
        ],
        check=True,
    )
    return cairo.ImageSurface.create_from_png(str(out_png))


def draw_base_frame(ctx: cairo.Context, eyebrow: str, title: str):
    ctx.set_source_rgb(*hex_rgb("#241115"))
    ctx.paint()

    ctx.set_source_rgba(*hex_rgb("#C9B382"), 0.34)
    ctx.set_line_width(1.5)
    ctx.rectangle(32, 32, W - 64, H - 64)
    ctx.stroke()

    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(17)
    ctx.set_source_rgb(*hex_rgb("#D5BA82"))
    draw_centered_text(ctx, eyebrow.upper(), W / 2, 94)

    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(45)
    ctx.set_source_rgb(*hex_rgb("#FAF6EE"))
    draw_centered_text(ctx, title, W / 2, 150)

    ctx.set_source_rgba(*hex_rgb("#C9B382"), 0.36)
    ctx.set_line_width(1.3)
    ctx.move_to(560, 172)
    ctx.line_to(1360, 172)
    ctx.stroke()


def draw_matted_scan(ctx: cairo.Context, im: cairo.ImageSurface, bx: float, by: float, bw: float, bh: float):
    iw, ih = im.get_width(), im.get_height()
    scale = min(bw / iw, bh / ih)
    dw, dh = iw * scale, ih * scale
    px = bx + (bw - dw) / 2
    py = by + (bh - dh) / 2

    ctx.set_source_rgba(0, 0, 0, 0.38)
    ctx.rectangle(px - 6, py - 5, dw + 16, dh + 16)
    ctx.fill()

    mat = 8
    ctx.set_source_rgb(*hex_rgb("#F4EEE0"))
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


def build_harwell_smith_1860_card():
    """Act II card: 1860 Hardin County census breakthrough (M355) for Federic Harwell & Federic L. Smith."""
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    draw_base_frame(
        ctx,
        "ACT II   |   1860 U.S. FEDERAL CENSUS · HARDIN COUNTY, TENNESSEE",
        "Breaking the Harwell & Smith Brick Wall",
    )

    # Left panel: framed 1860 census scan (M355)
    lx, ly, lw, lh = 96, 198, 720, 690
    draw_rounded_rect(ctx, lx, ly, lw, lh, 14)
    ctx.set_source_rgb(*hex_rgb("#31171D"))
    ctx.fill_preserve()
    ctx.set_source_rgba(*hex_rgb("#E5B75B"), 0.45)
    ctx.set_line_width(1.4)
    ctx.stroke()

    im = load_surface(MEDIA / "sh_federic_l_smith_1860_census_hardin_tn.jpg", 1800)
    draw_matted_scan(ctx, im, lx + 26, ly + 24, lw - 52, lh - 74)

    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(15.5)
    ctx.set_source_rgb(*hex_rgb("#D5C8AE"))
    draw_centered_text(ctx, "Sept. 29, 1860 · Civil District 13 (Saltillo), Hardin County, p. 216", lx + lw / 2, ly + lh - 18)

    # Right panel: structured archival proof
    rx, ry, rw, rh = 848, 198, 976, 690
    draw_rounded_rect(ctx, rx, ry, rw, rh, 14)
    ctx.set_source_rgb(*hex_rgb("#361D17"))
    ctx.fill_preserve()
    ctx.set_source_rgba(*hex_rgb("#E5B75B"), 0.55)
    ctx.set_line_width(1.4)
    ctx.stroke()

    # Gold left accent bar
    draw_rounded_rect(ctx, rx, ry + 14, 6, rh - 28, 3)
    ctx.set_source_rgb(*hex_rgb("#E5B75B"))
    ctx.fill()

    draw_line_pill(ctx, "goodwin", rx + 36, ry + 28)

    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(14.5)
    ctx.set_source_rgb(*hex_rgb("#D5BA82"))
    ctx.move_to(rx + 36, ry + 90)
    ctx.show_text("VIRGINIA TO IREDELL COUNTY, NC TO GILES & HARDIN COUNTIES, TN")

    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(31)
    ctx.set_source_rgb(*hex_rgb("#FAF6EE"))
    ctx.move_to(rx + 36, ry + 132)
    ctx.show_text("Dwelling 1475: Federic Harwell & Dosiann Smith")

    ctx.set_source_rgba(*hex_rgb("#C9B382"), 0.30)
    ctx.set_line_width(1.2)
    ctx.move_to(rx + 36, ry + 154)
    ctx.line_to(rx + rw - 36, ry + 154)
    ctx.stroke()

    bullets = [
        (
            "The Migration Trail (1745 to 1860)",
            [
                "Ambrose Harwell left Brunswick County, VA for Iredell County, NC.",
                "His son Samuel moved to Giles County, TN by 1820; grandson Frederick",
                "\"Federic\" Harwell brought eleven children west to Saltillo before 1860.",
            ],
        ),
        (
            "What Dwelling 1475 Proved on September 29, 1860",
            [
                "Living under Federic and Nancy Harwell's roof was daughter Theadocia",
                "Ann \"Dosiann\" Smith (age 33, weaver) with Federic L. Smith (age 4)",
                "and Martha C. Smith (age 2), matching the \"FEDRICK L.\" headstone.",
            ],
        ),
        (
            "Probate & Deed Confirmation (1871 to 1880)",
            [
                "After Federic died before January 1871, Hardin County set aside",
                "Nancy Harwell's 69-acre widow's dower (Feb. 6, 1871); Docia signed",
                "the April 8, 1873 heirs' deed alone, and Nancy lived with Martha in 1880.",
            ],
        ),
    ]

    cy = ry + 198
    for heading, lines in bullets:
        ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(23.5)
        ctx.set_source_rgb(*hex_rgb("#F2E4C6"))
        ctx.move_to(rx + 36, cy)
        ctx.show_text(heading)
        cy += 32

        ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
        ctx.set_font_size(19)
        ctx.set_source_rgb(*hex_rgb("#E2DCD0"))
        for ln in lines:
            ctx.move_to(rx + 36, cy)
            ctx.show_text(ln)
            cy += 29
        cy += 24

    out_path = CARDS / "harwell_smith_1860_card.png"
    surf.write_to_png(str(out_path))
    print(f"Rendered {out_path.name}")


def build_harwell_wills_card():
    """Act III card: 1745 Ambrose Jackson will (M359) & 1802 Ambrose Harwell / 1805 Lemuel Harwell wills (M358)."""
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    draw_base_frame(
        ctx,
        "ACT III   |   1745 VIRGINIA & 1802 NORTH CAROLINA WILL BOOKS",
        "Four Generations on the Jackson & Harwell Line",
    )

    panels = [
        {
            "img": MEDIA / "sh_ambrose_jackson_1745_will_p1_brunswick_va.jpg",
            "pill": "goodwin",
            "eyebrow": "BRUNSWICK COUNTY, VIRGINIA · JUNE 14, 1745",
            "title": "Ambrose Jackson Sr. Will (Book 2, p. 109)",
            "line1": "Bequeathed two enslaved people named Bango and Beck",
            "line2": "and named daughter Anne Harwell, wife of Samuel \"Little Sam\" Harwell.",
        },
        {
            "img": MEDIA / "sh_ambrose_harwell_1802_will_iredell_nc.jpg",
            "pill": "goodwin",
            "eyebrow": "IREDELL COUNTY, NORTH CAROLINA · 1802 & 1805",
            "title": "Ambrose Harwell (1802) Above Brother Lemuel (1805)",
            "line1": "Ambrose lent Tim and Jeffery to wife Margaret; directly below,",
            "line2": "brother Lemuel freed Moll to \"be not a slave to no person.\"",
        },
    ]

    pw = 842
    ph = 696
    gap = 44
    start_x = (W - (2 * pw + gap)) / 2
    py = 196

    for idx, p in enumerate(panels):
        px = start_x + idx * (pw + gap)
        draw_rounded_rect(ctx, px, py, pw, ph, 14)
        ctx.set_source_rgb(*hex_rgb("#361D17"))
        ctx.fill_preserve()
        ctx.set_source_rgba(*hex_rgb("#E5B75B"), 0.52)
        ctx.set_line_width(1.4)
        ctx.stroke()

        draw_rounded_rect(ctx, px + 18, py, pw - 36, 5, 2.5)
        ctx.set_source_rgb(*hex_rgb("#E5B75B"))
        ctx.fill()

        draw_line_pill(ctx, p["pill"], px + 26, py + 18)
        ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(13)
        ctx.set_source_rgb(*hex_rgb("#D5BA82"))
        ctx.move_to(px + 258, py + 36)
        ctx.show_text(p["eyebrow"])

        im = load_surface(p["img"], 1600)
        draw_matted_scan(ctx, im, px + 28, py + 58, pw - 56, 488)

        cx = px + pw / 2
        ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(24.5)
        ctx.set_source_rgb(*hex_rgb("#FAF6EE"))
        draw_centered_text(ctx, p["title"], cx, py + 592)

        ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
        ctx.set_font_size(17.5)
        ctx.set_source_rgb(*hex_rgb("#E2DCD0"))
        draw_centered_text(ctx, p["line1"], cx, py + 628)

        ctx.set_source_rgb(*hex_rgb("#C9C3B6"))
        draw_centered_text(ctx, p["line2"], cx, py + 656)

    out_path = CARDS / "harwell_wills_card.png"
    surf.write_to_png(str(out_path))
    print(f"Rendered {out_path.name}")


def build_holley_bishop_1890_card():
    """Act III card: 1890 Chester County Special Schedule (M296) & 1866 Pension Index Card (M295)."""
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    draw_base_frame(
        ctx,
        "ACT III   |   JUNE 1890 CHESTER COUNTY SPECIAL SCHEDULE & 1866 PENSION CARD",
        "A House Divided on One Handwritten Page",
    )

    # Left panel: M296 (portrait schedule, 2187x2940)
    lx, ly, lw, lh = 96, 196, 760, 696
    draw_rounded_rect(ctx, lx, ly, lw, lh, 14)
    ctx.set_source_rgb(*hex_rgb("#31171D"))
    ctx.fill_preserve()
    ctx.set_source_rgba(*hex_rgb("#E0A88A"), 0.52)
    ctx.set_line_width(1.4)
    ctx.stroke()

    draw_line_pill(ctx, "young", lx + 26, ly + 18)
    draw_line_pill(ctx, "goodwin", lx + 236, ly + 18)

    im_1890 = load_surface(MEDIA / "sh_sophia_holley_1890_union_vet_widow.jpg", 1800)
    draw_matted_scan(ctx, im_1890, lx + 26, ly + 56, lw - 52, 540)

    cx_l = lx + lw / 2
    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(23)
    ctx.set_source_rgb(*hex_rgb("#FAF6EE"))
    draw_centered_text(ctx, "June 1890 Special Schedule · Chester County, TN", cx_l, ly + 634)

    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(16.5)
    ctx.set_source_rgb(*hex_rgb("#E2DCD0"))
    draw_centered_text(ctx, "Line 3 (crossed out): Mary J. Bishop (CSA)  ·  Line 8: Sophia Holley (USA)", cx_l, ly + 664)

    # Right top panel: M295 (landscape 1866 pension card)
    rx, ry, rw = 888, 196, 936
    top_h = 408
    draw_rounded_rect(ctx, rx, ry, rw, top_h, 14)
    ctx.set_source_rgb(*hex_rgb("#3D191B"))
    ctx.fill_preserve()
    ctx.set_source_rgba(*hex_rgb("#E38472"), 0.52)
    ctx.set_line_width(1.4)
    ctx.stroke()

    draw_line_pill(ctx, "young", rx + 26, ry + 18)
    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(13)
    ctx.set_source_rgb(*hex_rgb("#D5BA82"))
    ctx.move_to(rx + 240, ry + 36)
    ctx.show_text("OCTOBER 4, 1866 · FEDERAL WIDOW'S PENSION INDEX")

    im_1866 = load_surface(MEDIA / "sh_thomas_r_holley_1866_cw_pension_index.jpg", 1400)
    draw_matted_scan(ctx, im_1866, rx + 40, ry + 54, rw - 80, 290)

    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(16.5)
    ctx.set_source_rgb(*hex_rgb("#E2DCD0"))
    draw_centered_text(ctx, "Thomas R. Holley (Co. C, 6th TN Cavalry, USA) · Widow Sophia Holley · Cert. #145088", rx + rw / 2, ry + 382)

    # Right bottom panel: synthesis of the two lines on one page
    by = ry + top_h + 24
    bh = 696 - top_h - 24
    draw_rounded_rect(ctx, rx, by, rw, bh, 14)
    ctx.set_source_rgb(*hex_rgb("#2A161A"))
    ctx.fill_preserve()
    ctx.set_source_rgba(*hex_rgb("#C9B382"), 0.45)
    ctx.set_line_width(1.4)
    ctx.stroke()

    ctx.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(26)
    ctx.set_source_rgb(*hex_rgb("#F2E4C6"))
    ctx.move_to(rx + 34, by + 48)
    ctx.show_text("Both Halves of Linda's Civil War Ancestry on One Sheet")

    ctx.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(18.5)
    ctx.set_source_rgb(*hex_rgb("#E2DCD0"))
    ctx.move_to(rx + 34, by + 92)
    ctx.show_text("•  Line 8 (Union): Sophia Bennett Holley drew federal pension Cert. #145088")
    ctx.move_to(rx + 34, by + 122)
    ctx.show_text("   after husband Thomas R. Holley died in Union cavalry service in 1864.")

    ctx.move_to(rx + 34, by + 166)
    ctx.show_text("•  Line 3 (Confederate): Enumerators listed Mary Jane Sewell Bishop, widow of")
    ctx.move_to(rx + 34, by + 196)
    ctx.show_text("   William Marshall Bishop (21st TN Cavalry, CSA), then crossed out the line")
    ctx.move_to(rx + 34, by + 226)
    ctx.show_text("   because the federal schedule excluded Confederate veterans.")

    out_path = CARDS / "holley_bishop_1890_card.png"
    surf.write_to_png(str(out_path))
    print(f"Rendered {out_path.name}")


def patch_maye_death_year():
    """Patch Ruby Maye Young's death year from 2015 -> 2022 on four_lines_mosaic.png and paul_maye_diptych.png."""
    # 1. four_lines_mosaic.png: 4th panel is rightmost card (x ~ 1396..1766, subtitle y ~ 808)
    p1 = CARDS / "four_lines_mosaic.png"
    im1 = cairo.ImageSurface.create_from_png(str(p1))
    s1 = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c1 = cairo.Context(s1)
    c1.set_source_surface(im1, 0, 0)
    c1.paint()

    # Sample exact background color of the 4th card panel (#3D191B) from pixel (1430, 810)
    # Using exact #3D191B verified on the card
    c1.set_source_rgb(*hex_rgb("#3D191B"))
    c1.rectangle(1418, 794, 326, 32)
    c1.fill()

    c1.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    c1.set_font_size(17.5)
    c1.set_source_rgb(*hex_rgb("#C9C2B4"))
    draw_centered_text(c1, "1923 to 2022 · McNairy Co., TN", 1581, 815)
    s1.write_to_png(str(p1))
    print("Patched four_lines_mosaic.png (1923 to 2022)")

    # 2. paul_maye_diptych.png: right panel center ~ 1295, subtitle y ~ 872
    p2 = CARDS / "paul_maye_diptych.png"
    im2 = cairo.ImageSurface.create_from_png(str(p2))
    s2 = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c2 = cairo.Context(s2)
    c2.set_source_surface(im2, 0, 0)
    c2.paint()

    c2.set_source_rgb(*hex_rgb("#3D191B"))
    c2.rectangle(1030, 850, 530, 34)
    c2.fill()

    c2.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    c2.set_font_size(18.0)
    c2.set_source_rgb(*hex_rgb("#C9C2B4"))
    draw_centered_text(c2, "1923 to 2022 · McNairy & Chester Counties", 1295, 873)
    s2.write_to_png(str(p2))
    print("Patched paul_maye_diptych.png (1923 to 2022)")


def main():
    build_harwell_smith_1860_card()
    build_harwell_wills_card()
    build_holley_bishop_1890_card()
    patch_maye_death_year()


if __name__ == "__main__":
    main()
