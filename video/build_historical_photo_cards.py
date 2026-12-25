"""Render 10 full-resolution historical photograph PNGs and matching archival overlays for build_documentary.py."""
import subprocess
import sys
from pathlib import Path

VIDEO_DIR = Path(__file__).resolve().parent
if str(VIDEO_DIR) not in sys.path:
    sys.path.insert(0, str(VIDEO_DIR))

from lib.cairo_cards import (
    CARDS,
    MEDIA,
    build_archival_overlay_svg as build_overlay_svg,
    render_overlay_svg_png,
)

PHOTO_SPECS = [
    {
        "stem": "hist_md_st_james_church_1936",
        "src": "hist_md_st_james_church_1936.jpg",
        "tag": "ANNE ARUNDEL COUNTY, MARYLAND  |  1936 (HABS)",
        "title": "St. James' Parish (Old Herring Creek Church)",
        "subtitle": "Colonial parish where Philip Dowell married Mary Tydings in 1702",
        "line_key": "johnson",
    },
    {
        "stem": "hist_va_belvoir_tobacco_warehouse",
        "src": "hist_va_belvoir_tobacco_warehouse.jpg",
        "tag": "FAIRFAX COUNTY, VIRGINIA  |  C. 1910 TO 1930 (LOC)",
        "title": "Colonial Tidewater Tobacco Warehouse at Belvoir",
        "subtitle": "Potomac River export-tobacco economy of early Virginia and Maryland",
        "line_key": None,
    },
    {
        "stem": "hist_tn_roane_ferry_1940",
        "src": "hist_tn_roane_ferry_1940.jpg",
        "tag": "ROANE COUNTY, TENNESSEE  |  1940 (NARA / TVA)",
        "title": "Rockwood Landing Ferry on the Tennessee River",
        "subtitle": "Crossing the Tennessee River from Roane County toward West Tennessee",
        "line_key": "johnson",
    },
    {
        "stem": "hist_andersonville_prison_1864",
        "src": "hist_andersonville_prison_1864.jpg",
        "tag": "CAMP SUMTER, GEORGIA  |  AUGUST 17, 1864 (A. J. RIDDLE / LOC)",
        "title": "Andersonville Prison Stockade",
        "subtitle": "Photographed three months after Sergeant Wiley Evans died in Grave 848",
        "line_key": "evans",
    },
    {
        "stem": "hist_corinth_depot_1862",
        "src": "hist_corinth_depot_1862.jpg",
        "tag": "CORINTH, MISSISSIPPI  |  SUMMER 1862 (LOC)",
        "title": "Railroad Depot and Tishomingo Hotel",
        "subtitle": "Strategic rail junction where Joseph Moss died 18 days before Shiloh",
        "line_key": "young",
    },
    {
        "stem": "hist_pittsburg_landing_1862",
        "src": "hist_pittsburg_landing_1862.jpg",
        "tag": "TENNESSEE RIVER, TENNESSEE  |  APRIL 1862",
        "title": "Steamboats at Pittsburg Landing (Battle of Shiloh)",
        "subtitle": "Transports Tigress, Universe, and USS Tyler just south of family farms",
        "line_key": None,
    },
    {
        "stem": "hist_tn_valley_cotton_1937",
        "src": "hist_tn_valley_cotton_1937.jpg",
        "tag": "COLBERT COUNTY, ALABAMA  |  NOVEMBER 3, 1937 (NARA / TVA)",
        "title": "Cotton Harvest in the Tennessee River Valley",
        "subtitle": "Regional valley agriculture bordering Hardin, McNairy, and Lauderdale Counties",
        "line_key": None,
    },
    {
        "stem": "hist_tn_methodist_church_1933",
        "src": "hist_tn_methodist_church_1933.jpg",
        "tag": "NEAR LOYSTON, TENNESSEE  |  OCTOBER 29, 1933 (LEWIS HINE / NARA)",
        "title": "Sharps Station Methodist Episcopal Church",
        "subtitle": "Rural Tennessee Methodist congregation leaving Sunday service",
        "line_key": "johnson",
    },
    {
        "stem": "hist_tn_johnsonville_depot_1939",
        "src": "hist_tn_johnsonville_depot_1939.jpg",
        "tag": "HUMPHREYS COUNTY, TENNESSEE  |  1939 (NARA / TVA)",
        "title": "Railroad Depot and Tracks at Johnsonville",
        "subtitle": "Tennessee River valley rail town just north of Decatur County",
        "line_key": None,
    },
    {
        "stem": "hist_parsons_tn_rolling_store_1940",
        "src": "hist_parsons_tn_rolling_store_1940.jpg",
        "tag": "PARSONS, DECATUR COUNTY, TENNESSEE  |  1940 (NARA / TVA)",
        "title": "A. L. Jennings and Son Rolling Store",
        "subtitle": "Decatur County rural life in the year O.C. Johnson married Lucille Evans",
        "line_key": "johnson",
    },
]


LINEAGE_OVERLAY_STEMS = {
    "hist_md_st_james_church_1936",
    "hist_va_belvoir_tobacco_warehouse",
    "hist_tn_roane_ferry_1940",
    "hist_andersonville_prison_1864",
    "hist_corinth_depot_1862",
    "hist_tn_methodist_church_1933",
    "hist_parsons_tn_rolling_store_1940",
}


def main():
    for spec in PHOTO_SPECS:
        src = MEDIA / spec["src"]
        assert src.exists(), f"Missing {src}"
        out_png = CARDS / f"{spec['stem']}.png"
        # Gentle warm sepia-archival tone lift + crisp conversion to PNG for pycairo Ken Burns
        subprocess.run([
            "ffmpeg", "-y", "-i", str(src),
            "-vf", "eq=contrast=1.03:brightness=0.01",
            str(out_png), "-loglevel", "error",
        ], check=True)

        ov_svg = CARDS / f"{spec['stem']}_overlay.svg"
        ov_png = CARDS / f"{spec['stem']}_overlay.png"
        render_overlay_svg_png(
            build_overlay_svg(
                spec["tag"], spec["title"], spec["subtitle"], spec["line_key"],
                suppress_pill=(spec["stem"] in LINEAGE_OVERLAY_STEMS),
            ),
            ov_svg,
            ov_png,
        )
        print(f"Rendered {out_png.name} + {ov_png.name}")


if __name__ == "__main__":
    main()
