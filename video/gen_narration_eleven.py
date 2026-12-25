import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VIDEO_DIR = Path(__file__).resolve().parent
FAMILY_TREE_APP = ROOT.parent / "family-tree-app"
if str(FAMILY_TREE_APP) not in sys.path:
    sys.path.insert(0, str(FAMILY_TREE_APP))

from video_kit.narration_pipeline import (
    align_sentences_to_paragraph,
    build_narration_chapters,
    detect_pauses,
    load_api_key as _load_api_key,
    make_elevenlabs_synthesizer,
    prepare_narration as _prepare_narration,
    probe_duration,
    require_current_narration as _require_current_narration,
    speech_inputs as _speech_inputs,
    synthesize_paragraph as _synthesize_paragraph,
)

NARR_DIR = VIDEO_DIR / "narration"
BUILD_WAV_DIR = ROOT / ".cache" / "video_build" / "narration_wav"
NARR_DIR.mkdir(parents=True, exist_ok=True)
BUILD_WAV_DIR.mkdir(parents=True, exist_ok=True)

MODEL = "elevenlabs/eleven-v4"
VOICE = "bill"
PARA_PAUSE = 0.85


def load_api_key():
    return _load_api_key(ROOT)


# Documentary narration script: maps chapter key -> [(mp3_filename, [sentences...]), ...]
CHAPTER_PARTS = {
    "ch01b_overview": [
        ("ch01b_overview_p0.mp3", [
            "In June 2002, Bryan asked his two grandmothers, Maye Goodwin and Lucille Johnson, how far back they could remember.",
            "Maye wanted to get her paper. To follow both of their families further back, we turned to the records that survive.",
            "There are Maryland land grants and Tennessee census pages.",
            "There are wills that name people held in slavery, and pension records from the Civil War.",
            "And there are some things only Maye and Lucille could tell us.",
        ]),
    ],
    "ch02_prologue": [
        ("ch02_prologue_p0.mp3", [
            "The two women were the mothers of Linda and Jay Johnson.",
            "Maye married Paul Goodwin in 1941. Lucille married O.C. Johnson the year before.",
            "Their stories kept leading us back to the same small corner of Tennessee.",
        ]),
        ("ch02_prologue_p1.mp3", [
            "Nearly every branch of the tree eventually converges on four neighboring counties in West Tennessee: Decatur, Henderson, McNairy, and Chester.",
            "Those frontier communities grew so closely knit that the tree shows two cases of pedigree collapse, where related branches intermarried, linking the family twice to seventeenth-century Huguenot immigrant Benois Brasseuir, and twice to Revolutionary War veterans Anthony Rains and Edmond Hays.",
        ]),
    ],
    "ch03_colonial_md": [
        ("ch03_colonial_md_p0.mp3", [
            "The documented journey begins in seventeenth-century France.",
            "Around 1620, Benois Brasseuir was born into the French Huguenot Protestant minority.",
            "For generations, French Protestants had lived uneasily inside a Catholic kingdom, protected only by the 1598 Edict of Nantes and a handful of fortified refuge towns.",
            "In the 1620s, King Louis XIII and Cardinal Richelieu moved to crush those Protestant strongholds, starving out the coastal port of La Rochelle in a brutal fourteen-month siege that stripped Huguenots of their political protections.",
            "As royal pressure, restrictions on worship, and fears of forced conversion closed in across France, thousands of Huguenots fled abroad to England, the Dutch Republic, and the English colonies in North America.",
            "Huguenot genealogies place Benois and his wife Mary on the Isle of Thanet in Kent, England, before the crossing.",
            "A colonial land record says a Brasseuir paid for the passage of a woman named Mary Richford. She may have been Benois's wife, though no record yet confirms it.",
            "By the 1640s, they had settled in Nansemond County, Virginia, where their son Robert was born about 1646.",
            "Around 1658, they moved north across the Potomac to Calvert County, Maryland, joining religious dissenters seeking shelter under Maryland's 1649 Act of Toleration.",
            "In December 1662, Maryland granted Benois and his family the status of free denizens, giving foreign-born settlers legal rights to own land and hold office. Benois served as a county commissioner and justice of the peace.",
        ]),
        ("ch03_colonial_md_pbritish.mp3", [
            "For most of the families who came from the British Isles, the crossing is harder to trace.",
            "A surname may suggest where to look, but it can't tell us where someone was born.",
        ]),
        ("ch03_colonial_md_ppush.mp3", [
            "What brought people across the Atlantic?",
            "Some English workers agreed to years of labor in exchange for the cost of the voyage.",
            "For others, the chance to worship freely mattered.",
            "Family accounts place Daniel McCollum's birth in Scotland. Land records put him on Hogan's Creek in North Carolina. We know more about his farm than why he left home.",
        ]),
        ("ch03_colonial_md_ptrends.mp3", [
            "The rivers help us follow the settlers inland.",
            "English ships carried tobacco out of the Chesapeake, and workers arrived to tend the crop along its tidal creeks.",
            "Other newcomers made their way south through the Shenandoah Valley.",
            "In the Carolina interior, their farms bordered streams that turn up again and again in deeds.",
            "Before we follow them south, we go back to Maryland, where one ancestor arrived as a servant and built an estate.",
        ]),
        ("ch03_colonial_md_p1.mp3", [
            "Beside the Brashears along the Chesapeake Bay lived several more ancestral families, rooted in Maryland for nearly ninety years, from the late 1650s into the 1740s.",
            "For three generations, these tidewater planters raised tobacco for export to England across Calvert, Anne Arundel, Prince George's, and Talbot Counties.",
            "One of them, Richard Tydings, arrived as an indentured servant, claimed fifty acres in 1659 after earning his freedom, and went on to build a five-hundred-acre estate on the Gunpowder River.",
            "As intensive tobacco farming exhausted coastal soils and crowded tidewater land, younger generations moved southwest toward cheaper farms in Virginia and the Carolinas.",
        ]),
    ],
    "ch04_va_regulators": [
        ("ch04_va_regulators_p0.mp3", [
            "At the same time, seven more ancestral branches took root across colonial Virginia, clearing small tobacco and mixed-crop farms along Southside creeks and in the Blue Ridge foothills.",
            "In an economy where cured tobacco itself served as currency, family lore even remembered one ancestor, Mary Collins, crossing the Atlantic with her passage paid in tobacco.",
            "Along Goose Creek in Bedford County, the Creasy and Dowdy families farmed adjoining tracts for three generations.",
            "In Southside Brunswick and Dinwiddie Counties, Ambrose Jackson's 1745 will and the 1748 poll list document Ambrose Jackson and his son-in-law Samuel Harwell, nicknamed Little Sam.",
            "Other Virginia branches worked yeoman farms from Tidewater Caroline County to Halifax and Pittsylvania before pushing south into North Carolina.",
        ]),
        ("ch04_va_regulators_p1.mp3", [
            "By 1746, the Brashears had traveled down the Great Wagon Road to Buffalo Creek in present-day Guilford County, North Carolina, joining the community that founded Buffalo Presbyterian Church in 1756.",
            "Soon several more branches of the family settled across the North Carolina Piedmont, placing them squarely at the center of the War of the Regulation, the backcountry uprising against corrupt royal court fees that ended in the Battle of Alamance in May 1771, just miles from Buffalo Creek.",
        ]),
    ],
    "ch05_revolution": [
        ("ch05_revolution_p0.mp3", [
            "Seven people in the tree supported the American Revolution.",
            "Five of them were Jesse Hodges, Anthony Rains, Edmond Hays, Samuel Sewell and Samuel Harwell.",
            "The other two, Daniel McCollum and Mary Thrasher, were husband and wife. The records describe their service, but their tie to Linda is less certain. It runs through Nancy McCollum, and that link rests on indirect evidence.",
            "Two men in Jay and Linda's families, one on each side, took part in the Guilford Court House campaign in North Carolina. One drove a supply wagon.",
        ]),
        ("ch05_revolution_p1.mp3", [
            "In October 1780, twenty-six-year-old Jesse Hodges volunteered in Pittsylvania County, Virginia, marching south to join General Nathanael Greene's army.",
            "When Greene ran short of transport in February 1781, commanders sent Jesse home with three guards to fetch his own wagon and team, which he drove through the Guilford Court House campaign and on to Troublesome Iron Works.",
            "Anthony Rains of the North Carolina Continental Line also served in that campaign.",
            "More than fifty years later, on the 1835 North Carolina Revolutionary Pension Roll, South Carolina Militia veteran Edmond Hays appeared just seven lines above Anthony Rains in Randolph County, and Anthony's widow Nancy later collected her pension at Jackson, Tennessee.",
        ]),
    ],
    "ch06_frontier_1818": [
        ("ch06_frontier_1818_p0.mp3", [
            "After independence, the family pushed across the Appalachians.",
            "In August 1794, Robert Samuel Brashear bought six hundred and forty acres on Poplar Creek and the Clinch River in what is now Roane County, Tennessee. Settlement there encroached on contested Cherokee land.",
            "In December 1815, Robert sent his twenty-one-year-old grandson across the Smoky Mountains with two horses on a thirty-six-day winter journey to bring his wife Phoebe Nicks's remains from North Carolina so she could rest beside him in Sugar Grove Valley.",
            "His hand-carved headstone, marked born August 20, 1731, still stands in Roane County today.",
        ]),
        ("ch06_frontier_1818_p1.mp3", [
            "Twenty years after the Brashears settled Roane County, during the War of 1812, Sergeant Joseph Adkisson rode out of Roane County with the Second East Tennessee Volunteer Mounted Gunmen under Andrew Jackson, marching into Alabama for the Creek War campaign that culminated at Horseshoe Bend in March 1814.",
            "Then, on October 19, 1818, the Chickasaw Cession, a federal treaty transferring Chickasaw lands between the Tennessee and Mississippi Rivers, opened West Tennessee to land warrants and cheap frontier acreage, and nearly every line in this archive converged on the same stretch of timber and bottomland.",
            "Local tradition recalls sixteen-year-old John Bailey walking alone from South Carolina in spring 1817 with a rifle and hunting knife, living a full year with the Chickasaw near Reagan before the treaty was signed.",
            "An older family tradition tells it by water, recalling that he floated down the Tennessee River on a raft and poled up the Beech River into Henderson County.",
            "Isaac and Samuel Brasher crossed the Tennessee River from Roane County, Jesse Hodges arrived via Wilson County, and local church tradition recalls widowed Mary Polly Dowdy Creasy leading her six children by covered wagon from Bedford County, Virginia, in the early 1830s to what was then Perry County, now Decatur County, where her family helped found Corinth Methodist Church.",
            "On Linda's Goodwin line, Ambrose Harwell's descendants moved from Iredell County, North Carolina through Giles County to Saltillo in Hardin County, Tennessee.",
            "The 1860 census lists a weaver named Dosiann Smith and her four-year-old son, Frederick Smith, in the household of her father, Frederick Harwell.",
            "The census taker misspelled the name of both Fredericks. The dower set aside for Frederick Harwell's widow, Nancy, and a later heirs' deed help confirm the relationship.",
            "On Jay's side, Lucille remembered her family coming from North Carolina. Her parents, Clint Evans and Lina Hays, were both born in Tennessee, but Lina's father and several of their grandparents were North Carolina natives.",
        ]),
    ],
    "ch07_slavery": [
        ("ch07_slavery_p0.mp3", [
            "Both federal records and family biographies preserve the history of slavery in this lineage.",
            "In Virginia in 1745, Ambrose Jackson's will named two people he enslaved, Bango and Beck. Wills and tax rolls document slavery across four generations of the Jackson and Harwell families on Linda's side.",
            "In Iredell County, clerks recorded Ambrose Harwell's 1802 will directly above his brother Lemuel's 1805 will, which freed an elderly enslaved woman named Moll so she would be a slave to no person.",
            "On the McCollum line, whose link to Linda is indirect, the 1800 census lists twelve enslaved people in Isaac McCollum's household in Wake County, North Carolina.",
            "On Jay's side, Samuel Brasher enslaved five people in Decatur County in 1850. In 1860, the census listed eight.",
            "The schedules leave their names blank, so they can't tell us who was related, or whether the same people were counted in both years.",
            "A family biography remembers one man as Uncle Bill. It tells the story of his marriage and says Samuel offered land to the families he had enslaved, but we have yet to find a marriage record or deed that confirms either account.",
        ]),
        ("ch07_slavery_p1.mp3", [
            "Other census pages give us a narrower view. They show households that held no enslaved people in the years they were counted.",
            "The 1782 Pittsylvania County, Virginia enumeration lists Jesse Hodges with five white residents and zero enslaved people, directly beside neighbors holding up to thirty-seven.",
            "Joseph Adkisson's 1820 and 1830 Tennessee censuses likewise record zero enslaved residents.",
            "In 1860, unlike Mississippi River plantation counties where enslaved people exceeded sixty percent of the population, upland Decatur and McNairy Counties in the Tennessee River valley stood near thirteen percent, and Henderson County near twenty-three percent, a divide that soon shaped how this region reacted to secession.",
        ]),
    ],
    "ch08_civil_war": [
        ("ch08_civil_war_p0.mp3", [
            "When Tennessee voted on secession in June 1861, West Tennessee as a whole swung sharply Confederate, yet the family's core counties stood out as a Unionist island.",
            "Decatur County voted sixty-four percent against secession, and Henderson County voted nearly fifty-six percent against.",
            "Jay's second great-grandfather Wiley Evans enlisted for the Union in Company C of the Seventh Tennessee Volunteer Cavalry, was first captured after the Battle of Lexington and paroled to Camp Chase, Ohio, and returned to his regiment in time for the spring of 1864.",
            "On March 24, 1864, during Nathan Bedford Forrest's West Tennessee raid, Confederate cavalry bluffed the Union garrison at Union City into surrendering using a fake cannon made from a log mounted on wagon wheels.",
            "Sent south as a Southern Unionist prisoner stripped of coats, shoes, and pay, Wiley Evans reached Andersonville, Georgia on April 21, 1864, died of pneumonia twelve days later on May 3, and rests in Grave 848.",
            "Back home in Henderson County, his widow Sarah Johnson, whose brother Charles James Johnson served beside him, buried two young children that September and raised their surviving family.",
        ]),
        ("ch08_civil_war_p1.mp3", [
            "The war also divided families in West Tennessee.",
            "Linda's great-great-grandfather Thomas Holley died in Union cavalry service in 1864, though two records disagree about his regiment.",
            "Joseph Moss, a brother of another of her great-great-grandfathers, died at Corinth, Mississippi, eighteen days before the Battle of Shiloh. The place where he died doesn't tell us which side he served on.",
            "In 1890, a census taker in Chester County listed Thomas's widow, Sophia Holley, five lines below Mary Bishop, also one of Linda's great-great-grandmothers. Mary's entry, marked Confederate, was crossed out.",
            "Families at home farmed beside major battlefields: Shiloh to the south, and Parker's Cross Roads right inside Henderson County.",
            "Union commissioners levied the 1862 Federal Direct Tax on Decatur County farms like Judge Samuel Brasher's five hundred and fifty-five acres, while Confederate partisans, Unionist bands, and deserters from both armies raided farms across this contested borderland for supplies and retaliation until the war's end.",
        ]),
    ],
    "ch09_civic_faith": [
        ("ch09_civic_faith_p0.mp3", [
            "Across the hill counties along the Tennessee River, small family farms raised and hand-picked cotton alongside corn, livestock, and timber as their main cash crop from the 1800s well into the mid-twentieth century.",
            "Unlike the sprawling plantations along the Mississippi, these were family-worked smallholdings where every season's harvest paid taxes, store accounts, and land debts.",
            "Some of the names we find on those farms also appear in courthouse records and church histories.",
            "From Justice of the Peace Benois Brasseuir in 1660s Maryland, to the petitioners who created Roane County in 1801, to Samuel Brasher serving as Decatur County's founding commissioner and first County Judge in 1846, to William Hardy Moss deeding land for Cabo School, civic service ran through every generation.",
        ]),
        ("ch09_six_faiths_p0.mp3", [
            "Across those same communities, the family's spiritual life spanned six distinct traditions: French Huguenots, colonial Maryland Anglicans, Presbyterians at Buffalo Creek, eight generations of Creasy Methodists at Corinth Church, Primitive Baptists, and Robert and Parthenia Bailey's independent universal faith.",
        ]),
    ],
    "ch09b_political_names": [
        ("ch09b_political_names_p0.mp3", [
            "Across more than a century, given names in both the Johnson and Goodwin families trace a vivid arc of political allegiances.",
            "Around 1793, German Washington Sewell carried the Early Republic patriotism of George Washington's presidency.",
            "In 1828, Marguis D. L. Hodges honored Revolutionary hero the Marquis de Lafayette right after his triumphant 1824 and 1825 American farewell tour.",
            "In the 1830s, Hugh L. W. Bishop took the name of Hugh Lawson White, the Tennessee Whig senator who broke with Andrew Jackson and carried Tennessee in the 1836 presidential race.",
            "In the 1840s, Judge Samuel Brasher named his sons Jefferson and Benjamin for Thomas Jefferson and Benjamin Franklin, honoring Founding Era ideals.",
            "In 1845, Jesse Goodwin and Sarah Bailey echoed that same Founding tradition on the maternal line with their son Thomas Jefferson Goodwin.",
        ]),
        ("ch09b_political_names_p1.mp3", [
            "In 1848 and 1856, both sides of the tree turned to Martin Van Buren, the eighth President and 1848 anti-slavery Free Soil nominee, in Martin V. Brasher and Martin Van Buren Young.",
            "Between 1850 and 1856, Marcus L. Goodwin and Frederick L. Smith carried the West Tennessee tribute to the Marquis de Lafayette forward a generation later.",
            "In December 1856, Byrd Fillmore Creasy was born weeks after former Whig president Millard Fillmore's final run for the White House.",
            "Then came the Creasy family's unmistakable pro-Union loyalty during the war and Reconstruction: Alice Grant in February 1865, before the Civil War had even ended, and Margaret Sherman in 1867, named for Union generals Ulysses S. Grant and William T. Sherman.",
            "And in November 1920, Warren G. Goodwin was born eighteen days after Warren G. Harding's Republican landslide, echoing the hill counties' lasting shift from Unionist Whig to Republican.",
            "And for Maye, the Martin Van Buren name was personal.",
        ]),
    ],
    "ch09c_middle_names": [
        ("ch09c_middle_names_p0.mp3", [
            "Another unmistakable Southern custom runs across both sides of the tree: giving a child two names and calling them by the middle name.",
            "In colonial America, fewer than five percent of people had a middle name at all, but across Virginia, the Carolinas, and Tennessee, families recycling a small pool of ancestral first names began using the middle name every day to tell relatives apart.",
            "In this family, that meant Elvie Maynard Creasy went by Maynard, Malcolm Paul Goodwin by Paul, and Ruby Maye Young by Maye, a habit that still lives on with David Bryan Johnson and Eliza Jane Johnson.",
        ]),
    ],
    "ch10a_chester_bailey": [
        ("ch10a_chester_bailey_p0.mp3", [
            "Between 1879 and 1882, Tennessee carved Chester County out of Henderson, McNairy, and neighboring counties, shifting Goodwin, Young, Moss, and Bailey farms onto a new county map without anyone moving an inch.",
            "Near Reagan, Robert Tillman Bailey and Parthenia Stewart were married for sixty-one years, and Uncle Robert lived in the same house for seventy.",
            "They were remembered as avid readers of newspapers, history and the Bible, who belonged to no church yet earned the respect of everyone around them.",
            "Their son Edgar was Maye's grandfather.",
        ]),
    ],
    "ch10b_wwi_creasy": [
        ("ch10b_wwi_creasy_p0.mp3", [
            "All four of Jay and Linda's grandfathers registered for the First World War draft: Hugh Young, Floyd Johnson, Clint Evans and Robert Taylor Goodwin.",
            "Floyd married Elvie Maynard Creasy of Decatur County. She was O.C.'s mother, and Lucille called her Mam.",
        ]),
    ],
    "ch11_crossroads": [
        ("ch11_crossroads_p0.mp3", [
            "With his grandmother's help, Floyd grew up to be the man the family called Pap Johnson.",
            "He and Maynard Creasy raised their son O.C. in Decatur County, where he married Wiley Evans's great-granddaughter Lucille in January 1940.",
            "Just west in Chester County, Malcolm Paul Goodwin married Ruby Maye Young, whose mother Luvenia carried forward the Bailey line.",
        ]),
    ],
    "ch12_modern": [
        ("ch12_modern_p0.mp3", [
            "On October 15, 1964, O.C. and Lucille's son Jay married Paul and Maye's daughter Linda in Henderson County.",
            "After more than a century of small cotton and family farms in West Tennessee, postwar farm mechanization and expanding state universities opened a different path. Jay would be the first in his family to attend college.",
            "He and Linda went first to Knoxville, where Jay studied at the University of Tennessee and Brent was born in 1969.",
            "Then they moved north to Champaign County, Illinois, where Jay continued at the University of Illinois and Bryan was born in 1974.",
            "Later that same year they settled in Columbus, Ohio, where Linda followed her sister Paulette, the first in her family to attend college, by studying at Ohio State University.",
            "Even from Ohio, visits back to West Tennessee kept the generations closely tied, like December 1979, when Brent and Bryan gathered with cousins around their great-grandmother Zada Goodwin, who had been born back in 1895.",
            "In time, Brent and his wife Tori raised Casey, Sarah, Maia, and Jay in Columbus, while Bryan and his wife Susan made their home in Chelsea, Michigan, raising Clara, Lucy, and Jane.",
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
    text = re.sub(r"\bDosiann\b", "Doh-shuh-ann", text)
    text = re.sub(r"\bIredell\b", "Eye-ur-dell", text)
    text = re.sub(r"\bDinwiddie\b", "Din-wid-ee", text)
    text = re.sub(r"\bSaltillo\b", "Sal-till-oh", text)
    return text


def synthesize_paragraph(api_key: str, text: str, out_mp3: Path):
    _synthesize_paragraph(api_key, text, out_mp3, MODEL, VOICE, apply_tts_pronunciations)


def speech_inputs():
    return _speech_inputs(CHAPTER_PARTS, [MODEL, VOICE], apply_tts_pronunciations)


def require_current_narration(meta):
    _require_current_narration(
        meta,
        NARR_DIR,
        CHAPTER_PARTS,
        [MODEL, VOICE],
        apply_tts_pronunciations,
        "Run python3 video/gen_narration_eleven.py before rendering the revised film.",
    )


def prepare_narration():
    _prepare_narration(
        ROOT,
        NARR_DIR,
        CHAPTER_PARTS,
        [MODEL, VOICE],
        apply_tts_pronunciations,
        make_elevenlabs_synthesizer(ROOT, MODEL, VOICE, apply_tts_pronunciations),
    )


def main():
    prepare_narration()
    build_narration_chapters(
        NARR_DIR,
        BUILD_WAV_DIR,
        CHAPTER_PARTS,
        PARA_PAUSE,
        "ElevenLabs v4 narration",
    )


if __name__ == "__main__":
    main()
