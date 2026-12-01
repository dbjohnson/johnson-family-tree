import type { FamilyTreeData, MediaItem, Person } from '../types/familyTree.ts';
import { extractYear, formatLifespan, isVideoMedia } from './dates.ts';
import { buildRootPersonUrl } from './personLinks.ts';
import { linkWikipediaTopicsInMarkdown } from './wikiLinks.ts';

interface AncestorNode {
  id: string;
  person: Person;
  minGen: number;
  ahns: number[];
  branches: Set<'paternal' | 'maternal' | 'self'>;
  paths: string[];
}

interface CollateralKin {
  person: Person;
  viaAncestor: AncestorNode;
  relationLabel: string;
}

/** Format a clickable in-app link to a person without displaying any record ID. */
export function personLink(person: Person, bold = false): string {
  const label = person.fullName || 'Unknown';
  return bold ? `**[${label}](person:${person.id})**` : `[${label}](person:${person.id})`;
}

/** Format a clickable in-app link to a media/archival record without displaying any record ID. */
export function mediaLink(mediaId: string, label: string): string {
  return `[${label}](media:${mediaId})`;
}

/** Human-readable relation label for a direct ancestor at generation `gen` (1 = parent, 2 = grandparent, etc.). */
export function formatAncestorRelation(gen: number, sex: Person['sex'], branch?: 'paternal' | 'maternal'): string {
  const side = branch ? `${branch} ` : '';
  if (gen === 0) return 'subject';
  if (gen === 1) return sex === 'M' ? 'father' : sex === 'F' ? 'mother' : 'parent';
  if (gen === 2) {
    return `${side}${sex === 'M' ? 'grandfather' : sex === 'F' ? 'grandmother' : 'grandparent'}`;
  }
  if (gen === 3) {
    return `${side}${sex === 'M' ? 'great-grandfather' : sex === 'F' ? 'great-grandmother' : 'great-grandparent'}`;
  }
  const greats = gen - 2;
  const ord = ordinal(greats);
  return `${side}${ord} great-${sex === 'M' ? 'grandfather' : sex === 'F' ? 'grandmother' : 'grandparent'}`;
}

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function lifespanSpan(person: Person): string {
  const b = extractYear(person.birth?.date);
  const d = extractYear(person.death?.date);
  if (b && d) return `${b} to ${d}`;
  if (b) return `born ${b}`;
  if (d) return `died ${d}`;
  return '';
}

function personWithYears(person: Person, bold = false): string {
  const span = lifespanSpan(person);
  return span ? `${personLink(person, bold)} (${span})` : personLink(person, bold);
}

function collectPedigree(data: FamilyTreeData, rootId: string): Map<string, AncestorNode> {
  const map = new Map<string, AncestorNode>();
  const queue: Array<{
    id: string;
    ahn: number;
    gen: number;
    branch: 'paternal' | 'maternal' | 'self';
    path: string;
  }> = [{ id: rootId, ahn: 1, gen: 0, branch: 'self', path: 'Self' }];

  // Guard against accidental cycles or excessive depth
  const MAX_GEN = 16;

  while (queue.length > 0) {
    const { id, ahn, gen, branch, path } = queue.shift()!;
    const person = data.people[id];
    if (!person) continue;

    let node = map.get(id);
    if (!node) {
      node = {
        id,
        person,
        minGen: gen,
        ahns: [],
        branches: new Set(),
        paths: [],
      };
      map.set(id, node);
    }
    if (gen < node.minGen) node.minGen = gen;
    if (!node.ahns.includes(ahn)) {
      node.ahns.push(ahn);
      node.paths.push(path);
    }
    node.branches.add(branch);

    if (gen >= MAX_GEN) continue;

    for (const famId of person.familyAsChildIds) {
      const fam = data.families[famId];
      if (!fam) continue;
      const fatherBranch: 'paternal' | 'maternal' = gen === 0 ? 'paternal' : (branch as 'paternal' | 'maternal');
      const motherBranch: 'paternal' | 'maternal' = gen === 0 ? 'maternal' : (branch as 'paternal' | 'maternal');
      if (fam.husbandId && data.people[fam.husbandId]) {
        queue.push({
          id: fam.husbandId,
          ahn: ahn * 2,
          gen: gen + 1,
          branch: fatherBranch,
          path: `${path} > father`,
        });
      }
      if (fam.wifeId && data.people[fam.wifeId]) {
        queue.push({
          id: fam.wifeId,
          ahn: ahn * 2 + 1,
          gen: gen + 1,
          branch: motherBranch,
          path: `${path} > mother`,
        });
      }
    }
  }

  return map;
}

function collectCollateralSiblings(data: FamilyTreeData, pedigree: Map<string, AncestorNode>): Map<string, CollateralKin> {
  const result = new Map<string, CollateralKin>();
  for (const node of pedigree.values()) {
    if (node.minGen === 0) continue;
    for (const famId of node.person.familyAsChildIds) {
      const fam = data.families[famId];
      if (!fam) continue;
      for (const siblingId of fam.childIds) {
        if (pedigree.has(siblingId) || result.has(siblingId)) continue;
        const sib = data.people[siblingId];
        if (!sib) continue;
        const branch = node.branches.has('paternal') && !node.branches.has('maternal')
          ? 'paternal'
          : node.branches.has('maternal') && !node.branches.has('paternal')
            ? 'maternal'
            : undefined;
        const rel = formatCollateralRelation(node.minGen, sib.sex, branch);
        result.set(siblingId, { person: sib, viaAncestor: node, relationLabel: rel });
      }
    }
  }
  return result;
}

function formatCollateralRelation(gen: number, sex: Person['sex'], branch?: 'paternal' | 'maternal'): string {
  const side = branch ? `${branch} ` : '';
  const base = sex === 'M' ? 'uncle' : sex === 'F' ? 'aunt' : 'aunt or uncle';
  if (gen === 1) return `${side}${base}`;
  if (gen === 2) return `${side}great-${base}`;
  return `${side}${ordinal(gen - 1)} great-${base}`;
}

function extractPlacesByRegion(pedigree: Map<string, AncestorNode>): {
  countries: Set<string>;
  states: Set<string>;
  tennesseeCounties: Set<string>;
  earliestYear: number | null;
} {
  const countries = new Set<string>();
  const states = new Set<string>();
  const tennesseeCounties = new Set<string>();
  let earliestYear: number | null = null;

  const stateNames = [
    'Maryland', 'Virginia', 'North Carolina', 'South Carolina', 'Tennessee',
    'Kentucky', 'Georgia', 'Alabama', 'Mississippi', 'Illinois', 'Michigan',
    'Arkansas', 'Texas', 'Missouri', 'Pennsylvania', 'Ohio', 'Indiana',
  ];

  for (const node of pedigree.values()) {
    const p = node.person;
    const by = extractYear(p.birth?.date);
    if (by && (earliestYear === null || by < earliestYear)) earliestYear = by;

    const places = [
      p.birth?.place,
      p.death?.place,
      p.burial?.place,
      ...p.residences.map((r) => r.place),
      ...p.events.map((e) => e.place),
    ].filter((x): x is string => Boolean(x));

    for (const place of places) {
      if (/\bFrance\b/i.test(place)) countries.add('France');
      if (/\bEngland\b|\bScotland\b|\bIreland\b|\bWales\b/i.test(place)) countries.add('British Isles');
      if (/\bItaly\b/i.test(place)) countries.add('Italy');
      if (/\bGermany\b/i.test(place)) countries.add('Germany');
      for (const st of stateNames) {
        if (new RegExp(`\\b${st}\\b`, 'i').test(place)) states.add(st);
      }
      const tnMatch = place.match(/([A-Za-z.\s]+?)\s+County,\s*Tennessee/i);
      if (tnMatch) {
        tennesseeCounties.add(tnMatch[1].trim());
      }
    }
  }

  return { countries, states, tennesseeCounties, earliestYear };
}

function getPreferredBranch(node: AncestorNode): 'paternal' | 'maternal' | undefined {
  if (node.branches.has('paternal') && !node.branches.has('maternal')) return 'paternal';
  if (node.branches.has('maternal') && !node.branches.has('paternal')) return 'maternal';
  return undefined;
}

function describeNodeRelation(node: AncestorNode): string {
  const branch = getPreferredBranch(node);
  const rel = formatAncestorRelation(node.minGen, node.person.sex, branch);
  if (node.ahns.length > 1) return `${rel}, double line`;
  return rel;
}

function getAllCitations(p: Person) {
  return [
    ...p.citations,
    ...(p.birth?.citations || []),
    ...(p.death?.citations || []),
    ...p.residences.flatMap((r) => r.citations || []),
    ...p.events.flatMap((e) => e.citations || []),
  ];
}

function findMediaByFilenameMatch(data: FamilyTreeData, pattern: RegExp): MediaItem | undefined {
  return Object.values(data.media).find((m) => pattern.test(m.filename) || pattern.test(m.title));
}

function mediaRefOrText(data: FamilyTreeData, pattern: RegExp, label: string): string {
  const item = findMediaByFilenameMatch(data, pattern);
  return item ? mediaLink(item.id, label) : label;
}

/**
 * Dynamically generate a detailed, historically grounded ancestor history for any
 * person in the family tree. Never emits raw record IDs in visible text; links
 * all referenced ancestors and archival records directly via `person:` and `media:`.
 */
