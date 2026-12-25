"""Render framed archival documentary cards for Jay & Linda Johnson's chapter."""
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
    draw_base_frame,
    draw_matted_photo,
    render_diptych,
)


def render_single_feature(out_name: str, eyebrow: str, title: str, img_path: Path, caption: str, subcaption: str):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    draw_base_frame(ctx, eyebrow, title)

    box_w = 1140
    box_h = 720
    box_x = (W - box_w) / 2
    box_y = 198
    draw_matted_photo(ctx, img_path, box_x, box_y, box_w, box_h, caption, subcaption)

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
    # Note: jay_linda_grandparents.png is built by build_family_photo_cards.py.


if __name__ == "__main__":
    main()
