import type { FamilyTreeData, Person } from '../types/familyTree.ts';
import { extractYear, formatLifespan } from './dates.ts';
import {
  buildGrandparentalLineIndex,
  describeRelationship,
  type GrandparentalLine,
  type GrandparentSlot,
} from './relationships.ts';

export type MigrationScope = 'ancestors' | 'all';
export type MigrationRegion = 'fr-md' | 'va' | 'nc-sc' | 'tn' | 'other';
export type MigrationLineKey = GrandparentSlot | 'combined';

export interface MigrationHubSpec {
  id: string;
  name: string;
  shortLabel: string;
  lon: number;
  lat: number;
  region: MigrationRegion;
  labelOffset: [number, number, 'start' | 'middle' | 'end'];
  stateCode?: string;
}

export interface HubPersonRecord {
  personId: string;
  fullName: string;
  lifespan: string;
  relationship: string | null;
  earliestYear: number | null;
  birthYear: number | null;
  roles: Array<'born' | 'lived' | 'died'>;
  rawPlaces: string[];
  lineSlots: GrandparentSlot[];
  isDirectAncestor: boolean;
}

export interface MigrationHubNode {
  spec: MigrationHubSpec;
  earliestYear: number;
  latestYear: number;
  people: HubPersonRecord[];
  lineSlots: GrandparentSlot[];
  countyCounts: Array<{ label: string; count: number }>;
  isMajorHub: boolean;
}

export interface RouteMoveRecord {
  personId: string;
  fullName: string;
  lifespan: string;
  relationship: string | null;
  year: number;
  kind: 'lifetime' | 'generational';
  summary: string;
}

export interface MigrationRoute {
  id: string;
  fromHubId: string;
  toHubId: string;
  lineKey: MigrationLineKey;
  earliestYear: number;
  latestYear: number;
  dashed: boolean;
  curve: number;
  moves: RouteMoveRecord[];
}

export interface EraBirthplaceRow {
  era: string;
  minYear: number;
  maxYear: number;
  total: number;
  segments: Array<{
    region: MigrationRegion;
    label: string;
    count: number;
  }>;
}

export interface MigrationDataset {
  rootPersonId: string;
  rootPersonName: string;
  scope: MigrationScope;
  minYear: number;
  maxYear: number;
  lines: GrandparentalLine[];
  linePersonCounts: Record<GrandparentSlot, number>;
  hubs: MigrationHubNode[];
  hubById: Record<string, MigrationHubNode>;
  routes: MigrationRoute[];
  eraBirthplaces: EraBirthplaceRow[];
  datedLocatedBirthCount: number;
  totalScopePeople: number;
  unlocatedPeopleCount: number;
}

export interface StatePolygon {
  abbr: string;
  label: [number, number];
  pts: Array<[number, number]>;
}

// Albers Equal-Area Conic projection centered on the Eastern/Southern/Midwestern U.S.
// Standard parallels 33°N and 41°N, central meridian 83.5°W, matching USGS/Census atlas geometry
const DEG = Math.PI / 180;
const ALBERS_PHI1 = 33 * DEG;
const ALBERS_PHI2 = 41 * DEG;
const ALBERS_LON0 = -83.5 * DEG;
const ALBERS_LAT0 = 37.0 * DEG;
const ALBERS_N = 0.5 * (Math.sin(ALBERS_PHI1) + Math.sin(ALBERS_PHI2));
const ALBERS_C = Math.cos(ALBERS_PHI1) ** 2 + 2 * ALBERS_N * Math.sin(ALBERS_PHI1);
const ALBERS_RHO0 = Math.sqrt(ALBERS_C - 2 * ALBERS_N * Math.sin(ALBERS_LAT0)) / ALBERS_N;
const ALBERS_SCALE = 1850;
const ALBERS_OX = 355;
const ALBERS_OY = 212;

