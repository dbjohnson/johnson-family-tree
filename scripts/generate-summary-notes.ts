#!/usr/bin/env node
/**
 * Generates a concise biographical summary note ("**Summary.** ...") for every person
 * in ./data/people.json, synthesizing vital records, family relationships, residences,
 * citations, and extracted details from related archival media (.htm biographies,
 * obituaries, Bible records, death certificates, military records, yearbooks, and videos).
 *
 * Preserves all existing hand-written notes and updates any existing "**Summary.**" note
 * in place so the script is safe to re-run.
 */
import type { Family, FamilyTreeData, MediaItem, Person, PersonNote } from '../../family-tree-app/src/types/familyTree.ts';
import { extractYear, parseGenealogyDate } from '../../family-tree-app/src/lib/dates.ts';
import { getNoteBody, getNoteTitle } from '../../family-tree-app/src/lib/noteFormat.ts';
import { getAllMediaForPerson } from '../../family-tree-app/src/lib/treeOps.ts';
import { loadTreeFromDisk, saveTreeToDisk } from '../../family-tree-app/src/server/treeApi.ts';

const ROOT = process.cwd();

const MONTH_NAMES: Record<string, string> = {
  JAN: 'January',
  FEB: 'February',
  MAR: 'March',
  APR: 'April',
  MAY: 'May',
  JUN: 'June',
  JUL: 'July',
  AUG: 'August',
  SEP: 'September',
  OCT: 'October',
  NOV: 'November',
  DEC: 'December',
};

function formatHumanDate(raw?: string): string {
  if (!raw) return '';
  const s = raw.trim();
  if (!s) return '';

  const bet = /^BET\s+(.+?)\s+AND\s+(.+)$/i.exec(s);
  if (bet) {
    return `between ${formatHumanDate(bet[1])} and ${formatHumanDate(bet[2])}`;
  }

  let prefix = '';
  let rest = s;
  const qual = /^(ABT|BEF|AFT|EST|CAL)\s+(.+)$/i.exec(s);
  if (qual) {
    const q = qual[1].toUpperCase();
    prefix = q === 'BEF' ? 'before ' : q === 'AFT' ? 'after ' : 'about ';
    rest = qual[2].trim();
  }

  const dmy = /^(\d{1,2})\s+([A-Z]{3})\s+(\d{4})$/i.exec(rest);
  if (dmy) {
    const mon = MONTH_NAMES[dmy[2].toUpperCase()] || dmy[2];
    return `${prefix}${mon} ${Number(dmy[1])}, ${dmy[3]}`;
  }
  const my = /^([A-Z]{3})\s+(\d{4})$/i.exec(rest);
  if (my) {
    const mon = MONTH_NAMES[my[1].toUpperCase()] || my[1];
    return `${prefix}${mon} ${my[2]}`;
  }
  if (/^\d{4}$/.test(rest)) {
    return `${prefix}${rest}`;
  }
  return `${prefix}${rest}`;
}

function datePrep(formatted: string): string {
  if (!formatted) return '';
  if (/^(about|before|after|between)\b/i.test(formatted)) return formatted;
  if (/^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(formatted)) return `on ${formatted}`;
  return `in ${formatted}`;
}

function cleanPlace(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw
    .replace(/,\s*USA$/i, '')
    .replace(/,\s*United States$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^(USA|United States)$/i.test(cleaned)) return '';
  return cleaned;
}

function joinList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function isLikelyDeceased(person: Person, data: FamilyTreeData): boolean {
  if (person.death?.deceased || person.death?.date || person.death?.place || person.burial) {
    return true;
  }
  const bYear = extractYear(person.birth?.date);
  if (bYear && bYear <= 1920) return true;
  // Check residence years
  for (const r of person.residences) {
    const ry = extractYear(r.date);
    if (ry && ry <= 1920) return true;
  }
  // Check marriage dates
  for (const fid of person.familyAsSpouseIds) {
    const my = extractYear(data.families[fid]?.marriage?.date);
    if (my && my <= 1935) return true;
  }
  // Check if parents were born before 1895
  for (const fid of person.familyAsChildIds) {
    const fam = data.families[fid];
    if (!fam) continue;
    const fy = extractYear(data.people[fam.husbandId || '']?.birth?.date);
    const my = extractYear(data.people[fam.wifeId || '']?.birth?.date);
    if ((fy && fy <= 1895) || (my && my <= 1895)) return true;
  }
  return false;
}

