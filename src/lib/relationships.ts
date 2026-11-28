import type { FamilyTreeData, Person } from '../types/familyTree.ts';
import { extractYear } from './dates.ts';

export interface RelativeSummary {
  parents: { father?: Person; mother?: Person; familyId?: string };
  spouses: { person?: Person; familyId: string; marriageDate?: string; marriagePlace?: string; children: Person[] }[];
  siblings: Person[];
}

export function getImmediateRelatives(data: FamilyTreeData, personId: string): RelativeSummary {
  const person = data.people[personId];
  if (!person) {
    return { parents: {}, spouses: [], siblings: [] };
  }

  let father: Person | undefined;
  let mother: Person | undefined;
  let parentFamilyId: string | undefined;
  const siblingIds = new Set<string>();

  for (const famId of person.familyAsChildIds) {
    const fam = data.families[famId];
    if (!fam) continue;
    if (!parentFamilyId) {
      parentFamilyId = famId;
      if (fam.husbandId && data.people[fam.husbandId]) father = data.people[fam.husbandId];
      if (fam.wifeId && data.people[fam.wifeId]) mother = data.people[fam.wifeId];
    }
    for (const cid of fam.childIds) {
      if (cid !== personId && data.people[cid]) siblingIds.add(cid);
    }
  }

  const spouses = person.familyAsSpouseIds
    .map((famId) => {
      const fam = data.families[famId];
      if (!fam) return null;
      const spouseId = fam.husbandId === personId ? fam.wifeId : fam.husbandId;
      const spousePerson = spouseId ? data.people[spouseId] : undefined;
      const children = fam.childIds
        .map((cid) => data.people[cid])
        .filter((p): p is Person => Boolean(p))
        .sort((a, b) => (extractYear(a.birth?.date) ?? 9999) - (extractYear(b.birth?.date) ?? 9999));

      return {
        person: spousePerson,
        familyId: famId,
        marriageDate: fam.marriage?.date,
        marriagePlace: fam.marriage?.place,
        children,
      };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);

  const siblings = [...siblingIds]
    .map((id) => data.people[id])
    .filter((p): p is Person => Boolean(p))
    .sort((a, b) => (extractYear(a.birth?.date) ?? 9999) - (extractYear(b.birth?.date) ?? 9999));

  return {
    parents: { father, mother, familyId: parentFamilyId },
    spouses,
    siblings,
  };
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/**
 * Compute human-readable kinship label from `fromId` (e.g. root person) to `toId`.
 */
export function describeRelationship(
  data: FamilyTreeData,
  fromId: string,
  toId: string,
  allowSpouseHop = true,
): string | null {
  if (!fromId || !toId || !data.people[fromId] || !data.people[toId]) return null;
  if (fromId === toId) return 'Root person';

  const target = data.people[toId];
  const isM = target.sex === 'M';
  const isF = target.sex === 'F';

  // Direct spouse check
  for (const famId of data.people[fromId].familyAsSpouseIds) {
    const fam = data.families[famId];
    if (fam && (fam.husbandId === toId || fam.wifeId === toId)) {
      return isM ? 'Husband' : isF ? 'Wife' : 'Spouse';
    }
  }

  // BFS ancestors of fromId -> map of ancestorId -> generations up
  const getAncestors = (startId: string): Map<string, number> => {
    const dist = new Map<string, number>([[startId, 0]]);
    const queue = [startId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const d = dist.get(cur)!;
      const p = data.people[cur];
      if (!p) continue;
      for (const famId of p.familyAsChildIds) {
        const fam = data.families[famId];
        if (!fam) continue;
        for (const pid of [fam.husbandId, fam.wifeId]) {
          if (pid && data.people[pid] && !dist.has(pid)) {
            dist.set(pid, d + 1);
            queue.push(pid);
          }
        }
      }
    }
    return dist;
  };

  const ancFrom = getAncestors(fromId);
  const ancTo = getAncestors(toId);

  // Find lowest common ancestor (smallest up + down)
  let bestUp = Infinity;
  let bestDown = Infinity;
  for (const [aid, up] of ancFrom.entries()) {
    const down = ancTo.get(aid);
    if (down !== undefined && up + down < bestUp + bestDown) {
      bestUp = up;
      bestDown = down;
    }
  }

  if (bestUp !== Infinity) {
    // Direct ancestor
    if (bestDown === 0) {
      if (bestUp === 1) return isM ? 'Father' : isF ? 'Mother' : 'Parent';
      if (bestUp === 2) return isM ? 'Grandfather' : isF ? 'Grandmother' : 'Grandparent';
      if (bestUp === 3) return isM ? 'Great-grandfather' : isF ? 'Great-grandmother' : 'Great-grandparent';
      return `${ordinal(bestUp - 2)} great-${isM ? 'grandfather' : isF ? 'grandmother' : 'grandparent'}`;
    }
    // Direct descendant
    if (bestUp === 0) {
      if (bestDown === 1) return isM ? 'Son' : isF ? 'Daughter' : 'Child';
      if (bestDown === 2) return isM ? 'Grandson' : isF ? 'Granddaughter' : 'Grandchild';
      if (bestDown === 3) return isM ? 'Great-grandson' : isF ? 'Great-granddaughter' : 'Great-grandchild';
      return `${ordinal(bestDown - 2)} great-${isM ? 'grandson' : isF ? 'granddaughter' : 'grandchild'}`;
    }
    // Sibling
    if (bestUp === 1 && bestDown === 1) {
      return isM ? 'Brother' : isF ? 'Sister' : 'Sibling';
    }
    // Aunt / Uncle
    if (bestDown === 1 && bestUp >= 2) {
      const base = isM ? 'uncle' : isF ? 'aunt' : 'aunt/uncle';
      if (bestUp === 2) return base[0].toUpperCase() + base.slice(1);
      if (bestUp === 3) return `Great-${base}`;
      return `${ordinal(bestUp - 2)} great-${base}`;
    }
    // Niece / Nephew
    if (bestUp === 1 && bestDown >= 2) {
      const base = isM ? 'nephew' : isF ? 'niece' : 'niece/nephew';
      if (bestDown === 2) return base[0].toUpperCase() + base.slice(1);
      if (bestDown === 3) return `Great-${base}`;
      return `${ordinal(bestDown - 2)} great-${base}`;
    }
    // Cousins
    const degree = Math.min(bestUp, bestDown) - 1;
    const removed = Math.abs(bestUp - bestDown);
    const base = `${ordinal(degree)} cousin`;
    if (removed === 0) return base;
    if (removed === 1) return `${base} once removed`;
    if (removed === 2) return `${base} twice removed`;
    return `${base} ${removed}x removed`;
  }

  // Check if target is a spouse of a blood relative (single hop only — prevents cycles)
  if (allowSpouseHop) {
    for (const famId of target.familyAsSpouseIds) {
      const fam = data.families[famId];
      if (!fam) continue;
      const spouseId = fam.husbandId === toId ? fam.wifeId : fam.husbandId;
      if (spouseId && spouseId !== fromId) {
        const rel = describeRelationship(data, fromId, spouseId, false);
        if (rel && !rel.startsWith('Spouse of')) {
          return `Spouse of ${rel.toLowerCase()}`;
        }
      }
    }
  }

  return null;
}

export interface TreeStats {
  totalPeople: number;
  livingCount: number;
  deceasedCount: number;
  maleCount: number;
  femaleCount: number;
  unknownSexCount: number;
  totalFamilies: number;
  totalSources: number;
  totalMedia: number;
  photoCount: number;
  documentCount: number;
  earliestBirthYear?: number;
  earliestPerson?: Person;
  latestBirthYear?: number;
  disconnectedPeople: Person[];
  missingBirthDate: Person[];
  topSurnames: { surname: string; count: number }[];
  topPlaces: { place: string; count: number }[];
  centuryCounts: { label: string; count: number }[];
}

export function computeTreeStats(data: FamilyTreeData): TreeStats {
  const people = Object.values(data.people);
  let livingCount = 0;
  let deceasedCount = 0;
  let maleCount = 0;
  let femaleCount = 0;
  let unknownSexCount = 0;
  let earliestBirthYear: number | undefined;
  let earliestPerson: Person | undefined;
  let latestBirthYear: number | undefined;

  const surnameMap = new Map<string, number>();
  const placeMap = new Map<string, number>();
  const centuryMap = new Map<number, number>();
  const missingBirthDate: Person[] = [];

  for (const p of people) {
    if (p.death?.deceased) deceasedCount++;
    else livingCount++;

    if (p.sex === 'M') maleCount++;
    else if (p.sex === 'F') femaleCount++;
    else unknownSexCount++;

    if (p.surname) {
      surnameMap.set(p.surname, (surnameMap.get(p.surname) || 0) + 1);
    }

    const by = extractYear(p.birth?.date);
    if (by) {
      if (earliestBirthYear === undefined || by < earliestBirthYear) {
        earliestBirthYear = by;
        earliestPerson = p;
      }
      if (latestBirthYear === undefined || by > latestBirthYear) {
        latestBirthYear = by;
      }
      const century = Math.floor(by / 100) * 100;
      centuryMap.set(century, (centuryMap.get(century) || 0) + 1);
    } else {
      missingBirthDate.push(p);
    }

    for (const pl of [p.birth?.place, p.death?.place, ...p.residences.map((r) => r.place)]) {
      if (!pl) continue;
      const parts = pl.split(',').map((s) => s.trim()).filter(Boolean);
      // Group by State/Region (usually 2nd to last if ending in USA)
      let key = pl;
      if (parts.length >= 2) {
        const last = parts[parts.length - 1].toLowerCase();
        if (last === 'usa' || last === 'united states') {
          key = parts.length >= 3 ? `${parts[parts.length - 3]}, ${parts[parts.length - 2]}` : parts[parts.length - 2];
        } else {
          key = parts.slice(-2).join(', ');
        }
      }
      placeMap.set(key, (placeMap.get(key) || 0) + 1);
    }
  }

  // Find connected component of rootPersonId
  const rootId = data.meta.rootPersonId;
  const connected = new Set<string>();
  if (rootId && data.people[rootId]) {
    const q = [rootId];
    connected.add(rootId);
    while (q.length > 0) {
      const cur = q.shift()!;
      const p = data.people[cur];
      if (!p) continue;
      for (const famId of [...p.familyAsChildIds, ...p.familyAsSpouseIds]) {
        const fam = data.families[famId];
        if (!fam) continue;
        for (const memberId of [fam.husbandId, fam.wifeId, ...fam.childIds]) {
          if (memberId && data.people[memberId] && !connected.has(memberId)) {
            connected.add(memberId);
            q.push(memberId);
          }
        }
      }
    }
  }
  const disconnectedPeople = people.filter((p) => !connected.has(p.id));

  const mediaList = Object.values(data.media);
  const photoCount = mediaList.filter((m) => m.type === 'PHOTO' || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(m.format)).length;
  const documentCount = mediaList.length - photoCount;

  const topSurnames = [...surnameMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([surname, count]) => ({ surname, count }));

  const topPlaces = [...placeMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([place, count]) => ({ place, count }));

  const centuryCounts = [...centuryMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([c, count]) => ({ label: `${c}s`, count }));

  return {
    totalPeople: people.length,
    livingCount,
    deceasedCount,
    maleCount,
    femaleCount,
    unknownSexCount,
    totalFamilies: Object.keys(data.families).length,
    totalSources: Object.keys(data.sources).length,
    totalMedia: mediaList.length,
    photoCount,
    documentCount,
    earliestBirthYear,
    earliestPerson,
    latestBirthYear,
    disconnectedPeople,
    missingBirthDate,
    topSurnames,
    topPlaces,
    centuryCounts,
  };
}
