import type {
  Citation,
  EventDetail,
  Family,
  FamilyTreeData,
  Person,
  WebTag,
} from '../../family-tree-app/src/types/familyTree.ts';
import { createPerson, addChildToFamily, addSpouseToPerson, mergeDuplicateFamilies } from '../../family-tree-app/src/lib/treeOps.ts';
import { loadTreeFromDisk, saveTreeToDisk } from '../../family-tree-app/src/server/treeApi.ts';

const rootDir = process.cwd();

interface CensusSeriesMeta {
  year: number;
  pub: string;
  label: string;
}

const FEDERAL_CENSUS_SERIES: Record<string, CensusSeriesMeta> = {
  S54: { year: 1790, pub: 'M637', label: '1790 U.S. Federal Census' },
  S39: { year: 1800, pub: 'M32', label: '1800 U.S. Federal Census' },
  S46: { year: 1820, pub: 'M33', label: '1820 U.S. Federal Census' },
  S30: { year: 1830, pub: 'M19', label: '1830 U.S. Federal Census' },
  S29: { year: 1840, pub: 'M704', label: '1840 U.S. Federal Census' },
  S19: { year: 1850, pub: 'M432', label: '1850 U.S. Federal Census' },
  S17: { year: 1860, pub: 'M653', label: '1860 U.S. Federal Census' },
  S16: { year: 1870, pub: 'M593', label: '1870 U.S. Federal Census' },
  S10: { year: 1880, pub: 'T9', label: '1880 U.S. Federal Census' },
  S9: { year: 1900, pub: 'T623', label: '1900 U.S. Federal Census' },
  S7: { year: 1910, pub: 'T624', label: '1910 U.S. Federal Census' },
  S6: { year: 1920, pub: 'T625', label: '1920 U.S. Federal Census' },
  S1: { year: 1930, pub: 'T626', label: '1930 U.S. Federal Census' },
  S4: { year: 1940, pub: 'T627', label: '1940 U.S. Federal Census' },
};

function buildNaraCensusTag(series: CensusSeriesMeta, page?: string): WebTag {
  let roll = '';
  let county = '';
  let state = '';
  let ed = '';

  if (page) {
    const rollMatch = page.match(/Roll:\s*([A-Z0-9_-]+)/i);
    if (rollMatch) {
      const rawRoll = rollMatch[1].replace(/_$/, '');
      if (rawRoll && rawRoll !== series.pub) {
        roll = rawRoll.includes('_') ? rawRoll.split('_').pop() || rawRoll : rawRoll;
      }
    }
    const placeMatch = page.match(/Census Place:\s*([^;]+)/i);
    if (placeMatch) {
      const parts = placeMatch[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length >= 2) {
        state = parts[parts.length - 1];
        county = parts[parts.length - 2];
      } else if (parts.length === 1) {
        state = parts[0];
      }
    }
    const edMatch = page.match(/Enumeration District:\s*([0-9A-Za-z-]+)/i);
    if (edMatch) ed = edMatch[1];
  }

  const queryParts = [String(series.year), 'Census', series.pub];
  if (roll) queryParts.push(`Roll ${roll}`);
  if (county) queryParts.push(county);
  if (state) queryParts.push(state);
  if (ed && series.year === 1940) queryParts.push(`ED ${ed}`);

  const detailBits = [series.pub];
  if (roll) detailBits.push(`Roll ${roll}`);
  if (ed) detailBits.push(`ED ${ed}`);

  return {
    name: `NARA ${series.year} Census (${detailBits.join(', ')})`,
    url: `https://catalog.archives.gov/search?q=${encodeURIComponent(queryParts.join(' '))}`,
  };
}