export function projectLonLat(lon: number, lat: number): [number, number] {
  const theta = ALBERS_N * (lon * DEG - ALBERS_LON0);
  const rho = Math.sqrt(Math.max(0, ALBERS_C - 2 * ALBERS_N * Math.sin(lat * DEG))) / ALBERS_N;
  const rx = rho * Math.sin(theta);
  const ry = ALBERS_RHO0 - rho * Math.cos(theta);
  const x = ALBERS_OX + rx * ALBERS_SCALE;
  const y = ALBERS_OY - ry * ALBERS_SCALE;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

export { US_STATES_GEO, type UsStateFeature } from './usStatesGeo.ts';

export const TENNESSEE_RIVER_PTS: Array<[number, number]> = [
  [-83.9, 35.95],
  [-84.5, 35.85],
  [-85.3, 35.05],
  [-86.5, 34.5],
  [-87.7, 34.8],
  [-88.2, 35.05],
  [-88.0, 35.65],
  [-88.05, 36.5],
  [-88.6, 37.05],
];

export const MIGRATION_HUB_SPECS: Record<string, MigrationHubSpec> = {
  france: {
    id: 'france',
    name: 'France (Atlantic arrival)',
    shortLabel: 'From France',
    lon: -72.2,
    lat: 37.3,
    region: 'fr-md',
    labelOffset: [-4, -10, 'middle'],
  },
  calvert: {
    id: 'calvert',
    name: "Chesapeake Maryland (Calvert, Anne Arundel, Prince George's & Talbot Cos.)",
    shortLabel: 'Chesapeake, MD',
    lon: -76.62,
    lat: 38.72,
    region: 'fr-md',
    labelOffset: [-9, 3, 'end'],
    stateCode: 'MD',
  },
  nansemond: {
    id: 'nansemond',
    name: 'Nansemond County, Virginia',
    shortLabel: 'Nansemond Co., VA',
    lon: -76.58,
    lat: 36.73,
    region: 'va',
    labelOffset: [-9, 5, 'end'],
    stateCode: 'VA',
  },
  caroline: {
    id: 'caroline',
    name: 'Caroline & Fairfax Counties, Virginia',
    shortLabel: 'Caroline Co., VA',
    lon: -77.35,
    lat: 38.05,
    region: 'va',
    labelOffset: [9, 6, 'start'],
    stateCode: 'VA',
  },
  bedford: {
    id: 'bedford',
    name: 'Bedford County (Goose Creek), Virginia',
    shortLabel: 'Bedford Co., VA',
    lon: -79.52,
    lat: 37.33,
    region: 'va',
    labelOffset: [-8, -7, 'end'],
    stateCode: 'VA',
  },
  halifax: {
    id: 'halifax',
    name: 'Southside Virginia (Halifax, Pittsylvania & Lunenburg Cos.)',
    shortLabel: 'Halifax/Pittsylvania, VA',
    lon: -79.15,
    lat: 36.78,
    region: 'va',
    labelOffset: [-9, 5, 'end'],
    stateCode: 'VA',
  },
  va_general: {
    id: 'va_general',
    name: 'Virginia (county unspecified)',
    shortLabel: 'Virginia',
    lon: -78.25,
    lat: 37.55,
    region: 'va',
    labelOffset: [-7, -9, 'end'],
    stateCode: 'VA',
  },
  guilford: {
    id: 'guilford',
    name: 'Guilford, Randolph & Rockingham Counties, North Carolina',
    shortLabel: 'Guilford & Randolph, NC',
    lon: -79.8,
    lat: 35.92,
    region: 'nc-sc',
    labelOffset: [8, -6, 'start'],
    stateCode: 'NC',
  },
  duplin: {
    id: 'duplin',
    name: 'Coastal Plain North Carolina (Duplin, Onslow & Craven Cos.)',
    shortLabel: 'Duplin & Onslow, NC',
    lon: -77.72,
    lat: 34.86,
    region: 'nc-sc',
    labelOffset: [9, 6, 'start'],
    stateCode: 'NC',
  },
  anson: {
    id: 'anson',
    name: 'Anson & Union Counties, North Carolina',
    shortLabel: 'Anson & Union, NC',
    lon: -80.1,
    lat: 34.97,
    region: 'nc-sc',
    labelOffset: [0, 15, 'middle'],
    stateCode: 'NC',
  },
  nc_general: {
    id: 'nc_general',
    name: 'North Carolina (county unspecified)',
    shortLabel: 'North Carolina',
    lon: -78.55,
    lat: 35.42,
    region: 'nc-sc',
    labelOffset: [9, 4, 'start'],
    stateCode: 'NC',
  },
  sc96: {
    id: 'sc96',
    name: 'Upstate South Carolina',
    shortLabel: 'Upstate SC',
    lon: -82.15,
    lat: 34.35,
    region: 'nc-sc',
    labelOffset: [-8, 4, 'end'],
    stateCode: 'SC',
  },
  roane: {
    id: 'roane',
    name: 'Roane & East Tennessee',
    shortLabel: 'Roane Co., TN',
    lon: -84.51,
    lat: 35.87,
    region: 'tn',
    labelOffset: [-6, -9, 'end'],
    stateCode: 'TN',
  },
  knoxville: {
    id: 'knoxville',
    name: 'Knoxville, Knox County, Tennessee',
    shortLabel: 'Knoxville, TN',
    lon: -83.92,
    lat: 35.96,
    region: 'tn',
    labelOffset: [9, 6, 'start'],
    stateCode: 'TN',
  },
  wilson: {
    id: 'wilson',
    name: 'Middle Tennessee (Wilson, Williamson, Marshall & Giles Cos.)',
    shortLabel: 'Middle TN',
    lon: -86.65,
    lat: 35.85,
    region: 'tn',
    labelOffset: [0, -10, 'middle'],
    stateCode: 'TN',
  },
  ky: {
    id: 'ky',
    name: 'Kentucky',
    shortLabel: 'Kentucky',
    lon: -86.2,
    lat: 37.4,
    region: 'other',
    labelOffset: [0, -10, 'middle'],
    stateCode: 'KY',
  },
  alabama: {
    id: 'alabama',
    name: 'Northern Alabama (Lauderdale Co.)',
    shortLabel: 'Alabama',
    lon: -87.3,
    lat: 34.55,
    region: 'other',
    labelOffset: [0, 14, 'middle'],
    stateCode: 'AL',
  },
  westtn: {
    id: 'westtn',
    name: 'West Tennessee (Decatur, Henderson, McNairy, Chester, Hardin & Fayette Cos.)',
    shortLabel: 'West TN',
    lon: -88.42,
    lat: 35.52,
    region: 'tn',
    labelOffset: [-12, 3, 'end'],
    stateCode: 'TN',
  },
  corinth: {
    id: 'corinth',
    name: 'Northern Mississippi (Tishomingo, Prentiss, Alcorn & Marshall Cos.)',
    shortLabel: 'Northern MS',
    lon: -88.52,
    lat: 34.93,
    region: 'other',
    labelOffset: [-10, 11, 'end'],
    stateCode: 'MS',
  },
  georgia: {
    id: 'georgia',
    name: 'Georgia (Oglethorpe Co.)',
    shortLabel: 'Georgia',
    lon: -83.1,
    lat: 33.85,
    region: 'other',
    labelOffset: [9, -4, 'start'],
    stateCode: 'GA',
  },
  andersonville: {
    id: 'andersonville',
    name: 'Andersonville, Sumter County, Georgia',
    shortLabel: 'Andersonville, GA',
    lon: -84.13,
    lat: 32.19,
    region: 'other',
    labelOffset: [9, 4, 'start'],
    stateCode: 'GA',
  },
  texas: {
    id: 'texas',
    name: 'North & East Texas (Denton, Bowie, Hunt & Palo Pinto Cos.)',
    shortLabel: 'Texas',
    lon: -94.8,
    lat: 33.3,
    region: 'other',
    labelOffset: [9, 4, 'start'],
    stateCode: 'TX',
  },
  champaign: {
    id: 'champaign',
    name: 'Champaign County, Illinois',
    shortLabel: 'Champaign Co., IL',
    lon: -88.24,
    lat: 40.12,
    region: 'other',
    labelOffset: [9, 3, 'start'],
    stateCode: 'IL',
  },
  ohio: {
    id: 'ohio',
    name: 'Columbus, Ohio',
    shortLabel: 'Columbus, OH',
    lon: -82.99,
    lat: 39.96,
    region: 'other',
    labelOffset: [9, 3, 'start'],
    stateCode: 'OH',
  },
  michigan: {
    id: 'michigan',
    name: 'Chelsea & Ann Arbor, Michigan',
    shortLabel: 'Chelsea, MI',
    lon: -84.02,
    lat: 42.32,
    region: 'other',
    labelOffset: [9, 4, 'start'],
    stateCode: 'MI',
  },
  arkansas: {
    id: 'arkansas',
    name: 'Jonesboro, Arkansas',
    shortLabel: 'Arkansas',
    lon: -90.7,
    lat: 35.84,
    region: 'other',
    labelOffset: [-9, -6, 'end'],
    stateCode: 'AR',
  },
};

export function classifyPlaceRegion(place?: string): MigrationRegion | null {
  if (!place) return null;
  const p = place.toLowerCase();
  if (p.includes('france') || p.includes('maryland') || p.includes('calvert') || p.includes('anne arundel') || p.includes('prince george')) {
    return 'fr-md';
  }
  if (p.includes('virginia') && !p.includes('west virginia')) {
    return 'va';
  }
  if (p.includes('north carolina') || p.includes('south carolina')) {
    return 'nc-sc';
  }
  if (p.includes('tennessee')) {
    return 'tn';
  }
  if (
    p.includes('kentucky') ||
    p.includes('alabama') ||
    p.includes('illinois') ||
    p.includes('georgia') ||
    p.includes('mississippi') ||
    p.includes('ohio') ||
    p.includes('michigan') ||
    p.includes('arkansas') ||
    p.includes('louisiana') ||
    p.includes('texas') ||
    p.includes('arizona')
  ) {
    return 'other';
  }
  return null;
}

/**
 * Resolve a raw place string to a hub ID.
 * Returns `{ hubId, isStateOnly, stateCode }` so callers can refine state-only strings
 * using the same person's county-level events or family context.
 */
export function resolveRawPlace(
  place?: string,
  eventYear?: number | null,
): { hubId: string; isStateOnly: boolean; stateCode?: string } | null {
  if (!place) return null;
  const p = place.toLowerCase().trim();
  if (!p) return null;

  if (p.includes('france')) return { hubId: 'france', isStateOnly: false };
  if (
    p.includes('calvert') ||
    p.includes('anne arundel') ||
    p.includes('prince george') ||
    p.includes('talbot') ||
    p.includes("queen anne") ||
    p.includes("st. mary") ||
    p.includes('brashear')
  ) {
    return { hubId: 'calvert', isStateOnly: false, stateCode: 'MD' };
  }
  if (p.includes('maryland')) return { hubId: 'calvert', isStateOnly: true, stateCode: 'MD' };

  if (p.includes('nansemond')) return { hubId: 'nansemond', isStateOnly: false, stateCode: 'VA' };
  if (p.includes('caroline') || p.includes('fairfax')) return { hubId: 'caroline', isStateOnly: false, stateCode: 'VA' };
  if (p.includes('bedford') || p.includes('goose creek')) return { hubId: 'bedford', isStateOnly: false, stateCode: 'VA' };
  if (p.includes('halifax') || p.includes('pittsylvania') || p.includes('lunenburg')) {
    return { hubId: 'halifax', isStateOnly: false, stateCode: 'VA' };
  }

  if (
    p.includes('guilford') ||
    p.includes('randolph') ||
    p.includes('rockingham') ||
    p.includes('buffalo creek') ||
    p.includes('greensboro') ||
    p.includes('hillsboro') ||
    p.includes('salisbury')
  ) {
    return { hubId: 'guilford', isStateOnly: false, stateCode: 'NC' };
  }
  if (p.includes('duplin') || p.includes('onslow') || p.includes('craven') || p.includes('jones county')) {
    return { hubId: 'duplin', isStateOnly: false, stateCode: 'NC' };
  }
  if (p.includes('anson') || p.includes('union county, north carolina')) {
    return { hubId: 'anson', isStateOnly: false, stateCode: 'NC' };
  }

  if (p.includes('south carolina') || p.includes('newberry')) return { hubId: 'sc96', isStateOnly: false, stateCode: 'SC' };

  if (p.includes('knoxville') || p.includes('knox county') || p.includes('knox,')) {
    return { hubId: 'knoxville', isStateOnly: false, stateCode: 'TN' };
  }
  if (p.includes('roane') || p.includes('sullivan') || p.includes('sugar grove') || p.includes('kingston')) {
    return { hubId: 'roane', isStateOnly: false, stateCode: 'TN' };
  }
  if (
    p.includes('wilson') ||
    p.includes('lebanon') ||
    p.includes('williamson') ||
    p.includes('giles') ||
    p.includes('marshall county, tennessee')
  ) {
    return { hubId: 'wilson', isStateOnly: false, stateCode: 'TN' };
  }
  if (
    p.includes('decatur') ||
    p.includes('henderson') ||
    p.includes('mcnairy') ||
    p.includes('chester') ||
    p.includes('perry') ||
    p.includes('hardin') ||
    p.includes('fayette') ||
    p.includes('gibson') ||
    p.includes('shelby') ||
    p.includes('madison') ||
    p.includes('benton') ||
    p.includes('wayne') ||
    p.includes('lawrence') ||
    p.includes('carroll') ||
    p.includes('memphis') ||
    p.includes('bath springs') ||
    p.includes('scotts hill') ||
    p.includes('parsons') ||
    p.includes('lexington') ||
    p.includes('darden') ||
    p.includes('enville') ||
    p.includes('finger') ||
    p.includes('sweet lips') ||
    p.includes('vandiver') ||
    p.includes('safford')
  ) {
    return { hubId: 'westtn', isStateOnly: false, stateCode: 'TN' };
  }

  if (p.includes('andersonville') || p.includes('sumter county, georgia')) {
    return { hubId: 'andersonville', isStateOnly: false, stateCode: 'GA' };
  }
  if (p.includes('oglethorpe') || p.includes('georgia')) {
    return { hubId: 'georgia', isStateOnly: !p.includes('oglethorpe'), stateCode: 'GA' };
  }
  if (
    p.includes('corinth') ||
    p.includes('alcorn') ||
    p.includes('tishomingo') ||
    p.includes('prentiss') ||
    p.includes('marshall county, mississippi') ||
    p.includes('mississippi')
  ) {
    return { hubId: 'corinth', isStateOnly: false, stateCode: 'MS' };
  }
  if (p.includes('champaign') || p.includes('illinois')) {
    return { hubId: 'champaign', isStateOnly: false, stateCode: 'IL' };
  }
  if (p.includes('kentucky')) return { hubId: 'ky', isStateOnly: false, stateCode: 'KY' };
  if (p.includes('lauderdale') || p.includes('alabama')) return { hubId: 'alabama', isStateOnly: false, stateCode: 'AL' };
  if (p.includes('texas') || p.includes('denton') || p.includes('palo pinto') || p.includes('bowie') || p.includes('hunt county')) {
    return { hubId: 'texas', isStateOnly: false, stateCode: 'TX' };
  }
  if (p.includes('ohio') || p.includes('columbus')) return { hubId: 'ohio', isStateOnly: false, stateCode: 'OH' };
  if (p.includes('michigan') || p.includes('chelsea') || p.includes('ann arbor') || p.includes('rochester')) {
    return { hubId: 'michigan', isStateOnly: false, stateCode: 'MI' };
  }
  if (p.includes('arkansas') || p.includes('jonesboro')) {
    return { hubId: 'arkansas', isStateOnly: false, stateCode: 'AR' };
  }

  // State-only fallbacks
  if (p.includes('tennessee')) {
    const defaultTnHub = eventYear && eventYear < 1818 ? 'roane' : 'westtn';
    return { hubId: defaultTnHub, isStateOnly: true, stateCode: 'TN' };
  }
  if (p.includes('virginia') && !p.includes('west virginia')) {
    return { hubId: 'va_general', isStateOnly: true, stateCode: 'VA' };
  }
  if (p.includes('north carolina')) {
    return { hubId: 'nc_general', isStateOnly: true, stateCode: 'NC' };
  }
  return null;
}

function collectDirectAncestors(data: FamilyTreeData, rootId: string): Set<string> {
  const visited = new Set<string>();
  if (!rootId || !data.people[rootId]) return visited;
  visited.add(rootId);
  const q = [rootId];
  while (q.length > 0) {
    const cur = q.shift()!;
    const p = data.people[cur];
    if (!p) continue;
    for (const famId of p.familyAsChildIds) {
      const fam = data.families[famId];
      if (!fam) continue;
      for (const pid of [fam.husbandId, fam.wifeId]) {
        if (pid && data.people[pid] && !visited.has(pid)) {
          visited.add(pid);
          q.push(pid);
        }
      }
    }
  }
  return visited;
}

interface PersonTimedStop {
  hubId: string;
  year: number | null;
  role: 'born' | 'lived' | 'died';
  rawPlace: string;
  isStateOnly: boolean;
  stateCode?: string;
}

function extractPersonStops(person: Person, data?: FamilyTreeData): PersonTimedStop[] {
  const raw: PersonTimedStop[] = [];
  const birthYear = extractYear(person.birth?.date) ?? null;
  const deathYear = extractYear(person.death?.date) ?? null;

  if (person.birth?.place) {
    const res = resolveRawPlace(person.birth.place, birthYear);
    if (res) {
      raw.push({
        hubId: res.hubId,
        year: birthYear,
        role: 'born',
        rawPlace: person.birth.place,
        isStateOnly: res.isStateOnly,
        stateCode: res.stateCode,
      });
    }
  }

  const livedCandidates: Array<{ place: string; year: number | null }> = person.residences
    .map((r) => ({ place: r.place, year: extractYear(r.date) ?? null }))
    .filter((r): r is { place: string; year: number | null } => Boolean(r.place));

  // Include dated marriage places as chronological stops (e.g., 1964 Henderson Co., TN marriage)
  if (data) {
    for (const famId of person.familyAsSpouseIds) {
      const fam = data.families[famId];
      if (!fam?.marriage?.place) continue;
      const mYear = extractYear(fam.marriage.date) ?? null;
      if (mYear !== null) {
        livedCandidates.push({ place: fam.marriage.place, year: mYear });
      }
    }
  }

  const sortedRes = livedCandidates.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));

  for (const resItem of sortedRes) {
    const resolved = resolveRawPlace(resItem.place, resItem.year ?? birthYear);
    if (resolved) {
      raw.push({
        hubId: resolved.hubId,
        year: resItem.year,
        role: 'lived',
        rawPlace: resItem.place,
        isStateOnly: resolved.isStateOnly,
        stateCode: resolved.stateCode,
      });
    }
  }

  const deathPlace = person.death?.place || person.burial?.place;
  if (deathPlace) {
    const resolved = resolveRawPlace(deathPlace, deathYear ?? birthYear);
    if (resolved) {
      raw.push({
        hubId: resolved.hubId,
        year: deathYear,
        role: 'died',
        rawPlace: deathPlace,
        isStateOnly: resolved.isStateOnly,
        stateCode: resolved.stateCode,
      });
    }
  }

  // Refine state-only stops using this person's own specific stops in the same state
  const specificByState = new Map<string, string>();
  for (const stop of raw) {
    if (!stop.isStateOnly && stop.stateCode && !specificByState.has(stop.stateCode)) {
      specificByState.set(stop.stateCode, stop.hubId);
    }
  }

  return raw.map((stop) => {
    if (stop.isStateOnly && stop.stateCode) {
      const specific = specificByState.get(stop.stateCode);
      // Do not project pre-1818 Tennessee births into West Tennessee (Chickasaw Cession opened in Oct 1818)
      if (specific && !(stop.stateCode === 'TN' && specific === 'westtn' && stop.year !== null && stop.year < 1818)) {
        return { ...stop, hubId: specific, isStateOnly: false };
      }
    }
    return stop;
  });
}