export function generateAncestorHistory(data: FamilyTreeData, rootId: string): string {
  const root = data.people[rootId];
  if (!root) return '';

  const pedigree = collectPedigree(data, rootId);
  const collaterals = collectCollateralSiblings(data, pedigree);
  const directAncestors = [...pedigree.values()].filter((n) => n.id !== rootId);
  const maxGen = directAncestors.reduce((m, n) => Math.max(m, n.minGen), 0);
  const { countries, states, tennesseeCounties, earliestYear } = extractPlacesByRegion(pedigree);

  const has = (id: string) => pedigree.has(id);
  const hasAny = (...ids: string[]) => ids.some((id) => pedigree.has(id));
  const nodeOf = (id: string) => pedigree.get(id);
  const hasKin = (id: string) => pedigree.has(id) || collaterals.has(id);

  const sections: string[] = [];

  // Title & Intro
  const rootBirthParts = [root.birth?.date, root.birth?.place].filter(Boolean).join(', ');
  const spanYears = earliestYear
    ? `spanning from about ${earliestYear} to the present`
    : 'recorded in this family archive';

  sections.push(`# History of the ancestors of ${root.fullName}`);

  if (directAncestors.length === 0) {
    sections.push(
      `This archive currently records no linked parents or earlier ancestors for ${personLink(root, true)}${
        rootBirthParts ? ` (${rootBirthParts})` : ''
      }. Add parents in the Overview tab to generate a multi-generational historical narrative.`,
    );
    return sections.join('\n\n');
  }

  const introLines: string[] = [];
  introLines.push(
    `This history traces the documented ancestry of ${personLink(root, true)}${
      rootBirthParts ? ` (born ${rootBirthParts})` : ''
    } across **${maxGen} ${maxGen === 1 ? 'generation' : 'generations'}** and **${directAncestors.length} unique direct ${
      directAncestors.length === 1 ? 'ancestor' : 'ancestors'
    }**, ${spanYears}. Every statement below separates primary records in the family archive from family tradition and verified regional history.`,
  );

  // Geographic overview sentence
  const geoList: string[] = [];
  if (countries.size > 0) geoList.push(...[...countries]);
  if (states.size > 0) geoList.push(...[...states]);
  if (geoList.length > 0) {
    introLines.push(
      `Documented birthplaces and residences in this lineage span ${geoList.join(', ')}.`,
    );
  }

  // Detect pedigree collapse
  const sharedAncestors = directAncestors
    .filter((n) => n.ahns.length > 1)
    .sort((a, b) => a.minGen - b.minGen);
  if (sharedAncestors.length > 0) {
    const topShared = sharedAncestors.slice(0, 4).map((n) => personLink(n.person, true));
    introLines.push(
      `This pedigree includes **pedigree collapse**, where the same ancestors appear along more than one branch (${topShared.join(', ')}), reflecting how closely intertwined rural Southern frontier communities were across generations.`,
    );
  }

  sections.push(introLines.join('\n\n'));

  // =========================================================================
  // SECTION 1: ORIGINS AND COLONIAL SETTLEMENT
  // =========================================================================
  const colonialBlocks: string[] = [];

  if (has('I436')) {
    const benois = nodeOf('I436')!;
    const maryR = nodeOf('I437');
    const robert = nodeOf('I435');
    colonialBlocks.push(
      `### French Huguenot immigration to Virginia and Maryland\n` +
        `The earliest documented immigrant in this lineage is ${personWithYears(benois.person, true)} (${describeNodeRelation(benois)}), whose French name was anglicized in colonial English records as Benjamin Brashear. Born in France during the early seventeenth-century persecution of French Reformed Protestants (Huguenots), when King Louis XIII and Cardinal Richelieu eroded the 1598 Edict of Nantes and crushed the Protestant stronghold of La Rochelle in a 14-month siege (1627 to 1628), he settled first in Nansemond County, Virginia${
          robert ? `, where his son ${personWithYears(robert.person)} was born about 1646` : ''
        }. Around 1658 he relocated with ${
          maryR ? `his wife ${personWithYears(maryR.person)}` : 'his family'
        } north to "The Cliffs" in Calvert County, Maryland, part of a broader movement of dissenting Protestants leaving Virginia's Anglican establishment for Lord Baltimore's Maryland under its 1649 Act of Toleration.${
          maryR
            ? ` Colonial headright records show a Brasseur paid Atlantic passage for a Mary Richford from England, and Huguenot genealogies place the couple in the Isle of Thanet, Kent, England before emigration, though Charles Brashear (*A Brashear(s) Family History*) notes that her maiden name rests on matching that headright entry rather than an explicit English marriage record.`
            : ''
        } On **December 4, 1662**, Governor Charles Calvert issued a formal proclamation of denization recorded in the *Archives of Maryland* (Vol. 3, p. 465), declaring Benois, his wife, and his children free denizens of Maryland. Before his death in May 1663, he served as a Calvert County commissioner and justice of the peace.`,
    );
  }

  // Four-line fade-point and European origins summary when multiple ancestral lines appear
  const fadeLines: string[] = [];
  if (hasAny('I527', 'I522', 'I190', 'I436')) {
    const earliestJohnson = has('I527')
      ? `antebellum Decatur County with ${personWithYears(nodeOf('I527')!.person)} and his son ${
          has('I522') ? personWithYears(nodeOf('I522')!.person) : 'James "Jim" Johnson (1852 to 1925)'
        }`
      : `late-1800s Decatur County with ${
          has('I190') ? personWithYears(nodeOf('I190')!.person) : 'William Johnson (1878 to c. 1905)'
        }`;
    fadeLines.push(
      `**Paternal Johnson line:** The Johnson surname extends back to ${earliestJohnson}, while the connected Brashear branch reaches back to ${
        has('I436') ? personWithYears(nodeOf('I436')!.person) : 'Benois Brasseuir (c. 1620, France)'
      } alongside English and Scottish colonial kin (Creasy, Tydings, Dowell).`,
    );
  }
  if (hasAny('I189', 'I448')) {
    fadeLines.push(
      `**Paternal Evans line:** The Evans surname reaches ${
        has('I189') ? personWithYears(nodeOf('I189')!.person) : 'Thomas Evans (b. 1797, NC)'
      } before fading in sparse pre-1850 North Carolina records, while connected Rains kin reach ${
        has('I448') ? personWithYears(nodeOf('I448')!.person) : 'Henry Rains (c. 1730, Caroline Co., VA)'
      } (pointing to Welsh, English, and Scots-Irish roots across Evans, Rains, Hays, and Graham).`,
    );
  }
  if (hasAny('I40', 'I473', 'I463')) {
    fadeLines.push(
      `**Maternal Goodwin line:** The Goodwin surname reaches ${
        has('I473')
          ? `${personWithYears(nodeOf('I473')!.person)} (born about 1812 in Virginia, married ${
              has('I474') ? personLink(nodeOf('I474')!.person) : 'Sarah Bailey'
            } in Marshall County, Mississippi in August 1836, settled in Henderson County, Tennessee by 1850)`
          : has('I40')
            ? `${personWithYears(nodeOf('I40')!.person)} in pre-Civil War West Tennessee`
            : 'Marcus L. Goodwin (b. 1850, TN)'
      }, joined by ${
        has('I483') ? personWithYears(nodeOf('I483')!.person) : 'Elisha S. Morris'
      } and ${
        has('I484') ? personWithYears(nodeOf('I484')!.person) : 'Catherine Rodgers'
      } (married June 29, 1848 in Fayette County, Tennessee) and ${
        has('I65') ? personWithYears(nodeOf('I65')!.person) : 'Frederick Lafayette Smith'
      } (born April 14, 1859 in Giles County, Tennessee), while connected Jarman and Meade ancestors reach ${
        has('I463') ? personWithYears(nodeOf('I463')!.person) : 'Robert Jarman (c. 1679, Calvert Co., MD)'
      } (pointing to English and Welsh origins across Goodwin, Sewell, Jarman, and Meade).`,
    );
  }
  if (hasAny('I60', 'I466', 'I459', 'I485')) {
    fadeLines.push(
      `**Maternal Young line:** The Young surname reaches ${
        has('I466')
          ? `${personWithYears(nodeOf('I466')!.person)} (married ${
              has('I467') ? personLink(nodeOf('I467')!.person) : 'Elizabeth Calvery'
            } in Tishomingo County, Mississippi in December 1847, living two doors from ${
              has('I518') ? personLink(nodeOf('I518')!.person) : 'Thomas Calvery'
            } in 1850)`
          : has('I60')
            ? `${personWithYears(nodeOf('I60')!.person)} in the antebellum South`
            : 'Martin Van Buren Young (b. 1856)'
      }, the Holley and Bennett branch reaches ${
        has('I503') ? personWithYears(nodeOf('I503')!.person) : 'Redden Bennett (c. 1780, NC)'
      } and ${
        has('I500') ? personWithYears(nodeOf('I500')!.person) : 'William Holley (c. 1800, NC)'
      } in Union County, North Carolina, and the maternal Echols branch reaches ${
        has('I459') ? personWithYears(nodeOf('I459')!.person) : 'John Echols (c. 1650, VA)'
      } (remembered in an 1850 family history as an Englishman, alongside English and Scots-Irish kin like Hodges, Bailey, Moss, and Puckett).`,
    );
  }
  if (fadeLines.length >= 2) {
    colonialBlocks.push(
      `### How far back each main line reaches\n${fadeLines.map((l) => `- ${l}`).join('\n')}`,
    );
  }

  if (hasAny('I432', 'I438', 'I440', 'I269', 'I454', 'I463')) {
    const mdBullets: string[] = [];
    if (hasAny('I435', 'I432', 'I433', 'I434', 'I453')) {
      const brashearParts = ['I435', 'I432', 'I433', 'I434', 'I453']
        .map((id) => nodeOf(id))
        .filter((n): n is AncestorNode => Boolean(n))
        .map((n) => personWithYears(n.person, true));
      mdBullets.push(
        `**Brashear and Jones (Calvert and Prince George's Counties):** ${brashearParts.join(', ')} farmed in the Chesapeake tobacco economy. ${
          has('I432') ? `${personLink(nodeOf('I432')!.person)} belonged to Queen Anne's Parish (St. Barnabas Church) in Prince George's County.` : ''
        }${
          has('I434')
            ? ` ${personLink(nodeOf('I434')!.person)}'s Calvert County will (written April 26, 1702; proved August 12, 1702) named his wife ${
                has('I453') ? personLink(nodeOf('I453')!.person) : 'Dorothy'
              } as sole executrix and referenced a plantation sold to his son-in-law Benjamin Brashears. Published Brashear genealogies identify Dorothy as Dorothy Cager, daughter of pre-1641 St. Mary's County settler Robert Cager Sr. (*Archives of Maryland*, Vol. 1, p. 104), though researchers still seek direct proof linking Dorothy (Cager) Monroe and Dorothy Jones.`
            : ''
        }`,
      );
    }
    if (hasAny('I440', 'I439', 'I438')) {
      mdBullets.push(
        `**Tydings and Dowell (Anne Arundel County):** ${
          has('I440')
            ? `Maryland Land Patents (Liber 20, folio 370; Gust Skordas, *The Early Settlers of Maryland*) record that on June 20 and August 3, 1659, ${personWithYears(nodeOf('I440')!.person, true)} demanded 50 acres for completing his indentured service to William Blay, providing direct primary proof that he arrived in colonial Maryland as an indentured immigrant (almost certainly from England, though his English parish is unnamed). He claimed transport rights for ${
                has('I441') ? personLink(nodeOf('I441')!.person) : 'Charity Tydings'
              } by 1682 and left a 1687 will naming his daughter ${
                has('I439') ? personWithYears(nodeOf('I439')!.person) : 'Mary Tydings'
              }.`
            : ''
        }${
          has('I438') && has('I439')
            ? ` On June 11, 1702, ${personLink(nodeOf('I439')!.person)} married ${personWithYears(nodeOf('I438')!.person, true)} at St. James Parish (Old Herring Creek Church). (Online trees often attach Philip Dowell to Nicholas Dowell of Cecil County, died 1704 to 1705, but Philip is absent from Nicholas's probate records and his parentage remains unproven.)`
            : ''
        }`,
      );
    }
    if (hasAny('I120', 'I454', 'I455', 'I456')) {
      mdBullets.push(
        `**Nicks and Price (Talbot County Eastern Shore):** St. Peter's Parish, Talbot County, Maryland records the birth of ${
          has('I120') ? personWithYears(nodeOf('I120')!.person, true) : 'John Nicks'
        } on November 29, 1716, son of ${
          has('I454') ? personWithYears(nodeOf('I454')!.person, true) : 'George Blake Nicks'
        } and ${
          has('I455') ? personWithYears(nodeOf('I455')!.person, true) : 'Phoebe Price'
        } (married March 16, 1707 at St. Michael's Parish; Phoebe was named in her father ${
          has('I456') ? personWithYears(nodeOf('I456')!.person) : 'John Price'
        }'s 1710 Talbot County will). Secondary trees claim an English birth for George Blake Nicks, but no primary English link is confirmed.`,
      );
    }
    if (hasAny('I463', 'I464', 'I465', 'I462')) {
      mdBullets.push(
        `**Jarman and Meade (Calvert and Queen Anne's Counties):** ${
          has('I463') ? personWithYears(nodeOf('I463')!.person, true) : 'Robert Jarman'
        } and ${
          has('I464') ? personWithYears(nodeOf('I464')!.person, true) : 'Mary Meade'
        }${
          has('I465') ? ` (daughter of ${personLink(nodeOf('I465')!.person)})` : ''
        } lived in Calvert and Queen Anne's Counties, Maryland before migrating south with their son ${
          has('I462') ? personWithYears(nodeOf('I462')!.person) : 'Thomas Jarman'
        } to Craven and Onslow Counties, North Carolina.`,
      );
    }
    if (mdBullets.length > 0) {
      colonialBlocks.push(
        `### Colonial Maryland planters and immigrants (1659 to 1753)\nFor roughly 90 years (three generations, late 1650s into the 1740s), these Chesapeake planter families raised tobacco for export to England across Calvert, Anne Arundel, Prince George's, Talbot, and Queen Anne's Counties until depleted coastal soils pushed younger generations southwest toward Virginia and Carolina:\n\n${mdBullets.map((b) => `- ${b}`).join('\n')}`,
      );
    }
  }

  const vaLines: string[] = [];
  if (has('I245')) {
    vaLines.push(
      `**Tobacco-paid passage to colonial Virginia:** Family reminiscences preserved in Wiley M. Crook's *Autobiography and Reminiscences* (${mediaRefOrText(
        data,
        /Info on Mary Collins\.htm/i,
        'Info on Mary Collins',
      )}) recount that ${personLink(nodeOf('I245')!.person, true)} sailed from the old country to colonial Virginia and that her sweetheart, whom she already knew overseas, paid her ship passage in tobacco. While the exact voyage is oral tradition rather than a ship manifest, paying ship captains in tobacco for brides and indentured passengers was an established Chesapeake practice.`,
    );
  }
  if (hasAny('I445', 'I446', 'I457', 'I459')) {
    const echolsParts = ['I459', 'I460', 'I457', 'I458', 'I446', 'I445']
      .map((id) => nodeOf(id))
      .filter((n): n is AncestorNode => Boolean(n))
      .map((n) => personWithYears(n.person));
    vaLines.push(
      `**Echols and Hodges (Lunenburg and Halifax Counties, Virginia to Newberry County, South Carolina):** ${echolsParts.join(', ')} anchor the maternal Young line in Southside Virginia. ${
        has('I457')
          ? `${personLink(nodeOf('I457')!.person)} held land on Childrey Creek and died in Lunenburg County in October 1749; his parents ${
              has('I459') ? personLink(nodeOf('I459')!.person) : 'John Echols'
            } and ${
              has('I460') ? personLink(nodeOf('I460')!.person) : 'Mary Cave'
            } are described in Milner Echols's 1850 *History of the Echols Family* as descending from an English immigrant (though linking John Echols directly to a 1635 Gravesend passenger named John Ecles creates a generation gap and remains unproven).`
          : ''
      } ${
        has('I445')
          ? `${personLink(nodeOf('I445')!.person)} farmed near Bradley Creek and appeared on the 1748 Lunenburg County tithe list before moving to Newberry County, South Carolina (will proved June 1787), and a January 1799 Halifax County chancery suit names ${
              has('I244') ? personLink(nodeOf('I244')!.person) : 'Jesse Hodges'
            } among his heirs.`
          : ''
      }`,
    );
  }
  if (hasAny('I442', 'I345', 'I54')) {
    const parts = ['I442', 'I443', 'I345', 'I54']
      .map((id) => nodeOf(id))
      .filter((n): n is AncestorNode => Boolean(n))
      .map((n) => personWithYears(n.person));
    vaLines.push(
      `**Bedford County, Virginia (Creasy and Dowdy):** ${parts.join(', ')} farmed adjoining smallholdings in the Blue Ridge foothills along Goose Creek for three generations (1735 to 1830), raising corn, grain, and livestock, documented in Bedford County marriage bonds (1794) and the 1820 will of ${
        has('I442') ? personLink(nodeOf('I442')!.person) : 'John Creasy IV'
      }.${
        has('I443')
          ? ` (Research caveat: modern analyses of William Bugg's 1796 Fluvanna County will and Bedford versus Fluvanna tax lists warn that Elizabeth Woodson Bugg likely married a different William Creasy in Fluvanna County rather than Bedford County's John Creasy IV, so any link to the 1619 Jamestown Woodson line remains unproven.)`
          : ''
      }`,
    );
  }
  if (hasAny('I244', 'I235', 'I188', 'I303', 'I259')) {
    const parts = ['I244', 'I303', 'I259', 'I235', 'I188']
      .map((id) => nodeOf(id))
      .filter((n): n is AncestorNode => Boolean(n))
      .map((n) => personWithYears(n.person));
    vaLines.push(
      `**Halifax and Pittsylvania Counties, Virginia (Southside Piedmont):** ${parts.join(', ')} worked yeoman farms along the Virginia and North Carolina borderlands before pushing west into Tennessee.`,
    );
  }
  if (hasAny('I448', 'I195')) {
    vaLines.push(
      `**Caroline County, Virginia:** ${
        has('I448') ? `${personWithYears(nodeOf('I448')!.person)} and his son ` : ''
      }${has('I195') ? personWithYears(nodeOf('I195')!.person) : ''} farmed in Tidewater Caroline County before moving south into Randolph County, North Carolina for fresh backcountry land.`,
    );
  }
  if (vaLines.length > 0) {
    colonialBlocks.push(`### Colonial and early Virginia roots\n${vaLines.map((l) => `- ${l}`).join('\n')}`);
  }

  const ncLines: string[] = [];
  if (hasAny('I118', 'I267', 'I119')) {
    ncLines.push(
      `**Guilford County and the Regulator frontier:** By 1746 the Brashears moved from Fairfax County, Virginia, to Buffalo Creek in present-day Greensboro, North Carolina, joining the Nottingham Colony settlers who founded Buffalo Presbyterian Church in 1756 (${mediaRefOrText(
        data,
        /Robert Samuel bio\.htm/i,
        'Robert Samuel Brashear biography',
      )}). ${
        has('I118')
          ? `${personWithYears(nodeOf('I118')!.person, true)} received North Carolina Grant No. 171 for 381 acres on Buffalo Creek in August 1760.`
          : ''
      } ${
        has('I267')
          ? `His brother ${personWithYears(nodeOf('I267')!.person, true)} was born on Buffalo Creek in 1756.`
          : ''
      } Living along Buffalo Creek and the Haw River placed this family directly in the heart of the backcountry **War of the Regulation (1765 to 1771)** and miles from the Battle of Alamance (May 16, 1771), an agrarian uprising against corrupt royal court fees that preceded the American Revolution.`,
    );
  }
  if (hasAny('I195', 'I197', 'I450', 'I193')) {
    const names = ['I450', 'I195', 'I197', 'I193']
      .map((id) => nodeOf(id))
      .filter((n): n is AncestorNode => Boolean(n))
      .map((n) => personWithYears(n.person));
    ncLines.push(`**Rowan and Randolph Counties:** ${names.join(', ')} settled in the central North Carolina Piedmont.`);
  }
  if (hasAny('I228', 'I226', 'I153', 'I154')) {
    const names = ['I228', 'I226', 'I153', 'I154']
      .map((id) => nodeOf(id))
      .filter((n): n is AncestorNode => Boolean(n))
      .map((n) => personWithYears(n.person));
    ncLines.push(
      `**Anson County:** ${names.join(', ')} lived along the Pee Dee and Richardson Creek frontier${
        has('I228')
          ? ` (${personLink(nodeOf('I228')!.person)} received North Carolina Land Grant No. 4398 on October 14, 1783, per ${mediaRefOrText(
              data,
              /Descendents of William Austin\.htm/i,
              'Austin family history',
            )})`
          : ''
      }.`,
    );
  }
  if (hasAny('I485', 'I486', 'I500', 'I501', 'I503', 'I504')) {
    const names = ['I500', 'I501', 'I503', 'I504', 'I485', 'I486']
      .map((id) => nodeOf(id))
      .filter((n): n is AncestorNode => Boolean(n))
      .map((n) => personWithYears(n.person));
    ncLines.push(
      `**Union County (carved from Anson County in 1842):** ${names.join(', ')} farmed in Union County, North Carolina, documented in the ${mediaRefOrText(
        data,
        /sh_redden_bennett_1855_will_union_nc\.jpg/i,
        '1855 will of Reading Bennett',
      )} (naming wife Tilly and daughter Sophy Holly), the ${mediaRefOrText(
        data,
        /sh_william_holley_estate_settlement_union_nc\.jpg/i,
        '1890 estate settlement of William Holley',
      )} (naming T. R. Holley's 13 heirs including Lydia M. Bailey), and the ${mediaRefOrText(
        data,
        /sh_hester_holley_thomas_1917_nc_dc\.jpg/i,
        '1917 North Carolina death certificate of Hester Holley Thomas',
      )}.`,
    );
  }
  if (hasAny('I282', 'I283', 'I461', 'I280')) {
    const names = ['I282', 'I283', 'I461', 'I280']
      .map((id) => nodeOf(id))
      .filter((n): n is AncestorNode => Boolean(n))
      .map((n) => personWithYears(n.person));
    ncLines.push(`**Duplin, Onslow, and Craven Counties (Coastal Plain):** ${names.join(', ')} farmed in eastern North Carolina (with the Jarman line arriving from colonial Maryland) before moving to West Tennessee.`);
  }
  if (ncLines.length > 0) {
    const ncCorridors: string[] = [];
    if (hasAny('I269', 'I118', 'I120')) ncCorridors.push('Calvert and Talbot Counties, Maryland to Guilford County, North Carolina (1746 to 1782, Brashear and Nicks)');
    if (hasAny('I463', 'I462', 'I283')) ncCorridors.push("Calvert and Queen Anne's Counties, Maryland to Duplin and Onslow Counties, North Carolina (1730 to 1761, Jarman and Meade)");
    if (hasAny('I448', 'I195')) ncCorridors.push('Caroline County, Virginia to Guilford and Randolph Counties, North Carolina (by 1779, Henry and Anthony Rains)');
    const corridorIntro =
      ncCorridors.length >= 2
        ? `Ancestral branches entered North Carolina along distinct colonial corridors: ${ncCorridors.join('; ')}.\n\n`
        : '';
    colonialBlocks.push(`### North Carolina Piedmont and Coastal Plain\n${corridorIntro}${ncLines.map((l) => `- ${l}`).join('\n')}`);
  }

  // Generic early origins fallback for lines outside the historical clusters above
  const earlyOthers = directAncestors
    .filter((n) => {
      const y = extractYear(n.person.birth?.date);
      return y !== undefined && y < 1800 && !['I436', 'I437', 'I435', 'I432', 'I433', 'I434', 'I453', 'I438', 'I439', 'I440', 'I441', 'I269', 'I270', 'I118', 'I119', 'I120', 'I121', 'I454', 'I455', 'I456', 'I267', 'I268', 'I117', 'I110', 'I442', 'I443', 'I444', 'I345', 'I54', 'I445', 'I446', 'I457', 'I458', 'I459', 'I460', 'I447', 'I245', 'I244', 'I315', 'I243', 'I316', 'I448', 'I449', 'I450', 'I451', 'I195', 'I196', 'I197', 'I198', 'I193', 'I194', 'I303', 'I259', 'I260', 'I228', 'I226', 'I282', 'I283', 'I461', 'I462', 'I463', 'I464', 'I465', 'I280', 'I153', 'I145', 'I503', 'I504'].includes(n.id);
    })
    .sort((a, b) => (extractYear(a.person.birth?.date) || 9999) - (extractYear(b.person.birth?.date) || 9999));

  if (earlyOthers.length > 0) {
    colonialBlocks.push(
      `### Additional pre-1800 ancestors\n` +
        earlyOthers
          .map(
            (n) =>
              `- ${personWithYears(n.person, true)} (${describeNodeRelation(n)})${
                n.person.birth?.place ? `, born in ${n.person.birth.place}` : ''
              }.`,
          )
          .join('\n'),
    );
  }

  if (colonialBlocks.length > 0) {
    sections.push(`## Origins and colonial settlement\n\n${colonialBlocks.join('\n\n')}`);
  }

  // =========================================================================
  // SECTION 2: PARTICIPATION IN WARS
  // =========================================================================
  const warRows: string[] = [];
  const warNarratives: string[] = [];

  // American Revolution
  const revDirect: string[] = [];
  if (has('I244')) {
    const p = nodeOf('I244')!.person;
    warRows.push(
      `| ${personWithYears(p, true)} | ${describeNodeRelation(nodeOf('I244')!)} | American Revolution | Virginia Militia (Capt. William Dick, Gen. Nathanael Greene's army); Ramseur's Mill, Battle of Guilford Court House, Troublesome Iron Works |`,
    );
    revDirect.push(
      `${personLink(p, true)} volunteered in Pittsylvania County, Virginia, in October 1780 under Capt. William Dick in Gen. Edward Stevens's brigade under Gen. Nathanael Greene. Sent back to Virginia with three guards in February 1781 to bring his own wagon and team, he served under Wagon Master Abner Wells at Ramseur's Mill and the **Battle of Guilford Court House (March 15, 1781)**, hauling supplies to Troublesome Iron Works before serving a second draft tour (${mediaRefOrText(
        data,
        /Hodges Bible record\.htm/i,
        'Hodges Family Bible and pension record',
      )}).`,
    );
  }
  if (has('I195')) {
    const p = nodeOf('I195')!.person;
    warRows.push(
      `| ${personWithYears(p, true)} | ${describeNodeRelation(nodeOf('I195')!)} | American Revolution | North Carolina Militia (Capt. John Hynes) and Continental Line; Battle of Guilford Court House |`,
    );
    revDirect.push(
      `${personLink(p, true)} of Randolph County, North Carolina, served as a Private under Capt. John Hynes, fought at the **Battle of Guilford Court House (March 15, 1781)**, and entered the North Carolina Continental Line (${mediaRefOrText(
        data,
        /dvm_PrimSrc000228-00243-0\.jpg/i,
        '1831 North Carolina Revolutionary Pension Roll',
      )}). After his death in 1837, his widow ${
        has('I196') ? personLink(nodeOf('I196')!.person) : 'Nancy Graham'
      } moved to West Tennessee and drew his $19.33 half-yearly widow's pension at Jackson, Tennessee (${mediaRefOrText(
        data,
        /T718_18-0231\.jpg/i,
        'Jackson, Tennessee Pension Ledger',
      )}).`,
    );
  }
  if (has('I197')) {
    const p = nodeOf('I197')!.person;
    warRows.push(
      `| ${personWithYears(p, true)} | ${describeNodeRelation(nodeOf('I197')!)} | American Revolution | Private, South Carolina Militia (Old Ninety-Six District); 1831 Randolph County Pension Roll |`,
    );
    revDirect.push(
      `${personLink(p, true)}, raised in South Carolina's Old Ninety-Six District before returning to Randolph County, North Carolina, served as a Private in the **South Carolina Militia** and appears six lines above Anthony Rains on the ${mediaRefOrText(
        data,
        /dvm_PrimSrc000228-00243-0\.jpg/i,
        '1831 North Carolina Revolutionary Pension Roll',
      )} with a $75.00 pension.`,
    );
  }
  if (has('I282')) {
    const p = nodeOf('I282')!.person;
    warRows.push(
      `| ${personWithYears(p, true)} | ${describeNodeRelation(nodeOf('I282')!)} | American Revolution | North Carolina Revolutionary Patriot (Duplin and Onslow Counties; DAR Ancestor #A207211) |`,
    );
    revDirect.push(
      `${personLink(p, true)} of Duplin and Onslow Counties, North Carolina, is recognized as a North Carolina Revolutionary War Patriot (DAR Ancestor #A207211), adding documented Revolutionary service on the Goodwin and Sewell maternal line.`,
    );
  }
  if (has('I117')) {
    const p = nodeOf('I117')!.person;
    revDirect.push(
      `Local histories of Roane County (${mediaRefOrText(
        data,
        /Isaac Brashear bio\.htm/i,
        'Isaac Brashear biography',
      )}) also note probable Revolutionary service for ${personLink(p, true)} alongside his brothers Philip Brashear and Capt. Samuel Brashear (both documented Revolutionary soldiers).`,
    );
  }
  if (revDirect.length > 0) {
    const guilfordNote =
      has('I244') && has('I195')
        ? 'Two direct ancestors from opposite sides of this pedigree, Jesse Hodges and Anthony Rains, fought on the exact same battlefield at Guilford Court House on March 15, 1781, the engagement that fatally crippled Lord Cornwallis before Yorktown.\n\n'
        : '';
    warNarratives.push(`### American Revolution (1775 to 1783)\n${guilfordNote}${revDirect.join('\n\n')}`);
  }

  // War of 1812 / Creek War
  const war1812Parts: string[] = [];
  if (has('I259')) {
    const p = nodeOf('I259')!.person;
    warRows.push(
      `| ${personWithYears(p, true)} | ${describeNodeRelation(nodeOf('I259')!)} | War of 1812 (Creek War) | Sergeant, Capt. James McKamy's Co., Col. John Brown's 2nd Regt. East Tennessee Volunteer Mounted Gunmen |`,
    );
    war1812Parts.push(
      `${personLink(p, true)} enlisted at Kingston, Roane County, as a Sergeant in **Capt. James McKamy's Company, Col. John Brown's 2nd Regiment of East Tennessee Volunteer Mounted Gunmen** (mustered January 20 to May 20, 1814, in Gen. George Doherty's brigade). Marching south under Maj. Gen. **Andrew Jackson** and Gen. John Coffee against the Red Stick Creeks, the regiment guarded supply routes and participated in the campaign culminating at the **Battle of Horseshoe Bend (March 27, 1814)**. His widow ${
        has('I260') ? personLink(nodeOf('I260')!.person) : 'Ellender Brashears'
      } later applied for War of 1812 bounty land under the Act of 1850 (${mediaRefOrText(
        data,
        /Joseph Adkisson - Ellender Brashears\.htm/i,
        'Joseph Adkisson bounty land record',
      )}).`,
    );
  }
  if (hasKin('I249') && data.people.I249) {
    const p = data.people.I249;
    const rel = pedigree.has('I249')
      ? describeNodeRelation(pedigree.get('I249')!)
      : collaterals.get('I249')?.relationLabel || 'collateral relative';
    warRows.push(`| ${personWithYears(p, true)} | ${rel} | War of 1812 | Major, War of 1812 (drowned in the Cumberland River, Sept 8, 1812) |`);
    war1812Parts.push(
      `${personLink(p, true)} (${rel}) served as a Major in the War of 1812 and drowned in the Cumberland River on September 8, 1812 (${mediaRefOrText(
        data,
        /Hodges Bible record\.htm/i,
        'Hodges Family Bible',
      )}).`,
    );
  }
  if (war1812Parts.length > 0) {
    warNarratives.push(`### War of 1812 and the Creek War (1812 to 1814)\n${war1812Parts.join('\n\n')}`);
  }

  // Civil War
  const civilWarParts: string[] = [];
  const hasWestTnCivilWar =
    tennesseeCounties.has('Decatur') ||
    tennesseeCounties.has('Henderson') ||
    tennesseeCounties.has('McNairy') ||
    tennesseeCounties.has('Chester');

  if (hasWestTnCivilWar && (has('I87') || has('I485') || hasKin('I311') || has('I110') || has('I43'))) {
    const voteFacts: string[] = [];
    if (tennesseeCounties.has('Decatur')) voteFacts.push('Decatur County voted **64.0% against secession** (550 to 310)');
    if (tennesseeCounties.has('Henderson')) voteFacts.push('Henderson County voted **55.9% against secession** (1,013 to 801)');
    if (tennesseeCounties.has('McNairy') || tennesseeCounties.has('Chester')) {
      voteFacts.push(
        'McNairy County rejected a secession convention in February 1861 (916 to 811) before splitting sharply north vs. south and voting roughly 1,000 to 800 for secession in June 1861',
      );
    }
    civilWarParts.push(
      `While West Tennessee as a whole went strongly Confederate in the June 8, 1861 secession referendum, this family lived inside the Tennessee River Valley Unionist enclave: ${voteFacts.join('; ')}. Neighboring battlefields included the **Battle of Shiloh** (April 6 to 7, 1862) and the **Battle of Parker's Cross Roads** (December 31, 1862, fought directly inside Henderson County).`,
    );
  }

  if (has('I87')) {
    const p = nodeOf('I87')!.person;
    warRows.push(
      `| ${personWithYears(p, true)} | ${describeNodeRelation(nodeOf('I87')!)} | Civil War (Union) | Private/Sergeant, Company C, 7th Tennessee Cavalry (USA); captured at Union City (Mar 24, 1864), died at Andersonville Prison (May 3, 1864) |`,
    );
    if (hasKin('I511') && data.people.I511) {
      const cjj = data.people.I511;
      const cjjRel = collaterals.get('I511')?.relationLabel || 'collateral relative';
      warRows.push(
        `| ${personWithYears(cjj, true)} | ${cjjRel} | Civil War (Union) | Company C, 7th Tennessee Cavalry (USA), serving alongside his brother-in-law Wiley Evans |`,
      );
    }
    civilWarParts.push(
      `**Union service and Andersonville:** ${personLink(p, true)} (${describeNodeRelation(nodeOf('I87')!)}) enlisted on September 1, 1862 at Jackson, Tennessee in **Company C, 7th Tennessee Volunteer Cavalry (USA)** under Col. Isaac R. Hawkins, a regiment raised from West Tennessee Unionists${
        hasKin('I511') && data.people.I511
          ? `, serving alongside his brother-in-law ${personLink(data.people.I511)}`
          : ''
      }. First captured in December 1862 after the Battle of Lexington and paroled to Camp Chase, Ohio, he returned to his regiment in time for the **March 24, 1864** surrender at Union City, where Col. William L. Duckworth's Confederate cavalry bluffed Hawkins's garrison of nearly 500 men using a log mounted on wagon wheels ("Quaker gun") and bugle calls. Stripped of money and gear at Trenton and marched through Mobile, the regiment reached **Andersonville Prison (Camp Sumter), Georgia** on April 21, 1864. Twelve days later, on **May 3, 1864**, Wiley Evans died of pneumonia and was buried in Grave 848 at Andersonville National Cemetery (${mediaRefOrText(
        data,
        /wiley_evans_nara_m395/i,
        'War Department POW cards',
      )}, ${mediaRefOrText(
        data,
        /wiley_evans_1864_pow_death_register_f0261/i,
        '1864 POW death register',
      )}, and ${mediaRefOrText(
        data,
        /The 7th at Andersonville/i,
        'The 7th at Andersonville',
      )}). Four months later, in September 1864, his widow ${has('I81') ? personLink(nodeOf('I81')!.person) : 'Sarah Johnson'} (formerly Cole from her 1846 Marshall County first marriage) buried two young children (John A., age 9, and Sarah E., age 7) at Evans Cemetery before raising their surviving children in Henderson County, where she posted guardian bond on March 6, 1876 following a $98 federal settlement on Wiley's estate (${mediaRefOrText(
        data,
        /Henderson Co\. Probate, Guardian/i,
        'Henderson County probate and guardian abstracts',
      )}).`,
    );
  }

  if (has('I485')) {
    const p = nodeOf('I485')!.person;
    warRows.push(
      `| ${personWithYears(p, true)} | ${describeNodeRelation(nodeOf('I485')!)} | Civil War (Union) | Private, Company C, 6th Tennessee Cavalry (USA); enlisted Feb 1862, died in service 1864; widow Sophia Holley drew federal pension |`,
    );
    civilWarParts.push(
      `**Union cavalry service on the maternal Holley line:** ${personLink(p, true)} (${describeNodeRelation(nodeOf('I485')!)}), who had migrated with his wife ${
        has('I486') ? personLink(nodeOf('I486')!.person) : 'Sophia Bennett'
      } from Union County, North Carolina to Henderson County in 1852 to 1854, enlisted in February 1862 as a Private in **Company C, 6th Tennessee Cavalry (USA)** and died in service in 1864. His widow Sophia filed federal pension application #134885 (Certificate #145088) on October 4, 1866 (${mediaRefOrText(
        data,
        /sh_thomas_r_holley_1866_cw_pension_index\.jpg/i,
        '1866 Civil War pension index card',
      )}) and was enumerated at Center Point, Chester County in the ${mediaRefOrText(
        data,
        /sh_sophia_holley_1890_union_vet_widow\.jpg/i,
        '1890 Union Widows Schedule',
      )}.`,
    );
  }

  if (hasKin('I311') && data.people.I311) {
    const jm = data.people.I311;
    const rel = pedigree.has('I311')
      ? describeNodeRelation(pedigree.get('I311')!)
      : collaterals.get('I311')?.relationLabel || 'collateral relative';
    warRows.push(
      `| ${personWithYears(jm, true)} | ${rel} | Civil War (Confederate) | Served with brothers Thompson and Edwin Moss; died March 19, 1862 at Corinth, Mississippi, before Shiloh |`,
    );
    civilWarParts.push(
      `**Confederate service at Corinth:** ${personLink(jm, true)} (${rel}) served in the Civil War alongside his brothers ${
        data.people.I310 ? personLink(data.people.I310) : 'Thompson Moss'
      } and ${data.people.I313 ? personLink(data.people.I313) : 'Edwin Moss'}. According to ${mediaRefOrText(
        data,
        /Tabitha \(Puckett\) Moss biography\.jpg/i,
        'Tabitha Puckett Moss biography',
      )}, Joseph died on **March 19, 1862, at Corinth, Mississippi**, the Confederate staging hub where Gen. Albert Sidney Johnston concentrated his army 18 days before the Battle of Shiloh.`,
    );
  }

  if (has('I110')) {
    const sb = nodeOf('I110')!.person;
    civilWarParts.push(
      `**Home front, federal taxation, and guerrilla violence:** After Union troops occupied West Tennessee, federal commissioners assessed District 1 of Decatur County under the Direct Tax Act of June 7, 1862 (${mediaRefOrText(
        data,
        /rhusa1862_102071-00172\.jpg/i,
        '1862 U.S. Direct Tax Assessment List',
      )}), listing ${personLink(sb, true)} on **555 acres valued at $1,200** ($4.20 tax plus $2.10 penalty). Family histories (${mediaRefOrText(
        data,
        /Samuel Brasher\.htm/i,
        'Samuel Brasher biography',
      )}) also describe an attempted hanging of Judge Samuel Brasher by Civil War bushwhackers or fugitives prior to his death in September 1865.`,
    );
  }

  if (civilWarParts.length > 0) {
    warNarratives.push(`### The American Civil War (1861 to 1865)\n${civilWarParts.join('\n\n')}`);
  }

  // Generic custom Military events not already covered above
  const coveredMilitary = new Set(['I244', 'I195', 'I197', 'I259', 'I249', 'I87', 'I485', 'I511', 'I310', 'I311', 'I313']);
  for (const node of directAncestors) {
    if (coveredMilitary.has(node.id)) continue;
    for (const evt of node.person.events) {
      if (/military|war|service|army|navy|cavalry|infantry/i.test(evt.type)) {
        warRows.push(
          `| ${personWithYears(node.person, true)} | ${describeNodeRelation(node)} | ${evt.date || 'Recorded service'} | ${evt.description || evt.place || evt.type} |`,
        );
      }
    }
  }

  // World War I Draft Registrations (S8)
  const wwiDraftees = directAncestors.filter((n) =>
    getAllCitations(n.person).some((c) => c.sourceId === 'S8'),
  );
  if (wwiDraftees.length > 0) {
    const names = wwiDraftees.map((n) => `${personWithYears(n.person, true)} (${describeNodeRelation(n)})`);
    warNarratives.push(
      `### World War I draft registrations (1917 to 1918)\nSelective Service registration cards in this archive document ${names.join(', ')}.`,
    );
  }

  if (warRows.length > 0 || warNarratives.length > 0) {
    const tableBlock =
      warRows.length > 0
        ? `| Relative | Relationship | Conflict | Service summary |\n| --- | --- | --- | --- |\n${warRows.join('\n')}\n\n`
        : '';
    sections.push(`## Participation in wars\n\n${tableBlock}${warNarratives.join('\n\n')}`);
  }

  // =========================================================================
  // SECTION 3: WESTWARD MIGRATION & FRONTIER SETTLEMENT
  // =========================================================================
  const migrationBullets: string[] = [];
  if (has('I118')) {
    migrationBullets.push(
      `**First documented white settlers of Roane County, Tennessee (1794):** ${personWithYears(
        nodeOf('I118')!.person,
        true,
      )} purchased 640 acres on Poplar Creek and the Clinch River on August 11, 1794, five miles from federal troops at Fort Southwest Point and west of the Clinch River where Cherokee title was not extinguished until 1805 to 1806 (${mediaRefOrText(
        data,
        /Robert Samuel BrashearPhoebe Nicks info\.htm/i,
        'Roane County settlement history',
      )}). In December 1815, his grandson Robert Samuel Gilliland rode 36 days across the Smoky Mountains to bring ${
        has('I119') ? personLink(nodeOf('I119')!.person) : 'Phoebe Nicks'
      }'s remains from Greensboro to Sugar Grove Valley.`,
    );
  }
  if (has('I144')) {
    migrationBullets.push(
      `**Living with the Chickasaws before the 1818 Cession:** In spring 1817, fifteen-year-old ${personWithYears(
        nodeOf('I144')!.person,
        true,
      )} left South Carolina on foot with a rifle, powder horn, and hunting knife, living for a year with Chickasaws near present-day Reagan Community in Henderson County before the Treaty of Tuscaloosa (October 19, 1818) opened West Tennessee to American settlement. An older family tradition on the same page recalls that he floated down the Tennessee River on a raft and poled up the Beech River into Henderson County (${mediaRefOrText(
        data,
        /THE BAILEY FAMILY/i,
        'The Bailey Family of Henderson County',
      )}).`,
    );
  }
  if (hasAny('I117', 'I110', 'I259')) {
    const settlers = ['I117', 'I110', 'I259', 'I260']
      .map((id) => nodeOf(id))
      .filter((n): n is AncestorNode => Boolean(n))
      .map((n) => personLink(n.person, true));
    migrationBullets.push(
      `**Crossing the Tennessee River after 1818:** Following the 1818 Chickasaw Cession, ${settlers.join(', ')} crossed from East Tennessee into Perry (later Decatur) County, taking up river bottomland and Bath Springs tracts${
        has('I259') ? ' including a 110-acre grant signed by Governor William Carroll in 1825' : ''
      }.`,
    );
  }
  if (has('I244') && has('I243')) {
    migrationBullets.push(
      `**Virginia to Middle and West Tennessee:** ${personLink(nodeOf('I244')!.person, true)} moved from Pittsylvania County, Virginia, to Smith's Fork in Wilson County, Tennessee, around 1797 (${mediaRefOrText(
        data,
        /FLHG_TaxListsWilsonCntyTN-0131\.jpg/i,
        '1807 Wilson County tax list',
      )} showing Jesse Sr. with 160 acres and ${personLink(nodeOf('I243')!.person)} with 120 acres), before moving on to McNairy County by 1830.`,
    );
  }
  if (hasAny('I54', 'I43')) {
    migrationBullets.push(
      `**Covered wagon from Goose Creek, Virginia (c. 1830):** ${
        has('I54') ? personLink(nodeOf('I54')!.person, true) : 'Mary Polly Dowdy Creasy'
      } traveled by covered wagon from Bedford County, Virginia, to Decatur County with her six children${
        has('I43') ? ` including ${personLink(nodeOf('I43')!.person)}` : ''
      }, becoming the earliest documented settlers of the Thurman community (${mediaRefOrText(
        data,
        /Corinth Methodist Church/i,
        'Corinth Methodist Church history',
      )}).`,
    );
  }
  if (has('I188')) {
    migrationBullets.push(
      `**Virginia to Cabo, Tennessee (c. 1845):** After ${
        has('I235') ? personLink(nodeOf('I235')!.person) : 'Thomas Moss'
      } died en route from Pittsylvania County, Virginia, ${personLink(nodeOf('I188')!.person, true)} led her six children to Henderson County and built a 212-acre farm at Cabo (${mediaRefOrText(
        data,
        /Tabitha \(Puckett\) Moss biography\.jpg/i,
        'Tabitha Puckett Moss biography',
      )}).`,
    );
  }
  if (hasAny('I506', 'I507', 'I81')) {
    migrationBullets.push(
      `**Middle Tennessee to Henderson County (c. 1850 to 1851):** ${
        has('I506') ? personLink(nodeOf('I506')!.person, true) : 'Jeremiah Jordan Johnson'
      } and ${
        has('I507') ? personLink(nodeOf('I507')!.person, true) : 'Mary "Polly" Dowdy'
      } married in Williamson County, Tennessee on October 22, 1822 (${mediaRefOrText(
        data,
        /jt_1822_marriage_jordan_johnston_polly_dowdy_williamson_tn\.jpg/i,
        '1822 Williamson County marriage license',
      )}). In September 1850, widowed Mary Johnson and her young widowed daughter ${
        has('I81') ? personLink(nodeOf('I81')!.person, true) : 'Sarah Johnson'
      } (then Sarah Cole) lived side by side in Marshall County, Tennessee (${mediaRefOrText(
        data,
        /jt_1850_census_mary_johnson_marshall_tn\.jpg/i,
        '1850 Marshall County census',
      )}) before moving west to Decatur and Henderson Counties.`,
    );
  }
  if (hasAny('I485', 'I486')) {
    migrationBullets.push(
      `**Union County, North Carolina to Henderson County (1852 to 1854):** ${
        has('I485') ? personLink(nodeOf('I485')!.person, true) : 'Thomas R. Holley'
      } and ${
        has('I486') ? personLink(nodeOf('I486')!.person, true) : 'Sophia Bennett'
      } migrated with their young children from Union County, North Carolina (${mediaRefOrText(
        data,
        /sh_thomas_r_holley_1850_census_union_nc\.jpg/i,
        '1850 Union County census',
      )}) to Civil District 12, Henderson County, Tennessee (${mediaRefOrText(
        data,
        /sh_thomas_r_holley_1860_census_henderson_tn\.jpg/i,
        '1860 Henderson County census',
      )}), where daughter ${
        has('I106') ? personLink(nodeOf('I106')!.person, true) : 'Lydia Margaret Holley'
      } was born in May 1857.`,
    );
  }
  if (has('I154')) {
    migrationBullets.push(
      `**Wagon crossing from Anson County, North Carolina (1854):** Widowed ${personLink(
        nodeOf('I154')!.person,
        true,
      )} brought her children${
        has('I131') ? `, including ${personLink(nodeOf('I131')!.person)},` : ''
      } by wagon to Henderson County; on a narrow mountain pass with no room to turn, they disassembled an oncoming single wagon, drove past, and reassembled it (${mediaRefOrText(
        data,
        /THE BAILEY FAMILY/i,
        'The Bailey Family of Henderson County',
      )}).`,
    );
  }

  if (migrationBullets.length > 0) {
    sections.push(`## Westward migration and frontier settlement\n\n${migrationBullets.map((b) => `- ${b}`).join('\n')}`);
  }

  // =========================================================================
  // SECTION 4: SLAVERY AND LABOR RECORDS
  // =========================================================================
  const slaveryParts: string[] = [];
  if (has('I117')) {
    slaveryParts.push(
      `**Documented slaveholding (${personLink(nodeOf('I117')!.person, true)}):** *Roots of Roane County, Tennessee* (Deed Book B, p. 127) records ${personLink(nodeOf('I117')!.person)} as a slaveholder in early Roane County (${mediaRefOrText(
        data,
        /Isaac Brashear bio\.htm/i,
        'Isaac Brashear biography',
      )}).`,
    );
  }
  if (has('I110')) {
    const sb = nodeOf('I110')!.person;
    slaveryParts.push(
      `**Primary Federal Slave Schedules (${personLink(sb, true)}):** Two original U.S. Slave Schedules in this archive document enslaved people held by ${personLink(sb)} in Decatur County:\n` +
        `  - ${mediaRefOrText(data, /1850 slave schedule/i, '1850 Slave Schedule')} (District 1, Decatur County): **5 enslaved people** (Black male age 23, Black female age 20, Black female age 5, Black male age 3, Black female age 1).\n` +
        `  - ${mediaRefOrText(data, /slave schedule 1860/i, '1860 Slave Schedule')} (Decatur County): **8 enslaved people** (Black male age 32, Black female age 28, Black female age 17, Black female age 14, Black male age 13, Black female age 11, Black male age 7, Black male age 5), matching the aging of the same nuclear family across the decade plus younger children.\n` +
        `  - *Primary records vs. family tradition:* While ${mediaRefOrText(
          data,
          /Samuel Brasher\.htm/i,
          'Samuel Brasher biography',
        )} remembers "approximately 20 slaves," freeing a favored enslaved man named "Uncle Bill," paying $1 for a legal marriage license, and deeding Hardin County land to his enslaved families at the start of the Civil War, the federal schedules establish 5 and 8 enslaved people in 1850 and 1860, and antebellum Tennessee law restricted formal manumission and legal slave marriage until 1865 to 1866.`,
    );
  }
  if (has('I244')) {
    slaveryParts.push(
      `**Documented non-slaveholding (${personLink(nodeOf('I244')!.person, true)}):** The ${mediaRefOrText(
        data,
        /dvm_LocHist013258-00025-0\.jpg/i,
        '1782 Pittsylvania County Virginia enumeration',
      )} explicitly records **5 white residents and 0 enslaved residents** in Jesse Hodges's household, directly beside neighbors holding 10 to 37 enslaved people.`,
    );
  }
  if (has('I259')) {
    slaveryParts.push(
      `**Documented non-slaveholding (${personLink(nodeOf('I259')!.person, true)}):** Both the 1820 Wayne County and 1830 Perry County federal censuses explicitly record **no slaves** in Joseph Adkisson's farming household (${mediaRefOrText(
        data,
        /Joseph Adkisson - Ellender Brashears\.htm/i,
        'Joseph Adkisson census transcription',
      )}).`,
    );
  }
  if (hasWestTnCivilWar) {
    slaveryParts.push(
      `**Regional 1860 context:** Unlike Mississippi River cotton counties such as Fayette (63.6%) and Haywood (57.3%), West Tennessee's Tennessee River counties were dominated by smaller yeoman farms: Decatur County recorded 784 enslaved residents out of 6,276 total (12.5%), McNairy County recorded roughly 1,900 out of 14,732 (12.9%), and Henderson County recorded 3,283 out of 14,491 (22.7%).`,
    );
  }
  if (slaveryParts.length > 0) {
    sections.push(`## Slavery: Primary records and regional context\n\n${slaveryParts.map((p) => `- ${p}`).join('\n')}`);
  }

  // =========================================================================
  // SECTION 5: CIVIC LEADERSHIP, POLITICS, AND CHURCH LIFE
  // =========================================================================
  const civicParts: string[] = [];
  if (has('I436')) {
    civicParts.push(
      `${personLink(nodeOf('I436')!.person, true)} served as a Justice of the Peace and Commissioner of Calvert County, Maryland (c. 1661 to 1663).`,
    );
  }
  if (has('I117')) {
    civicParts.push(
      `${personLink(nodeOf('I117')!.person, true)} signed the 1801 petition establishing Roane County, Tennessee, and served in its 1802 militia.`,
    );
  }
  if (has('I110')) {
    civicParts.push(
      `${personLink(nodeOf('I110')!.person, true)} purchased 35 acres with three co-commissioners to organize **Decatur County in 1846**, serving as founding commissioner, trustee, and **Decatur County's first County Judge**.`,
    );
  }
  if (has('I178')) {
    civicParts.push(
      `${personLink(nodeOf('I178')!.person, true)} deeded one acre of land in Chester County to establish the **Cabo School** (${mediaRefOrText(
        data,
        /william hardy moss\.jpg/i,
        'William Hardy Moss biography',
      )}).`,
    );
  }
  if (has('I260')) {
    civicParts.push(
      `The family of ${personLink(nodeOf('I260')!.person, true)} donated the land for Adkisson (now **Pleasant Hill**) Cemetery in Decatur County.`,
    );
  }

  // Political naming patterns present in pedigree or ancestor children (clean table rows)
  const namingRows: string[] = [];
  if (has('I282') && data.people.I289) {
    namingRows.push(
      `| ${personLink(data.people.I289, true)} | about 1793 | George Washington | Early Republic patriotism during Washington's presidency |`,
    );
  }
  if (has('I243') && data.people.I328) {
    namingRows.push(
      `| ${personLink(data.people.I328, true)} | 1828 | Marquis de Lafayette | Named shortly after Lafayette's 1824 to 1825 U.S. tour |`,
    );
  }
  if (has('I278') && data.people.I296) {
    namingRows.push(
      `| ${personLink(data.people.I296, true)} | 1830s | Hugh Lawson White | Tennessee Whig opposition to Jacksonian Democrats during White's 1836 presidential run |`,
    );
  }
  if (has('I110') && data.people.I114 && data.people.I115) {
    namingRows.push(
      `| ${personLink(data.people.I114, true)} and ${personLink(data.people.I115, true)} | 1840s | Thomas Jefferson and Benjamin Franklin | Early American civic naming in Judge Samuel Brasher's household |`,
    );
  }
  if (has('I473') && data.people.I478) {
    namingRows.push(
      `| ${personLink(data.people.I478, true)} | 1845 | Thomas Jefferson | Older brother of Marcus L. Goodwin, born in Alabama to Jesse W. Goodwin and Sarah Bailey |`,
    );
  }
  if (has('I101') || has('I60')) {
    const vbPeople = ['I101', 'I60']
      .map((id) => nodeOf(id)?.person)
      .filter((p): p is Person => Boolean(p));
    const years = vbPeople.map((p) => extractYear(p.birth?.date)).filter(Boolean).join(' and ');
    namingRows.push(
      `| ${vbPeople.map((p) => personLink(p, true)).join(' and ')} | ${years || '1848 and 1856'} | Martin Van Buren | 8th U.S. President, Democratic Party co-founder, and 1848 Free Soil nominee |`,
    );
  }
  if (has('I40') || has('I65')) {
    const lafPeople = ['I40', 'I65']
      .map((id) => nodeOf(id)?.person)
      .filter((p): p is Person => Boolean(p));
    const years = lafPeople.map((p) => extractYear(p.birth?.date)).filter(Boolean).join(' and ');
    namingRows.push(
      `| ${lafPeople.map((p) => personLink(p, true)).join(' and ')} | ${years || '1850 and 1859'} | Marquis de Lafayette | West Tennessee Lafayette namesakes on the maternal Goodwin line (Marcus recorded as Marquis Loyfet Goodwin in 1924) |`,
    );
  }
  if (has('I43') && data.people.I46 && data.people.I47) {
    namingRows.push(
      `| ${personLink(data.people.I46, true)} and ${personLink(data.people.I47, true)} | about 1865 and 1868 | Ulysses S. Grant and William Tecumseh Sherman | Unionist allegiance in Decatur County at the close of the Civil War |`,
    );
  }
  if (has('I11') && data.people.I28) {
    namingRows.push(
      `| ${personLink(data.people.I28, true)} | about 1921 | Warren G. Harding | Named during Harding's inauguration year, reflecting West Tennessee's Unionist Republican lean |`,
    );
  }

  // Church traditions present
  const churches: string[] = [];
  if (has('I436')) churches.push('French Reformed (Huguenot)');
  if (hasAny('I432', 'I438')) churches.push("Colonial Maryland Anglican (Queen Anne's and St. James Parishes)");
  if (has('I118')) churches.push('Presbyterian (Buffalo Presbyterian Church, Greensboro, North Carolina)');
  if (hasAny('I54', 'I43')) {
    churches.push(
      `Methodist (${mediaRefOrText(data, /Corinth Methodist Church/i, 'Corinth Methodist Church')}, Decatur County, sustained across eight generations)`,
    );
  }
  if (has('I188')) churches.push('Primitive Baptist (Mt. Ararat Primitive Baptist Church, Pittsylvania County, Virginia)');
  if (hasAny('I130', 'I131')) {
    churches.push(
      `Non-sectarian "universal faith" (${has('I130') ? personLink(nodeOf('I130')!.person) : 'Robert Tillman Bailey'} and ${
        has('I131') ? personLink(nodeOf('I131')!.person) : 'Parthenia Dorothea Stewart'
      }, documented in ${mediaRefOrText(data, /IMG_6988\.JPG/i, 'The Lexington Progress obituary')})`,
    );
  }

  if (civicParts.length > 0 || namingRows.length > 0 || churches.length > 0) {
    const blocks: string[] = [];
    if (civicParts.length > 0) {
      blocks.push(`### Civic leadership\n${civicParts.map((c) => `- ${c}`).join('\n')}`);
    }
    if (namingRows.length > 0) {
      blocks.push(
        `### Political alignments reflected in naming patterns\n` +
          `Because individual 19th-century voter rolls rarely survive for rural farmers, children's given names offer one of the clearest surviving clues to how families aligned in national politics:\n\n` +
          `| Relative | Born | Named after | Political context |\n| --- | --- | --- | --- |\n${namingRows.join('\n')}`,
      );
    }
    const middleCallers = [...pedigree.values()]
      .filter((n) => {
        const nick = n.person.nickname?.trim().toLowerCase();
        const parts = n.person.givenName.trim().split(/\s+/);
        if (!nick || parts.length < 2) return false;
        const rest = parts.slice(1).map((p) => p.toLowerCase());
        return rest.includes(nick) || (nick === 'bird' && rest.includes('byrd'));
      })
      .sort((a, b) => (extractYear(a.person.birth?.date) ?? 9999) - (extractYear(b.person.birth?.date) ?? 9999));
    if (middleCallers.length >= 2) {
      const callerList = middleCallers
        .map((n) => `${personWithYears(n.person, true)} ("${n.person.nickname}")`)
        .join(', ');
      blocks.push(
        `### Going by middle names: a Southern naming tradition\n` +
          `Middle names were rare in colonial America (under 5 percent before the Revolution) and spread rapidly during the 1800s. Across Virginia, the Carolinas, and Tennessee, English and Scots-Irish families recycled a small pool of ancestral first names and often paired them with surname-style middle names, making the middle name the everyday call name to tell relatives apart in daily life. In this lineage, that custom appears across multiple generations, including ${callerList}.`,
      );
    }
    if (churches.length > 0) {
      blocks.push(`### Religious traditions\n${churches.map((c) => `- ${c}`).join('\n')}`);
    }
    sections.push(`## Civic leadership, political associations, and religious life\n\n${blocks.join('\n\n')}`);
  }

  // =========================================================================
  // SECTION 6: RECENT GENERATIONS & ORAL HISTORY
  // =========================================================================
  const recentLines: string[] = [];
  const gen1 = directAncestors.filter((n) => n.minGen === 1);
  const gen2 = directAncestors.filter((n) => n.minGen === 2);
  if (gen1.length > 0) {
    recentLines.push(`- **Parents:** ${gen1.map((n) => personWithYears(n.person, true)).join(' and ')}.`);
  }
  if (gen2.length > 0) {
    recentLines.push(`- **Grandparents:** ${gen2.map((n) => personWithYears(n.person, true)).join(', ')}.`);
  }
  if (tennesseeCounties.has('Chester')) {
    recentLines.push(
      `- **County boundary context:** Chester County was formed between 1879 and 1882 from parts of Henderson, McNairy, Madison, and Hardeman Counties, explaining why the same rural farms at Cabo, Sweet Lips, and Enville appear under Henderson or McNairy County in 1880 and Chester County by 1900.`,
    );
  }

  // Preserved oral history videos in this pedigree
  const videoRefs: string[] = [];
  for (const node of pedigree.values()) {
    for (const mr of node.person.media) {
      const item = data.media[mr.mediaId];
      if (item && isVideoMedia(item)) {
        videoRefs.push(`${mediaLink(item.id, mr.title || item.title || item.filename)} (${personLink(node.person)})`);
      }
    }
  }
  if (videoRefs.length > 0) {
    recentLines.push(`- **Preserved oral history interviews:** ${videoRefs.join('; ')}.`);
  }

  if (recentLines.length > 0) {
    sections.push(`## Recent generations and living memory\n\n${recentLines.join('\n')}`);
  }

  // =========================================================================
  // SECTION 7: RESEARCH GAPS (BRICK WALLS IN THIS PEDIGREE)
  // =========================================================================
  const gapItems: string[] = [];
  const brickWalls = directAncestors
    .filter((n) => n.person.familyAsChildIds.length === 0 && n.minGen <= 6)
    .sort((a, b) => a.minGen - b.minGen)
    .slice(0, 6);

  for (const n of brickWalls) {
    const life = formatLifespan(n.person.birth?.date, n.person.death?.date, n.person.death?.deceased);
    const place = n.person.birth?.place || n.person.residences[0]?.place || '';
    gapItems.push(
      `- ${personLink(n.person, true)} (${describeNodeRelation(n)}${life ? `, ${life}` : ''}${
        place ? `, ${place}` : ''
      }): parents not yet documented in this archive.`,
    );
  }
  if (has('I443')) {
    gapItems.push(
      `- **Creasy and Bugg maiden-name verification (${personLink(nodeOf('I443')!.person, true)}):** Modern analyses of William Bugg's 1796 Fluvanna County will and Bedford versus Fluvanna tax lists warn that Elizabeth Woodson Bugg likely married a different William Creasy in Fluvanna County rather than Bedford County's ${
        has('I442') ? personLink(nodeOf('I442')!.person) : 'John Creasy IV'
      }, leaving any connection to 1619 Jamestown immigrant Dr. John Woodson unproven until Bedford County deeds or probate records confirm his wife's maiden name.`,
    );
  }
  if (has('I438')) {
    gapItems.push(
      `- **Colonial Maryland parentage (${personLink(nodeOf('I438')!.person, true)} and ${
        has('I453') ? personLink(nodeOf('I453')!.person, true) : 'Dorothy Jones'
      }):** Philip Dowell is absent from the Cecil County probate records of Nicholas Dowell (died 1704 to 1705), and Dorothy Jones's published identification with Dorothy (Cager) Monroe (daughter of pre-1641 St. Mary's County settler Robert Cager Sr.) still awaits direct Calvert County deed proof.`,
    );
  }
  if (gapItems.length > 0) {
    sections.push(`## Open research questions in this lineage\n\n${gapItems.join('\n')}`);
  }

  return linkWikipediaTopicsInMarkdown(sections.join('\n\n'));
}

