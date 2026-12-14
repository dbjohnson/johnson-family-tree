"""Render 10 full-resolution historical photograph PNGs and matching archival overlays for build_documentary.py."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MEDIA = ROOT / "media"
CARDS = ROOT / "video" / "cards"

W_OUT, H_OUT = 1920, 1080

LINE_STYLES = {
    "johnson": ("PATERNAL · JOHNSON", "#1A362B", "#68C49C", "#BCF2DA"),
    "evans":   ("PATERNAL · EVANS",   "#192F40", "#6CB5DF", "#C5E8FC"),
    "goodwin": ("MATERNAL · GOODWIN", "#3A2C16", "#E5B75B", "#FCE5B2"),
    "young":   ("MATERNAL · YOUNG",   "#3D201E", "#E38472", "#FCD5CD"),
}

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


def esc_xml(s: str) -> str:
    return (
        s.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


LINEAGE_OVERLAY_STEMS = {
    "hist_md_st_james_church_1936",
    "hist_va_belvoir_tobacco_warehouse",
    "hist_tn_roane_ferry_1940",
    "hist_andersonville_prison_1864",
    "hist_corinth_depot_1862",
    "hist_tn_methodist_church_1933",
    "hist_parsons_tn_rolling_store_1940",
}


def build_overlay_svg(tag: str, title: str, subtitle: str, line_key: str | None, suppress_pill: bool = False) -> str:
    plaque_w = max(620, min(1160, 76 + max(len(title) * 15, len(subtitle) * 10, len(tag) * 11)))
    stroke_col = "#C9B382"
    accent_bar = ""
    pill_svg = ""
    if line_key and line_key in LINE_STYLES:
        label, bg, border, fg = LINE_STYLES[line_key]
        stroke_col = border
        accent_bar = f'<rect x="0" y="10" width="6" height="84" rx="3" fill="{border}"/>'
        if not suppress_pill:
            pw = int(round(len(label) * 9.6 + 34))
            px = W_OUT - 56 - pw
            pill_svg = (
                f'  <g transform="translate({px}, 58)">'
                f'<rect x="0" y="0" width="{pw}" height="28" rx="14" fill="{bg}" stroke="{border}" stroke-width="1.3"/>'
                f'<circle cx="13" cy="14" r="4" fill="{border}"/>'
                f'<text x="24" y="18.5" font-family="Noto Sans" font-size="12" font-weight="700" letter-spacing="1.0" fill="{fg}">{esc_xml(label)}</text>'
                f"</g>"
            )
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{W_OUT}" height="{H_OUT}" viewBox="0 0 {W_OUT} {H_OUT}">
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
  <rect width="{W_OUT}" height="{H_OUT}" fill="url(#vig)"/>
  <rect x="0" y="860" width="{W_OUT}" height="220" fill="url(#botGrad)"/>
  <rect x="28" y="28" width="{W_OUT - 56}" height="{H_OUT - 56}" fill="none" stroke="#DFCFA9" stroke-opacity="0.22" stroke-width="1.5"/>
  <g transform="translate(56, 52)">
    <rect x="0" y="0" width="{plaque_w}" height="104" rx="10" fill="#221014" fill-opacity="0.88" stroke="{stroke_col}" stroke-opacity="0.54" stroke-width="1.3"/>
    {accent_bar}
    <text x="26" y="30" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.2" fill="#D5BA82">{esc_xml(tag)}</text>
    <text x="26" y="62" font-family="Liberation Serif" font-size="27" font-weight="700" fill="#FAF6EE">{esc_xml(title)}</text>
    <text x="26" y="86" font-family="Liberation Serif" font-size="18" font-style="italic" fill="#D8CFBE">{esc_xml(subtitle)}</text>
  </g>
{pill_svg}
</svg>
"""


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
        ov_svg.write_text(
            build_overlay_svg(
                spec["tag"], spec["title"], spec["subtitle"], spec["line_key"],
                suppress_pill=(spec["stem"] in LINEAGE_OVERLAY_STEMS),
            ),
            encoding="utf-8",
        )
        subprocess.run(["rsvg-convert", "-w", str(W_OUT), "-h", str(H_OUT), str(ov_svg), "-o", str(ov_png)], check=True)
        print(f"Rendered {out_png.name} + {ov_png.name}")


if __name__ == "__main__":
    main()
