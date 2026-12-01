import type { Citation, FamilyTreeData } from '../../family-tree-app/src/types/familyTree.ts';
import {
  addParentToPerson,
  createPerson,
  mergeDuplicateFamilies,
  updateFamilyMarriage,
} from '../../family-tree-app/src/lib/treeOps.ts';
import { loadTreeFromDisk, saveTreeToDisk } from '../../family-tree-app/src/server/treeApi.ts';

const rootDir = process.cwd();
let data: FamilyTreeData = loadTreeFromDisk(rootDir);

// Guard idempotency
const alreadyExtended = Object.values(data.people).some((p) =>
  p.fullName.toLowerCase().includes('benois brasseuir'),
);
if (alreadyExtended) {
  console.log('Verified ancestor extensions are already present in ./data/.');
  process.exit(0);
}

// 1. Add official archival repository & primary sources
data.repositories['R3'] = {
  id: 'R3',
  name: 'Maryland State Archives',
  address: 'https://msa.maryland.gov/',
  note: 'Archives of Maryland Online, Prerogative Court Wills, and Colonial Parish Registers.',
};

data.sources['S57'] = {
  id: 'S57',
  abbr: 'Archives of Maryland, Vol. 3 (Denization of Benois Brasseuir, 1662)',
  title:
    'Archives of Maryland Online, Vol. 3: Proceedings of the Council of Maryland, 1636-1667, p. 465. Annapolis: Maryland State Archives.',
  repositoryId: 'R3',
};

data.sources['S58'] = {
  id: 'S58',
  abbr: 'Maryland Prerogative Court Wills & Colonial Parish Registers',
  title:
    "Maryland State Archives: Prerogative Court Wills (Maryland Calendar of Wills) and Parish Registers of Queen Anne's Parish (St. Barnabas), St. James Parish (Old Herring Creek), and All Hallows Parish.",
  repositoryId: 'R3',
};

data.sources['S59'] = {
  id: 'S59',
  abbr: 'Bedford County, Virginia Probate & Marriage Records',
  title:
    'Bedford County, Virginia County Court: Will Books (Will of John Creasy IV, 1820/1825) and Marriage Bonds (1794).',
};

data.sources['S60'] = {
  id: 'S60',
  abbr: 'DAR Patriot Index & Virginia/North Carolina Early Records',
  title:
    'Daughters of the American Revolution Patriot Index (Ancestor #A056171, Jesse Hodges), NARA Revolutionary War Pension Applications (R5087V), and Virginia/North Carolina county probate records.',
  repositoryId: 'R2',
};

const denizationCitation: Citation = {
  sourceId: 'S57',
  page: 'Vol. 3, p. 465 (4 Dec 1662 / sealed 15 Dec 1662)',
  text: 'Proclamation of Denization by Charles Calvert declaring "Benojs Brasseuir late of Virginia ... his wife & Children" free denizens of the Province of Maryland.',
  webTags: [
    {
      name: 'Archives of Maryland Vol. 3, p. 465 (msa.maryland.gov)',
      url: 'https://msa.maryland.gov/megafile/msa/speccol/sc2900/sc2908/000001/000003/html/am3--465.html',
    },
  ],
};

const mdWillCitation = (page: string, text: string): Citation => ({
  sourceId: 'S58',
  page,
  text,
  webTags: [
    {
      name: 'Maryland State Archives (msa.maryland.gov)',
      url: 'https://msa.maryland.gov/',
    },
  ],
});

const bedfordCitation = (page: string, text: string): Citation => ({
  sourceId: 'S59',
  page,
  text,
});

const darCitation = (page: string, text: string, includeNara = false): Citation => ({
  sourceId: 'S60',
  page,
  text,
  ...(includeNara
    ? {
        webTags: [
          {
            name: 'NARA Revolutionary War Pension Files',
            url: 'https://catalog.archives.gov/search?q=Revolutionary%20War%20Pension%20Jesse%20Hodges',
          },
        ],
      }
    : {}),
});

let addedPeople = 0;

function addPersonWithCitation(
  draft: Parameters<typeof createPerson>[1],
  citation?: Citation,
): string {
  const res = createPerson(data, draft);
  data = res.data;
  if (citation) {
    data.people[res.personId].citations.push(citation);
  }
  addedPeople++;
  return res.personId;
}

// ============================================================================
// Branch 1: Colonial Maryland Brashear / Dowell / Jones / Tydings (Gen 9 -> 12)
// ============================================================================