/**
 * Curated facts extracted directly from the 14 archival .htm documents and scanned
 * historical media items in ./media/. Keyed by personId.
 */
const MEDIA_ENRICHMENTS: Record<string, string> = {
  // Family video interviews
  I5: 'Her 2002 family video interview (`2002.06 Lucille Johnson.mp4`) is preserved in the archive.',
  I10: 'Her 2002 family video (`2002.06 Maye Goodwin - Part 1 Property Walk.mp4` and `2002.06 Maye Goodwin - Part 2 Interview.mp4`) is preserved in the archive.',

  // Gravestone photo (M39)
  I40: 'His gravestone photo (`goodwin, ml 1850.jpg`) records his birth on December 15, 1850, and death on September 5, 1924.',

  // Corinth Methodist Church history (M44)
  I54: 'According to Blanche Tuten\'s history of Corinth Methodist Church, she traveled by covered wagon from Goose Creek, Virginia, to Decatur County, Tennessee, around 1830 with her four sons (Stephen, John, Jeremiah, and Ambros Ranson) and two daughters (Judy and Polly). They were among the earliest settlers in the Thurman community and helped establish Corinth Methodist Church.',
  I43: 'According to the Corinth Methodist Church history, he migrated by covered wagon from Goose Creek, Virginia, to Decatur County, Tennessee, around 1830 with his mother Mary and siblings as early settlers of the Thurman community.',
  I55: 'Named in the Corinth Methodist Church history as one of the four sons who traveled by covered wagon from Goose Creek, Virginia, to Decatur County, Tennessee, around 1830 with his mother Mary.',
  I56: 'Named in the Corinth Methodist Church history as one of the four sons who traveled by covered wagon from Goose Creek, Virginia, to Decatur County, Tennessee, around 1830 with his mother Mary.',
  I57: 'Named in the Corinth Methodist Church history as one of the four sons who traveled by covered wagon from Goose Creek, Virginia, to Decatur County, Tennessee, around 1830 with his mother Mary.',
  I58: 'Named in the Corinth Methodist Church history as one of the two daughters who traveled by covered wagon from Goose Creek, Virginia, to Decatur County, Tennessee, around 1830 with her mother Mary.',
  I59: 'Named in the Corinth Methodist Church history as one of the two daughters who traveled by covered wagon from Goose Creek, Virginia, to Decatur County, Tennessee, around 1830 with her mother Mary.',

  // Wiley Evans Andersonville POW records (M208, M218)
  I87: 'Andersonville Prisoner of War records (`IMG_6993.JPG` and the Andersonville grave register, p. 62) document his Union service in Company C, 7th Tennessee Cavalry (listed as Private and Sergeant). He was captured at Union City, Tennessee, on March 24, 1864, confined at Andersonville Prison (Camp Sumter), Georgia, died of pneumonia on May 3, 1864, and is buried in Grave 848 at Andersonville National Cemetery.',

  // Samuel Brasher biography (M93), 1850 & 1860 Slave Schedules (M91, M92), IRS tax list (M90), Family Bible (M96, M215)
  I110: 'Archival biographies (`Samuel Brasher.htm`) describe him as keeping a trading post on Brashears Creek in Roane County before moving west across the Tennessee River after 1818 to take up land near Bath Springs, at one time holding up to seven sections. He helped organize Decatur County in 1846, served as a founding commissioner, trustee, and the county\'s first judge, and fathered 18 children across his two marriages (12 with Hannah Tuten and 6 with Nancy Barber). The 1850 and 1860 Slave Schedules and an 1862 Tennessee Direct Tax list also document his holdings; family accounts state he freed a favored enslaved man named "Uncle Bill," paid for his legal marriage, and deeded land in Hardin County to his enslaved families when the Civil War began.',
  I116: 'Archival family records (`Samuel Brasher.htm`) note that she married Samuel Brasher in Roane County, Tennessee, in February 1816, bore 12 children, and died on October 16, 1840, in Perry County, Tennessee.',
  I111: 'Archival family records (`Samuel Brasher.htm`) note that she married Samuel Brasher in 1843 as his second wife and bore six children, including Martin V. Brasher.',
  I101: 'According to `Samuel Brasher.htm`, the surname spelling shifted from Brashears to Brasher in his generation. He and his wife Malinda ("Lindy") Orr lived near the old home place north of Lafferty Cemetery, raised eight children, and are buried at Lafferty Cemetery.',
  I199: 'According to `Samuel Brasher.htm`, she lived with Martin V. Brasher near the family home place north of Lafferty Cemetery, raised eight children, and is buried at Lafferty Cemetery under a stone marked M. G.',

  // Isaac Brashear bio (M97) & Brashear Family Bible (M96)
  I117: 'David Donahue\'s Brasher family history (`Isaac Brashear bio.htm`) and *Roots of Roane County* document his 1793 land purchase on Reedy Creek in Sullivan County, service in the 1802 Roane County militia, signature on the 1801 petition to create Roane County, and later move to Perry County, Tennessee, where he died in 1833. Researchers believe he had nine or ten children across two marriages.',

  // Robert Samuel Brashear & Phoebe Nicks (M98, M99, M100, M219-M222)
  I118: 'Archival histories (`Robert Samuel bio.htm`, `Robert Samuel Brashear/Phoebe Nicks info.htm`) identify him as a First Families of Tennessee pioneer and the first documented white settler of Roane County, purchasing 640 acres on Poplar Creek and the Clinch River in Sugar Grove Valley in August 1794. Born in Prince George\'s County, Maryland, he lived in Fairfax County, Virginia, Guilford County, North Carolina (active in Buffalo Presbyterian Church), Sullivan County, Tennessee, and the 96th District of South Carolina before settling in Roane County. Cemetery photos (`IMG_6989.JPG` to `IMG_6992.JPG`) show his headstone in Brashears Family Cemetery inscribed "ROBERT S. BRASHEARS / BORN Aug 20, 1731."',
  I119: 'According to `Phoebe Nicks.htm` and `Robert Samuel Brashear/Phoebe Nicks info.htm`, she was the daughter of John and Margaret Edwards Nicks and mother of ten children. After she died in Guilford County, North Carolina, her grandson Robert Samuel Gilliland (later Sheriff of Roane County) transported her remains across the Smoky Mountains at her husband\'s request so she could be buried beside him in the Brashear Family Cemetery in Sugar Grove Valley, Roane County, Tennessee.',

  // Bailey Family of Henderson County (M84, M112, M113)
  I144: 'According to G. T. Stewart\'s *Henderson County* account (`THE BAILEY FAMILY OF HENDERSON COUNTY.htm`), he left South Carolina on foot in spring 1817 at age 15 with a rifle, powder horn, and hunting knife, lived for a year with Chickasaws near present-day Reagan Community, spent time back in South Carolina and Kentucky, and returned to West Tennessee to settle and raise a large family with Jemima W. Burns.',
  I145: 'The Bailey family history (`THE BAILEY FAMILY OF HENDERSON COUNTY.htm`) records her Kentucky birth on April 4, 1799, and lists her children with John Bailey: Jim, Thomas, Frederick, Felderia, Robert T., Margaret, Barbara, and Truman.',
  I130: 'According to `THE BAILEY FAMILY OF HENDERSON COUNTY.htm` and `Parthenia\'s Obituary.htm`, he and Parthenia moved to a home near Piney Creek in 1860 and raised ten children. A December 1921 newspaper article called him the oldest man in Henderson County and noted he never had a lawsuit, never rode a train, and never left Tennessee. Known as a singing master who led singing schools, he famously told his grandson Ernest to take a battery radio back home ("take that squawking thing with you").',
  I131: 'Her obituary (`Parthenia\'s Obituary.htm`) and the Bailey family history (`THE BAILEY FAMILY OF HENDERSON COUNTY.htm`) record that she came from Anson County, North Carolina, to Tennessee in 1854, lived at the family home near Stegall for 59 years, and died there of pneumonia after a two-week illness. Remembered as an avid reader who paced the porch waiting for the mail carrier\'s newspaper, she was praised as well educated, deeply read in the Bible and history, and a capable financier. She is buried in Caraway Cemetery.',
  I153: 'According to `THE BAILEY FAMILY OF HENDERSON COUNTY.htm`, he died in Anson County, North Carolina, ten days after the birth of his son Alfred Merrill Stewart Jr., leaving his widow Catherine to move the children west to Tennessee.',
  I154: 'According to `THE BAILEY FAMILY OF HENDERSON COUNTY.htm`, after her husband died in Anson County, North Carolina, she brought her children by wagon to Tennessee; on a narrow mountain road with no passing room, they disassembled an oncoming single wagon, drove past, and reassembled it.',
  I105: 'Listed in `Baily info.htm` and `THE BAILEY FAMILY OF HENDERSON COUNTY.htm` as the eldest son of Robert T. and Parthenia Bailey; married Margaret Holly.',
  I136: 'Listed in `Baily info.htm` and `THE BAILEY FAMILY OF HENDERSON COUNTY.htm` as a daughter of Robert T. and Parthenia Bailey who married George Beacham; remembered with her sister Susan for warming drinking water for the cows on cold mornings.',
  I137: 'Listed in `Baily info.htm` and `THE BAILEY FAMILY OF HENDERSON COUNTY.htm` as William Merrill Bailey, who married (1) Mary Ellen Byrd and (2) Josie Bray.',
  I138: 'Listed in `Baily info.htm` and `THE BAILEY FAMILY OF HENDERSON COUNTY.htm` as James T. Bailey, who married Clara Heath.',
  I139: 'Listed in `Baily info.htm` and `THE BAILEY FAMILY OF HENDERSON COUNTY.htm` as Flora Bailey, who married Miles Little.',
  I132: 'Listed in `Baily info.htm` and `THE BAILEY FAMILY OF HENDERSON COUNTY.htm` as Susan Bailey; remembered with her sister Margaret for warming water for the cows on cold mornings, and for spinning and teaching her great-niece to spin.',
  I140: 'Listed in `Baily info.htm` and `THE BAILEY FAMILY OF HENDERSON COUNTY.htm` as Albert Milton Bailey, who married Tancy Scott.',
  I133: 'Listed in `Baily info.htm` and `THE BAILEY FAMILY OF HENDERSON COUNTY.htm` as Theodore Bailey, who married Etta Alexander.',
  I134: 'Listed in `Baily info.htm` and `THE BAILEY FAMILY OF HENDERSON COUNTY.htm` as Harriet Bailey, who married Arthur Scott.',

  // Moss & Hodges county history clippings (M118, M122)
  I178: 'A Chester County history sketch (`william hardy moss.jpg`, Turner Publishing) states that he farmed in Chester County, bought the land inheritances of his siblings according to county deeds, raised eleven children with Mary Elizabeth Hodges, and deeded one acre of land for the Cabo School.',
  I179: 'A Chester County history sketch (`william hardy moss.jpg`, Turner Publishing) identifies her as the daughter of Harris Hodges and Jane Dodd-Holmes Hodges, great-granddaughter of Revolutionary War Patriot Jesse Hodges, and mother of eleven children with William Hardy Moss.',
  I188: 'A Chester County biography (`Tabitha (Puckett) Moss biography.jpg`, Turner Publishing) states that she arrived in Henderson County, Tennessee, around 1845 from Pittsylvania County, Virginia, with six children after her husband died en route. In August 1852 she sought membership at Jacks Creek Church with a letter from Mt. Ararat Primitive Baptist Church in Pittsylvania County, established a 212-acre farm at Cabo, Tennessee, and died in 1877, buried in an unmarked grave in Moss Cemetery near Cabo.',
  I235: 'According to `Tabitha (Puckett) Moss biography.jpg`, he died en route while his family migrated from Pittsylvania County, Virginia, to West Tennessee around 1845.',
  I310: 'According to `Tabitha (Puckett) Moss biography.jpg`, he migrated with his mother Tabitha from Virginia to Tennessee around 1845 and served in the Civil War.',
  I311: 'According to `Tabitha (Puckett) Moss biography.jpg`, he served in the Civil War and died on March 19, 1862, at Corinth, Mississippi, shortly before the Battle of Shiloh.',
  I312: 'According to `Tabitha (Puckett) Moss biography.jpg`, she married Washington Berry Sparks (1846-1904) and died on March 8, 1900, in Parker County, Texas.',
  I313: 'According to `Tabitha (Puckett) Moss biography.jpg`, he migrated with his mother Tabitha from Virginia to Tennessee around 1845 and served in the Civil War.',
  I314: 'According to `Tabitha (Puckett) Moss biography.jpg`, he died as a young child.',

  // Anthony Rains & Nancy Graham pension ledger & rosters (M127, M129, M130)
  I195: 'Appears in the 1790 North Carolina Heads of Families census (`dvm_PrimSrc000237-00134-1.jpg`) and the *Roster of Soldiers from North Carolina in the American Revolution* (`dvm_PrimSrc000228-00243-0.jpg`). His widow Nancy drew a Revolutionary War pension in Jackson, Tennessee, based on his service as a Private (`T718_18-0231.jpg`).',
  I196: 'The Jackson, Tennessee U.S. Pensioners ledger (`T718_18-0231.jpg`) records her as widow of Revolutionary War Private Anthony Rains, receiving a half-yearly pension allowance of $19.33 beginning March 25, 1837, with payments logged through September 1848.',

  // Robert Murphy Ivy death certificate (M141)
  I217: 'His Tennessee death certificate (`33113_257712-01950.jpg`) records him as a married farmer, son of Benjamin Ivy (born in North Carolina), who died on March 26, 1914, in Civil District 6 (Safford), Henderson County, Tennessee, at age 77 years, 11 months, and 27 days, with burial at Gulledge Cemetery.',

  // Richard Austin land grant bio (M149)
  I228: 'According to *Some Descendants of William and Ruth Austin* (`from Descendents of William Austin.htm`), he settled on Richardson Creek near his cousin James Allen Austin and brother Michael, received North Carolina land grant #4398 on October 14, 1783, and sold his land around 1820 to move west with Michael.',

  // Jesse Hodges, Josiah Hodges, Mary Collins (M151, M152, M157, M158)
  I244: 'The Hodges Family Bible and Revolutionary War pension record (`Hodges Bible record.htm`) recount that he volunteered in Pittsylvania County, Virginia, in October 1780 under Capt. William Dick in Gen. Nathanael Greene\'s command, brought his own wagon and team from Virginia to serve as a wagoner at the battles of Ramseur\'s/Ramouis Mills and Guilford Court House, and was later drafted for a second tour. He appears in the 1782-1785 Virginia enumerations (`dvm_LocHist013258-00025-0.jpg`) and Wilson County, Tennessee tax lists (`FLHG_TaxListsWilsonCntyTN-0131.jpg`), moving from Virginia to Wilson County around 1797 and later to McNairy County, Tennessee, where he and Elizabeth Collins died in 1842 after raising 13 children.',
  I315: 'Recorded in the Hodges Family Bible (`Hodges Bible record.htm`) as marrying Jesse Hodges on October 18, 1775, in Pittsylvania County, Virginia, raising 13 children, moving to Wilson County and then McNairy County, Tennessee, and dying on January 6, 1842.',
  I243: 'The Hodges Family Bible (`Hodges Bible record.htm`) records his birth on December 2, 1782, in Pittsylvania County, Virginia, his 1807 marriage to Mary Wilson (13 children) and 1839 marriage to Mrs. Mary P. Patton (1 child, Eliza), and Wilson County tax lists (`FLHG_TaxListsWilsonCntyTN-0131.jpg`) document his early Tennessee residence.',
  I241: 'Recorded in the Hodges Family Bible (`Hodges Bible record.htm`) as the eldest child of Josiah Hodges and Mary Wilson, born August 22, 1808, married to Mrs. Jane Holmes on November 30, 1833, and died in 1852.',
  I249: 'According to the Hodges Family Bible (`Hodges Bible record.htm`), he served as a Major in the War of 1812 and drowned in the Cumberland River on September 8, 1812.',
  I245: 'Family reminiscences preserved in Wiley M. Crook\'s autobiography (`Info on Mary Collins.htm`) tell that her sweetheart paid her ship passage to colonial Virginia in tobacco (having known her in the old country), and that she migrated to Tennessee at age 97 and lived to age 105.',

  // Joseph Adkisson & Ellender Brashears (M165, M166)
  I259: 'Archival biographies (`Joseph Adkisson - Ellender Brashears.htm`, `Joseph Adkisson.htm`) record that he moved with his brothers from Halifax County, Virginia, to Roane County, Tennessee, in 1810 on land bought by his father David Adkisson, and served as a Sergeant in Capt. James McKamy\'s company of Col. John Brown\'s Tennessee Volunteers during the Creek War (War of 1812). After marrying Ellender Brashears in 1815, they moved through Lawrence and Wayne counties and received a 110-acre Tennessee River land grant in Perry (now Decatur) County in 1825, becoming early progenitors of the Adkisson family there.',
  I260: 'According to `Joseph Adkisson - Ellender Brashears.htm`, she was the youngest daughter of Zaza Brashears and Elizabeth Adkinson. After Joseph\'s death in 1837, she filed for a War of 1812 bounty land grant under the Act of 1850, later combined households with her widowed daughter Malinda Ore, and lived to age 90. The Adkisson family donated the land for Adkisson (now Pleasant Hill) Cemetery in Decatur County, where she is believed to be marked by the stone reading "Granny, 1st grave in cemetery."',
  I258: 'According to `Joseph Adkisson - Ellender Brashears.htm`, after her husband William Ore died between 1860 and 1870, she combined households with her widowed mother Ellender Adkisson in Decatur County, Tennessee.',
  I303: 'According to `Joseph Adkisson - Ellender Brashears.htm`, he purchased land in Roane County, Tennessee, in 1810 for his son Joseph and Joseph\'s brothers.',

  // Lou Nell Johnson 1960 yearbook (M187, M188)
  I374: 'Appears in the 1960 Chester County High School yearbook (`sid_20736_1960_0032.jpg` and `Lou Nell Johnson.jpg`).',
};