/**
 * Convert an internal history markdown document (with `person:` and `media:` links)
 * into standalone portable Markdown for download, replacing internal links with
 * shareable URLs (when baseUrl is provided) or clean plain labels, with zero raw IDs.
 */
export function exportHistoryAsMarkdown(
  data: FamilyTreeData,
  markdown: string,
  baseUrl?: string,
): string {
  return markdown.replace(/\[([^\]]+)\]\((person|media):([A-Za-z0-9_-]+)\)/g, (_m, label: string, kind: string, id: string) => {
    if (kind === 'person' && baseUrl && data.people[id]) {
      return `[${label}](${buildRootPersonUrl(data, id, baseUrl)})`;
    }
    return label;
  });
}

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
  const trimmed = raw.trim();
  const full = trimmed.match(/^(\d{1,2})\s+([A-Z]{3})\s+(\d{4})$/i);
  if (full) {
    const mon = MONTH_NAMES[full[2].toUpperCase()];
    if (mon) return `${mon} ${Number(full[1])}, ${full[3]}`;
  }
  const monYear = trimmed.match(/^([A-Z]{3})\s+(\d{4})$/i);
  if (monYear) {
    const mon = MONTH_NAMES[monYear[1].toUpperCase()];
    if (mon) return `${mon} ${monYear[2]}`;
  }
  return trimmed;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getCallName(person: Person): string {
  if (person.nickname?.trim()) return person.nickname.trim();
  const first = (person.givenName || person.fullName || '').trim().split(/\s+/)[0];
  return first || person.fullName || 'Unknown';
}