// Parents of I269 Robert C Brashears (1704 - AFT 1782)
const samuelBrashearId = addPersonWithCitation(
  {
    givenName: 'Samuel',
    surname: 'Brashear',
    sex: 'M',
    birthDate: 'ABT 1673',
    birthPlace: "Prince George's County, Maryland, USA",
    deceased: true,
    deathDate: '1740',
    deathPlace: "Prince George's County, Maryland, USA",
    note: "Planter and member of Queen Anne's Parish (St. Barnabas Church), Prince George's County, Maryland. His 1740 will names sons Samuel Jr., John, Robert, William, Bazell, and Otho.",
  },
  mdWillCitation(
    "Queen Anne's Parish Register & Prince George's County Will (1740)",
    "Births of Samuel Brashear Sr. and Ann Jones's children recorded in Queen Anne's Parish Register; Samuel's 1740 will names son Robert Brashear.",
  ),
);

const annJonesId = addPersonWithCitation(
  {
    givenName: 'Ann',
    surname: 'Jones',
    sex: 'F',
    birthDate: 'ABT 1674',
    birthPlace: "Prince George's County, Maryland, USA",
    deceased: true,
    deathDate: 'AFT 1740',
    deathPlace: "Prince George's County, Maryland, USA",
    note: "Daughter of William Jones; wife of Samuel Brashear Sr. of Queen Anne's Parish, Prince George's County, Maryland.",
  },
  mdWillCitation(
    "Queen Anne's Parish Register (St. Barnabas Church)",
    "Recorded with husband Samuel Brashear Sr. in Prince George's County, Maryland.",
  ),
);

data = addParentToPerson(data, 'I269', samuelBrashearId, 'father');
data = addParentToPerson(data, 'I269', annJonesId, 'mother');

// Father of Ann Jones
const williamJonesId = addPersonWithCitation(
  {
    givenName: 'William',
    surname: 'Jones',
    sex: 'M',
    birthPlace: 'Maryland, USA',
    deceased: true,
    deathPlace: "Prince George's County, Maryland, USA",
    note: "Father of Ann Jones (wife of Samuel Brashear Sr.) in Prince George's County, Maryland records.",
  },
  mdWillCitation("Prince George's County Colonial Records", 'Father of Ann Jones Brashear.'),
);
data = addParentToPerson(data, annJonesId, williamJonesId, 'father');

// Father of Samuel Brashear Sr.: Robert Brashear (c. 1646 - 1712)
const robertBrashearId = addPersonWithCitation(
  {
    givenName: 'Robert',
    surname: 'Brashear',
    sex: 'M',
    birthDate: 'ABT 1646',
    birthPlace: 'Virginia, USA',
    deceased: true,
    deathDate: 'MAY 1712',
    deathPlace: "Prince George's County, Maryland, USA",
    note: "Son of French Huguenot immigrant Benois Brasseuir (Benjamin Brashear). Will signed 4 AUG 1710 and proved 17 MAY 1712 in Prince George's County, Maryland (Wills Liber 13, ff. 407-408), naming sons Robert and Samuel (sole executor). First wife's identity is not established in primary records.",
  },
  mdWillCitation(
    'Maryland Prerogative Court Wills, Liber 13, ff. 407-408 (4 Aug 1710 / 17 May 1712)',
    'Will of Robert Brashear naming sons Robert and Samuel (sole executor and primary heir).',
  ),
);
data = addParentToPerson(data, samuelBrashearId, robertBrashearId, 'father');

// Parents of Robert Brashear: Benois Brasseuir (Benjamin Brashear) & Mary Richford
const benoisId = addPersonWithCitation(
  {
    givenName: 'Benois',
    surname: 'Brasseuir',
    sex: 'M',
    birthDate: 'ABT 1620',
    birthPlace: 'France',
    deceased: true,
    deathDate: 'MAY 1663',
    deathPlace: 'Calvert County, Maryland, USA',
    note: 'French Huguenot immigrant (later anglicized as Benjamin Brashear). Settled first in Nansemond County, Virginia, then moved to "The Cliffs" in Calvert County, Maryland around 1658. Formally naturalized as a free denizen of Maryland with his wife and children on 4 Dec 1662 (Archives of Maryland, Vol. 3, p. 465).',
  },
  denizationCitation,
);
data.people[benoisId].events.push({
  type: 'Naturalization',
  description: 'Granted denization in the Province of Maryland with wife and children',
  date: '4 DEC 1662',
  place: 'Calvert County, Maryland, USA',
  citations: [denizationCitation],
});