function summarizeResidences(person: Person): string {
  if (person.residences.length === 0) return '';
  // Group years by normalized place while keeping chronological order
  const sorted = [...person.residences]
    .map((r) => ({
      place: cleanPlace(r.place),
      year: extractYear(r.date),
      rawDate: r.date ? formatHumanDate(r.date) : '',
      sortKey: parseGenealogyDate(r.date)?.sortKey ?? 99999999,
    }))
    .filter((r) => r.place)
    .sort((a, b) => a.sortKey - b.sortKey);

  if (sorted.length === 0) return '';

  const grouped: Array<{ place: string; dates: string[] }> = [];
  for (const r of sorted) {
    const label = r.year ? String(r.year) : r.rawDate;
    const existing = grouped.find((g) => g.place.toLowerCase() === r.place.toLowerCase());
    if (existing) {
      if (label && !existing.dates.includes(label)) existing.dates.push(label);
    } else {
      grouped.push({ place: r.place, dates: label ? [label] : [] });
    }
  }

  const phrases = grouped.slice(0, 4).map((g) => {
    if (g.dates.length === 0) return g.place;
    return `${g.place} (${g.dates.join(', ')})`;
  });
  return phrases.join('; ');
}

function summarizeMediaSources(person: Person, data: FamilyTreeData): string {
  const entries = getAllMediaForPerson(data, person.id);
  if (entries.length === 0) return '';

  const censusYears = new Set<number>();
  let hasMarriageScan = false;
  let hasPortrait = false;
  let hasYearbook = false;

  for (const e of entries) {
    const m: MediaItem = e.media;
    const lbl = `${m.sourceLabel || ''} ${m.title || ''} ${e.context || ''}`;
    const cm = /\b(1790|18[0-9]0|19[0-5]0)\b[^.]*census/i.exec(lbl) || /census[^.]*\b(1790|18[0-9]0|19[0-5]0)\b/i.exec(lbl);
    if (cm) censusYears.add(Number(cm[1]));
    if (/^VRMUSATN/i.test(m.filename)) hasMarriageScan = true;
    if (/yearbook/i.test(m.note || '') || /^sid_\d+/i.test(m.filename)) hasYearbook = true;
    if (!m.remoteUrl && m.type === 'PHOTO' && (e.ref.isPrimary || e.ref.crop || m.iconFile)) {
      hasPortrait = true;
    }
  }

  // Also inspect residence citations for census years
  for (const r of person.residences) {
    for (const c of r.citations || []) {
      const srcTitle = data.sources[c.sourceId]?.title || '';
      const ym = /\b(1790|18[0-9]0|19[0-5]0)\b/.exec(srcTitle);
      if (ym && /census/i.test(srcTitle)) censusYears.add(Number(ym[1]));
    }
  }

  const bits: string[] = [];
  if (censusYears.size > 0) {
    const years = [...censusYears].sort((a, b) => a - b).map(String);
    bits.push(`${joinList(years)} U.S. Census ${years.length === 1 ? 'record' : 'records'}`);
  }
  if (hasMarriageScan) bits.push('a Tennessee state marriage record');
  if (hasYearbook && !MEDIA_ENRICHMENTS[person.id]) bits.push('a school yearbook photo');
  void hasPortrait;

  if (bits.length === 0) return '';
  return `Documented in ${joinList(bits)}.`;
}

