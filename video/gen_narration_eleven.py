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
            'Over the next thirty minutes, this documentary traces that story across four acts.',
            'First, from seventeenth-century Huguenot and Chesapeake pioneers through colonial Virginia and the American Revolution.',
            'Second, across the Smoky Mountains and the 1818 Chickasaw Cession into West Tennessee.',
            'Third, through the primary records of slavery, the Civil War, and Andersonville.',
            'And finally, into the civic leadership, faith, and living voices of the twentieth-century family.',
        ]),
    ],
    'ch02_prologue': [
        ('ch02_prologue_p0.mp3', [
            'Twenty-four years after that afternoon in Henderson, Tennessee, eighty primary source collections, federal censuses, land patents, pension ledgers, and family Bibles have answered that question.',
            "They trace the shared ancestry of Jay and Linda Johnson's family, passed down to their sons Brent and Bryan and their children, across twelve generations and more than three hundred and fifty years, documenting one hundred and fifty-two direct ancestors and nearly five hundred relatives.",
        ]),
        ('ch02_prologue_p1.mp3', [
            'Nearly every branch of the tree eventually converges on four neighboring counties in West Tennessee: Decatur, Henderson, McNairy, and Chester.',
            'Those frontier communities grew so closely knit that the tree records two cases of pedigree collapse, linking the family twice to seventeenth-century Huguenot immigrant Benois Brasseuir, and twice to Revolutionary War veterans Anthony Rains and Edmond Hays.',
        ]),
        ('ch03_colonial_md_porigins.mp3', [
            'While the Huguenot Brasseuir trail on the paternal Johnson line reaches all the way back to 1620s France, the other three main lines, and the Johnson surname itself, fade much closer to home in Southern frontier records.',
            'The Johnson name reaches back to antebellum Decatur County with William Johnson, born in Tennessee about 1817, through his son James "Jim" Johnson, born in 1852, and grandson William "Bill" Johnson, born in 1878, who died young around 1905 and left his son Floyd orphaned.',
            'On the paternal Evans line, the earliest proven Evans is Thomas Evans, born in North Carolina in 1797, before the paper trail disappears into sparse pre-1850 Carolina records.',
            'Deeper branches inside the Evans line reach Henry Rains in 1730s Caroline County, Virginia, and the Evans surname points to Welsh origins alongside English and Scots-Irish kin like Rains, Hays, and Graham.',
            'On the maternal Goodwin line, the Goodwin surname reaches back to Jesse W. Goodwin, born in Virginia about 1812, who married Sarah Bailey in Mississippi in 1836 and settled in Henderson County, Tennessee by 1850.',
            'Connected ancestors Robert Jarman and Mary Meade push that same line back to 1679 in Calvert County, Maryland, pointing to English and Welsh origins across Goodwin, Sewell, Jarman, and Meade.',
            'On the maternal Young line, the Young surname reaches back to Presley M. Young, born in South Carolina about 1821, who married Elizabeth Calvery in Tishomingo County, Mississippi in 1847.',
            'Alongside him, the Holley and Bennett branch reaches back to 1780 in Union County, North Carolina, while the maternal Echols branch reaches all the way back to John Echols in seventeenth-century Virginia.',
            'Remembered in an 1850 family history as an Englishman, Echols reflects the broader English and Scots-Irish migration from Britain that populated Virginia and the Carolinas alongside the French Huguenots.',
        ]),
    ],
    'ch03_colonial_md': [
        ('ch03_colonial_md_p0.mp3', [
            'The documented journey begins in seventeenth-century France.',
            'Around 1620, Benois Brasseuir was born into the French Huguenot Protestant minority.',
            'For generations, French Protestants had lived uneasily inside a Catholic kingdom, protected only by the 1598 Edict of Nantes and a handful of fortified refuge towns.',
            'In the 1620s, King Louis XIII and Cardinal Richelieu moved to crush those Protestant strongholds, starving out the coastal port of La Rochelle in a brutal fourteen-month siege that stripped Huguenots of their political protections.',
            'As royal pressure, restrictions on worship, and fears of forced conversion closed in across France, tens of thousands of Huguenot families fled abroad to England, the Dutch Republic, and the English colonies in North America.',
            'Huguenot genealogies place Benois and his wife Mary Richford in Kent, England, on the Isle of Thanet, before their Atlantic crossing.',
            'By the 1640s, they had settled in Nansemond County, Virginia, where their son Robert was born about 1646.',
            "Around 1658, they moved north across the Potomac to Calvert County, Maryland, joining religious dissenters seeking shelter under Maryland's 1649 Act of Toleration.",
            'In December 1662, Governor Charles Calvert issued a proclamation of denization making the French-born family free citizens of Maryland, where Benois served as a county commissioner and justice of the peace.',
        ]),
        ('ch03_colonial_md_p1.mp3', [
            'Beside the Brashears along the Chesapeake Bay lived four more ancestral families, rooted in Maryland for nearly ninety years, from the late 1650s into the 1740s.',
            "For three generations, these tidewater planters raised tobacco for export to England, farming Calvert, Anne Arundel, and Prince George's Counties.",
            'In 1659, Richard Tydings claimed fifty acres in Anne Arundel County after completing his term of indentured servitude, eventually building a five-hundred-acre estate on the Gunpowder River.',
            'His daughter Mary married Philip Dowell at Old Herring Creek Church in 1702, while Samuel Brashear married Ann Jones, daughter of Calvert County carpenter William Jones.',
            "Across the bay on Maryland's Eastern Shore lived the Nicks and Price families of Talbot County, along with Robert Jarman and Mary Meade, until depleted coastal tobacco soils finally pushed younger planter families southwest toward Virginia and Carolina.",
        ]),
    ],
    'ch04_va_regulators': [
        ('ch04_va_regulators_p0.mp3', [
            'At the same time, six more ancestral branches took root across colonial Virginia, clearing small tobacco and mixed-crop farms across the Southside creek bottoms and Blue Ridge foothills.',
            'In Lunenburg and Halifax Counties, Abraham Echols patented land on Childrey Creek and James Hodges farmed near Bradley Creek on the 1748 tithe list, in an economy where cured tobacco served as currency, echoed in family lore that Mary Collins crossed the Atlantic with her passage paid in tobacco.',
            'West in the Blue Ridge foothills of Bedford County, John Creasy and William Dowdy farmed adjoining tracts along Goose Creek for three generations, raising corn, grain, and livestock, where their children Vernon Byrd Creasy and Mary Polly Dowdy married in 1794.',
            'Nearby, Henry and Anthony Rains farmed in Caroline County before moving south into North Carolina for fresh backcountry land, while the Adkisson, Moss, and Puckett families worked yeoman farms in Halifax and Pittsylvania Counties.',
        ]),
        ('ch04_va_regulators_p1.mp3', [
            'By 1746, Robert C. Brashears and Charity Dowell had traveled down the Great Wagon Road to Buffalo Creek in Guilford County, North Carolina, joining the settlers who founded Buffalo Presbyterian Church.',
            "Soon the Nicks, Hays, Rains, Austin, Stewart, and Sewell families settled across North Carolina's Piedmont and coastal plain.",
            'Those Piedmont farms sat squarely at the center of the War of the Regulation, the backcountry uprising against corrupt royal court fees that ended in the Battle of Alamance in May 1771, just miles from Buffalo Creek.',
        ]),
    ],
    'ch05_revolution': [
        ('ch05_revolution_p0.mp3', [
            'When the American Revolution reached the South, primary pension rolls and military records document four direct ancestors who answered the call: Jesse Hodges, Anthony Rains, Edmond Hays, and Samuel Sewell.',
            "Remarkably, two direct ancestors from opposite sides of the family tree fought on the exact same battlefield: the Battle of Guilford Court House on March 15, 1781, the clash that crippled Lord Cornwallis's British army before Yorktown.",
        ]),
        ('ch05_revolution_p1.mp3', [
            "In October 1780, twenty-six-year-old Jesse Hodges volunteered in Pittsylvania County, Virginia, marching into General Nathanael Greene's army.",
            "When Greene ran short of transport, commanders sent Jesse home with three guards to fetch his own wagon and team, which he drove through Ramseur's Mill, Guilford Court House, and Troublesome Iron Works.",
            'Across the same field stood Anthony Rains of the North Carolina Continental Line.',
            "Fifty years later, on the 1831 North Carolina Revolutionary Pension Roll, Anthony Rains and South Carolina Militia veteran Edmond Hays appeared just six lines apart in Randolph County, and Anthony's widow Nancy later collected her pension at Jackson, Tennessee.",
        ]),
    ],
    'ch06_frontier_1818': [
        ('ch06_frontier_1818_p0.mp3', [
            'After independence, the family pushed across the Appalachians.',
            'In August 1794, sixty-three-year-old Robert Samuel Brashear bought six hundred and forty acres on Poplar Creek and the Clinch River, making his family the first documented white settlers of present-day Roane County, Tennessee, five miles from federal troops at Fort Southwest Point.',
            "In December 1815, Robert sent his twenty-one-year-old grandson across the Smoky Mountains with two horses on a thirty-six-day winter journey to bring his wife Phoebe Nicks's remains from North Carolina so she could rest beside him in Sugar Grove Valley.",
            'His hand-carved headstone, marked born May 20, 1731, still stands in Roane County today.',
        ]),
        ('ch06_frontier_1818_p1.mp3', [
            'Two decades later, during the War of 1812, Sergeant Joseph Adkisson rode out of Roane County with the Second East Tennessee Volunteer Mounted Gunmen under Andrew Jackson, marching into Alabama for the Creek War campaign that culminated at Horseshoe Bend in March 1814.',
            'Then, on October 19, 1818, the Chickasaw Cession opened West Tennessee to settlement, and nearly every line in this archive converged on the same stretch of timber and bottomland.',
            'Fifteen-year-old John Bailey had already walked alone from South Carolina in 1817 with a rifle and hunting knife, living a full year with the Chickasaw near Reagan before the treaty was signed.',
            'An older family tradition tells it by water, recalling that he floated down the Tennessee River on a raft and poled up the Beech River into Henderson County.',
            'Isaac and Samuel Brasher crossed the Tennessee River from Roane County, Jesse Hodges arrived via Wilson County, and around 1830 widowed Mary Polly Dowdy Creasy led her six children by covered wagon from Bedford County, Virginia, to help found Corinth Methodist Church in Decatur County.',
        ]),
    ],
    'ch07_slavery': [
        ('ch07_slavery_p0.mp3', [
            'Primary records also let us examine the history of slavery in this lineage honestly, separating contemporary documents from later family stories.',
            'On the paternal Brashear line, Isaac Brashear appears as a slaveholder in early Roane County records, and his son Samuel Brasher is documented on two original Federal Slave Schedules in Decatur County: holding five enslaved people in 1850, and eight in 1860, tracing the aging of the same enslaved parents and children across a decade.',
            'While a later family biography recalled twenty enslaved people and a wartime land gift to a favored man named Uncle Bill, the census schedules fix the actual count at five and eight, and antebellum Tennessee law restricted both private manumission and legal slave marriage until 1865.',
        ]),
        ('ch07_slavery_p1.mp3', [
            'Other direct ancestors were documented non-slaveholding yeoman farmers.',
            'The 1782 Pittsylvania County, Virginia enumeration lists Jesse Hodges with five white residents and zero enslaved people, directly beside neighbors holding up to thirty-seven.',
            "Joseph Adkisson's 1820 and 1830 Tennessee censuses likewise record zero enslaved residents.",
            'In 1860, unlike Mississippi River plantation counties where enslaved people exceeded sixty percent of the population, Decatur and McNairy Counties along the Tennessee River stood near thirteen percent, a divide that soon shaped how this region reacted to secession.',
        ]),
    ],
    'ch08_civil_war': [
        ('ch08_civil_war_p0.mp3', [
            "When Tennessee voted on secession in June 1861, West Tennessee as a whole swung sharply Confederate, yet the family's core counties stood out as a Unionist island.",
            'Decatur County voted sixty-four percent against secession, and Henderson County voted nearly fifty-six percent against.',
            'Third great-grandfather Wiley Evans enlisted for the Union in Company C of the Seventh Tennessee Volunteer Cavalry, was first captured after the Battle of Lexington and paroled to Camp Chase, Ohio, and returned to his regiment in time for the spring of 1864.',
            "On March 24, 1864, during Nathan Bedford Forrest's West Tennessee raid, Confederate cavalry bluffed the Union garrison at Union City into surrendering using a fake cannon made from a log mounted on wagon wheels.",
            'Sent south as a Southern Unionist prisoner stripped of coats, shoes, and pay, Wiley Evans reached Andersonville, Georgia on April 21, 1864, died of pneumonia twelve days later on May 3, and rests in Grave 848, while his widow Sarah Johnson, whose brother Charles James Johnson served beside him, buried two young children that September and raised their surviving family in Henderson County.',
        ]),
        ('ch08_civil_war_p1.mp3', [
            "Yet the war literally divided the family's own ancestral lines.",
            "On the Union side, maternal fourth great-grandfather Thomas R. Holley of Henderson County enlisted in Company C of the Sixth Tennessee Cavalry and died in service in 1864, while Decatur County's Stephen Creasy named his newborn daughters Allice Grant and Margarett Sherman in tribute to Union generals.",
            'Across the same divide, three brothers on the maternal Moss line fought for the Confederacy, and Joseph Moss died at Corinth, Mississippi, just eighteen days before the Battle of Shiloh.',
            "Families at home farmed beside major battlefields: Shiloh to the south, and Parker's Cross Roads right inside Henderson County.",
            "Union commissioners levied the 1862 Federal Direct Tax on Decatur County farms like Judge Samuel Brasher's five hundred and fifty-five acres, and guerrilla raids terrorized the countryside until the war's end.",
        ]),
    ],
    'ch09_civic_faith': [
        ('ch09_civic_faith_p0.mp3', [
            'Across three centuries, these families were not passive bystanders; they built the counties, schools, and churches around them.',
            "From Justice of the Peace Benois Brasseuir in 1660s Maryland, to the petitioners who created Roane County in 1801, to Samuel Brasher serving as Decatur County's founding commissioner and first County Judge in 1846, to William Hardy Moss deeding land for Cabo School, civic service ran through every generation.",
        ]),
        ('ch09_six_faiths_p0.mp3', [
            "Across those same communities, the family's spiritual life spanned six distinct traditions: French Huguenots, colonial Maryland Anglicans, Buffalo Presbyterians, eight generations of Creasy Methodists at Corinth Church, Primitive Baptists, and Robert and Parthenia Bailey's independent universal faith.",
        ]),
    ],
    'ch09b_political_names': [
        ('ch09b_political_names_p0.mp3', [
            "Even children's given names preserve one hundred and thirty years of shifting political loyalties across both sides of the tree.",
            "In 1793 came German Washington Sewell, followed by Marquis de Lafayette Hodges in 1828, Hugh Lawson White Bishop for the Tennessee Whigs in the 1830s, and Judge Samuel Brasher's sons Jefferson and Benjamin in the 1840s.",
            'In 1845, Jesse Goodwin named his son Thomas Jefferson Goodwin.',
            'Then two separate lines named sons for eighth President and 1848 Free Soil nominee Martin Van Buren: Martin Van Buren Brasher in 1848, and Martin Van Buren Young in 1856.',
            'That same decade brought two more West Tennessee Lafayette namesakes on the maternal Goodwin line: Marquis Lafayette Goodwin in 1850, and Frederick Lafayette Smith in 1859.',
            'After the Civil War came Allice Grant in 1865 and Margarett Sherman Creasy in 1868, and finally Warren G. Goodwin in 1921, honoring the first Republican presidential nominee to carry Tennessee since Reconstruction.',
        ]),
    ],
    'ch09c_middle_names': [
        ('ch09c_middle_names_p0.mp3', [
            'Another unmistakable Southern naming custom runs across both sides of this family tree: giving a child two names and calling them by the middle name.',
            'In colonial English America, fewer than five percent of residents had a middle name at all, and this archive mirrors that shift, climbing from seven percent in the sixteen hundreds to sixty-five percent by the late eighteen hundreds.',
            'Across Virginia, the Carolinas, and Tennessee, English and Scots-Irish families recycled a small pool of ancestral first names and often paired them with surname-style middle names like Byrd, Woodson, and Tillman, making the middle name the everyday way to tell relatives apart.',
            'On the paternal line, Vernon Byrd Creasy went by Bird, Mary Polly Dowdy by Polly, Albert Thomas Creasy by Thomas, and E. Maynard Creasy by Maynard.',
            'On the maternal line, Lydia Margaret Holley went by Margaret, Matilda Luvenia Bailey by Luvenia, Malcolm Paul Goodwin by Paul, and Ruby Maye Young by Maye, a tradition that continues today with David Bryan Johnson and Eliza Jane Johnson.',
        ]),
    ],
    'ch10a_chester_bailey': [
        ('ch10a_chester_bailey_p0.mp3', [
            'Between 1879 and 1882, Tennessee carved Chester County out of Henderson and McNairy, shifting Goodwin, Young, Moss, and Bailey farms onto a new county map without anyone moving an inch.',
            'Near Reagan, Robert Tillman Bailey and Parthenia Stewart stayed married sixty-one years and lived in the same home for seventy-two years, remembered as avid readers of newspapers, history, and the Bible who belonged to no church yet earned the respect of everyone around them.',
        ]),
    ],
    'ch10b_wwi_creasy': [
        ('ch10b_wwi_creasy_p0.mp3', [
            'A generation later, during World War One, three great-grandfathers, Floyd Johnson, Clint Evans, and Hugh Calvin Young, registered for the draft.',
            'In Chester County, Hugh Calvin Young farmed the land as a quiet, down-to-earth father, while across in Decatur County, Albert Thomas Creasy and Maggie Austin raised the large family whose memory Mamaw Lucille shared on tape in June 2002.',
        ]),
    ],
    'ch11_crossroads': [
        ('ch11_crossroads_p0.mp3', [
            'In the twentieth century, the long migration narrowed to two rural West Tennessee households.',
            "Floyd, known to the family as Pap Johnson, and Maynard Creasy raised their son O. C. in Decatur County, where he married Wiley Evans's granddaughter Lucille in January 1940.",
            'Just west in Chester County, Malcolm Paul Goodwin married Ruby Maye Young, whose mother Luvenia carried forward the Bailey line.',
        ]),
    ],
    'ch12_modern': [
        ('ch12_modern_p0.mp3', [
            "On October 15, 1964, O. C. and Lucille's son Jay married Paul and Maye's daughter Linda in Henderson County.",
            'After more than a century in West Tennessee, they moved to pursue college education, with Jay becoming the first in his family to attend college.',
            "They headed first to Knoxville for Jay's studies at the University of Tennessee, where Brent was born in 1969, and then north to Champaign County, Illinois, where Jay continued at the University of Illinois and Bryan was born in 1974.",
            'Later that same year they settled in Columbus, Ohio, where Linda followed her sister Paulette, the first in her family to attend college, by pursuing college education at Ohio State University.',
            'In Columbus, Brent and his wife Tori raised Casey, Sarah, Maia, and Jay, while Bryan and his wife Susan later made their home in Chelsea, Michigan, raising Clara, Lucy, and Jane.',
            "Today, across Jay and Linda's children and seven grandchildren, a twelve-generation story stretching from seventeenth-century France, Britain, Maryland, and Virginia continues forward.",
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
