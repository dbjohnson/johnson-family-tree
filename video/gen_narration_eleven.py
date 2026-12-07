import json
import re
import subprocess
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VIDEO_DIR = Path(__file__).resolve().parent
NARR_DIR = VIDEO_DIR / "narration"
BUILD_WAV_DIR = ROOT / ".cache" / "video_build" / "narration_wav"
NARR_DIR.mkdir(parents=True, exist_ok=True)
BUILD_WAV_DIR.mkdir(parents=True, exist_ok=True)

MODEL = "elevenlabs/eleven-v4"
VOICE = "bill"
PARA_PAUSE = 0.85


def load_api_key():
    with open(ROOT / ".env", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                if k.strip() == "OPENROUTER_API_KEY":
                    return v.strip().strip("\"'")
    raise RuntimeError("OPENROUTER_API_KEY not found in .env")


# Documentary narration script: maps chapter key -> [(mp3_filename, [sentences...]), ...]
CHAPTER_PARTS = {
    'ch01b_overview': [
        ('ch01b_overview_p0.mp3', [
            'Across four acts, this documentary traces that story from seventeenth-century Europe to the living voices of today.',
            'First, from French Huguenot and Chesapeake pioneers through colonial Virginia and the American Revolution.',
            'Second, across the Smoky Mountains and the 1818 Chickasaw Cession into West Tennessee.',
            'Third, through the primary records of slavery, the Civil War, and Andersonville.',
            'And finally, into the civic life, family traditions, and living memories of the twentieth century.',
        ]),
    ],
    'ch02_prologue': [
        ('ch02_prologue_p0.mp3', [
            'Twenty-four years after that afternoon in Henderson, Tennessee, one hundred and eight cited source collections and five hundred and eighty-three digitized records have answered that question, from federal censuses and land patents to wills, pension ledgers, and family Bibles.',
            "They trace Jay and Linda Johnson's ancestry across eleven ancestral generations and more than three hundred and fifty years, carried forward by their sons Brent and Bryan and their seven grandchildren.",
            'Together those records document one hundred and sixty-nine direct ancestors above Jay and Linda, and five hundred and forty-nine relatives across the family archive.',
        ]),
        ('ch02_prologue_p1.mp3', [
            'Nearly every branch of the tree eventually converges on four neighboring counties in West Tennessee: Decatur, Henderson, McNairy, and Chester.',
            'Those frontier communities grew so closely knit that the tree shows two cases of pedigree collapse, where related branches intermarried, linking the family twice to seventeenth-century Huguenot immigrant Benois Brasseuir, and twice to Revolutionary War veterans Anthony Rains and Edmond Hays.',
        ]),
    ],
    'ch03_colonial_md': [
        ('ch03_colonial_md_p0.mp3', [
            'The documented journey begins in seventeenth-century France.',
            'Around 1620, Benois Brasseuir was born into the French Huguenot Protestant minority.',
            'For generations, French Protestants had lived uneasily inside a Catholic kingdom, protected only by the 1598 Edict of Nantes and a handful of fortified refuge towns.',
            'In the 1620s, King Louis XIII and Cardinal Richelieu moved to crush those Protestant strongholds, starving out the coastal port of La Rochelle in a brutal fourteen-month siege that stripped Huguenots of their political protections.',
            'As royal pressure, restrictions on worship, and fears of forced conversion closed in across France, thousands of Huguenots fled abroad to England, the Dutch Republic, and the English colonies in North America.',
            'Huguenot genealogies place Benois and his wife Mary Richford in Kent, England, on the Isle of Thanet, before their Atlantic crossing.',
            'By the 1640s, they had settled in Nansemond County, Virginia, where their son Robert was born about 1646.',
            "Around 1658, they moved north across the Potomac to Calvert County, Maryland, joining religious dissenters seeking shelter under Maryland's 1649 Act of Toleration.",
            'In December 1662, Governor Charles Calvert issued a proclamation of denization making the French-born family free citizens of Maryland, where Benois served as a county commissioner and justice of the peace.',
        ]),
        ('ch03_colonial_md_pbritish.mp3', [
            "Yet Benois Brasseuir is only one thread of the family's European roots, because most lines in this tree came from the British Isles: England, Wales, Scotland, and Ulster.",
            'Benois left a paper trail back to France precisely because a French-born colonist needed formal Crown denization to hold Maryland land, whereas British subjects needed no naturalization papers, and few early ship lists survived.',
            "Even so, primary records and family narratives preserve direct Atlantic ties: Richard Tydings's 1659 Maryland indenture headright, Mary Richford's passage from England, Scottish-born Daniel McCollum's settlement in Guilford County, North Carolina, early Chesapeake planters like Price, Nicks, Jones, Meade, and Jarman, and Virginia traditions for John Echols and Mary Collins.",
            'Across all four grandparent lines, English colonists formed the largest group, alongside Welsh families like Evans, Jones, Price, and Morgan, and Scottish and Ulster Scots families including McCollum, Graham, Hays, Stewart, Ross, Bailey, Burns, Young, and Orr.',
        ]),
        ('ch03_colonial_md_ppush.mp3', [
            'Each of these British Isles migrations was driven by distinct pressures at home.',
            'In seventeenth-century England, population growth, enclosure of common farmland, stagnant wages, and the turmoil of the English Civil Wars pushed rural workers and younger sons to seek work and land overseas.',
            'In Wales, Anglican tithes and Restoration laws targeting Quakers and Baptists, paired with the shift toward primogeniture on small hill farms, prompted entire congregations and rural artisans to seek land and religious freedom overseas.',
            'And across Ulster and Scotland after 1717, expiring Plantation leases and sharp rent hikes, British restrictions on Irish wool exports, legal exclusion of Presbyterians under the 1704 Test Act, recurring crop failures, and the breakup of Highland clan lands after 1745 drove a massive wave of departure.',
        ]),
        ('ch03_colonial_md_ptrends.mp3', [
            'Each European group arrived in its own wave and settled different terrain across the colonial South.',
            'In the seventeenth century, roughly half to two-thirds of English immigrants to the Chesapeake arrived as indentured servants working four to seven years before turning to export tobacco along tidal rivers.',
            "Small French Huguenot communities anglicized their names and intermarried within two or three generations, while Welsh settlers spread across Maryland, Pennsylvania's Welsh Tract, and the Carolina river valleys.",
            'Then, through the mid-eighteenth century, more than two hundred thousand Scottish and Ulster Scots newcomers landed at Philadelphia and Charleston, bypassing the crowded Tidewater coast and moving down the Great Wagon Road into the Carolina Piedmont for mixed grain and livestock farms.',
            'By the 1750s, all four European waves met and blended in the Carolina interior, though in this family archive the colonial story begins first along the tidal creeks of Maryland.',
        ]),
        ('ch03_colonial_md_p1.mp3', [
            'Beside the Brashears along the Chesapeake Bay lived several more ancestral families, rooted in Maryland for nearly ninety years, from the late 1650s into the 1740s.',
            "For three generations, these tidewater planters raised tobacco for export to England across Calvert, Anne Arundel, Prince George's, and Talbot Counties.",
            'One of them, Richard Tydings, arrived as an indentured servant, claimed fifty acres in 1659 after earning his freedom, and went on to build a five-hundred-acre estate on the Gunpowder River.',
            'Eventually, as repeated tobacco crops exhausted the coastal soil, younger generations packed up and moved southwest toward Virginia and Carolina.',
        ]),
    ],
    'ch04_va_regulators': [
        ('ch04_va_regulators_p0.mp3', [
            'At the same time, seven more ancestral branches took root across colonial Virginia, clearing small tobacco and mixed-crop farms along Southside creeks and in the Blue Ridge foothills.',
            'In an economy where cured tobacco itself served as currency, family lore even remembered one ancestor, Mary Collins, crossing the Atlantic with her passage paid in tobacco.',
            'Along Goose Creek in Bedford County, the Creasy and Dowdy families farmed adjoining tracts for three generations.',
            "In Southside Brunswick and Dinwiddie Counties, Ambrose Jackson's 1745 will and the 1748 poll list document Ambrose Jackson and his son-in-law Samuel Harwell, nicknamed Little Sam.",
            'Other Virginia branches worked yeoman farms from Tidewater Caroline County to Halifax and Pittsylvania before pushing south into North Carolina.',
        ]),
        ('ch04_va_regulators_p1.mp3', [
            'By 1746, the Brashears had traveled down the Great Wagon Road to Buffalo Creek in present-day Guilford County, North Carolina, joining the community that founded Buffalo Presbyterian Church in 1756.',
            'Soon several more branches of the family settled across the North Carolina Piedmont, placing them squarely at the center of the War of the Regulation, the backcountry uprising against corrupt royal court fees that ended in the Battle of Alamance in May 1771, just miles from Buffalo Creek.',
        ]),
    ],
    'ch05_revolution': [
        ('ch05_revolution_p0.mp3', [
            'When the American Revolution reached the South, primary pension rolls, military rosters, pay vouchers, and DAR lineage records document seven direct ancestors who served.',
            'They include Jesse Hodges, Anthony Rains, Edmond Hays, Samuel Sewell, Virginia patriot Samuel Harwell, and Guilford County Patriots Daniel McCollum and Mary Thrasher.',
            "After British troops destroyed Daniel's will, Mary furnished supplies to the American army.",
            "Two direct ancestors from opposite sides of the marriage fought on the same battlefield: the Battle of Guilford Court House on March 15, 1781, the clash that crippled Lord Cornwallis's British army before Yorktown.",
        ]),
        ('ch05_revolution_p1.mp3', [
            "In October 1780, twenty-six-year-old Jesse Hodges volunteered in Pittsylvania County, Virginia, marching south to join General Nathanael Greene's army.",
            "When Greene ran short of transport in February 1781, commanders sent Jesse home with three guards to fetch his own wagon and team, which he drove through the Guilford Court House campaign and on to Troublesome Iron Works.",
            'Across the same field stood Anthony Rains of the North Carolina Continental Line.',
            "More than fifty years later, on the 1835 North Carolina Revolutionary Pension Roll, South Carolina Militia veteran Edmond Hays appeared seven lines above Anthony Rains in Randolph County, separated by six names, and Anthony's widow Nancy later collected her pension at Jackson, Tennessee.",
        ]),
    ],
    'ch06_frontier_1818': [
        ('ch06_frontier_1818_p0.mp3', [
            'After independence, the family pushed across the Appalachians.',
            'In August 1794, sixty-two-year-old Robert Samuel Brashear bought six hundred and forty acres on Poplar Creek and the Clinch River, making his family the first documented white settlers of present-day Roane County, Tennessee, five miles from federal troops at Fort Southwest Point.',
            "In December 1815, Robert sent his twenty-one-year-old grandson across the Smoky Mountains with two horses on a thirty-six-day winter journey to bring his wife Phoebe Nicks's remains from North Carolina so she could rest beside him in Sugar Grove Valley.",
            'His hand-carved headstone, marked born August 20, 1731, still stands in Roane County today.',
        ]),
        ('ch06_frontier_1818_p1.mp3', [
            'Twenty years after the Brashears settled Roane County, during the War of 1812, Sergeant Joseph Adkisson rode out of Roane County with the Second East Tennessee Volunteer Mounted Gunmen under Andrew Jackson, marching into Alabama for the Creek War campaign that culminated at Horseshoe Bend in March 1814.',
            'Then, on October 19, 1818, the Chickasaw Cession opened West Tennessee to settlement, and nearly every line in this archive converged on the same stretch of timber and bottomland.',
            'Local tradition recalls sixteen-year-old John Bailey walking alone from South Carolina in spring 1817 with a rifle and hunting knife, living a full year with the Chickasaw near Reagan before the treaty was signed.',
            'An older family tradition tells it by water, recalling that he floated down the Tennessee River on a raft and poled up the Beech River into Henderson County.',
            'Isaac and Samuel Brasher crossed the Tennessee River from Roane County, Jesse Hodges arrived via Wilson County, and local church tradition recalls widowed Mary Polly Dowdy Creasy leading her six children by covered wagon from Bedford County, Virginia, in the early 1830s to what was then Perry County, now Decatur County, where her family helped found Corinth Methodist Church.',
            "On Linda's Goodwin line, Ambrose Harwell's descendants moved from Iredell County, North Carolina through Giles County to Saltillo in Hardin County, Tennessee.",
            "There, the 1860 census broke open a long-standing brick wall, recording weaver Dosiann Smith and four-year-old Federic L. Smith under her father Federic Harwell's roof.",
            "After Federic died before January 1871, Nancy Harwell's 1871 widow's dower and the 1873 heirs' deed confirmed that link.",
        ]),
    ],
    'ch07_slavery': [
        ('ch07_slavery_p0.mp3', [
            'Both federal records and family biographies preserve the history of slavery in this lineage.',
            "Across four generations on Linda's Jackson and Harwell line, wills and tax rolls document slaveholding from Ambrose Jackson's 1745 Brunswick County will through Samuel Harwell in Virginia, Ambrose Harwell in Iredell County, North Carolina, and Samuel Harwell in Giles County, Tennessee.",
            "In Iredell County, clerks recorded Ambrose Harwell's 1802 will directly above his brother Lemuel's 1805 will, which freed an elderly enslaved woman named Moll so she would be a slave to no person.",
            "On Linda's McCollum line, the 1800 Wake County, North Carolina census lists twelve enslaved people in Isaac McCollum's household before he moved west to Tennessee.",
            "On Jay's Brashear line, Isaac Brashear appears as a slaveholder in early Roane County court records, and his son Samuel Brasher appears on two Federal Slave Schedules in Decatur County, with five enslaved people in 1850 and eight in 1860, tracing the aging of the same parents and children across a decade.",
            'Alongside those census counts, the Brasher family biography preserves a vivid story about Samuel and a favored enslaved man named Uncle Bill.',
            'According to that account, Samuel freed Uncle Bill, purchased the wife of his choice so they could be together, gave him a dollar for a marriage license, and insisted the couple legally marry, an event remembered locally as the first Black marriage in West Tennessee.',
            'When the Civil War broke out, Samuel deeded land in neighboring Hardin County to his enslaved families, telling them they were free to settle and farm there or go their own way.',
            'And in one family account of the wartime violence in Decatur County, when Civil War fugitives attempted to hang Samuel, it was Uncle Bill who stepped in and foiled the attack.',
            'Antebellum Tennessee law restricted private emancipation and did not formally recognize formerly enslaved marriages until 1866, so the family account likely remembers events that unfolded informally or across the war years, alongside the smaller household counts captured on the 1850 and 1860 censuses.',
        ]),
        ('ch07_slavery_p1.mp3', [
            'Other direct ancestors were documented non-slaveholding yeoman farmers.',
            'The 1782 Pittsylvania County, Virginia enumeration lists Jesse Hodges with five white residents and zero enslaved people, directly beside neighbors holding up to thirty-seven.',
            "Joseph Adkisson's 1820 and 1830 Tennessee censuses likewise record zero enslaved residents.",
            'In 1860, unlike Mississippi River plantation counties where enslaved people exceeded sixty percent of the population, upland Decatur and McNairy Counties in the Tennessee River valley stood near thirteen percent, and Henderson County near twenty-three percent, a divide that soon shaped how this region reacted to secession.',
        ]),
    ],
    'ch08_civil_war': [
        ('ch08_civil_war_p0.mp3', [
            "When Tennessee voted on secession in June 1861, West Tennessee as a whole swung sharply Confederate, yet the family's core counties stood out as a Unionist island.",
            'Decatur County voted sixty-four percent against secession, and Henderson County voted nearly fifty-six percent against.',
            "Jay's second great-grandfather Wiley Evans enlisted for the Union in Company C of the Seventh Tennessee Volunteer Cavalry, was first captured after the Battle of Lexington and paroled to Camp Chase, Ohio, and returned to his regiment in time for the spring of 1864.",
            "On March 24, 1864, during Nathan Bedford Forrest's West Tennessee raid, Confederate cavalry bluffed the Union garrison at Union City into surrendering using a fake cannon made from a log mounted on wagon wheels.",
            'Sent south as a Southern Unionist prisoner stripped of coats, shoes, and pay, Wiley Evans reached Andersonville, Georgia on April 21, 1864, died of pneumonia twelve days later on May 3, and rests in Grave 848.',
            'Back home in Henderson County, his widow Sarah Johnson, whose brother Charles James Johnson served beside him, buried two young children that September and raised their surviving family.',
        ]),
        ('ch08_civil_war_p1.mp3', [
            "Yet the war literally divided the family's own ancestral lines.",
            "On the Union side, Linda's second great-grandfather Thomas R. Holley of Henderson County enlisted in Company C of the Sixth Tennessee Cavalry and died in service in 1864.",
            'In Decatur County, Stephen Creasy named his daughters Alice Grant in February 1865 and Margaret Sherman in September 1867 after the two top Union generals.',
            'Across the same divide, three brothers on the maternal Moss line served in the war, with Joseph Moss dying at the Confederate rail hub of Corinth, Mississippi, eighteen days before the Battle of Shiloh.',
            "And on a single page of Chester County's June 1890 Special Schedule, census clerks listed Union widow Sophia Holley five lines below the crossed-out Confederate widow entry for Linda's other second great-grandmother, Mary J. Bishop, wife of William Marshall Bishop of the Twenty-First Tennessee Cavalry.",
            "Families at home farmed beside major battlefields: Shiloh to the south, and Parker's Cross Roads right inside Henderson County.",
            "Union commissioners levied the 1862 Federal Direct Tax on Decatur County farms like Judge Samuel Brasher's five hundred and fifty-five acres, while Confederate partisans, Unionist bands, and deserters from both armies raided farms across this contested borderland for supplies and retaliation until the war's end.",
        ]),
    ],
    'ch09_civic_faith': [
        ('ch09_civic_faith_p0.mp3', [
            'Across three centuries, these families were not passive bystanders; they built the counties, schools, and churches around them.',
            "From Justice of the Peace Benois Brasseuir in 1660s Maryland, to the petitioners who created Roane County in 1801, to Samuel Brasher serving as Decatur County's founding commissioner and first County Judge in 1846, to William Hardy Moss deeding land for Cabo School, civic service ran through every generation.",
        ]),
        ('ch09_six_faiths_p0.mp3', [
            "Across those same communities, the family's spiritual life spanned six distinct traditions: French Huguenots, colonial Maryland Anglicans, Presbyterians at Buffalo Creek, eight generations of Creasy Methodists at Corinth Church, Primitive Baptists, and Robert and Parthenia Bailey's independent universal faith.",
        ]),
    ],
    'ch09b_political_names': [
        ('ch09b_political_names_p0.mp3', [
            "Even children's given names preserve more than a century of shifting political loyalties across both sides of the tree.",
            "From Washington, Jefferson, and Lafayette to Decatur County's Byrd Fillmore Creasy in December 1856, postwar sisters Alice Grant and Margaret Sherman, and Chester County's Warren G. Goodwin born eighteen days after Harding won the November 1920 election, family names trace the shift from Whig to Unionist and Republican politics.",
            "And between 1848 and 1856, two separate branches named boys after President Martin Van Buren, including Grandma Maye's own granddaddy, Martin Van Buren Young.",
        ]),
    ],
    'ch09c_middle_names': [
        ('ch09c_middle_names_p0.mp3', [
            'Another unmistakable Southern custom runs across both sides of the tree: giving a child two names and calling them by the middle name.',
            'In colonial America, fewer than five percent of people had a middle name at all, but across Virginia, the Carolinas, and Tennessee, families recycling a small pool of ancestral first names began using the middle name every day to tell relatives apart.',
            'In this family, that meant E. Maynard Creasy went by Maynard, Malcolm Paul Goodwin by Paul, and Ruby Maye Young by Maye, a habit that still lives on with David Bryan Johnson and Eliza Jane Johnson.',
        ]),
    ],
    'ch10a_chester_bailey': [
        ('ch10a_chester_bailey_p0.mp3', [
            'Between 1879 and 1882, Tennessee carved Chester County out of Henderson, McNairy, and neighboring counties, shifting Goodwin, Young, Moss, and Bailey farms onto a new county map without anyone moving an inch.',
            'Near Reagan, Robert Tillman Bailey and Parthenia Stewart stayed married sixty-one years, with Uncle Robert living in the same house for seventy years, remembered as avid readers of newspapers, history, and the Bible who belonged to no church yet earned the respect of everyone around them.',
        ]),
    ],
    'ch10b_wwi_creasy': [
        ('ch10b_wwi_creasy_p0.mp3', [
            "A generation later, during World War One, all four of Jay and Linda's grandfathers, Floyd Johnson, Clint Evans, Robert Taylor Goodwin, and Hugh Calvin Young, registered for the draft.",
            'Near Finger in McNairy County, Hugh Calvin Young farmed the land as a quiet, down-to-earth father, while across in Decatur County, Albert Thomas Creasy and Maggie Austin raised the large family whose memory Mamaw Lucille shared on tape in June 2002.',
        ]),
    ],
    'ch11_crossroads': [
        ('ch11_crossroads_p0.mp3', [
            'In the twentieth century, the long migration narrowed to two rural West Tennessee households.',
            "Floyd, known to the family as Pap Johnson, and Maynard Creasy raised their son O. C. in Decatur County, where he married Wiley Evans's great-granddaughter Lucille in January 1940.",
            'Just west in Chester County, Malcolm Paul Goodwin married Ruby Maye Young, whose mother Luvenia carried forward the Bailey line.',
        ]),
    ],
    'ch12_modern': [
        ('ch12_modern_p0.mp3', [
            "On October 15, 1964, O. C. and Lucille's son Jay married Paul and Maye's daughter Linda in Henderson County.",
            'After more than a century in West Tennessee, they left to pursue college education, with Jay becoming the first in his family to attend.',
            "They headed first to Knoxville for Jay's studies at the University of Tennessee, where Brent was born in 1969, and then north to Champaign County, Illinois, where Jay continued at the University of Illinois and Bryan was born in 1974.",
            'Later that same year they settled in Columbus, Ohio, where Linda followed her sister Paulette, the first in her family to attend college, by studying at Ohio State University.',
            'Even from Ohio, visits back to West Tennessee kept the generations closely tied, like December 1979, when Brent and Bryan gathered with cousins around their great-grandmother Zada Goodwin, who had been born back in 1895.',
            'In time, Brent and his wife Tori raised Casey, Sarah, Maia, and Jay in Columbus, while Bryan and his wife Susan made their home in Chelsea, Michigan, raising Clara, Lucy, and Jane.',
            "Today, across Jay and Linda's children and seven grandchildren, a story spanning eleven ancestral generations from seventeenth-century France, Britain, Maryland, and Virginia continues forward.",
        ]),
    ],
}


def apply_tts_pronunciations(text: str) -> str:
    """TTS-only phonetic substitutions (never alters caption text)."""
    text = re.sub(r"\bHuguenots\b", "Hyoo-guh-nots", text)
    text = re.sub(r"\bHuguenot\b", "Hyoo-guh-not", text)
    text = re.sub(r"\bMamaw\b", "Ma'am-aw", text)
    text = re.sub(r"\bmamaw\b", "ma'am-aw", text)
    text = re.sub(r"\bCabo\b", "Kaybo", text)
    text = re.sub(r"\bLouis XIII\b", "Louis the Thirteenth", text)
    text = re.sub(r"\bFederic\b", "Frederick", text)
    text = re.sub(r"\bDosiann\b", "Doh-shuh-ann", text)
    text = re.sub(r"\bIredell\b", "Eye-ur-dell", text)
    text = re.sub(r"\bDinwiddie\b", "Din-wid-ee", text)
    text = re.sub(r"\bSaltillo\b", "Sal-till-oh", text)
    return text


def synthesize_paragraph(api_key: str, text: str, out_mp3: Path):
    if out_mp3.exists() and out_mp3.stat().st_size > 10_000:
        return
    tts_text = apply_tts_pronunciations(text)
    payload = json.dumps({
        "model": MODEL,
        "input": tts_text,
        "voice": VOICE,
        "response_format": "mp3",
    }).encode("utf-8")
    for attempt in range(3):
        try:
            req = urllib.request.Request(
                "https://openrouter.ai/api/v1/audio/speech",
                data=payload,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = resp.read()
            out_mp3.write_bytes(data)
            return
        except Exception as e:
            if attempt == 2:
                raise
            print(f"Retry {attempt+1} after error: {e}", flush=True)
            time.sleep(2)


def probe_duration(path: Path) -> float:
    return float(
        subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=nw=1:nk=1", str(path)
        ]).decode().strip()
    )