function summarizeCountyLabel(rawPlace: string): string {
  const parts = rawPlace.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return rawPlace;
  const countyPart = parts.find((part) => /county/i.test(part));
  if (countyPart) {
    const statePart = parts.length >= 2 ? parts[parts.length - 2] : '';
    if (statePart && !/county/i.test(statePart) && statePart.toLowerCase() !== 'usa') {
      return `${countyPart}, ${statePart}`;
    }
    return countyPart;
  }
  const filtered = parts.filter((part) => part.toLowerCase() !== 'usa' && part.toLowerCase() !== 'united states');
  return filtered.slice(-2).join(', ') || rawPlace;
}

const ERA_BUCKETS: Array<{ era: string; minYear: number; maxYear: number }> = [
  { era: '1600s', minYear: 1600, maxYear: 1699 },
  { era: '1700 to 1774', minYear: 1700, maxYear: 1774 },
  { era: '1775 to 1819', minYear: 1775, maxYear: 1819 },
  { era: '1820 to 1864', minYear: 1820, maxYear: 1864 },
  { era: '1865 to 1919', minYear: 1865, maxYear: 1919 },
  { era: '1920 to present', minYear: 1920, maxYear: 2100 },
];

const REGION_ORDER: Array<{ region: MigrationRegion; label: string }> = [
  { region: 'fr-md', label: 'FR/MD' },
  { region: 'va', label: 'VA' },
  { region: 'nc-sc', label: 'NC/SC' },
  { region: 'tn', label: 'TN' },
  { region: 'other', label: 'Other' },
];