function adaptSiblingSavedHistory(
  savedMarkdown: string,
  sourcePerson: Person,
  targetPerson: Person,
): string {
  const lines = savedMarkdown.split('\n');
  if (lines.length === 0) return savedMarkdown;

  const targetFull = targetPerson.fullName || 'Unknown';
  const sourceFull = sourcePerson.fullName || 'Unknown';

  // 1) Update opening H1 heading
  if (lines[0].startsWith('# ')) {
    lines[0] = `# History of the ancestors of ${targetFull}`;
  }

  // 2) Update the opening intro paragraph referencing the source sibling as subject
  const introIdx = lines.findIndex((line, i) => i > 0 && line.trim().length > 0);
  if (introIdx !== -1) {
    const humanDate = formatHumanDate(targetPerson.birth?.date);
    const cleanPlace = (targetPerson.birth?.place || '')
      .replace(/,\s*(?:USA|United States)$/i, '')
      .trim();
    const birthParts: string[] = [];
    if (humanDate) birthParts.push(humanDate);
    if (cleanPlace) birthParts.push(`in ${cleanPlace}`);
    const birthParen = birthParts.length > 0 ? ` (born ${birthParts.join(', ')})` : '';

    const subjectLinkRe = new RegExp(
      `\\*\\*\\[${escapeRegExp(sourceFull)}\\]\\(person:${escapeRegExp(sourcePerson.id)}\\)\\*\\*(?:\\s*\\(born(?:[^()]|\\([^()]*\\))*\\))?`,
    );
    let introLine = lines[introIdx].replace(
      subjectLinkRe,
      `${personLink(targetPerson, true)}${birthParen}`,
    );

    const sourceCall = getCallName(sourcePerson);
    const targetCall = getCallName(targetPerson);
    if (sourceCall && targetCall && sourceCall !== targetCall) {
      introLine = introLine.replace(
        new RegExp(`\\b${escapeRegExp(sourceCall)}'s direct lineage\\b`),
        `${targetCall}'s direct lineage`,
      );
    }

    lines[introIdx] = linkWikipediaTopicsInMarkdown(introLine);
  }

  return lines.join('\n');
}