def detect_pauses(path: Path):
    """Find silence midpoints inside a paragraph MP3 so sentence captions align cleanly to real breaths."""
    res = subprocess.run(
        ["ffmpeg", "-i", str(path), "-af", "silencedetect=n=-34dB:d=0.22", "-f", "null", "-"],
        capture_output=True, text=True
    )
    pauses = []
    cur_start = None
    for line in res.stderr.splitlines():
        m1 = re.search(r"silence_start:\s*([0-9.]+)", line)
        m2 = re.search(r"silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)", line)
        if m1:
            cur_start = float(m1.group(1))
        elif m2 and cur_start is not None:
            end = float(m2.group(1))
            dur = float(m2.group(2))
            pauses.append(((cur_start + end) / 2.0, dur))
            cur_start = None
    return pauses


def align_sentences_to_paragraph(sentences, para_dur: float, pauses, offset: float):
    """Align sentence boundaries to nearest real detected pause within +/- 1.8s of proportional estimate."""
    total_chars = sum(len(s) for s in sentences) or 1
    boundaries = [0.0]
    cum = 0
    for i in range(len(sentences) - 1):
        cum += len(sentences[i])
        est = para_dur * (cum / total_chars)
        candidates = [p for p in pauses if abs(p[0] - est) <= 1.8 and p[0] > boundaries[-1] + 0.8 and p[0] < para_dur - 0.8]
        if candidates:
            best = min(candidates, key=lambda p: abs(p[0] - est) - p[1] * 0.6)
            boundaries.append(best[0])
        else:
            boundaries.append(est)
    boundaries.append(para_dur)

    return [
        {
            "start": round(offset + boundaries[i], 3),
            "end": round(offset + boundaries[i + 1], 3),
            "text": s,
        }
        for i, s in enumerate(sentences)
    ]


