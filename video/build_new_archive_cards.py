"""Render new primary-source documentary cards and patch Maye's 2022 death date on four_lines_mosaic.png."""
import sys
from pathlib import Path
import cairo

VIDEO_DIR = Path(__file__).resolve().parent
if str(VIDEO_DIR) not in sys.path:
    sys.path.insert(0, str(VIDEO_DIR))

from lib.cairo_cards import (
    CARDS,
    H,
    MEDIA,
    W,
    draw_base_frame as _draw_base_frame,
    draw_centered_text,
    draw_line_pill,
    draw_matted_scan,
    draw_rounded_rect,
    hex_rgb,
    load_surface,
)


def draw_base_frame(ctx: cairo.Context, eyebrow: str, title: str):
    _draw_base_frame(
        ctx,
        eyebrow,
        title,
        border_width=1.5,
        eyebrow_size=17,
        eyebrow_y=94,
        title_size=45,
        title_y=150,
        rule_x0=560,
        rule_x1=1360,
        rule_y=172,
        rule_alpha=0.36,
    )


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
    ctx.show_text("Frederick Harwell and his grandson Frederick Smith")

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
                "Living under Frederick and Nancy Harwell's roof was daughter Theadocia",
                "Ann \"Dosiann\" Smith (age 33, weaver) with Frederick L. Smith (age 4)",
                "and Martha C. Smith (age 2), matching the \"FEDRICK L.\" headstone.",
            ],
        ),
        (
            "Probate & Deed Confirmation (1871 to 1880)",
            [
                "After Frederick died before January 1871, Hardin County set aside",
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
    draw_centered_text(ctx, "Line 3, Mary Bishop, crossed out. Line 8, Sophia Holley, 7th Cavalry.", cx_l, ly + 664)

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
    draw_centered_text(ctx, "Pension index, Thomas Holley, Co. C, 6th TN Cavalry. Widow Sophia Holley.", rx + rw / 2, ry + 382)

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
    ctx.show_text("Two widows in Chester County")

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
    """Patch Ruby Maye Young's death year from 2015 -> 2022 on four_lines_mosaic.png.

    paul_maye_diptych.png is built directly with the 2022 date by build_family_photo_cards.py.
    """
    p1 = CARDS / "four_lines_mosaic.png"
    im1 = cairo.ImageSurface.create_from_png(str(p1))
    s1 = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c1 = cairo.Context(s1)
    c1.set_source_surface(im1, 0, 0)
    c1.paint()

    c1.set_source_rgb(*hex_rgb("#3D191B"))
    c1.rectangle(1418, 794, 326, 32)
    c1.fill()

    c1.select_font_face("Noto Sans", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    c1.set_font_size(17.5)
    c1.set_source_rgb(*hex_rgb("#C9C2B4"))
    draw_centered_text(c1, "1923 to 2022 · McNairy Co., TN", 1581, 815)
    s1.write_to_png(str(p1))
    print("Patched four_lines_mosaic.png (1923 to 2022)")


def main():
    build_harwell_smith_1860_card()
    build_harwell_wills_card()
    build_holley_bishop_1890_card()
    patch_maye_death_year()


if __name__ == "__main__":
    main()
