"""Render newly integrated family photograph cards for build_documentary.py."""
import subprocess
import sys
from pathlib import Path

VIDEO_DIR = Path(__file__).resolve().parent
if str(VIDEO_DIR) not in sys.path:
    sys.path.insert(0, str(VIDEO_DIR))

from lib.cairo_cards import (
    CARDS,
    MEDIA,
    build_archival_overlay_svg,
    render_diptych,
    render_overlay_svg_png,
)


def build_paul_maye_diptych():
    """Upgrade paul_maye_diptych.png using M386 (Paul & Maye studio portrait) and M338 (Paul & Bryan, Jan 1983)."""
    render_diptych(
        "paul_maye_diptych.png",
        "CHESTER COUNTY, TENNESSEE  |  MARRIED FEBRUARY 9, 1941",
        'Malcolm "Paul" Goodwin & Ruby "Maye" Young',
        {
            "path": MEDIA / "Maye Goodwin Obituary Gallery 12.jpg",
            "cap": "Malcolm Paul & Ruby Maye Goodwin",
            "sub": "1915 to 1986 & 1923 to 2022 · Chester & McNairy Counties",
            "panel_bg": "#361D17",
            "border_col": "#E5B75B",
            "pill": ("MATERNAL · GOODWIN", "#3A2C16", "#E5B75B", "#FCE5B2"),
        },
        {
            "path": MEDIA / "Paul Goodwin and Bryan Johnson with Puppy - Save0003.jpg",
            "cap": "Papaw Paul Goodwin & Young Bryan",
            "sub": "January 1983 · Chester County family visits",
            "panel_bg": "#3D191B",
            "border_col": "#E38472",
            "pill": ("MATERNAL · YOUNG & GOODWIN", "#3D201E", "#E38472", "#FCD5CD"),
        },
        border_alpha=0.48,
        pad_x=26,
        load_prefix="fam_",
    )


def build_jay_linda_grandparents():
    """Upgrade jay_linda_grandparents.png with M346 (Brent & Tori 1992 Wedding Family Group) and M336 (Jay with Sarah & Casey)."""
    render_diptych(
        "jay_linda_grandparents.png",
        "COLUMBUS, OHIO & CHELSEA, MICHIGAN  |  THE NEXT GENERATION",
        "Expanding the Family Across Generations",
        {
            "path": MEDIA / "Brent and Tori Johnson Wedding Family - Save0036.jpg",
            "cap": "Brent & Tori's Wedding Family (June 6, 1992)",
            "sub": "With grandmothers Lucille Johnson & Maye Goodwin, Jay, Linda & Bryan",
        },
        {
            "path": MEDIA / "Jay Johnson with Sarah and Casey - 00001023.jpg",
            "cap": "Grandpa Jay with Sarah & Casey",
            "sub": "Welcoming the first of seven grandchildren",
        },
        border_alpha=0.48,
        pad_x=26,
        load_prefix="fam_",
    )


def build_bryan_two_grandmothers():
    """Render full-bleed Ken Burns photo + archival overlay for M345 (Maye, Bryan, and Lucille, June 7, 1992)."""
    src = MEDIA / "Maye, Bryan, and Lucille Graduation - Save0035.jpg"
    out_png = CARDS / "family_bryan_grandmothers_1992.png"
    # Trim the bottom 8% to remove the orange camera date stamp ("6 7 92").
    subprocess.run([
        "ffmpeg", "-y", "-i", str(src),
        "-vf", "crop=iw:ih*0.92:0:0,scale=2100:-2:flags=lanczos",
        str(out_png), "-loglevel", "error",
    ], check=True)

    svg = build_archival_overlay_svg(
        "FAMILY ARCHIVE  |  JUNE 7, 1992",
        "Maye Goodwin, Bryan Johnson & Lucille Johnson",
        "Both grandmothers whose June 2002 memories open this history",
        plaque_w=820,
    )
    render_overlay_svg_png(
        svg,
        CARDS / "family_bryan_grandmothers_1992_overlay.svg",
        CARDS / "family_bryan_grandmothers_1992_overlay.png",
    )
    print("Rendered family_bryan_grandmothers_1992.png + overlay")


def main():
    build_paul_maye_diptych()
    build_jay_linda_grandparents()
    build_bryan_two_grandmothers()


if __name__ == "__main__":
    main()