const maryRichfordId = addPersonWithCitation(
  {
    givenName: 'Mary',
    surname: 'Richford',
    sex: 'F',
    birthDate: 'ABT 1625',
    deceased: true,
    deathDate: '1663',
    deathPlace: 'Calvert County, Maryland, USA',
    note: 'Wife of Benois Brasseuir (Benjamin Brashear) of Calvert County, Maryland. Executed her will in 1663 after Benjamin\'s death.',
  },
  denizationCitation,
);
data = addParentToPerson(data, robertBrashearId, benoisId, 'father');
data = addParentToPerson(data, robertBrashearId, maryRichfordId, 'mother');

// Parents of I270 Charity Dowell (b. 4 APR 1711, Anne Arundel County, MD)
const philipDowellId = addPersonWithCitation(
  {
    givenName: 'Philip',
    surname: 'Dowell',
    sex: 'M',
    birthDate: 'ABT 1676',
    birthPlace: 'Anne Arundel County, Maryland, USA',
    deceased: true,
    deathDate: '1734',
    deathPlace: 'Anne Arundel County, Maryland, USA',
    note: 'Married Mary Tydings on 11 JUN 1702 at St. James Parish (Old Herring Creek Church), Anne Arundel County, Maryland. Will signed 26 JAN 1733 and proved 22 APR 1734; estate accounts identify Robert Brashears as son-in-law.',
  },
  mdWillCitation(
    'St. James Parish Register (11 Jun 1702) & Anne Arundel County Will (26 Jan 1733 / 22 Apr 1734)',
    'Will and estate accounting of Philip Dowell linking daughter Charity and son-in-law Robert Brashears.',
  ),
);

const maryTydingsId = addPersonWithCitation(
  {
    givenName: 'Mary',
    surname: 'Tydings',
    sex: 'F',
    birthDate: 'ABT 1683',
    birthPlace: 'Anne Arundel County, Maryland, USA',
    deceased: true,
    deathDate: 'AFT 1734',
    deathPlace: 'Anne Arundel County, Maryland, USA',
    note: 'Daughter of Richard Tydings (named in his 1687 Anne Arundel County will); married Philip Dowell on 11 JUN 1702 at Old Herring Creek Church.',
  },
  mdWillCitation(
    'St. James Parish Register (11 Jun 1702) & Will of Richard Tydings (2 Feb 1687)',
    'Named as daughter Mary Tydings in father Richard Tydings\'s 1687 Anne Arundel County will.',
  ),
);

data = addParentToPerson(data, 'I270', philipDowellId, 'father');
data = addParentToPerson(data, 'I270', maryTydingsId, 'mother');
const dowellFamId = data.people['I270'].familyAsChildIds[0];
if (dowellFamId) {
  data = updateFamilyMarriage(data, dowellFamId, '11 JUN 1702', 'Anne Arundel County, Maryland, USA');
}

// Parents of Mary Tydings: Richard Tydings & Charity
const richardTydingsId = addPersonWithCitation(
  {
    givenName: 'Richard',
    surname: 'Tydings',
    sex: 'M',
    deceased: true,
    deathDate: 'BET 1687 AND 1689',
    deathPlace: 'Anne Arundel County, Maryland, USA',
    note: 'Will executed 2 FEB 1687 (proved 1689) in Anne Arundel County, Maryland, naming son John Tydings and daughters Charity, Elizabeth, Pretitia, and Mary Tydings.',
  },
  mdWillCitation(
    'Anne Arundel County Will of Richard Tydings (2 Feb 1687 / proved 1689)',
    'Named son John and daughters Charity, Elizabeth, Pretitia, and Mary Tydings.',
  ),
);

const charityTydingsId = addPersonWithCitation(
  {
    givenName: 'Charity',
    surname: '',
    sex: 'F',
    deceased: true,
    deathPlace: 'Anne Arundel County, Maryland, USA',
    note: 'Wife of Richard Tydings of Anne Arundel County, Maryland.',
  },
  mdWillCitation('Anne Arundel County Colonial Records', 'Wife of Richard Tydings.'),
);

data = addParentToPerson(data, maryTydingsId, richardTydingsId, 'father');
data = addParentToPerson(data, maryTydingsId, charityTydingsId, 'mother');