function buildSummaryNote(person: Person, data: FamilyTreeData): PersonNote {
  const deceased = isLikelyDeceased(person, data);
  const sentences: string[] = [];

  // Parents
  let father: Person | undefined;
  let mother: Person | undefined;
  for (const fid of person.familyAsChildIds) {
    const fam = data.families[fid];
    if (!fam) continue;
    if (fam.husbandId && data.people[fam.husbandId]) father = data.people[fam.husbandId];
    if (fam.wifeId && data.people[fam.wifeId]) mother = data.people[fam.wifeId];
    if (father || mother) break;
  }

  const childWord = person.sex === 'M' ? 'son' : person.sex === 'F' ? 'daughter' : 'child';
  const parentPhrase =
    father && mother
      ? `${father.fullName} and ${mother.fullName}`
      : father
        ? father.fullName
        : mother
          ? mother.fullName
          : '';

  // Sentence 1: Identity, birth, and parents
  const bDate = formatHumanDate(person.birth?.date);
  const bPlace = cleanPlace(person.birth?.place);
  let intro = person.fullName;

  if (bDate || bPlace) {
    const birthParts: string[] = [];
    if (bDate) birthParts.push(datePrep(bDate));
    if (bPlace) birthParts.push(`in ${bPlace}`);
    if (parentPhrase) {
      intro += ` was born ${birthParts.join(' ')}, the ${childWord} of ${parentPhrase}.`;
    } else {
      intro += ` was born ${birthParts.join(' ')}.`;
    }
  } else if (parentPhrase) {
    intro += deceased
      ? ` was the ${childWord} of ${parentPhrase}.`
      : ` is the ${childWord} of ${parentPhrase}.`;
  } else {
    intro = '';
  }
  if (intro) sentences.push(intro);

  // Sentence 2: Marriages & children
  const marriageClauses: string[] = [];
  const allChildrenNames: string[] = [];
  for (const fid of person.familyAsSpouseIds) {
    const fam: Family | undefined = data.families[fid];
    if (!fam) continue;
    const spouseId = fam.husbandId === person.id ? fam.wifeId : fam.husbandId;
    const spouse = spouseId ? data.people[spouseId] : undefined;
    const mDate = formatHumanDate(fam.marriage?.date);
    const mPlace = cleanPlace(fam.marriage?.place);

    if (spouse) {
      const mParts: string[] = [];
      if (mDate) mParts.push(datePrep(mDate));
      if (mPlace) mParts.push(`in ${mPlace}`);
      marriageClauses.push(
        mParts.length > 0 ? `${spouse.fullName} ${mParts.join(' ')}` : spouse.fullName,
      );
    }
    for (const cid of fam.childIds) {
      const child = data.people[cid];
      if (child) allChildrenNames.push(child.fullName);
    }
  }

  if (marriageClauses.length > 0) {
    const subj = sentences.length > 0 ? (person.sex === 'M' ? 'He' : person.sex === 'F' ? 'She' : person.fullName) : person.fullName;
    let famSentence = `${subj} married ${joinList(marriageClauses)}`;
    if (allChildrenNames.length > 0) {
      const childCount = allChildrenNames.length === 1 ? 'one child' : `${allChildrenNames.length} children`;
      const verb = deceased
        ? 'and had'
        : marriageClauses.length === 1
          ? 'and they have'
          : 'and has';
      if (allChildrenNames.length <= 5) {
        famSentence += ` ${verb} ${childCount}: ${joinList(allChildrenNames)}.`;
      } else {
        famSentence += ` ${verb} ${childCount}, including ${joinList(allChildrenNames.slice(0, 4))}.`;
      }
    } else {
      famSentence += '.';
    }
    sentences.push(famSentence);
  } else if (allChildrenNames.length > 0) {
    const subj = sentences.length > 0 ? (person.sex === 'M' ? 'He' : person.sex === 'F' ? 'She' : person.fullName) : person.fullName;
    const childCount = allChildrenNames.length === 1 ? 'one child' : `${allChildrenNames.length} children`;
    const verb = deceased ? 'had' : person.sex === 'M' || person.sex === 'F' ? 'has' : 'has';
    if (allChildrenNames.length <= 5) {
      sentences.push(`${subj} ${verb} ${childCount}: ${joinList(allChildrenNames)}.`);
    } else {
      sentences.push(`${subj} ${verb} ${childCount}, including ${joinList(allChildrenNames.slice(0, 4))}.`);
    }
  }

  // Sentence 3: Residences (when available and not redundant with a rich media bio)
  const resSummary = summarizeResidences(person);
  if (resSummary) {
    const subj = sentences.length > 0 ? (person.sex === 'M' ? 'He' : person.sex === 'F' ? 'She' : person.fullName) : person.fullName;
    sentences.push(`${subj} lived in ${resSummary}.`);
  }

  // Sentence 4: Curated media enrichment from .htm documents, scans, and videos
  const mediaBio = MEDIA_ENRICHMENTS[person.id];
  if (mediaBio) {
    sentences.push(mediaBio);
  }

  // Sentence 5: Death and burial
  const dDate = formatHumanDate(person.death?.date);
  const dPlace = cleanPlace(person.death?.place);
  let rawCause = person.death?.cause?.trim() || '';
  let burPlace = cleanPlace(person.burial?.place);
  const burDate = formatHumanDate(person.burial?.date);

  // Clean GEDCOM cause quirks (some records stored burial or age in CAUS)
  let ageAtDeath = '';
  if (/^Burial in\s+/i.test(rawCause)) {
    if (!burPlace) burPlace = rawCause.replace(/^Burial in\s+/i, '').replace(/\.$/, '').trim();
    rawCause = '';
  } else if (/^Age:\s*(\d+)/i.test(rawCause)) {
    ageAtDeath = rawCause.replace(/^Age:\s*/i, '').trim();
    rawCause = '';
  } else if (mediaBio && /enroute|prison camp/i.test(rawCause)) {
    rawCause = '';
  }

  if (dDate || dPlace || rawCause || ageAtDeath || burPlace) {
    const subj = sentences.length > 0 ? (person.sex === 'M' ? 'He' : person.sex === 'F' ? 'She' : person.fullName) : person.fullName;
    const dParts: string[] = [];
    if (dDate) dParts.push(datePrep(dDate));
    if (dPlace) dParts.push(`in ${dPlace}`);
    if (ageAtDeath) dParts.push(`at age ${ageAtDeath}`);

    const burPrep = burPlace && /cemetery|cem\.|graveyard/i.test(burPlace.split(',')[0]) ? 'at' : 'in';

    let deathSentence = '';
    if (dParts.length > 0 || rawCause) {
      deathSentence = `${subj} died${dParts.length > 0 ? ` ${dParts.join(' ')}` : ''}`;
      if (rawCause) deathSentence += ` (${rawCause})`;
      if (burPlace && burPlace.toLowerCase() !== dPlace.toLowerCase()) {
        deathSentence += `, and is buried ${burPrep} ${burPlace}.`;
      } else {
        deathSentence += '.';
      }
    } else if (burPlace) {
      deathSentence = `${subj} is buried ${burPrep} ${burPlace}${burDate ? ` (${burDate})` : ''}.`;
    }
    if (deathSentence) sentences.push(deathSentence);
  }

  // Sentence 6: Supporting records / media summary (only when not already covered by a detailed media bio)
  if (!mediaBio) {
    const srcNote = summarizeMediaSources(person, data);
    if (srcNote) sentences.push(srcNote);
  }

  // Fallback for sparse records with only a name and no dates/relatives/residences
  if (sentences.length === 0) {
    sentences.push(`${person.fullName} is recorded in the family tree without recorded dates or residence details.`);
  }

  return { title: 'Summary', body: sentences.join(' ') };
}