def main():
    api_key = None
    meta = {}

    for ch_key, parts in CHAPTER_PARTS.items():
        para_wavs = []
        captions = []
        t_cur = 0.0
        part_names = []

        for p_idx, (mp3_name, sentences) in enumerate(parts):
            para_text = " ".join(sentences)
            p_mp3 = NARR_DIR / mp3_name
            if not (p_mp3.exists() and p_mp3.stat().st_size > 10_000):
                if api_key is None:
                    api_key = load_api_key()
                synthesize_paragraph(api_key, para_text, p_mp3)
            part_names.append(mp3_name)

            dur = probe_duration(p_mp3)
            pauses = detect_pauses(p_mp3)
            captions.extend(align_sentences_to_paragraph(sentences, dur, pauses, t_cur))

            p_wav = BUILD_WAV_DIR / f"{Path(mp3_name).stem}.wav"
            subprocess.run(
                ["ffmpeg", "-y", "-i", str(p_mp3), "-ar", "44100", "-ac", "2", str(p_wav), "-loglevel", "error"],
                check=True,
            )
            para_wavs.append(p_wav)
            t_cur += dur

            if p_idx < len(parts) - 1:
                sil_wav = BUILD_WAV_DIR / f"_sil_{ch_key}_{p_idx}.wav"
                subprocess.run(
                    [
                        "ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
                        "-t", f"{PARA_PAUSE:.3f}", str(sil_wav), "-loglevel", "error"
                    ],
                    check=True,
                )
                para_wavs.append(sil_wav)
                t_cur += PARA_PAUSE

        concat_list = BUILD_WAV_DIR / f"_{ch_key}_list.txt"
        concat_list.write_text("\n".join(f"file '{w}'" for w in para_wavs), encoding="utf-8")
        raw_ch = BUILD_WAV_DIR / f"{ch_key}_raw.wav"
        norm_ch = BUILD_WAV_DIR / f"{ch_key}.wav"
        subprocess.run(
            ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_list), "-c", "copy", str(raw_ch), "-loglevel", "error"],
            check=True,
        )
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(raw_ch),
                "-af", "highpass=f=60,loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ar", "44100", "-ac", "2", str(norm_ch), "-loglevel", "error"
            ],
            check=True,
        )
        raw_ch.unlink(missing_ok=True)
        final_dur = probe_duration(norm_ch)
        meta[ch_key] = {"duration": round(final_dur, 3), "parts": part_names, "captions": captions}
        print(f"{ch_key}: {final_dur:.2f}s ({len(parts)} parts, {len(captions)} sentences)", flush=True)

    (NARR_DIR / "meta.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    total = sum(v["duration"] for v in meta.values())
    print(f"Total ElevenLabs v4 narration: {total:.1f}s ({total/60:.2f} min)", flush=True)


if __name__ == "__main__":
    main()