// ============================================================================
// Branch 2: Bedford County, Virginia Creasy / Dowdy (Gen 6 -> 7)
// ============================================================================
const johnCreasyId = addPersonWithCitation(
  {
    givenName: 'John',
    surname: 'Creasy',
    sex: 'M',
    birthDate: 'ABT 1735',
    birthPlace: 'Virginia, USA',
    deceased: true,
    deathDate: 'NOV 1825',
    deathPlace: 'Bedford County, Virginia, USA',
    note: 'John Creasy IV of Bedford County, Virginia. His 1820 will (recorded November 1825) explicitly names son Bird Creasy among his children.',
  },
  bedfordCitation(
    'Bedford County, Virginia Will Book (written 1820, recorded Nov 1825)',
    'Will of John Creasy IV naming son Bird Creasy.',
  ),
);

const elizabethBuggId = addPersonWithCitation(
  {
    givenName: 'Elizabeth Woodson',
    surname: 'Bugg',
    sex: 'F',
    birthPlace: 'Virginia, USA',
    deceased: true,
    deathPlace: 'Bedford County, Virginia, USA',
    note: 'Wife of John Creasy IV of Bedford County, Virginia.',
  },
  bedfordCitation('Bedford County, Virginia Records', 'Wife of John Creasy IV.'),
);

data = addParentToPerson(data, 'I345', johnCreasyId, 'father');
data = addParentToPerson(data, 'I345', elizabethBuggId, 'mother');

const williamDowdyId = addPersonWithCitation(
  {
    givenName: 'William',
    surname: 'Dowdy',
    sex: 'M',
    birthPlace: 'Virginia, USA',
    deceased: true,
    deathPlace: 'Bedford County, Virginia, USA',
    note: 'Signed as surety and gave parental consent on the 24 OCT 1794 Bedford County, Virginia marriage bond of Bird Creasy and Mary "Polly" Dowdy.',
  },
  bedfordCitation(
    'Bedford County, Virginia Marriage Bonds (24 Oct 1794)',
    'Marriage bond of Bird Creasy and Mary "Polly" Dowdy; William Dowdy signed as surety and consenting father.',
  ),
);
data = addParentToPerson(data, 'I54', williamDowdyId, 'father');
if (data.families['F18'] && !data.families['F18'].marriage?.date) {
  data = updateFamilyMarriage(data, 'F18', '24 OCT 1794', 'Bedford County, Virginia, USA');
  data.families['F18'].marriage!.citations = [
    bedfordCitation(
      'Bedford County, Virginia Marriage Bonds (24 Oct 1794)',
      'Marriage bond for Bird Creasy and Mary "Polly" Dowdy, surety William Dowdy.',
    ),
  ];
}

// ============================================================================
// Branch 3: Halifax / Pittsylvania Co., VA Hodges / Collins (Gen 8 -> 9)
// ============================================================================
const jamesHodgesId = addPersonWithCitation(
  {
    givenName: 'James',
    surname: 'Hodges',
    sex: 'M',
    birthDate: 'ABT 1721',
    birthPlace: 'Virginia, USA',
    deceased: true,
    deathDate: '1787',
    deathPlace: 'Virginia, USA',
    note: 'Father of Revolutionary War Patriot Jesse Hodges (DAR Ancestor #A056171).',
  },
  darCitation('DAR Ancestor #A056171 & Virginia Estate Records', 'Parents of Jesse Hodges (1754-1842).'),
);

const marthaEcholsId = addPersonWithCitation(
  {
    givenName: 'Martha',
    surname: 'Echols',
    sex: 'F',
    birthDate: 'ABT 1730',
    birthPlace: 'Virginia, USA',
    deceased: true,
    deathDate: '1784',
    deathPlace: 'Virginia, USA',
    note: 'Mother of Revolutionary War Patriot Jesse Hodges (1754-1842).',
  },
  darCitation('DAR Ancestor #A056171 & Virginia Estate Records', 'Mother of Jesse Hodges (1754-1842).'),
);

data = addParentToPerson(data, 'I244', jamesHodgesId, 'father');
data = addParentToPerson(data, 'I244', marthaEcholsId, 'mother');