function main() {
  const data = loadTreeFromDisk(ROOT);
  let generated = 0;
  let updatedExisting = 0;
  let enrichedFromMedia = 0;

  const nextPeople: Record<string, Person> = {};
  for (const [id, person] of Object.entries(data.people)) {
    const summaryNote = buildSummaryNote(person, data);
    if (MEDIA_ENRICHMENTS[id]) enrichedFromMedia++;

    const existingNotes = person.notes || [];
    const existingSummaryIdx = existingNotes.findIndex(
      (n) => getNoteTitle(n).toLowerCase() === 'summary' || getNoteBody(n).trim().startsWith('**Summary.**'),
    );
    let nextNotes: PersonNote[];
    if (existingSummaryIdx >= 0) {
      nextNotes = existingNotes.map((n, i) => (i === existingSummaryIdx ? summaryNote : n));
      updatedExisting++;
    } else {
      nextNotes = [summaryNote, ...existingNotes];
      generated++;
    }
    nextPeople[id] = { ...person, notes: nextNotes };
  }

  const saved = saveTreeToDisk(ROOT, {
    ...data,
    people: nextPeople,
  });

  console.log(
    JSON.stringify(
      {
        totalPeople: Object.keys(saved.people).length,
        summariesAdded: generated,
        summariesUpdated: updatedExisting,
        curatedMediaEnrichments: enrichedFromMedia,
      },
      null,
      2,
    ),
  );
}

main();
