"""Fix the 3 card-level audit defects from #45:
1. Crop clipped top caption ('ashears, born May 20, 1731') off roane_headstone.png cleanly.
2. Qualify 'Mary Richford' wording on chesapeake_bible.png to match narration uncertainty.
3. Build evans_hays_nc_tn_card.png to replace off-topic 1940 oc_lucille_diptych.png in Ch 06.
"""
import base64
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MEDIA = ROOT / "media"
CARDS = ROOT / "video" / "cards"
W_OUT, H_OUT = 1920, 1080


def render_svg(svg: str, out_png: Path):
    svg_path = out_png.with_suffix(".svg")
    svg_path.write_text(svg, encoding="utf-8")
    subprocess.run(
        ["rsvg-convert", "-w", str(W_OUT), "-h", str(H_OUT), str(svg_path), "-o", str(out_png)],
        check=True,
    )
    svg_path.unlink(missing_ok=True)


def fix_roane_headstone():
    """Crop inner headstone photograph cleanly (removing top book caption strip and corners) and re-frame at 1920x1080."""
    src = CARDS / "roane_headstone.png"
    backup = ROOT / ".cache" / "video_build" / "roane_headstone_orig.png"
    backup.parent.mkdir(parents=True, exist_ok=True)
    if not backup.exists():
        backup.write_bytes(src.read_bytes())

    # Inside 2400x1350 orig frame: stone photo lives cleanly inside x=890..1536 (w=646), y=312..1136 (h=824)
    # (completely below the white book caption strip and photo-corner triangles)
    crop_tmp = ROOT / ".cache" / "video_build" / "roane_headstone_clean_crop.png"
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", str(backup),
            "-vf", "crop=644:820:892:314",
            str(crop_tmp),
        ],
        check=True,
    )
    # Build blurred dark archival background + crisp ivory-bordered center portrait at 2400x1350 (for zoom_in headroom)
    out_tmp = ROOT / ".cache" / "video_build" / "roane_headstone_fixed.png"
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", str(crop_tmp),
            "-filter_complex",
            "[0:v]split=2[bg][fg];"
            "[bg]scale=2400:1350:force_original_aspect_ratio=increase,crop=2400:1350,"
            "boxblur=32:5,eq=brightness=-0.34:saturation=0.55[bg2];"
            "[fg]scale=-2:1040:flags=lanczos,pad=iw+24:ih+24:12:12:color=#EFE7D6[fg2];"
            "[bg2][fg2]overlay=(W-w)/2:(H-h)/2-18[out]",
            "-map", "[out]", "-frames:v", "1", str(out_tmp),
        ],
        check=True,
    )
    src.write_bytes(out_tmp.read_bytes())
    print("Rebuilt cleanly cropped roane_headstone.png")


def fix_chesapeake_bible():
    """Rebuild chesapeake_bible.png with qualified Mary Richford wording matching narration."""
    bible_b64 = base64.b64encode((MEDIA / "Brashear Family Bible.jpg").read_bytes()).decode("ascii")
    svg = f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{W_OUT}" height="{H_OUT}" viewBox="0 0 {W_OUT} {H_OUT}">
  <defs>
    <radialGradient id="bg" cx="50%" cy="46%" r="72%">
      <stop offset="0%" stop-color="#2D1519"/>
      <stop offset="100%" stop-color="#190B0E"/>
    </radialGradient>
  </defs>
  <rect width="{W_OUT}" height="{H_OUT}" fill="url(#bg)"/>
  <rect x="28" y="28" width="1864" height="1024" fill="none" stroke="#C9B382" stroke-opacity="0.26" stroke-width="1.5"/>

  <!-- Top-right line pill -->
  <g transform="translate(1646, 56)">
    <rect width="212" height="28" rx="14" fill="#1A362B" stroke="#68C49C" stroke-width="1.3"/>
    <circle cx="13" cy="14" r="4" fill="#68C49C"/>
    <text x="24" y="18.5" font-family="Noto Sans" font-size="12" font-weight="700" letter-spacing="1.0" fill="#BCF2DA">PATERNAL · JOHNSON</text>
  </g>

  <!-- Left: Brashear Family Bible scan -->
  <rect x="148" y="132" width="624" height="848" rx="4" fill="#EFE7D6"/>
  <image x="160" y="144" width="600" height="824" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/jpeg;base64,{bible_b64}"/>

  <!-- Right: Narrative content -->
  <text x="876" y="144" font-family="Noto Sans" font-size="16" font-weight="700" letter-spacing="2.6" fill="#D5BA82">ACT I  |  1620 TO 1663</text>
  <text x="876" y="202" font-family="Liberation Serif" font-size="48" font-weight="700" fill="#FAF6EE">Benois Brasseuir &amp; Calvert County</text>
  <line x1="876" y1="226" x2="1776" y2="226" stroke="#C9B382" stroke-opacity="0.34" stroke-width="1.3"/>

  <text x="876" y="290" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">From France to the Chesapeake</text>
  <text x="876" y="336" font-family="Noto Sans" font-size="22" fill="#E6DEC8">• Born about 1620 into France's Huguenot Protestant minority</text>
  <text x="876" y="378" font-family="Noto Sans" font-size="22" fill="#E6DEC8">• Crossed with his wife Mary (possibly Mary Richford)</text>
  <text x="894" y="410" font-family="Noto Sans" font-size="21" fill="#CFC4B2">to Nansemond County, Virginia in the 1640s</text>
  <text x="876" y="454" font-family="Noto Sans" font-size="22" fill="#E6DEC8">• Moved north to Calvert County, Maryland around 1658</text>
  <text x="894" y="486" font-family="Noto Sans" font-size="21" fill="#CFC4B2">under Maryland's 1649 Act of Toleration</text>

  <text x="876" y="556" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">Free Denizen &amp; County Magistrate (1662)</text>
  <text x="876" y="602" font-family="Noto Sans" font-size="22" fill="#E6DEC8">• December 1662: Governor Charles Calvert issued Denization,</text>
  <text x="894" y="634" font-family="Noto Sans" font-size="21" fill="#CFC4B2">granting foreign-born settlers rights to own land and hold office</text>
  <text x="876" y="678" font-family="Noto Sans" font-size="22" fill="#E6DEC8">• Served as Calvert County Commissioner &amp; Justice of the Peace</text>

  <rect x="876" y="732" width="900" height="106" rx="12" fill="#2A1519" stroke="#C9B382" stroke-opacity="0.34" stroke-width="1.2"/>
  <text x="908" y="776" font-family="Liberation Serif" font-size="21" font-style="italic" fill="#DFD5C0">Left: Handwritten Brashear Family Bible preserving</text>
  <text x="908" y="810" font-family="Liberation Serif" font-size="21" font-style="italic" fill="#DFD5C0">eighteenth- and early nineteenth-century births (1762 to 1807).</text>