function buildGovReplacement(sourceId: string, page?: string): WebTag | null {
  const census = FEDERAL_CENSUS_SERIES[sourceId];
  if (census) {
    return buildNaraCensusTag(census, page);
  }
  if (sourceId === 'S41' || sourceId === 'S48') {
    return {
      name: 'National Archives: 1790 Census Records',
      url: 'https://www.archives.gov/research/census/1790',
    };
  }
  if (sourceId === 'S8') {
    const roll = page?.match(/Roll:\s*(\d+)/i)?.[1];
    const q = roll
      ? `M1509 World War I Draft Registration Cards Roll ${roll}`
      : 'M1509 World War I Selective Service System Draft Registration Cards Tennessee';
    return {
      name: roll ? `NARA WWI Draft Cards (M1509, Roll ${roll})` : 'NARA WWI Draft Cards (M1509)',
      url: `https://catalog.archives.gov/search?q=${encodeURIComponent(q)}`,
    };
  }
  if (sourceId === 'S22') {
    return {
      name: 'National Park Service: Civil War Soldiers and Sailors System',
      url: 'https://www.nps.gov/civilwar/soldiers-and-sailors-database.htm',
    };
  }
  if (sourceId === 'S31') {
    return {
      name: 'NARA Civil War Direct Tax Assessment Lists (Tennessee)',
      url: 'https://catalog.archives.gov/search?q=Civil%20War%20Direct%20Tax%20Assessment%20Lists%20Tennessee',
    };
  }
  if (sourceId === 'S37') {
    return {
      name: 'NARA Ledgers of Payments to U.S. Pensioners (1818-1872)',
      url: 'https://catalog.archives.gov/search?q=Ledgers%20of%20Payments%201818-1872%20Pensioners',
    };
  }
  if (sourceId === 'S50') {
    return {
      name: 'NARA War of 1812 Compiled Military Service Records',
      url: 'https://catalog.archives.gov/search?q=War%20of%201812%20Compiled%20Military%20Service%20Records',
    };
  }
  return null;
}

