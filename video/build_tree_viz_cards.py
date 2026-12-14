"""Generate Johnson family-tree documentary visuals:
- Option B: Full-screen 4-generation 'Where We Are on the Tree' pedigree spotlight cards (1920x1080)
- Option A: Compact upper-right 'Lineage Path' corner pill overlays (1920x1080 transparent PNG)
Matches the approved prototype visual grammar in Johnson's burgundy-ebony & gold archival palette.
"""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CARDS = ROOT / "video" / "cards"
W_OUT, H_OUT = 1920, 1080

LINE_PALETTE = {
    "johnson": ("PATERNAL · JOHNSON", "#1A362B", "#68C49C", "#BCF2DA"),
    "evans":   ("PATERNAL · EVANS",   "#192F40", "#6CB5DF", "#C5E8FC"),
    "goodwin": ("MATERNAL · GOODWIN", "#3A2C16", "#E5B75B", "#FCE5B2"),
    "young":   ("MATERNAL · YOUNG",   "#3D201E", "#E38472", "#FCD5CD"),
}

# Verified 4-generation pedigree data (all dates verified from data/people.json)
GRANDPARENTS = [
    {
        "key": "johnson",
        "parent": "jay",
        "line_name": "JOHNSON LINE",
        "gp_name": "O.C. Johnson",
        "gp_dates": "1921 to 1985 · Decatur Co., TN",
        "gp_role": "Paternal Grandfather (married Lucille, 1940)",
        "ggp_tag": "DECATUR & ROANE CO., TN",
        "ggp_name": "Floyd Johnson & Maynard Creasy",
        "ggp_dates": "1900 to 1991 · 1899 to 1982 · Married 1917",
        "ggp_lines": "Johnson, Brashear, Tydings, Creasy & Adkisson",
    },
    {
        "key": "evans",
        "parent": "jay",
        "line_name": "EVANS LINE",
        "gp_name": "Lucille Evans",
        "gp_dates": "1923 to 2004 · Henderson & Decatur Co., TN",
        "gp_role": "Paternal Grandmother (married O.C., 1940)",
        "ggp_tag": "HENDERSON CO., TN & NORTH CAROLINA",
        "ggp_name": "Clint Evans & Lina Hays",
        "ggp_dates": "1879 to 1961 · 1881 to 1963 · Married 1901",
        "ggp_lines": "Wiley Evans, Anthony Rains & Edmond Hays",
    },
    {
        "key": "goodwin",
        "parent": "linda",
        "line_name": "GOODWIN LINE",
        "gp_name": 'Malcolm "Paul" Goodwin',
        "gp_dates": "1915 to 1986 · Chester Co., TN",
        "gp_role": "Maternal Grandfather (married Maye, 1941)",
        "ggp_tag": "CHESTER & HARDIN CO., TN",
        "ggp_name": "Robert T. Goodwin & Zada Smith",
        "ggp_dates": "1889 to 1955 · 1895 to 1992 · Married 1914",
        "ggp_lines": "Goodwin, Harwell, Jackson, Bishop & Sewell",
    },
    {
        "key": "young",
        "parent": "linda",
        "line_name": "YOUNG & BAILEY LINE",
        "gp_name": 'Ruby "Maye" Young',
        "gp_dates": "1923 to 2022 · McNairy & Chester Co., TN",
        "gp_role": "Maternal Grandmother (married Paul, 1941)",
        "ggp_tag": "MCNAIRY & HENDERSON CO., TN",
        "ggp_name": "Hugh C. Young & Luvenia Bailey",
        "ggp_dates": "1888 to 1966 · 1886 to 1972 · Married 1912",
        "ggp_lines": "Young, Bailey, Hodges, Moss & Holley",
    },
]