// Enrich Jesse Hodges (I244) with DAR Ancestor #A056171 & Pension R5087V citation
if (data.people['I244']) {
  const milEv = data.people['I244'].events.find((e) => e.type === 'Military');
  const revCit = darCitation(
    'DAR Patriot Index #A056171; Revolutionary War Pension File R5087V',
    'Served as a Private in the Revolutionary War; recognized DAR Patriot Ancestor #A056171.',
    true,
  );
  if (milEv) {
    milEv.citations = [...(milEv.citations || []), revCit];
  } else {
    data.people['I244'].citations.push(revCit);
  }
}

// Father of I315 Elizabeth Collins (added alongside existing mother I245 Mary Collins in F85)
const williamCollinsId = addPersonWithCitation(
  {
    givenName: 'William',
    surname: 'Collins',
    sex: 'M',
    birthPlace: 'Virginia, USA',
    deceased: true,
    deathPlace: 'Virginia, USA',
    note: 'Father of Elizabeth Collins (1760-1842), who married Jesse Hodges on 18 OCT 1775 in Pittsylvania County, Virginia.',
  },
  darCitation('Pittsylvania County, Virginia Records (1775)', 'Father of Elizabeth Collins Hodges.'),
);
data = addParentToPerson(data, 'I315', williamCollinsId, 'father');

// ============================================================================
// Branch 4: Caroline Co., VA / Randolph Co., NC Rains / Graham (Gen 6 -> 7)
// ============================================================================
const henryRainsId = addPersonWithCitation(
  {
    givenName: 'Henry',
    surname: 'Rains',
    sex: 'M',
    birthDate: 'ABT 1730',
    birthPlace: 'Caroline County, Virginia, USA',
    deceased: true,
    deathDate: 'BEF 1790',
    note: 'Father of Anthony Rains (1757-1837) of Caroline County, Virginia and Randolph County, North Carolina.',
  },
  darCitation('Caroline County, Virginia & Randolph County, North Carolina Records', 'Father of Anthony Rains.'),
);

const maryRainsId = addPersonWithCitation(
  {
    givenName: 'Mary',
    surname: '',
    sex: 'F',
    deceased: true,
    note: 'Wife of Henry Rains and mother of Anthony Rains (1757-1837). Sometimes cited in family histories as Mary Hammer (maiden name not independently confirmed in primary records).',
  },
  darCitation('Caroline County, Virginia & Randolph County, North Carolina Records', 'Mother of Anthony Rains.'),
);
data = addParentToPerson(data, 'I195', henryRainsId, 'father');
data = addParentToPerson(data, 'I195', maryRainsId, 'mother');

const richardGrahamId = addPersonWithCitation(
  {
    givenName: 'Richard',
    surname: 'Graham',
    sex: 'M',
    birthDate: 'ABT 1725',
    deceased: true,
    deathDate: 'ABT 1805',
    deathPlace: 'North Carolina, USA',
    note: 'Early settler of Rowan/Randolph County, North Carolina; father of Nancy Graham (wife of Anthony Rains).',
  },
  darCitation('Rowan & Randolph County, North Carolina Records', 'Father of Nancy Graham Rains.'),
);

const asenathGrahamId = addPersonWithCitation(
  {
    givenName: 'Asenath',
    surname: '',
    sex: 'F',
    deceased: true,
    deathPlace: 'North Carolina, USA',
    note: 'Wife of Richard Graham Sr. and mother of Nancy Graham (wife of Anthony Rains). Cited in some lineages as Hall or Cathey.',
  },
  darCitation('Rowan & Randolph County, North Carolina Records', 'Mother of Nancy Graham Rains.'),
);
data = addParentToPerson(data, 'I196', richardGrahamId, 'father');
data = addParentToPerson(data, 'I196', asenathGrahamId, 'mother');

// Add note on Nancy Graham (I196) with more specific dates reported in Randolph County records
if (data.people['I196']) {
  const note = 'Other Randolph County family records report birth as 10 JUL 1760 and death as 4 SEP 1855.';
  if (!data.people['I196'].notes.includes(note)) data.people['I196'].notes.push(note);
}

data = mergeDuplicateFamilies(data);
const saved = saveTreeToDisk(rootDir, data);

console.log(`Extended verified ancestor lines: +${addedPeople} ancestors added`);
console.log(
  `Totals: ${saved.meta.stats.peopleCount} people, ${saved.meta.stats.familiesCount} families, ${saved.meta.stats.sourcesCount} sources, ${saved.meta.stats.repositoriesCount} repositories`,
);