</svg>'''
    render_svg(svg, CARDS / "chesapeake_bible.png")
    print("Rebuilt chesapeake_bible.png with qualified Mary Richford wording")


def build_evans_hays_nc_tn_card():
    """Replace off-topic 1940 oc_lucille_diptych.png in Ch 06 with Lucille's Evans & Hays NC-to-TN context card."""
    svg = f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{W_OUT}" height="{H_OUT}" viewBox="0 0 {W_OUT} {H_OUT}">
  <defs>
    <radialGradient id="bg" cx="50%" cy="46%" r="72%">
      <stop offset="0%" stop-color="#2D1519"/>
      <stop offset="100%" stop-color="#190B0E"/>
    </radialGradient>
  </defs>
  <rect width="{W_OUT}" height="{H_OUT}" fill="url(#bg)"/>
  <rect x="28" y="28" width="1864" height="1024" fill="none" stroke="#C9B382" stroke-opacity="0.28" stroke-width="1.5"/>

  <g transform="translate(1674, 56)">
    <rect width="184" height="28" rx="14" fill="#192F40" stroke="#6CB5DF" stroke-width="1.3"/>
    <circle cx="13" cy="14" r="4" fill="#6CB5DF"/>
    <text x="24" y="18.5" font-family="Noto Sans" font-size="12" font-weight="700" letter-spacing="1.0" fill="#C5E8FC">PATERNAL · EVANS</text>
  </g>

  <text x="960" y="106" text-anchor="middle" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="3.2" fill="#D5BA82">ACT II  |  NORTH CAROLINA TO WEST TENNESSEE</text>
  <text x="960" y="164" text-anchor="middle" font-family="Liberation Serif" font-size="48" font-weight="700" fill="#FAF6EE">Lucille Evans's North Carolina Roots</text>
  <text x="960" y="204" text-anchor="middle" font-family="Liberation Serif" font-size="22" font-style="italic" fill="#DDD3BE">Connecting Lucille's 2002 memory of "covered wagon days" to the federal census records</text>
  <line x1="200" y1="228" x2="1720" y2="228" stroke="#C9B382" stroke-opacity="0.30" stroke-width="1.2"/>

  <!-- Left column: Born in North Carolina (Grandparents & Great-Grandparents) -->
  <rect x="120" y="266" width="760" height="534" rx="14" fill="#1E2833" stroke="#6CB5DF" stroke-opacity="0.65" stroke-width="1.8"/>
  <text x="156" y="312" font-family="Noto Sans" font-size="13.5" font-weight="700" letter-spacing="2.0" fill="#C5E8FC">BORN IN NORTH CAROLINA · 1785 TO 1830</text>
  <text x="156" y="354" font-family="Liberation Serif" font-size="30" font-weight="700" fill="#FAF6EE">The Generation That Crossed West</text>
  <line x1="156" y1="376" x2="844" y2="376" stroke="#6CB5DF" stroke-opacity="0.30" stroke-width="1.2"/>

  <text x="156" y="424" font-family="Liberation Serif" font-size="24" font-weight="700" fill="#FAF6EE">John Hays &amp; Rebecca Rains</text>
  <text x="156" y="454" font-family="Noto Sans" font-size="17" fill="#DDD3BE">Born Randolph County, NC (1785 &amp; c. 1788) · Moved west to Decatur Co.</text>

  <text x="156" y="514" font-family="Liberation Serif" font-size="24" font-weight="700" fill="#FAF6EE">Anthony Hays (1815) &amp; Elias Hays (1816)</text>
  <text x="156" y="544" font-family="Noto Sans" font-size="17" fill="#DDD3BE">Both brothers born in North Carolina · Grandfathers of Clint &amp; father of Lina</text>

  <text x="156" y="604" font-family="Liberation Serif" font-size="24" font-weight="700" fill="#FAF6EE">Wiley Evans (born about 1830)</text>
  <text x="156" y="634" font-family="Noto Sans" font-size="17" fill="#DDD3BE">Born in North Carolina · Settled in Henderson Co. with wife Sarah Johnson</text>

  <rect x="156" y="684" width="688" height="82" rx="10" fill="#17202A" stroke="#6CB5DF" stroke-opacity="0.35" stroke-width="1.2"/>
  <text x="180" y="720" font-family="Liberation Serif" font-size="19" font-style="italic" fill="#C5E8FC">Two brothers, Anthony and Elias Hays, linked Clint and Lina's</text>
  <text x="180" y="748" font-family="Liberation Serif" font-size="19" font-style="italic" fill="#C5E8FC">branches twice to Revolutionary veterans Anthony Rains and Edmond Hays.</text>

  <!-- Arrow between columns -->
  <path d="M 906,533 L 986,533 M 968,515 L 988,533 L 968,551" fill="none" stroke="#D5BA82" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>

  <!-- Right column: Born in West Tennessee (Lucille's Parents) -->
  <rect x="1020" y="266" width="780" height="534" rx="14" fill="#2A1519" stroke="#D5BA82" stroke-opacity="0.65" stroke-width="1.8"/>
  <text x="1056" y="312" font-family="Noto Sans" font-size="13.5" font-weight="700" letter-spacing="2.0" fill="#D5BA82">BORN IN WEST TENNESSEE · 1879 TO 1881</text>
  <text x="1056" y="354" font-family="Liberation Serif" font-size="30" font-weight="700" fill="#FAF6EE">Lucille's Parents in Decatur County</text>
  <line x1="1056" y1="376" x2="1764" y2="376" stroke="#D5BA82" stroke-opacity="0.30" stroke-width="1.2"/>

  <text x="1056" y="432" font-family="Liberation Serif" font-size="26" font-weight="700" fill="#FAF6EE">Clint Columbus Evans (1879 to 1961)</text>
  <text x="1056" y="464" font-family="Noto Sans" font-size="17.5" fill="#DDD3BE">Born in Henderson or Decatur County, Tennessee</text>
  <text x="1056" y="492" font-family="Noto Sans" font-size="16" fill="#C5E8FC">Grandson of NC-born Wiley Evans &amp; NC-born Anthony Hays</text>

  <text x="1056" y="562" font-family="Liberation Serif" font-size="26" font-weight="700" fill="#FAF6EE">Lina Frances Hays (1881 to 1963)</text>
  <text x="1056" y="594" font-family="Noto Sans" font-size="17.5" fill="#DDD3BE">Born in Decatur County, Tennessee · Married Clint in 1901</text>
  <text x="1056" y="622" font-family="Noto Sans" font-size="16" fill="#C5E8FC">Daughter of NC-born Elias Hays &amp; granddaughter of John Hays</text>

  <rect x="1056" y="684" width="708" height="82" rx="10" fill="#211013" stroke="#D5BA82" stroke-opacity="0.38" stroke-width="1.2"/>
  <text x="1080" y="720" font-family="Liberation Serif" font-size="19" font-style="italic" fill="#EFE7D6">Next: Lucille Evans Johnson (June 2002) remembers the family's</text>
  <text x="1080" y="748" font-family="Liberation Serif" font-size="19" font-style="italic" fill="#EFE7D6">North Carolina heritage "back when it was in covered wagon days."</text>

  <!-- Bottom note -->
  <text x="960" y="866" text-anchor="middle" font-family="Noto Sans" font-size="15" letter-spacing="1.2" fill="#B6AA97">SOURCES: 1850 TO 1900 FEDERAL CENSUSES · TENNESSEE STATE DEATH CERTIFICATES · JUNE 2002 INTERVIEW</text>
</svg>'''
    render_svg(svg, CARDS / "evans_hays_nc_tn_card.png")
    print("Built evans_hays_nc_tn_card.png")


def main():
    fix_roane_headstone()
    fix_chesapeake_bible()
    build_evans_hays_nc_tn_card()


if __name__ == "__main__":
    main()