def esc(s: str) -> str:
    return (
        s.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def render_svg(svg: str, out_png: Path):
    svg_path = out_png.with_suffix(".svg")
    svg_path.write_text(svg, encoding="utf-8")
    subprocess.run(
        ["rsvg-convert", "-w", str(W_OUT), "-h", str(H_OUT), str(svg_path), "-o", str(out_png)],
        check=True,
    )
    svg_path.unlink(missing_ok=True)


# ---------------------------------------------------------------------------
# OPTION B: Full-screen 4-generation pedigree spotlight cards
# ---------------------------------------------------------------------------
SPOTLIGHT_SPECS = [
    {
        "name": "tree_spot_ch03_johnson",
        "kicker": "WHERE WE ARE ON THE TREE  |  ACT I · CHAPTER 3",
        "title": "Tracing the Earliest Chesapeake & Huguenot Roots",
        "pill_keys": ["johnson", "goodwin"],
        "active": {"johnson", "goodwin"},
        "visited": set(),
        "now_badge": {"johnson"},
        "status_override": {
            "johnson": "ACTIVE · BRASHEAR, TYDINGS & NICKS",
            "evans": "COMING IN CHAPTER 4",
            "goodwin": "ACTIVE · JARMAN & MEADE (MD)",
            "young": "COMING IN CHAPTER 4",
        },
        "footer": "Chapter 3 follows Benois Brasseuir from France to Virginia and Maryland, alongside the Chesapeake planter lines.",
    },
    {
        "name": "tree_spot_ch04_all_lines",
        "kicker": "WHERE WE ARE ON THE TREE  |  ACT I · CHAPTER 4",
        "title": "All Four Branches Across Colonial Virginia & North Carolina",
        "pill_keys": ["johnson", "evans", "goodwin", "young"],
        "active": {"johnson", "evans", "goodwin", "young"},
        "visited": set(),
        "now_badge": {"evans", "young"},
        "status_override": {
            "johnson": "ACTIVE · CREASY, DOWDY & BRASHEAR",
            "evans": "ENTERING · RAINS & HAYS",
            "goodwin": "ACTIVE · HARWELL & JACKSON",
            "young": "ENTERING · HODGES & MOSS",
        },
        "footer": "Chapter 4 brings all four branches together across Southside Virginia, the Blue Ridge foothills, and the Carolina Piedmont.",
    },
    {
        "name": "tree_spot_ch06_frontier",
        "kicker": "WHERE WE ARE ON THE TREE  |  ACT II · CHAPTER 6",
        "title": "Converging on West Tennessee After 1818",
        "pill_keys": ["johnson", "evans", "goodwin", "young"],
        "active": {"johnson", "evans", "goodwin", "young"},
        "visited": set(),
        "now_badge": {"johnson", "goodwin"},
        "status_override": {
            "johnson": "ACTIVE · ROANE TO DECATUR CO.",
            "evans": "ACTIVE · NORTH CAROLINA TO WEST TN",
            "goodwin": "ACTIVE · HARWELL TO HARDIN CO.",
            "young": "ACTIVE · JOHN BAILEY & HODGES",
        },
        "footer": "Chapter 6 follows all four ancestral lines over the Appalachians and into Decatur, Henderson, Chester, and McNairy Counties.",
    },
    {
        "name": "tree_spot_ch08_evans_divided",
        "kicker": "WHERE WE ARE ON THE TREE  |  ACT III · CHAPTER 8",
        "title": "The Civil War Across the Evans, Goodwin & Young Lines",
        "pill_keys": ["evans", "goodwin", "young"],
        "active": {"evans", "goodwin", "young"},
        "visited": {"johnson"},
        "now_badge": {"evans"},
        "status_override": {
            "johnson": "HOME FRONT · DECATUR CO. DIRECT TAX",
            "evans": "ACTIVE · SGT. WILEY EVANS (7TH TN CAV.)",
            "goodwin": "ACTIVE · WILLIAM MARSHALL BISHOP",
            "young": "ACTIVE · THOMAS HOLLEY & MOSS BROTHERS",
        },
        "footer": "Chapter 8 follows Sergeant Wiley Evans from Union City to Andersonville alongside Linda's divided Union and Confederate kin.",
    },
    {
        "name": "tree_spot_ch10a_goodwin_young",
        "kicker": "WHERE WE ARE ON THE TREE  |  ACT IV · CHAPTER 10",
        "title": "Entering Chester County with the Goodwin, Young & Bailey Lines",
        "pill_keys": ["goodwin", "young"],
        "active": {"goodwin", "young"},
        "visited": {"johnson", "evans"},
        "now_badge": {"goodwin", "young"},
        "status_override": {
            "johnson": "VISITED · RETURNS IN CH 10B2 & 11",
            "evans": "VISITED · RETURNS IN CH 11",
            "goodwin": "ACTIVE · GOODWIN, SMITH & BISHOP",
            "young": "ACTIVE · BAILEY & HUGH YOUNG",
        },
        "footer": "Chapter 10 turns to Chester and McNairy Counties, where Maye Goodwin remembered her Bailey and Young grandparents.",
    },
    {
        "name": "tree_spot_ch11_crossroads",
        "kicker": "WHERE WE ARE ON THE TREE  |  ACT IV · CHAPTER 11",
        "title": "Two 1940s Marriages Unite All Four Branches",
        "pill_keys": ["johnson", "evans", "goodwin", "young"],
        "active": {"johnson", "evans", "goodwin", "young"},
        "visited": set(),
        "now_badge": {"johnson", "evans", "goodwin", "young"},
        "status_override": {
            "johnson": "JAN. 3, 1940 · MARRIED LUCILLE EVANS",
            "evans": "JAN. 3, 1940 · MARRIED O.C. JOHNSON",
            "goodwin": "FEB. 9, 1941 · MARRIED MAYE YOUNG",
            "young": "FEB. 9, 1941 · MARRIED PAUL GOODWIN",
        },
        "footer": "Chapter 11 brings the four West Tennessee branches together in the marriages of O.C. & Lucille and Paul & Maye.",
    },
]


def build_spotlight_card(spec: dict):
    active = spec["active"]
    now_badge = spec["now_badge"]
    jay_active = ("johnson" in active) or ("evans" in active)
    linda_active = ("goodwin" in active) or ("young" in active)

    # Top-right pills
    pills_svg = []
    px = 1864
    for pk in reversed(spec["pill_keys"]):
        lbl, bg, border, fg = LINE_PALETTE[pk]
        pw = int(round(len(lbl) * 8.6 + 34))
        px -= pw
        pills_svg.append(
            f'<g transform="translate({px}, 60)">'
            f'<rect width="{pw}" height="28" rx="14" fill="{bg}" stroke="{border}" stroke-width="1.3"/>'
            f'<circle cx="13" cy="14" r="4" fill="{border}"/>'
            f'<text x="24" y="18.5" font-family="Noto Sans" font-size="11.5" font-weight="700" letter-spacing="0.9" fill="{fg}">{esc(lbl)}</text>'
            f'</g>'
        )
        px -= 10

    # Layout coordinates matching approved prototype
    # Col 1 (Root): x=96..358, y=492..616 (cy=554)
    # Col 2 (Parents): x=424..744; Jay y=322..454 (cy=388); Linda y=654..786 (cy=720)
    # Col 3 (4 GPs): x=814..1204; rows y=236, 404, 572, 740 (h=138, cy=305, 473, 641, 809)
    # Col 4 (4 GGP couples): x=1274..1824; same rows
    row_ys = [236, 404, 572, 740]
    row_h = 138

    curves = []
    # Root -> Jay & Linda
    for parent_cy, p_act in [(388, jay_active), (720, linda_active)]:
        col = "#D5BA82" if p_act else "#6E5D55"
        w = "3.0" if p_act else "1.6"
        op = "0.92" if p_act else "0.35"
        curves.append(
            f'<path d="M 358,554 C 392,554 390,{parent_cy} 424,{parent_cy}" '
            f'fill="none" stroke="{col}" stroke-width="{w}" stroke-opacity="{op}"/>'
        )

    # Parents -> 4 GPs & GPs -> 4 GGPs
    cards_svg = []
    for idx, gp in enumerate(GRANDPARENTS):
        k = gp["key"]
        _, bg, border, fg = LINE_PALETTE[k]
        is_act = k in active
        is_now = k in now_badge
        ry = row_ys[idx]
        rcy = ry + row_h / 2.0
        p_cy = 388 if gp["parent"] == "jay" else 720

        # Curve Parent -> GP
        c_col = border if is_act else "#6E5D55"
        c_w = "2.8" if is_act else "1.5"
        c_op = "0.92" if is_act else "0.32"
        curves.append(
            f'<path d="M 744,{p_cy} C 779,{p_cy} 779,{rcy:.1f} 814,{rcy:.1f}" '
            f'fill="none" stroke="{c_col}" stroke-width="{c_w}" stroke-opacity="{c_op}"/>'
        )
        # Line GP -> GGP
        g_col = "#D5BA82" if is_now else (border if is_act else "#6E5D55")
        g_w = "3.0" if is_now else ("2.2" if is_act else "1.4")
        g_op = "0.95" if is_act else "0.30"
        curves.append(
            f'<line x1="1204" y1="{rcy:.1f}" x2="1274" y2="{rcy:.1f}" '
            f'stroke="{g_col}" stroke-width="{g_w}" stroke-opacity="{g_op}"/>'
        )

        # GP box (Col 3)
        gp_op = "1.0" if is_act else "0.36"
        gp_stroke = border if is_act else "#594847"
        gp_sw = "2.2" if is_act else "1.2"
        gp_fill = bg if is_act else "#241417"
        status_txt = spec["status_override"][k]
        glow_gp = (
            f'<rect x="811" y="{ry-3}" width="396" height="{row_h+6}" rx="15" fill="none" stroke="{border}" stroke-opacity="0.24" stroke-width="5"/>'
            if is_act else ""
        )
        cards_svg.append(f'''
        <g opacity="{gp_op}">
          {glow_gp}
          <rect x="814" y="{ry}" width="390" height="{row_h}" rx="12" fill="{gp_fill}" stroke="{gp_stroke}" stroke-width="{gp_sw}"/>
          <text x="836" y="{ry+28}" font-family="Noto Sans" font-size="11.5" font-weight="700" letter-spacing="1.4" fill="{fg if is_act else '#AFA496'}">{esc(status_txt)}</text>
          <text x="836" y="{ry+64}" font-family="Liberation Serif" font-size="25" font-weight="700" fill="#FAF6EE">{esc(gp["gp_name"])}</text>
          <text x="836" y="{ry+92}" font-family="Noto Sans" font-size="14" fill="#DDD3BE">{esc(gp["gp_dates"])}</text>
          <text x="836" y="{ry+116}" font-family="Noto Sans" font-size="13" fill="#B6AA97">{esc(gp["gp_role"])}</text>
        </g>''')

        # GGP couple box (Col 4)
        ggp_op = "1.0" if is_act else "0.34"
        ggp_stroke = "#E5CB8E" if is_now else (border if is_act else "#594847")
        ggp_sw = "2.6" if is_now else ("1.8" if is_act else "1.2")
        ggp_fill = bg if is_act else "#241417"
        glow_ggp = (
            f'<rect x="1271" y="{ry-3}" width="556" height="{row_h+6}" rx="15" fill="none" stroke="#E5CB8E" stroke-opacity="0.26" stroke-width="6"/>'
            if is_now else ""
        )
        badge_svg = ""
        if is_now:
            badge_svg = (
                f'<rect x="1674" y="{ry+14}" width="130" height="24" rx="12" fill="#E5CB8E"/>'
                f'<text x="1739" y="{ry+30}" text-anchor="middle" font-family="Noto Sans" font-size="11" font-weight="700" letter-spacing="1.1" fill="#231215">NOW VISITING</text>'
            )
        cards_svg.append(f'''
        <g opacity="{ggp_op}">
          {glow_ggp}
          <rect x="1274" y="{ry}" width="550" height="{row_h}" rx="12" fill="{ggp_fill}" stroke="{ggp_stroke}" stroke-width="{ggp_sw}"/>
          <text x="1296" y="{ry+28}" font-family="Noto Sans" font-size="11.5" font-weight="700" letter-spacing="1.4" fill="{fg if is_act else '#AFA496'}">{esc(gp["ggp_tag"])}</text>
          {badge_svg}
          <text x="1296" y="{ry+64}" font-family="Liberation Serif" font-size="24.5" font-weight="700" fill="#FAF6EE">{esc(gp["ggp_name"])}</text>
          <text x="1296" y="{ry+92}" font-family="Noto Sans" font-size="14" fill="#DDD3BE">{esc(gp["ggp_dates"])}</text>
          <text x="1296" y="{ry+116}" font-family="Noto Sans" font-size="13.5" fill="{fg if is_act else '#B6AA97'}">{esc(gp["ggp_lines"])}</text>
        </g>''')

    jay_op = "1.0" if jay_active else "0.40"
    jay_stroke = "#D5BA82" if jay_active else "#594847"
    linda_op = "1.0" if linda_active else "0.40"
    linda_stroke = "#D5BA82" if linda_active else "#594847"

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

  <text x="96" y="92" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="3.0" fill="#D5BA82">{esc(spec["kicker"])}</text>
  <text x="96" y="142" font-family="Liberation Serif" font-size="42" font-weight="700" fill="#FAF6EE">{esc(spec["title"])}</text>
  <line x1="96" y1="164" x2="1824" y2="164" stroke="#C9B382" stroke-opacity="0.28" stroke-width="1.2"/>

  {"".join(pills_svg)}

  <!-- Column headers -->
  <text x="96" y="206" font-family="Noto Sans" font-size="12.5" font-weight="700" letter-spacing="2.2" fill="#C9B382">GEN 1 · ROOT</text>
  <text x="424" y="206" font-family="Noto Sans" font-size="12.5" font-weight="700" letter-spacing="2.2" fill="#C9B382">GEN 2 · PARENTS</text>
  <text x="814" y="206" font-family="Noto Sans" font-size="12.5" font-weight="700" letter-spacing="2.2" fill="#C9B382">GEN 3 · FOUR GRANDPARENTS</text>
  <text x="1274" y="206" font-family="Noto Sans" font-size="12.5" font-weight="700" letter-spacing="2.2" fill="#C9B382">GEN 4 · GREAT-GRANDPARENTS</text>

  <!-- Connector curves -->
  {"".join(curves)}

  <!-- Col 1: Root (Bryan Johnson) -->
  <g>
    <rect x="96" y="490" width="262" height="128" rx="12" fill="#2A1519" stroke="#D5BA82" stroke-width="2.2"/>
    <text x="118" y="520" font-family="Noto Sans" font-size="11.5" font-weight="700" letter-spacing="1.6" fill="#D5BA82">STARTING PERSON</text>
    <text x="118" y="556" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">Bryan Johnson</text>
    <text x="118" y="586" font-family="Noto Sans" font-size="13.5" fill="#DDD3BE">b. 1974 · IL to OH &amp; MI</text>
  </g>

  <!-- Col 2: Parents (Jay & Linda) -->
  <g opacity="{jay_op}">
    <rect x="424" y="322" width="320" height="132" rx="12" fill="#2A1519" stroke="{jay_stroke}" stroke-width="2.2"/>
    <text x="446" y="352" font-family="Noto Sans" font-size="11.5" font-weight="700" letter-spacing="1.6" fill="#D5BA82">FATHER · PATERNAL LINES</text>
    <text x="446" y="388" font-family="Liberation Serif" font-size="27" font-weight="700" fill="#FAF6EE">Jay Wolbert Johnson</text>
    <text x="446" y="418" font-family="Noto Sans" font-size="14" fill="#DDD3BE">b. 1943 · West Tennessee to Ohio</text>
  </g>

  <g opacity="{linda_op}">
    <rect x="424" y="654" width="320" height="132" rx="12" fill="#2A1519" stroke="{linda_stroke}" stroke-width="2.2"/>
    <text x="446" y="684" font-family="Noto Sans" font-size="11.5" font-weight="700" letter-spacing="1.6" fill="#D5BA82">MOTHER · MATERNAL LINES</text>
    <text x="446" y="720" font-family="Liberation Serif" font-size="27" font-weight="700" fill="#FAF6EE">Linda Evonne Goodwin</text>
    <text x="446" y="750" font-family="Noto Sans" font-size="14" fill="#DDD3BE">b. 1946 · Chester Co., TN to Ohio</text>
  </g>

  <!-- Col 3 & 4: Grandparents and Great-Grandparents -->
  {"".join(cards_svg)}

  <!-- Footer context bar -->
  <rect x="96" y="924" width="1728" height="68" rx="10" fill="#261317" stroke="#C9B382" stroke-opacity="0.34" stroke-width="1.2"/>
  <text x="960" y="965" text-anchor="middle" font-family="Liberation Serif" font-size="21.5" font-style="italic" fill="#EFE7D6">{esc(spec["footer"])}</text>
</svg>'''
    render_svg(svg, CARDS / f"{spec['name']}.png")


# ---------------------------------------------------------------------------
# OPTION A: Compact upper-right 'Lineage Path' corner pill overlays
# ---------------------------------------------------------------------------
CORNER_SPECS = [
    {
        "name": "overlay_lineage_ch03_tydings",
        "line_key": "johnson",
        "chain": [
            ("Bryan Johnson", "Starting person (Root)", "FATHER & GRANDFATHER"),
            ("Jay & O.C. Johnson", "Decatur Co., TN to Columbus, OH", "PATERNAL JOHNSON LINE"),
            ("Brashear & Dowell Lines", "Maryland to North Carolina to TN", "JAY'S 6TH & 7TH GREAT-GRANDFATHERS"),
        ],
        "active_tag": "COLONIAL MARYLAND · 1659 TO 1734",
        "active_name": "Richard Tydings & Philip Dowell",
        "active_sub": "Anne Arundel Co. · Old Herring Creek Church",
    },
    {
        "name": "overlay_lineage_ch04_hodges",
        "line_key": "young",
        "chain": [
            ("Bryan Johnson", "Starting person (Root)", "MOTHER & GRANDMOTHER"),
            ("Linda & Maye Goodwin", "Chester Co., TN to Columbus, OH", "MATERNAL YOUNG LINE"),
            ("Hugh Young & Luvenia Bailey", "McNairy & Chester Co., TN", "LINDA'S 6TH GREAT-GRANDPARENTS"),
        ],
        "active_tag": "COLONIAL VIRGINIA · 1748 TITHE LIST",
        "active_name": "James Hodges & Mary Collins",
        "active_sub": "Lunenburg & Halifax Co. · Tobacco-passage lore",
    },
    {
        "name": "overlay_lineage_ch06_brasher",
        "line_key": "johnson",
        "chain": [
            ("Bryan Johnson", "Starting person (Root)", "FATHER & GRANDFATHER"),
            ("Jay & O.C. Johnson", "Decatur Co., TN to Columbus, OH", "GREAT-GRANDPARENTS"),
            ("Floyd Johnson & Maggie Brasher", "Decatur Co., TN", "JAY'S 3RD & 4TH GREAT-GRANDFATHERS"),
        ],
        "active_tag": "ROANE CO. TO DECATUR CO. · AFTER 1818",
        "active_name": "Isaac & Samuel Brasher",
        "active_sub": "1760 to 1833 · 1798 to 1865 · Crossed Tennessee River",
    },
    {
        "name": "overlay_lineage_ch08_wiley_evans",
        "line_key": "evans",
        "chain": [
            ("Bryan Johnson", "Starting person (Root)", "FATHER & GRANDMOTHER"),
            ("Jay Johnson & Lucille Evans", "Henderson & Decatur Co., TN", "PATERNAL EVANS LINE"),
            ("Clint & Thomas J. Evans", "Henderson & Decatur Co., TN", "JAY'S 2ND GREAT-GRANDFATHER"),
        ],
        "active_tag": "PATERNAL EVANS · 7TH TN CAVALRY (USA)",
        "active_name": "Sgt. Wiley Evans",
        "active_sub": "c. 1830 to May 3, 1864 · Grave 848, Andersonville",
    },
    {
        "name": "overlay_lineage_ch08_moss",
        "line_key": "young",
        "chain": [
            ("Bryan Johnson", "Starting person (Root)", "MOTHER & GRANDMOTHER"),
            ("Linda & Maye Goodwin", "Chester Co., TN to Columbus, OH", "MATERNAL YOUNG LINE"),
            ("Hugh & Martin V.B. Young", "Married Sarah Moss (Chester Co.)", "LINDA'S 3RD GREAT-UNCLES"),
        ],
        "active_tag": "CORINTH, MISSISSIPPI · MARCH 19, 1862",
        "active_name": "Joseph Moss & Moss Brothers",
        "active_sub": "1840 to 1862 · Died 18 days before Shiloh",
    },
    {
        "name": "overlay_lineage_ch09_creasy",
        "line_key": "johnson",
        "chain": [
            ("Bryan Johnson", "Starting person (Root)", "FATHER & GRANDFATHER"),
            ("Jay & O.C. Johnson", "Decatur Co., TN to Columbus, OH", "GREAT-GRANDMOTHER"),
            ("Elvie Maynard Creasy", "1899 to 1982 · Decatur Co., TN", "JAY'S 4TH GREAT-GRANDMOTHER"),
        ],
        "active_tag": "CORINTH METHODIST CHURCH · 1830s",
        "active_name": "Mary Polly Dowdy Creasy",
        "active_sub": "Bedford Co., VA to Decatur Co., TN · 8 generations",
    },
    {
        "name": "overlay_lineage_ch10b2_floyd_maynard",
        "line_key": "johnson",
        "chain": [
            ("Bryan Johnson", "Starting person (Root)", "FATHER"),
            ("Jay Wolbert Johnson", "b. 1943 · West Tennessee to Ohio", "PATERNAL GRANDFATHER"),
            ("O.C. Johnson", "1921 to 1985 · Decatur Co., TN", "JAY'S GRANDPARENTS"),
        ],
        "active_tag": "DECATUR COUNTY, TENNESSEE · MARRIED 1917",
        "active_name": 'Floyd "Pap" & Maynard Creasy',
        "active_sub": "1900 to 1991 · 1899 to 1982 · Bath Springs & Parsons",
    },
]


def build_corner_overlay(spec: dict):
    lbl, bg, border, fg = LINE_PALETTE[spec["line_key"]]
    # Box at upper-right x=1384..1864 (w=480), y=52..446 (h=394)
    bx, by, bw, bh = 1384, 52, 480, 394
    chain_svg = []
    node_ys = [by + 74, by + 148, by + 222]
    # Vertical connector spine
    chain_svg.append(
        f'<line x1="{bx+34}" y1="{node_ys[0]}" x2="{bx+34}" y2="{by+334}" '
        f'stroke="{border}" stroke-opacity="0.72" stroke-width="2.2"/>'
    )
    for idx, (nm, sub, rel) in enumerate(spec["chain"]):
        ny = node_ys[idx]
        chain_svg.append(
            f'<circle cx="{bx+34}" cy="{ny}" r="6.5" fill="#221014" stroke="{border}" stroke-width="2.2"/>'
            f'<text x="{bx+54}" y="{ny-2}" font-family="Liberation Serif" font-size="20" font-weight="700" fill="#FAF6EE">{esc(nm)}</text>'
            f'<text x="{bx+54}" y="{ny+18}" font-family="Noto Sans" font-size="13" fill="#CFC4B2">{esc(sub)}</text>'
            f'<text x="{bx+54}" y="{ny+38}" font-family="Noto Sans" font-size="10.5" font-weight="700" letter-spacing="1.2" fill="{fg}">{esc(rel)}</text>'
        )

    # Highlighted active node box at bottom of pill
    ay = by + 280
    ah = 96
    svg = f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{W_OUT}" height="{H_OUT}" viewBox="0 0 {W_OUT} {H_OUT}">
  <g>
    <rect x="{bx}" y="{by}" width="{bw}" height="{bh}" rx="12" fill="#221014" fill-opacity="0.93" stroke="{border}" stroke-opacity="0.65" stroke-width="1.5"/>
    <circle cx="{bx+26}" cy="{by+28}" r="4.5" fill="{border}"/>
    <text x="{bx+38}" y="{by+32}" font-family="Noto Sans" font-size="12" font-weight="700" letter-spacing="1.6" fill="{fg}">LINEAGE PATH · {esc(lbl)}</text>
    <line x1="{bx+20}" y1="{by+46}" x2="{bx+bw-20}" y2="{by+46}" stroke="#C9B382" stroke-opacity="0.28" stroke-width="1"/>
    {"".join(chain_svg)}
    <rect x="{bx+16}" y="{ay}" width="{bw-32}" height="{ah}" rx="9" fill="{bg}" fill-opacity="0.95" stroke="#E5CB8E" stroke-width="1.8"/>
    <circle cx="{bx+34}" cy="{ay+52}" r="7.5" fill="#E5CB8E" stroke="#221014" stroke-width="1.6"/>
    <text x="{bx+54}" y="{ay+26}" font-family="Noto Sans" font-size="10.5" font-weight="700" letter-spacing="1.3" fill="#E5CB8E">{esc(spec["active_tag"])}</text>
    <text x="{bx+54}" y="{ay+56}" font-family="Liberation Serif" font-size="21.5" font-weight="700" fill="#FAF6EE">{esc(spec["active_name"])}</text>
    <text x="{bx+54}" y="{ay+79}" font-family="Noto Sans" font-size="13" fill="#EFE7D6">{esc(spec["active_sub"])}</text>
  </g>
</svg>'''
    render_svg(svg, CARDS / f"{spec['name']}.png")


def main():
    for spec in SPOTLIGHT_SPECS:
        build_spotlight_card(spec)
        print(f"Rendered Option B: {spec['name']}.png")
    for spec in CORNER_SPECS:
        build_corner_overlay(spec)
        print(f"Rendered Option A: {spec['name']}.png")


if __name__ == "__main__":
    main()