/**
 * Resolve the ancestor history for `personId`:
 * 1) Use `person.ancestorHistory` when saved directly on the person.
 * 2) Otherwise, if a full sibling (exact same mother and father) has a saved
 *    `ancestorHistory`, share that full curated narrative automatically with
 *    the opening heading and birth line adapted for `personId`.
 * 3) Otherwise, fall back to live `generateAncestorHistory(data, personId)`.
 */
export function resolvePersonAncestorHistory(
  data: FamilyTreeData,
  personId: string,
): {
  markdown: string;
  source: 'own' | 'sibling' | 'generated';
  sourcePerson?: Person;
} {
  const person = data.people[personId];
  if (!person) return { markdown: '', source: 'generated' };

  if (person.ancestorHistory?.trim()) {
    return {
      markdown: person.ancestorHistory,
      source: 'own',
      sourcePerson: person,
    };
  }

  // Find full parent pairs (both husbandId and wifeId present) for this person
  const parentPairs = new Set<string>();
  for (const fam of Object.values(data.families)) {
    if (fam.husbandId && fam.wifeId && fam.childIds.includes(person.id)) {
      parentPairs.add(`${fam.husbandId}|${fam.wifeId}`);
    }
  }

  if (parentPairs.size > 0) {
    for (const fam of Object.values(data.families)) {
      if (!fam.husbandId || !fam.wifeId) continue;
      if (!parentPairs.has(`${fam.husbandId}|${fam.wifeId}`)) continue;
      for (const siblingId of fam.childIds) {
        if (siblingId === person.id) continue;
        const sibling = data.people[siblingId];
        if (sibling?.ancestorHistory?.trim()) {
          return {
            markdown: adaptSiblingSavedHistory(sibling.ancestorHistory, sibling, person),
            source: 'sibling',
            sourcePerson: sibling,
          };
        }
      }
    }
  }

  return {
    markdown: generateAncestorHistory(data, person.id),
    source: 'generated',
  };
}

/**
 * Strip markdown link URLs and check whether any raw GEDCOM record IDs (I12, M91, F4, S40)
 * appear in visible text. Used in tests to guarantee record IDs never appear visibly.
 */
export function findVisibleRawRecordIds(markdown: string): string[] {
  // Remove link destinations `](...)` so internal targets like `(person:I436)` are not flagged
  const visible = markdown.replace(/\]\([^)]+\)/g, ']');
  const matches = visible.match(/\b(?:I\d+|M\d+|F\d+|S\d+|R\d+)\b/g) || [];
  // Exclude real non-ID archival citations like "R5087V" (letter after digits) or "M653" (NARA microfilm)
  return matches.filter((tok) => !/^(?:M432|M593|M653|M704|M19|M32|M33|M637|M603)$/.test(tok));
}