export function describeMigrationEra(year: number, maxYear: number): string {
  if (year >= maxYear) return `All documented eras (through ${maxYear})`;
  if (year <= 1657) return 'Huguenot flight from France to Nansemond County, Virginia';
  if (year <= 1675) return 'North across the Potomac to Calvert & Anne Arundel, Maryland';
  if (year <= 1775) return 'Colonial Maryland, Piedmont Virginia & Carolina Piedmont';
  if (year <= 1785) return 'American Revolution & Battle of Guilford Court House';
  if (year <= 1817) return 'Crossing the Appalachians into Roane County & East Tennessee';
  if (year <= 1860) return 'Post-1818 Chickasaw Cession convergence on West Tennessee';
  if (year <= 1865) return 'Civil War years: West Tennessee, Corinth & Andersonville';
  if (year <= 1966) return 'Post-Civil War generations in rural West Tennessee';
  if (year <= 1973) return 'West Tennessee to Knoxville (1967) & Champaign, Illinois (1969)';
  return 'Settling in Columbus, Ohio (1974) & Chelsea, Michigan';
}

export function buildMigrationData(
  data: FamilyTreeData,
  rootPersonId: string,
  scope: MigrationScope = 'ancestors',
): MigrationDataset {
  const effectiveRootId = data.people[rootPersonId]
    ? rootPersonId
    : data.meta.rootPersonId || Object.keys(data.people)[0] || '';
  const rootPerson = data.people[effectiveRootId];

  const directAncestors = collectDirectAncestors(data, effectiveRootId);
  const scopePeople: Person[] =
    scope === 'ancestors'
      ? [...directAncestors].map((id) => data.people[id]).filter((p): p is Person => Boolean(p))
      : Object.values(data.people);

  const gpIndex = buildGrandparentalLineIndex(data, effectiveRootId);
  const linePersonCounts: Record<GrandparentSlot, number> = {
    'paternal-grandfather': 0,
    'paternal-grandmother': 0,
    'maternal-grandfather': 0,
    'maternal-grandmother': 0,
  };

  // Pre-extract stops for each person in scope
  const stopsByPerson = new Map<string, PersonTimedStop[]>();
  let unlocatedPeopleCount = 0;

  for (const person of scopePeople) {
    const pLines = gpIndex.personLines.get(person.id) || [];
    for (const l of pLines) {
      linePersonCounts[l.slot] += 1;
    }
    const stops = extractPersonStops(person, data);
    if (stops.length === 0) {
      unlocatedPeopleCount += 1;
    }
    stopsByPerson.set(person.id, stops);
  }

  // Second pass: refine any remaining state-only stops using parents/children in the same state
  for (const person of scopePeople) {
    const stops = stopsByPerson.get(person.id);
    if (!stops || !stops.some((s) => s.isStateOnly)) continue;

    const neighborSpecificByState = new Map<string, string>();
    const neighborIds: string[] = [];
    for (const famId of person.familyAsChildIds) {
      const fam = data.families[famId];
      if (!fam) continue;
      if (fam.husbandId) neighborIds.push(fam.husbandId);
      if (fam.wifeId) neighborIds.push(fam.wifeId);
    }
    for (const famId of person.familyAsSpouseIds) {
      const fam = data.families[famId];
      if (!fam) continue;
      neighborIds.push(...fam.childIds);
    }
    for (const nid of neighborIds) {
      const nStops = stopsByPerson.get(nid) || [];
      for (const ns of nStops) {
        if (!ns.isStateOnly && ns.stateCode && !neighborSpecificByState.has(ns.stateCode)) {
          neighborSpecificByState.set(ns.stateCode, ns.hubId);
        }
      }
    }

    if (neighborSpecificByState.size > 0) {
      stopsByPerson.set(
        person.id,
        stops.map((s) => {
          if (s.isStateOnly && s.stateCode) {
            const refined = neighborSpecificByState.get(s.stateCode);
            if (refined && !(s.stateCode === 'TN' && refined === 'westtn' && s.year !== null && s.year < 1818)) {
              return { ...s, hubId: refined, isStateOnly: false };
            }
          }
          return s;
        }),
      );
    }
  }

  // Build hubs map
  const hubAccum = new Map<
    string,
    {
      earliestYear: number;
      latestYear: number;
      peopleMap: Map<string, HubPersonRecord>;
      lineSlotSet: Set<GrandparentSlot>;
      countyMap: Map<string, number>;
    }
  >();

  let globalMinYear = Infinity;
  let globalMaxYear = -Infinity;

  const touchHub = (hubId: string) => {
    let entry = hubAccum.get(hubId);
    if (!entry) {
      entry = {
        earliestYear: Infinity,
        latestYear: -Infinity,
        peopleMap: new Map(),
        lineSlotSet: new Set(),
        countyMap: new Map(),
      };
      hubAccum.set(hubId, entry);
    }
    return entry;
  };

  for (const person of scopePeople) {
    const stops = stopsByPerson.get(person.id) || [];
    if (stops.length === 0) continue;

    const pLines = gpIndex.personLines.get(person.id) || [];
    const lineSlots = pLines.map((l) => l.slot);
    const birthYear = extractYear(person.birth?.date) ?? null;
    const lifespan = formatLifespan(person.birth?.date, person.death?.date, person.death?.deceased);
    const relationship = describeRelationship(data, effectiveRootId, person.id);
    const isDirect = directAncestors.has(person.id);

    for (const stop of stops) {
      if (!MIGRATION_HUB_SPECS[stop.hubId]) continue;
      const entry = touchHub(stop.hubId);
      // Only use birthYear as fallback for birth stops; undated residences/deaths shouldn't pull a hub back to birthYear
      const effectiveYear =
        stop.year !== null
          ? stop.year
          : stop.role === 'born'
            ? birthYear
            : null;
      if (effectiveYear !== null) {
        if (effectiveYear < entry.earliestYear) entry.earliestYear = effectiveYear;
        if (effectiveYear > entry.latestYear) entry.latestYear = effectiveYear;
        if (effectiveYear < globalMinYear) globalMinYear = effectiveYear;
        if (effectiveYear > globalMaxYear) globalMaxYear = effectiveYear;
      }
      for (const sl of lineSlots) entry.lineSlotSet.add(sl);

      const countyLbl = summarizeCountyLabel(stop.rawPlace);
      entry.countyMap.set(countyLbl, (entry.countyMap.get(countyLbl) || 0) + 1);

      const existing = entry.peopleMap.get(person.id);
      if (!existing) {
        entry.peopleMap.set(person.id, {
          personId: person.id,
          fullName: person.fullName,
          lifespan,
          relationship,
          earliestYear: effectiveYear,
          birthYear,
          roles: [stop.role],
          rawPlaces: [stop.rawPlace],
          lineSlots,
          isDirectAncestor: isDirect,
        });
      } else {
        if (effectiveYear !== null && (existing.earliestYear === null || effectiveYear < existing.earliestYear)) {
          existing.earliestYear = effectiveYear;
        }
        if (!existing.roles.includes(stop.role)) existing.roles.push(stop.role);
        if (!existing.rawPlaces.includes(stop.rawPlace)) existing.rawPlaces.push(stop.rawPlace);
      }
    }
  }

  // Derive live migration routes (lifetime transitions + parent-to-child transitions)
  const routeAccum = new Map<
    string,
    {
      fromHubId: string;
      toHubId: string;
      lineKey: MigrationLineKey;
      earliestYear: number;
      latestYear: number;
      dashed: boolean;
      movesByPerson: Map<string, RouteMoveRecord>;
    }
  >();

  const recordMove = (
    fromHubId: string,
    toHubId: string,
    year: number,
    person: Person,
    kind: 'lifetime' | 'generational',
    summary: string,
  ) => {
    if (fromHubId === toHubId) return;
    const fromSpec = MIGRATION_HUB_SPECS[fromHubId];
    const toSpec = MIGRATION_HUB_SPECS[toHubId];
    if (!fromSpec || !toSpec) return;
    // Skip artificial moves between a state-only hub and a county hub within the exact same state
    if (
      fromSpec.stateCode &&
      fromSpec.stateCode === toSpec.stateCode &&
      (fromHubId.endsWith('_general') || toHubId.endsWith('_general'))
    ) {
      return;
    }

    const pLines = gpIndex.personLines.get(person.id) || [];
    const lineKey: MigrationLineKey = pLines.length === 1 ? pLines[0].slot : pLines.length > 1 ? pLines[0].slot : 'combined';
    const dashed =
      fromHubId === 'france' ||
      toHubId === 'andersonville' ||
      toHubId === 'corinth';

    const routeId = `${fromHubId}->${toHubId}:${lineKey}`;
    let route = routeAccum.get(routeId);
    if (!route) {
      route = {
        fromHubId,
        toHubId,
        lineKey,
        earliestYear: year,
        latestYear: year,
        dashed,
        movesByPerson: new Map(),
      };
      routeAccum.set(routeId, route);
    } else {
      if (year < route.earliestYear) route.earliestYear = year;
      if (year > route.latestYear) route.latestYear = year;
    }

    const existing = route.movesByPerson.get(person.id);
    if (!existing || year < existing.year) {
      route.movesByPerson.set(person.id, {
        personId: person.id,
        fullName: person.fullName,
        lifespan: formatLifespan(person.birth?.date, person.death?.date, person.death?.deceased),
        relationship: describeRelationship(data, effectiveRootId, person.id),
        year,
        kind,
        summary,
      });
    }
  };

  // Track lifetime moves per person so we don't duplicate with generational moves
  const personLifetimePairs = new Map<string, Set<string>>();

  for (const person of scopePeople) {
    const stops = stopsByPerson.get(person.id) || [];
    if (stops.length < 2) continue;

    // Only use chronologically anchored stops (birth, dated residences, death) for lifetime transitions
    const orderedStops = stops.filter((s) => s.role !== 'lived' || s.year !== null);

    // Deduplicate consecutive identical hubs
    const seq: PersonTimedStop[] = [];
    for (const s of orderedStops) {
      if (seq.length === 0 || seq[seq.length - 1].hubId !== s.hubId) {
        seq.push(s);
      }
    }

    const birthYear = extractYear(person.birth?.date) ?? null;
    const deathYear = extractYear(person.death?.date) ?? null;

    for (let i = 0; i < seq.length - 1; i++) {
      const a = seq[i];
      const b = seq[i + 1];
      const moveYear =
        b.year ??
        (b.role === 'died' ? deathYear ?? (birthYear !== null ? birthYear + 55 : null) : null) ??
        (a.year !== null ? a.year + 25 : null);
      if (moveYear === null) continue;

      const fromShort = MIGRATION_HUB_SPECS[a.hubId]?.shortLabel || a.hubId;
      const toShort = MIGRATION_HUB_SPECS[b.hubId]?.shortLabel || b.hubId;
      const actionVerb = b.role === 'died' ? 'died in' : 'moved to';
      recordMove(
        a.hubId,
        b.hubId,
        moveYear,
        person,
        'lifetime',
        `${person.fullName} ${actionVerb} ${toShort} from ${fromShort}`,
      );
      let pairSet = personLifetimePairs.get(person.id);
      if (!pairSet) {
        pairSet = new Set();
        personLifetimePairs.set(person.id, pairSet);
      }
      pairSet.add(`${a.hubId}->${b.hubId}`);
    }
  }

  // Generational parent -> child moves when child is born in a different hub than parent's birth/origin hub
  for (const child of scopePeople) {
    const childStops = stopsByPerson.get(child.id) || [];
    const childBirthStop = childStops.find((s) => s.role === 'born') || childStops[0];
    if (!childBirthStop) continue;
    const childYear = childBirthStop.year ?? extractYear(child.birth?.date) ?? null;
    if (childYear === null) continue;

    for (const famId of child.familyAsChildIds) {
      const fam = data.families[famId];
      if (!fam) continue;
      const famParents = [fam.husbandId, fam.wifeId].filter((pid): pid is string => Boolean(pid));

      const parentAlreadyAtHub = (pid: string): boolean => {
        const pStops = (stopsByPerson.get(pid) || []).filter((s) => s.role !== 'died');
        if (pStops.length === 0) return false;
        // If parent has any non-death stop at childBirthStop.hubId on or before childYear, they were already there
        return pStops.some(
          (s) => s.hubId === childBirthStop.hubId && (s.year === null || s.year <= childYear),
        );
      };
      const anyParentAlreadyAtHub = famParents.some(parentAlreadyAtHub);

      for (const parentId of famParents) {
        const parent = data.people[parentId];
        if (!parent) continue;
        const parentStops = stopsByPerson.get(parentId) || [];
        if (parentStops.length === 0) continue;

        // If this parent was already documented at the child's birth hub by childYear, no move occurred
        if (parentAlreadyAtHub(parentId)) continue;

        // If both parents share the combined/root line and the other parent already documented the move there,
        // skip emitting a competing shortcut arc from this parent's older birthplace.
        const parentLines = gpIndex.personLines.get(parentId) || [];
        if (parentLines.length === 0 && anyParentAlreadyAtHub) continue;

        // Pick the parent's latest birth/residence hub strictly before childYear (avoiding same-year post-birth moves)
        const nonDeathParentStops = parentStops.filter((s) => s.role !== 'died');
        if (nonDeathParentStops.length === 0) continue;
        const priorStop =
          [...nonDeathParentStops]
            .reverse()
            .find((s) => s.year !== null && s.year < childYear) ||
          nonDeathParentStops.find((s) => s.role === 'born') ||
          nonDeathParentStops[0];
        if (!priorStop || priorStop.hubId === childBirthStop.hubId) continue;

        const alreadyTracked = personLifetimePairs
          .get(parentId)
          ?.has(`${priorStop.hubId}->${childBirthStop.hubId}`);
        if (alreadyTracked) continue;

        const fromShort = MIGRATION_HUB_SPECS[priorStop.hubId]?.shortLabel || priorStop.hubId;
        const toShort = MIGRATION_HUB_SPECS[childBirthStop.hubId]?.shortLabel || childBirthStop.hubId;
        recordMove(
          priorStop.hubId,
          childBirthStop.hubId,
          childYear,
          parent,
          'generational',
          `Family moved from ${fromShort} to ${toShort} by birth of ${child.fullName}`,
        );
      }
    }
  }

  // Assign curved bends to routes so parallel arcs between same pair fan apart cleanly
  const pairGroups = new Map<string, string[]>();
  for (const r of routeAccum.values()) {
    const pairKey = [r.fromHubId, r.toHubId].sort().join('--');
    const list = pairGroups.get(pairKey) || [];
    list.push(`${r.fromHubId}->${r.toHubId}:${r.lineKey}`);
    pairGroups.set(pairKey, list);
  }

  const routes: MigrationRoute[] = [...routeAccum.values()]
    .map((r) => {
      const routeId = `${r.fromHubId}->${r.toHubId}:${r.lineKey}`;
      const pairKey = [r.fromHubId, r.toHubId].sort().join('--');
      const siblings = pairGroups.get(pairKey) || [routeId];
      const idx = siblings.indexOf(routeId);
      const centered = idx - (siblings.length - 1) / 2;
      const baseCurve =
        r.fromHubId === 'france' && r.toHubId === 'nansemond'
          ? 16
          : r.fromHubId === 'nansemond' && r.toHubId === 'calvert'
            ? -22
            : r.fromHubId === 'westtn' && r.toHubId === 'andersonville'
              ? 30
              : r.fromHubId === 'westtn' && r.toHubId === 'knoxville'
                ? -20
                : r.fromHubId === 'knoxville' && r.toHubId === 'champaign'
                  ? -22
                  : r.fromHubId === 'champaign' && r.toHubId === 'ohio'
                    ? -18
                    : r.fromHubId === 'ohio' && r.toHubId === 'michigan'
                      ? -16
                      : r.fromHubId === 'westtn' && r.toHubId === 'champaign'
                        ? -22
                        : r.fromHubId === 'bedford' && r.toHubId === 'westtn'
                          ? -34
                          : r.fromHubId === 'duplin' && r.toHubId === 'westtn'
                            ? 36
                            : r.fromHubId === 'sc96' && r.toHubId === 'westtn'
                              ? 24
                              : -18;
      const curve = siblings.length === 1 ? baseCurve : baseCurve + centered * 18;
      const moves = [...r.movesByPerson.values()].sort((a, b) => a.year - b.year);
      return {
        id: routeId,
        fromHubId: r.fromHubId,
        toHubId: r.toHubId,
        lineKey: r.lineKey,
        earliestYear: r.earliestYear,
        latestYear: r.latestYear,
        dashed: r.dashed,
        curve,
        moves,
      };
    })
    .sort((a, b) => a.earliestYear - b.earliestYear);

  // Build finalized hub nodes
  const safeMinYear = Number.isFinite(globalMinYear) ? globalMinYear : 1620;
  const safeMaxYear = Number.isFinite(globalMaxYear) ? globalMaxYear : new Date().getFullYear();

  const hubs: MigrationHubNode[] = [...hubAccum.entries()]
    .map(([hubId, acc]) => {
      const spec = MIGRATION_HUB_SPECS[hubId];
      const people = [...acc.peopleMap.values()].sort(
        (a, b) => (a.earliestYear ?? 9999) - (b.earliestYear ?? 9999) || a.fullName.localeCompare(b.fullName),
      );
      const countyCounts = [...acc.countyMap.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);
      return {
        spec,
        earliestYear: Number.isFinite(acc.earliestYear) ? acc.earliestYear : safeMinYear,
        latestYear: Number.isFinite(acc.latestYear) ? acc.latestYear : safeMaxYear,
        people,
        lineSlots: [...acc.lineSlotSet],
        countyCounts,
        isMajorHub:
          people.length >= 8 ||
          hubId === 'westtn' ||
          hubId === 'nansemond' ||
          hubId === 'calvert' ||
          hubId === 'guilford' ||
          hubId === 'knoxville' ||
          hubId === 'champaign' ||
          hubId === 'ohio' ||
          hubId === 'michigan',
      };
    })
    .sort((a, b) => a.earliestYear - b.earliestYear);

  const hubById: Record<string, MigrationHubNode> = Object.fromEntries(
    hubs.map((h) => [h.spec.id, h]),
  );

  // Build Era Birthplaces stacked bar chart data live from birth.date + birth.place
  let datedLocatedBirthCount = 0;
  const eraBirthplaces: EraBirthplaceRow[] = ERA_BUCKETS.map((bucket) => {
    const counts: Record<MigrationRegion, number> = {
      'fr-md': 0,
      va: 0,
      'nc-sc': 0,
      tn: 0,
      other: 0,
    };
    let total = 0;
    for (const person of scopePeople) {
      const by = extractYear(person.birth?.date);
      if (!by || by < bucket.minYear || by > bucket.maxYear) continue;
      const region = classifyPlaceRegion(person.birth?.place);
      if (!region) continue;
      counts[region] += 1;
      total += 1;
      datedLocatedBirthCount += 1;
    }
    const segments = REGION_ORDER
      .filter((r) => counts[r.region] > 0)
      .map((r) => ({ region: r.region, label: r.label, count: counts[r.region] }));
    return {
      era: bucket.era,
      minYear: bucket.minYear,
      maxYear: bucket.maxYear,
      total,
      segments,
    };
  }).filter((row) => row.total > 0);

  return {
    rootPersonId: effectiveRootId,
    rootPersonName: rootPerson?.fullName || 'Root person',
    scope,
    minYear: safeMinYear,
    maxYear: safeMaxYear,
    lines: gpIndex.lines,
    linePersonCounts,
    hubs,
    hubById,
    routes,
    eraBirthplaces,
    datedLocatedBirthCount,
    totalScopePeople: scopePeople.length,
    unlocatedPeopleCount,
  };
}