function dedupeCitations(a: Citation[] = [], b: Citation[] = []): Citation[] {
  const out = [...a];
  const seen = new Set(out.map((c) => `${c.sourceId}|${c.page || ''}|${c.text || ''}`));
  for (const c of b) {
    const key = `${c.sourceId}|${c.page || ''}|${c.text || ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(c);
    }
  }
  return out;
}

function mergeEventDetails(primary?: EventDetail, extra?: EventDetail): EventDetail | undefined {
  if (!primary) return extra;
  if (!extra) return primary;
  const citations = dedupeCitations(primary.citations, extra.citations);
  const mediaRefs = [...(primary.mediaRefs || [])];
  for (const mr of extra.mediaRefs || []) {
    if (!mediaRefs.some((m) => m.mediaId === mr.mediaId)) mediaRefs.push(mr);
  }
  return {
    ...primary,
    date: primary.date || extra.date,
    place: primary.place || extra.place,
    cause: primary.cause || extra.cause,
    ...(citations.length ? { citations } : {}),
    ...(mediaRefs.length ? { mediaRefs } : {}),
  };
}

function mergePersonInto(data: FamilyTreeData, dupId: string, keepId: string): void {
  const dup = data.people[dupId];
  const keep = data.people[keepId];
  if (!dup || !keep) return;

  // Prefer more specific birth date if keep only has ABT or year-only while dup has month+year
  const keepBirthDate = keep.birth?.date;
  const dupBirthDate = dup.birth?.date;
  const preferDupBirth =
    Boolean(dupBirthDate) &&
    (!keepBirthDate ||
      (/^ABT\s+\d{4}$/.test(keepBirthDate) && !/^ABT\s+/.test(dupBirthDate!)) ||
      (/^\d{4}$/.test(keepBirthDate) && /[A-Z]{3}/.test(dupBirthDate!)));

  keep.birth = mergeEventDetails(
    preferDupBirth ? { ...keep.birth, date: dupBirthDate } : keep.birth,
    dup.birth,
  );

  if (dup.death?.deceased) {
    keep.death = {
      deceased: true,
      ...mergeEventDetails(keep.death, dup.death),
    };
  }
  keep.burial = mergeEventDetails(keep.burial, dup.burial);
  keep.nameCitations = dedupeCitations(keep.nameCitations, dup.nameCitations);
  keep.citations = dedupeCitations(keep.citations, dup.citations);

  // Merge residences without duplicating identical date+place
  for (const r of dup.residences) {
    const existing = keep.residences.find(
      (kr) => (kr.date || '') === (r.date || '') && (kr.place || '') === (r.place || ''),
    );
    if (existing) {
      existing.citations = dedupeCitations(existing.citations, r.citations);
    } else {
      keep.residences.push(r);
    }
  }

  for (const ev of dup.events) keep.events.push(ev);
  for (const n of dup.notes) {
    if (!keep.notes.includes(n)) keep.notes.push(n);
  }
  for (const m of dup.media) {
    if (!keep.media.some((km) => km.mediaId === m.mediaId)) keep.media.push(m);
  }

  // Remove dupId from all families and delete person
  for (const fam of Object.values(data.families)) {
    fam.childIds = fam.childIds.filter((c) => c !== dupId);
    if (fam.husbandId === dupId) fam.husbandId = keepId;
    if (fam.wifeId === dupId) fam.wifeId = keepId;
  }
  delete data.people[dupId];
}

function mergeOrphanMarriageFamily(data: FamilyTreeData, orphanId: string, targetId: string): boolean {
  const orphan = data.families[orphanId];
  const target = data.families[targetId];
  if (!orphan || !target) return false;

  target.marriage = mergeEventDetails(target.marriage, orphan.marriage);
  for (const cid of orphan.childIds) {
    if (!target.childIds.includes(cid)) target.childIds.push(cid);
    const ch = data.people[cid];
    if (ch) {
      ch.familyAsChildIds = ch.familyAsChildIds
        .map((fid) => (fid === orphanId ? targetId : fid))
        .filter((fid, idx, arr) => arr.indexOf(fid) === idx);
    }
  }

  for (const sid of [orphan.husbandId, orphan.wifeId]) {
    if (!sid) continue;
    const sp = data.people[sid];
    if (sp) {
      sp.familyAsSpouseIds = sp.familyAsSpouseIds.filter((fid) => fid !== orphanId);
      if (!sp.familyAsSpouseIds.includes(targetId)) {
        sp.familyAsSpouseIds.push(targetId);
      }
    }
  }

  delete data.families[orphanId];
  return true;
}

function attachMediaByFilename(data: FamilyTreeData, personId: string, filename: string): boolean {
  const person = data.people[personId];
  const mediaItem = Object.values(data.media).find((m) => m.filename === filename);
  if (!person || !mediaItem) return false;
  if (person.media.some((m) => m.mediaId === mediaItem.id)) return false;
  person.media.push({ mediaId: mediaItem.id, title: mediaItem.title });
  return true;
}

// ============================================================================
// Execute Reconciliation & Government Source Upgrade
// ============================================================================

let data = loadTreeFromDisk(rootDir);

let mergedOrphanFams = 0;
let mergedDupPeople = 0;
let govLinksReplaced = 0;
let govLinksAdded = 0;
let extraDocsLinked = 0;

// 1. Merge 25 verified split/orphan marriage families into their real shared families
const orphanFamilyMerges: [string, string][] = [
  ['F93', 'F4'],  // Floyd Johnson (18 DEC 1917) -> F4 w/ Elvie Maynard Creasy
  ['F94', 'F4'],  // Elvie Maynard Creasy (18 DEC 1917) -> F4
  ['F95', 'F5'],  // Clint Columbus Evans (5 NOV 1901) -> F5 w/ Lina Frances Hays
  ['F100', 'F5'], // Lina Frances Hays (5 NOV 1901) -> F5
  ['F96', 'F8'],  // Hugh Calvin Young (30 DEC 1908) -> F8 w/ Matilda Luvenia Bailey
  ['F97', 'F8'],  // Matilda Luvenia Bailey (30 DEC 1908) -> F8
  ['F98', 'F9'],  // Anna Evans (2 MAR 1935) -> F9 w/ James Ira Oxford
  ['F126', 'F9'], // James Ira Oxford (2 MAR 1935) -> F9
  ['F99', 'F11'], // Elzona Evans (17 FEB 1934) -> F11 w/ Bill Pettigrew
  ['F125', 'F11'],// Bill Pettigrew (17 FEB 1934) -> F11
  ['F101', 'F23'],// Thomas J Evans (5 JAN 1871) -> F23 w/ Lovie Ann Hays
  ['F102', 'F23'],// Lovie Ann Hays (5 JAN 1871) -> F23
  ['F103', 'F24'],// Sarah Cole (1851) -> F24 w/ Wiley Evans
  ['F104', 'F24'],// Wiley Evans (1851) -> F24
  ['F119', 'F25'],// Sarah Swafford (4 FEB 1917) -> F25 w/ Albert Thomas Creasy
  ['F105', 'F28'],// Martin V. Brasher (1869) -> F28 w/ Malinda C. Orr
  ['F116', 'F28'],// Malinda C. Orr (1869) -> F28
  ['F106', 'F31'],// Samuel Brasher (29 FEB 1816) -> F31 w/ Hannah Tooten
  ['F107', 'F32'],// Nancy Barber (1843) -> F32 w/ Samuel Brasher
  ['F108', 'F33'],// Robert Samuel Brashear (1754) -> F33 w/ Phoebe Nicks
  ['F109', 'F33'],// Phoebe Nicks (1754) -> F33
  ['F87', 'F39'], // Catherine Richardson's children (I359, I360) -> F39 w/ Alfred Merrill Stewart
  ['F113', 'F42'],// Maggie Brasher (8 DEC 1898) -> F42 w/ William "Bill" Johnson
  ['F114', 'F44'],// Anthony Hays (1841) -> F44 w/ Tamara York
  ['F115', 'F44'],// Tamara York (1841) -> F44
  ['F117', 'F49'],// Elias Hays (1864) -> F49 w/ Martha A Ivy
  ['F118', 'F49'],// Martha A Ivy (1864) -> F49
  ['F120', 'F63'],// Zaza Brashears (9 JUN 1775) -> F63 w/ Elizabeth Adkinson
  ['F121', 'F64'],// Robert C Brashears (1728) -> F64 w/ Charity Dowell
  ['F123', 'F66'],// Winny Andrews (27 OCT 1830) -> F66 w/ Samuel H Sewell (marriage date first)
  ['F122', 'F66'],// Samuel H Sewell (25 OCT 1830 bond) -> F66
  ['F86', 'F68'], // Louisa Holder (child I332 Louisa) -> F68 w/ Thomas Evans
  ['F124', 'F68'],// Thomas Evans (NC marriage) -> F68
];

for (const [orphanId, targetId] of orphanFamilyMerges) {
  if (mergeOrphanMarriageFamily(data, orphanId, targetId)) mergedOrphanFams++;
}

// 2. Fix F81 (Albert Thomas Creasy's 1900 "Cracy" household + misattached 1917 marriage)
if (data.families['F81'] && data.families['F25'] && data.families['F26']) {
  // Move F81's 4 FEB 1917 marriage into F25 (Albert Thomas Creasy & Sarah Swafford)
  if (data.families['F81'].marriage) {
    data.families['F25'].marriage = mergeEventDetails(
      data.families['F25'].marriage,
      data.families['F81'].marriage,
    );
    data.families['F81'].marriage = undefined;
  }
  // Move non-duplicate Murdey M Cracy (I159) into F26 (Albert & Maggie Austin)
  if (data.people['I159']) {
    if (!data.families['F26'].childIds.includes('I159')) {
      data.families['F26'].childIds.push('I159');
    }
    data.people['I159'].familyAsChildIds = ['F26'];
    const note = 'Enumerated with surname spelling "Cracy" in the 1900 U.S. Census household of Albert Thomas Creasy.';
    if (!data.people['I159'].notes.includes(note)) data.people['I159'].notes.push(note);
  }
}

// 3. Merge 14 verified duplicate person entries
const duplicatePersonMerges: [string, string][] = [
  // Martin VanBuren Young & Artimisa Jane Moss (F19 / F82)
  ['I172', 'I161'], // Rody Young
  ['I173', 'I162'], // Lessie Young
  ['I174', 'I163'], // Geneta Young
  ['I175', 'I13'],  // Calvin Young -> Hugh Calvin Young
  ['I164', 'I176'], // Homer Young (F82 -> F19)
  ['I166', 'I170'], // Willie Young (F82 -> F19)
  ['I177', 'I170'], // Willie Young (F19 dup -> I170)
  // Albert Thomas Creasy & Maggie Austin (F81 "Cracy" -> F26 "Creasy")
  ['I155', 'I96'],  // Martie B Cracy -> Mertie Creasy
  ['I156', 'I98'],  // Kinner Cracy -> Kennie Creasy
  ['I157', 'I99'],  // Gilbert Cracy -> Gilbert Creasy
  ['I158', 'I100'], // Pirlie Cracy -> Pearlie Creasy
  ['I160', 'I7'],   // Elmer M Cracy -> Elvie Maynard Creasy
  // Robert T. Bailey & Parthenia Stewart (F36)
  ['I141', 'I134'], // Haritt Bailey -> Harriet Bailey
  // Bishop family (F65)
  ['I341', 'I300'], // Matilda L Bishop
];

for (const [dupId, keepId] of duplicatePersonMerges) {
  if (data.people[dupId] && data.people[keepId]) {
    mergePersonInto(data, dupId, keepId);
    mergedDupPeople++;
  }
}

// Clean up now-empty F81 and F82
for (const emptyId of ['F81', 'F82']) {
  const f = data.families[emptyId];
  if (f && f.childIds.length === 0) {
    for (const sid of [f.husbandId, f.wifeId]) {
      if (sid && data.people[sid]) {
        data.people[sid].familyAsSpouseIds = data.people[sid].familyAsSpouseIds.filter(
          (fid) => fid !== emptyId,
        );
      }
    }
    delete data.families[emptyId];
    mergedOrphanFams++;
  }
}

// 4. Fix Theodore M. Bailey (I133) & Etta Alexander Bailey (I135) + F36 marriage date
if (data.people['I133'] && data.people['I135'] && data.families['F36']) {
  // Remove Etta from F36 children (she was daughter-in-law, Theodore's wife)
  data.families['F36'].childIds = data.families['F36'].childIds.filter((c) => c !== 'I135');
  data.people['I135'].familyAsChildIds = data.people['I135'].familyAsChildIds.filter((f) => f !== 'F36');

  // Clarify names per Baily info.htm
  if (data.people['I135'].givenName === 'Ettas') {
    data.people['I135'].givenName = 'Etta';
    data.people['I135'].surname = 'Alexander';
    data.people['I135'].fullName = 'Etta Alexander';
    const note = 'Married Theodore M. Bailey in 1900 (per Baily info.htm); enumerated as "Ettas Bailey" in R. T. Bailey\'s 1900 Henderson County census household.';
    if (!data.people['I135'].notes.includes(note)) data.people['I135'].notes.push(note);
  }
  if (data.people['I133'].givenName === 'Thedore M') {
    data.people['I133'].givenName = 'Theodore M.';
    data.people['I133'].fullName = 'Theodore M. Bailey';
  }

  // Merge F110 + F111 into a single proper spouse family for Theodore & Etta
  if (data.families['F110'] && data.families['F111']) {
    data.families['F110'].wifeId = 'I135';
    data.families['F110'].marriage = mergeEventDetails(
      data.families['F110'].marriage,
      data.families['F111'].marriage,
    );
    data.people['I135'].familyAsSpouseIds = ['F110'];
    delete data.families['F111'];
    mergedOrphanFams++;
  }

  // Add F36 marriage date (14 SEP 1856) from Parthenia's Obituary.htm
  if (!data.families['F36'].marriage?.date) {
    data.families['F36'].marriage = {
      ...data.families['F36'].marriage,
      date: '14 SEP 1856',
      place: data.families['F36'].marriage?.place || 'Tennessee, USA',
    };
  }
}

// 5. Group the 6 unlinked 1900 Lexington Creasy children (I34-I39) under their verified census parents
// Ephraim H. Creasy (b. AUG 1857, Clergyman) & Missouri E. (b. NOV 1849), from ./media/4118965_00259.jpg
const alreadyHasEphraim = Object.values(data.people).some((p) =>
  p.fullName.toLowerCase().includes('ephraim h. creasy'),
);
if (!alreadyHasEphraim && data.people['I34']) {
  const censusMedia = Object.values(data.media).find((m) => m.filename === '4118965_00259.jpg');
  const censusCitation: Citation = {
    sourceId: 'S9',
    page: 'Year: 1900; Census Place: Lexington, Henderson, Tennessee; Roll: T623_1578; Page: 10B; Enumeration District: 51.',
    text: 'Household 206/235, lines 69-78: Ephraim H. Creasy (Head, Clergyman, b. Aug 1857 TN, married 30 yrs) & Missouri E. (Wife, b. Nov 1849 TN, 13 children / 11 living).',
    ...(censusMedia ? { mediaRefs: [{ mediaId: censusMedia.id }] } : {}),
  };

  const r1 = createPerson(data, {
    givenName: 'Ephraim H.',
    surname: 'Creasy',
    sex: 'M',
    birthDate: 'AUG 1857',
    birthPlace: 'Tennessee, USA',
    deceased: true,
    note: 'Clergyman in Lexington, Henderson County, Tennessee (1900 U.S. Census, ED 51, Sheet 10B, lines 69-78). Parents of Zora, John, Nora, Paffine, Jessie, and Bessie Creasy; genealogical link to Stephen P. Creasy\'s branch not yet verified.',
  });
  data = r1.data;
  data.people[r1.personId].birth = { ...data.people[r1.personId].birth, citations: [censusCitation] };
  data.people[r1.personId].residences.push({
    date: '1900',
    place: 'Lexington, Henderson County, Tennessee, USA',
    citations: [censusCitation],
  });

  const r2 = createPerson(data, {
    givenName: 'Missouri E.',
    surname: 'Creasy',
    sex: 'F',
    birthDate: 'NOV 1849',
    birthPlace: 'Tennessee, USA',
    deceased: true,
    note: 'Wife of Rev. Ephraim H. Creasy in the 1900 U.S. Census (Lexington, Henderson County, Tennessee, ED 51, Sheet 10B). Recorded as married 30 years with 13 children born, 11 living.',
  });
  data = r2.data;
  data.people[r2.personId].birth = { ...data.people[r2.personId].birth, citations: [censusCitation] };
  data.people[r2.personId].residences.push({
    date: '1900',
    place: 'Lexington, Henderson County, Tennessee, USA',
    citations: [censusCitation],
  });

  const sp = addSpouseToPerson(data, r1.personId, r2.personId, 'ABT 1870', 'Tennessee, USA');
  data = sp.data;
  for (const cid of ['I34', 'I35', 'I36', 'I37', 'I38', 'I39']) {
    if (data.people[cid]) {
      data = addChildToFamily(data, sp.familyId, cid);
    }
  }
}

// 6. Link existing archival .htm documents to additional family members directly profiled in them
const docLinks: [string, string][] = [
  ['I130', 'Baily info.htm'],
  ['I131', 'Baily info.htm'],
  ['I133', 'Baily info.htm'],
  ['I130', "Parthenia's Obituary.htm"],
  ['I144', "from Yesterday's Tennessee THE BAILEY FAMILY OF HENDERSON C.htm"],
  ['I131', "from Yesterday's Tennessee THE BAILEY FAMILY OF HENDERSON C.htm"],
];
for (const [pid, filename] of docLinks) {
  if (attachMediaByFilename(data, pid, filename)) extraDocsLinked++;
}

// 7. Replace Ancestry.com Federal Census & Federal Government links with official NARA / NPS .gov URLs
data.repositories['R2'] = {
  id: 'R2',
  name: 'National Archives and Records Administration (NARA)',
  address: 'https://www.archives.gov/research/census',
  note: 'Official U.S. Government repository for Federal Population Censuses (1790-1950) and federal military/tax records.',
};

for (const [sid, meta] of Object.entries(FEDERAL_CENSUS_SERIES)) {
  if (data.sources[sid]) {
    data.sources[sid].repositoryId = 'R2';
    data.sources[sid].title = `United States of America, Bureau of the Census. ${meta.label}. Washington, D.C.: National Archives and Records Administration (NARA microfilm publication ${meta.pub}).`;
  }
}
for (const sid of ['S8', 'S31', 'S37', 'S41', 'S48', 'S50']) {
  if (data.sources[sid]) {
    data.sources[sid].repositoryId = 'R2';
  }
}

function upgradeCitations(cits?: Citation[]): void {
  if (!cits) return;
  for (const c of cits) {
    const replacement = buildGovReplacement(c.sourceId, c.page);
    if (!replacement) continue;

    if (!c.webTags || c.webTags.length === 0) {
      // Add official NARA link for 1940 Census (S4) and any census citation that lacked a webTag
      if (FEDERAL_CENSUS_SERIES[c.sourceId]) {
        c.webTags = [replacement];
        govLinksAdded++;
      }
      continue;
    }

    let replacedHere = false;
    c.webTags = c.webTags.map((wt) => {
      if (/ancestry\.com/i.test(wt.url)) {
        replacedHere = true;
        govLinksReplaced++;
        return replacement;
      }
      return wt;
    });

    // Deduplicate identical webTags on the same citation
    if (replacedHere) {
      const seen = new Set<string>();
      c.webTags = c.webTags.filter((wt) => {
        if (seen.has(wt.url)) return false;
        seen.add(wt.url);
        return true;
      });
    }
  }
}

for (const p of Object.values(data.people)) {
  upgradeCitations(p.nameCitations);
  upgradeCitations(p.citations);
  upgradeCitations(p.birth?.citations);
  upgradeCitations(p.death?.citations);
  upgradeCitations(p.burial?.citations);
  p.residences.forEach((r) => upgradeCitations(r.citations));
  p.events.forEach((e) => upgradeCitations(e.citations));
}
for (const f of Object.values(data.families)) {
  upgradeCitations(f.marriage?.citations);
}

data = mergeDuplicateFamilies(data);
const saved = saveTreeToDisk(rootDir, data);

console.log('Reconciliation & Official Government Source Upgrade Complete:');
console.log(`  Orphan/split marriage families merged: ${mergedOrphanFams}`);
console.log(`  Duplicate person records merged:       ${mergedDupPeople}`);
console.log(`  Additional archival docs linked:       ${extraDocsLinked}`);
console.log(`  Ancestry gov/census links replaced:    ${govLinksReplaced}`);
console.log(`  Missing 1940 NARA links added:         ${govLinksAdded}`);
console.log(`  Final counts: ${saved.meta.stats.peopleCount} people, ${saved.meta.stats.familiesCount} families, ${saved.meta.stats.mediaCount} media`);
