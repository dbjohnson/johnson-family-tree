import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  US_STATES_GEO,
  projectLonLat,
} from '../src/lib/migration.ts';

const MAPS_DIR = path.join(import.meta.dirname, 'maps');
fs.mkdirSync(MAPS_DIR, { recursive: true });

function proj1080(lon: number, lat: number): [number, number] {
  const [x0, y0] = projectLonLat(lon, lat);
  const sx = 2.48;
  const sy = 2.38;
  const ox = 80;
  const oy = 68;
  return [Number((x0 * sx + ox).toFixed(1)), Number((y0 * sy + oy).toFixed(1))];
}

function quadControlPoint(
  p1: [number, number],
  p2: [number, number],
  curve: number,
): [number, number] {
  const mx = (p1[0] + p2[0]) / 2;
  const my = (p1[1] + p2[1]) / 2;
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  return [mx + nx * curve * dist, my + ny * curve * dist];
}

function quadCurveFull(
  p1: [number, number],
  p2: [number, number],
  curve: number,
): string {
  const [cx, cy] = quadControlPoint(p1, p2, curve);
  return `M ${p1[0]},${p1[1]} Q ${cx.toFixed(1)},${cy.toFixed(1)} ${p2[0]},${p2[1]}`;
}

/**
 * Exact De Casteljau subdivision of a quadratic Bezier from t=0 to t=tEnd.
 * Works cleanly for both solid and dashed lines without stroke-dashoffset artifacts
 * or broken clip-paths.
 */
function quadCurvePartial(
  p1: [number, number],
  p2: [number, number],
  curve: number,
  tEnd: number,
): { d: string; tip: [number, number] } {
  const t = Math.max(0.001, Math.min(1, tEnd));
  const [cx, cy] = quadControlPoint(p1, p2, curve);
  const q1x = p1[0] + (cx - p1[0]) * t;
  const q1y = p1[1] + (cy - p1[1]) * t;
  const r1x = cx + (p2[0] - cx) * t;
  const r1y = cy + (p2[1] - cy) * t;
  const q2x = q1x + (r1x - q1x) * t;
  const q2y = q1y + (r1y - q1y) * t;
  return {
    d: `M ${p1[0]},${p1[1]} Q ${q1x.toFixed(1)},${q1y.toFixed(1)} ${q2x.toFixed(1)},${q2y.toFixed(1)}`,
    tip: [q2x, q2y],
  };
}

// Precompute static state polygons (clean GeoJSON borders, no jagged polyline river artifacts)
const statePathsSvg = US_STATES_GEO.map((st) => {
  const d = st.rings
    .map((ring) =>
      ring
        .map(([lon, lat], idx) => {
          const [x, y] = proj1080(lon, lat);
          return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
        })
        .join(' ') + ' Z',
    )
    .join(' ');
  const isFocal = ['MD', 'VA', 'NC', 'SC', 'TN', 'GA', 'IL', 'OH', 'MI'].includes(st.abbr);
  const fill = isFocal ? '#EFE7D6' : '#E3DAC7';
  return `<path d="${d}" fill="${fill}" stroke="#A59A84" stroke-width="1.6" stroke-linejoin="round"/>`;
}).join('\n');

const STATE_LABEL_ABBRS = ['MD', 'VA', 'NC', 'SC', 'TN', 'GA', 'KY', 'IL', 'AL', 'MS', 'PA', 'OH', 'IN', 'MO', 'AR'];

function buildStateLabelsSvg(hideAbbrs: string[]): string {
  return US_STATES_GEO.filter(
    (s) => s.label && STATE_LABEL_ABBRS.includes(s.abbr) && !hideAbbrs.includes(s.abbr),
  )
    .map((st) => {
      const [x, y] = proj1080(st.label![0], st.label![1]);
      return `<text x="${x}" y="${y}" text-anchor="middle" font-family="Georgia, serif" font-size="18" font-weight="600" letter-spacing="2" fill="#7C725E" opacity="0.58">${st.abbr}</text>`;
    })
    .join('\n');
}

// Cohesive 4-line documentary color palette (matches build_themed_cards.ts & build_documentary.py)
const COL_JOHNSON = '#2C5B46'; // Paternal Johnson (sage green)
const COL_EVANS   = '#2B5B78'; // Paternal Evans (slate blue)
const COL_GOODWIN = '#A6721B'; // Maternal Goodwin (warm amber)
const COL_YOUNG   = '#9E3E31'; // Maternal Young (heritage terracotta)
const COL_WAR     = '#A33A2E'; // Civil War crimson

interface HubPoint {
  id: string;
  label: string;
  sub?: string;
  lon: number;
  lat: number;
  dx: number;
  dy: number;
  anchor: 'start' | 'middle' | 'end';
  color: string;
  color2?: string;
  allFour?: boolean;
  major?: boolean;
}

const HUBS: Record<string, HubPoint> = {
  atlantic: { id: 'atlantic', label: 'From France', sub: 'Huguenot Exodus · Johnson (1640s)', lon: -72.2, lat: 37.3, dx: -12, dy: -22, anchor: 'end', color: COL_JOHNSON },
  nansemond: { id: 'nansemond', label: 'Nansemond County, VA', sub: 'Benois Brasseuir (Johnson · 1640s)', lon: -76.58, lat: 36.73, dx: -20, dy: 12, anchor: 'end', color: COL_JOHNSON, major: true },
  calvert: { id: 'calvert', label: 'Chesapeake, MD', sub: 'Brashear (Johnson) · Jarman (Goodwin)', lon: -76.62, lat: 38.72, dx: -20, dy: -12, anchor: 'end', color: COL_JOHNSON, color2: COL_GOODWIN, major: true },
  caroline: { id: 'caroline', label: 'Caroline Co., VA', sub: 'Henry & Anthony Rains (Evans)', lon: -77.35, lat: 38.03, dx: -22, dy: 6, anchor: 'end', color: COL_EVANS, major: true },
  tidewater: { id: 'tidewater', label: 'Piedmont Virginia', sub: 'Creasy (Johnson) · Hodges & Moss (Young)', lon: -79.25, lat: 37.25, dx: -20, dy: -10, anchor: 'end', color: COL_JOHNSON, color2: COL_YOUNG, major: true },
  guilford: { id: 'guilford', label: 'Carolina Piedmont', sub: 'Brashear (Johnson) · Rains & Hays (Evans)', lon: -79.82, lat: 35.95, dx: -22, dy: 6, anchor: 'end', color: COL_JOHNSON, color2: COL_EVANS, major: true },
  duplin: { id: 'duplin', label: 'Coastal NC', sub: 'Duplin & Onslow · Jarman & Sewell (Goodwin)', lon: -77.90, lat: 34.95, dx: 18, dy: 8, anchor: 'start', color: COL_GOODWIN, major: true },
  newberry: { id: 'newberry', label: 'Upstate SC', sub: 'John Bailey (Young · 1817)', lon: -81.8, lat: 34.3, dx: 20, dy: 4, anchor: 'start', color: COL_YOUNG },
  roane: { id: 'roane', label: 'Roane County, TN', sub: 'Brashear & Adkisson (Johnson · 1794)', lon: -84.52, lat: 35.86, dx: -6, dy: -32, anchor: 'middle', color: COL_JOHNSON, major: true },
  westtn: { id: 'westtn', label: 'West Tennessee', sub: 'Decatur, Henderson, Chester & McNairy', lon: -88.28, lat: 35.56, dx: -24, dy: -16, anchor: 'end', color: COL_JOHNSON, allFour: true, major: true },
  andersonville: { id: 'andersonville', label: 'Andersonville, GA', sub: 'Wiley Evans (Evans · May 3, 1864)', lon: -84.13, lat: 32.19, dx: 20, dy: 6, anchor: 'start', color: COL_EVANS, major: true },
  knoxville: { id: 'knoxville', label: 'Knoxville, TN', sub: '1967 to 1969 · Brent born', lon: -83.92, lat: 35.96, dx: 18, dy: 14, anchor: 'start', color: COL_JOHNSON, allFour: true },
  champaign: { id: 'champaign', label: 'Champaign, IL', sub: '1969 to 1974 · Bryan born', lon: -88.24, lat: 40.12, dx: -18, dy: -6, anchor: 'end', color: COL_JOHNSON, allFour: true },
  columbus: { id: 'columbus', label: 'Columbus, OH', sub: "Jay, Linda & Brent's family · 1974", lon: -83.00, lat: 39.96, dx: 18, dy: 8, anchor: 'start', color: COL_JOHNSON, allFour: true, major: true },
  chelsea: { id: 'chelsea', label: 'Chelsea, MI', sub: "Bryan & Susan's family", lon: -84.02, lat: 42.32, dx: 18, dy: -4, anchor: 'start', color: COL_JOHNSON, allFour: true, major: true },
};

interface ArcDef {
  from: string;
  to: string;
  color: string;
  curve: number;
  dashed?: boolean;
  startFrac: number;
  endFrac: number;
}

interface MapAct {
  name: string;
  durationSec: number;
  chapterTag: string;
  title: string;
  yearStart: number;
  yearEnd: number;
  cameraStart: { cx: number; cy: number; zoom: number };
  cameraEnd: { cx: number; cy: number; zoom: number };
  hideStateLabels?: string[];
  staticHubs: string[];
  staticDots?: string[];
  hubLabelOverrides?: Record<string, { dx: number; dy: number; anchor?: 'start' | 'middle' | 'end' }>;
  revealHubs: Array<{ id: string; atFrac: number }>;
  staticArcs: Array<{ from: string; to: string; color: string; curve: number }>;
  animateArcs: ArcDef[];
}

const ACTS: MapAct[] = [
  {
    name: 'map_01_chesapeake',
    durationSec: 22.0,
    chapterTag: 'ACT I  |  1640s TO 1662',
    title: 'From France to Virginia and Colonial Maryland',
    yearStart: 1642,
    yearEnd: 1662,
    cameraStart: { cx: 1260, cy: 500, zoom: 1.24 },
    cameraEnd: { cx: 1190, cy: 485, zoom: 1.38 },
    hideStateLabels: ['MD', 'VA'],
    staticHubs: [],
    revealHubs: [
      { id: 'atlantic', atFrac: 0.04 },
      { id: 'nansemond', atFrac: 0.34 },
      { id: 'calvert', atFrac: 0.72 },
    ],
    staticArcs: [],
    animateArcs: [
      { from: 'atlantic', to: 'nansemond', color: COL_JOHNSON, curve: 0.14, startFrac: 0.06, endFrac: 0.44 },
      { from: 'nansemond', to: 'calvert', color: COL_JOHNSON, curve: -0.22, startFrac: 0.50, endFrac: 0.86 },
    ],
  },
  {
    name: 'map_02_carolina_roane',
    durationSec: 12.5,
    chapterTag: 'ACT I  |  1730 TO 1779',
    title: 'Down the Great Wagon Road to North Carolina',
    yearStart: 1730,
    yearEnd: 1779,
    cameraStart: { cx: 1130, cy: 530, zoom: 1.28 },
    cameraEnd: { cx: 1090, cy: 575, zoom: 1.38 },
    hideStateLabels: ['NC', 'VA', 'MD'],
    staticHubs: ['calvert', 'caroline'],
    revealHubs: [
      { id: 'guilford', atFrac: 0.30 },
      { id: 'duplin', atFrac: 0.48 },
    ],
    staticArcs: [],
    animateArcs: [
      { from: 'calvert', to: 'guilford', color: COL_JOHNSON, curve: 0.16, startFrac: 0.06, endFrac: 0.50 },
      { from: 'calvert', to: 'duplin', color: COL_GOODWIN, curve: -0.14, startFrac: 0.22, endFrac: 0.66 },
      { from: 'caroline', to: 'guilford', color: COL_EVANS, curve: -0.18, startFrac: 0.40, endFrac: 0.84 },
    ],
  },
  {
    name: 'map_03_west_tn',
    durationSec: 13.5,
    chapterTag: 'ACT II  |  1818 TO 1850',
    title: 'Four Ancestral Lines Converge on West Tennessee',
    yearStart: 1818,
    yearEnd: 1850,
    cameraStart: { cx: 960, cy: 590, zoom: 1.18 },
    cameraEnd: { cx: 885, cy: 608, zoom: 1.30 },
    hideStateLabels: ['NC', 'SC', 'VA', 'TN'],
    staticHubs: ['calvert', 'tidewater', 'guilford', 'duplin', 'newberry', 'roane'],
    hubLabelOverrides: {
      tidewater: { dx: 18, dy: 4, anchor: 'start' },
      roane: { dx: 0, dy: -26, anchor: 'middle' },
      guilford: { dx: 18, dy: -6, anchor: 'start' },
    },
    revealHubs: [{ id: 'westtn', atFrac: 0.56 }],
    staticArcs: [
      { from: 'calvert', to: 'guilford', color: COL_JOHNSON, curve: 0.16 },
      { from: 'calvert', to: 'duplin', color: COL_GOODWIN, curve: -0.14 },
      { from: 'guilford', to: 'roane', color: COL_JOHNSON, curve: -0.10 },
    ],
    animateArcs: [
      { from: 'tidewater', to: 'westtn', color: COL_JOHNSON, curve: 0.24, startFrac: 0.05, endFrac: 0.56 },
      { from: 'tidewater', to: 'westtn', color: COL_YOUNG, curve: 0.14, startFrac: 0.10, endFrac: 0.62 },
      { from: 'roane', to: 'westtn', color: COL_JOHNSON, curve: 0.04, startFrac: 0.18, endFrac: 0.66 },
      { from: 'guilford', to: 'westtn', color: COL_EVANS, curve: -0.07, startFrac: 0.24, endFrac: 0.72 },
      { from: 'duplin', to: 'westtn', color: COL_GOODWIN, curve: -0.10, startFrac: 0.30, endFrac: 0.78 },
      { from: 'newberry', to: 'westtn', color: COL_YOUNG, curve: -0.14, startFrac: 0.36, endFrac: 0.84 },
    ],
  },
  {
    name: 'map_04_civil_war',
    durationSec: 10.5,
    chapterTag: 'ACT III  |  1861 TO 1865',
    title: 'The Civil War & Wiley Evans at Andersonville',
    yearStart: 1861,
    yearEnd: 1865,
    cameraStart: { cx: 860, cy: 660, zoom: 1.32 },
    cameraEnd: { cx: 920, cy: 740, zoom: 1.46 },
    hideStateLabels: ['GA'],
    staticHubs: ['westtn'],
    revealHubs: [{ id: 'andersonville', atFrac: 0.55 }],
    staticArcs: [],
    animateArcs: [
      { from: 'westtn', to: 'andersonville', color: COL_WAR, curve: 0.18, dashed: true, startFrac: 0.12, endFrac: 0.78 },
    ],
  },
  {
    name: 'map_05_illinois',
    durationSec: 21.0,
    chapterTag: 'ACT IV  |  1964 TO PRESENT',
    title: 'Knoxville, Illinois, Columbus, Ohio & Chelsea, Michigan',
    yearStart: 1967,
    yearEnd: 2013,
    cameraStart: { cx: 880, cy: 525, zoom: 1.18 },
    cameraEnd: { cx: 920, cy: 400, zoom: 1.30 },
    hideStateLabels: ['IL', 'OH', 'MI'],
    staticHubs: ['westtn'],
    staticDots: ['calvert', 'tidewater', 'guilford', 'duplin', 'roane'],
    revealHubs: [
      { id: 'knoxville', atFrac: 0.16 },
      { id: 'champaign', atFrac: 0.40 },
      { id: 'columbus', atFrac: 0.64 },
      { id: 'chelsea', atFrac: 0.84 },
    ],
    staticArcs: [
      { from: 'calvert', to: 'guilford', color: COL_JOHNSON, curve: 0.16 },
      { from: 'calvert', to: 'duplin', color: COL_GOODWIN, curve: -0.14 },
      { from: 'guilford', to: 'roane', color: COL_JOHNSON, curve: -0.10 },
      { from: 'roane', to: 'westtn', color: COL_JOHNSON, curve: 0.04 },
      { from: 'tidewater', to: 'westtn', color: COL_YOUNG, curve: 0.14 },
      { from: 'guilford', to: 'westtn', color: COL_EVANS, curve: -0.07 },
      { from: 'duplin', to: 'westtn', color: COL_GOODWIN, curve: -0.10 },
    ],
    animateArcs: [
      { from: 'westtn', to: 'knoxville', color: COL_JOHNSON, curve: -0.14, startFrac: 0.04, endFrac: 0.24 },
      { from: 'knoxville', to: 'champaign', color: COL_JOHNSON, curve: -0.14, startFrac: 0.26, endFrac: 0.48 },
      { from: 'champaign', to: 'columbus', color: COL_JOHNSON, curve: -0.12, startFrac: 0.50, endFrac: 0.70 },
      { from: 'columbus', to: 'chelsea', color: COL_JOHNSON, curve: -0.16, startFrac: 0.72, endFrac: 0.90 },
    ],
  },
];

function easeInOut(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderSvgFrame(act: MapAct, frac: number): string {
  const e = easeInOut(frac);
  const cx = act.cameraStart.cx + (act.cameraEnd.cx - act.cameraStart.cx) * e;
  const cy = act.cameraStart.cy + (act.cameraEnd.cy - act.cameraStart.cy) * e;
  const zoom = act.cameraStart.zoom + (act.cameraEnd.zoom - act.cameraStart.zoom) * e;
  const tx = 960 - cx * zoom;
  const ty = 540 - cy * zoom;

  const yearNow = Math.round(act.yearStart + (act.yearEnd - act.yearStart) * Math.min(1, frac * 1.1));
  const stateLabelsSvg = buildStateLabelsSvg(act.hideStateLabels ?? []);

  // Static earlier arcs (subtle historical trail, always anchored by visible hubs or dots)
  const staticArcsSvg = act.staticArcs
    .map((a) => {
      const h1 = HUBS[a.from];
      const h2 = HUBS[a.to];
      const d = quadCurveFull(proj1080(h1.lon, h1.lat), proj1080(h2.lon, h2.lat), a.curve);
      return `<path d="${d}" fill="none" stroke="${a.color}" stroke-width="2.8" stroke-opacity="0.28" stroke-linecap="round"/>`;
    })
    .join('\n');

  // Subtle unlabelled anchor dots for historical background trails (e.g., Act V)
  const staticDotsSvg = (act.staticDots ?? [])
    .map((id) => {
      const hub = HUBS[id];
      if (!hub) return '';
      const [x, y] = proj1080(hub.lon, hub.lat);
      return `<circle cx="${x}" cy="${y}" r="4.5" fill="${hub.color}" fill-opacity="0.48" stroke="#F7F2E7" stroke-width="1.5" stroke-opacity="0.7"/>`;
    })
    .join('\n');

  // Animated arcs via exact De Casteljau subdivision (zero dashoffset or clip-path artifacts)
  const animArcsSvg = act.animateArcs
    .map((a) => {
      const p = Math.max(0, Math.min(1, (frac - a.startFrac) / (a.endFrac - a.startFrac)));
      if (p <= 0) return '';
      const ep = easeInOut(p);
      const h1 = HUBS[a.from];
      const h2 = HUBS[a.to];
      const { d, tip } = quadCurvePartial(proj1080(h1.lon, h1.lat), proj1080(h2.lon, h2.lat), a.curve, ep);
      const dashAttr = a.dashed ? ` stroke-dasharray="14 10"` : '';
      const tipDot =
        ep < 0.98
          ? `<circle cx="${tip[0].toFixed(1)}" cy="${tip[1].toFixed(1)}" r="4.8" fill="${a.color}" stroke="#FAF6EE" stroke-width="1.8" opacity="0.92"/>`
          : '';
      return `
        <path d="${d}" fill="none" stroke="${a.color}" stroke-width="9" stroke-opacity="0.16" stroke-linecap="round"/>
        <path d="${d}" fill="none" stroke="${a.color}" stroke-width="4.4" stroke-opacity="0.94"${dashAttr} stroke-linecap="round"/>
        ${tipDot}
      `;
    })
    .join('\n');

  // Visible labeled hubs
  const hubItems: Array<{ hub: HubPoint; alpha: number; highlight: boolean }> = [];
  for (const id of act.staticHubs) {
    if (HUBS[id]) hubItems.push({ hub: HUBS[id], alpha: 0.82, highlight: false });
  }
  for (const rh of act.revealHubs) {
    if (!HUBS[rh.id]) continue;
    const p = Math.max(0, Math.min(1, (frac - rh.atFrac) / 0.14));
    if (p > 0) hubItems.push({ hub: HUBS[rh.id], alpha: easeInOut(p), highlight: true });
  }

  const hubsSvg = hubItems
    .map(({ hub, alpha, highlight }) => {
      const [x, y] = proj1080(hub.lon, hub.lat);
      const r = hub.major ? 9 : 6.5;
      const ringR = highlight ? r + 8 + 3 * Math.sin(frac * Math.PI * 6) : r + 6.5;
      const ringOp = (alpha * (highlight ? 0.62 : 0.44)).toFixed(2);
      const ring = hub.allFour
        ? `<path d="M ${x},${(y - ringR).toFixed(1)} A ${ringR.toFixed(1)},${ringR.toFixed(1)} 0 0,1 ${(x + ringR).toFixed(1)},${y}" fill="none" stroke="${COL_JOHNSON}" stroke-width="2.4" opacity="${ringOp}"/>
           <path d="M ${(x + ringR).toFixed(1)},${y} A ${ringR.toFixed(1)},${ringR.toFixed(1)} 0 0,1 ${x},${(y + ringR).toFixed(1)}" fill="none" stroke="${COL_EVANS}" stroke-width="2.4" opacity="${ringOp}"/>
           <path d="M ${x},${(y + ringR).toFixed(1)} A ${ringR.toFixed(1)},${ringR.toFixed(1)} 0 0,1 ${(x - ringR).toFixed(1)},${y}" fill="none" stroke="${COL_GOODWIN}" stroke-width="2.4" opacity="${ringOp}"/>
           <path d="M ${(x - ringR).toFixed(1)},${y} A ${ringR.toFixed(1)},${ringR.toFixed(1)} 0 0,1 ${x},${(y - ringR).toFixed(1)}" fill="none" stroke="${COL_YOUNG}" stroke-width="2.4" opacity="${ringOp}"/>`
        : hub.color2
          ? `<path d="M ${x},${(y - ringR).toFixed(1)} A ${ringR.toFixed(1)},${ringR.toFixed(1)} 0 0,0 ${x},${(y + ringR).toFixed(1)}" fill="none" stroke="${hub.color}" stroke-width="2.4" opacity="${ringOp}"/>
             <path d="M ${x},${(y - ringR).toFixed(1)} A ${ringR.toFixed(1)},${ringR.toFixed(1)} 0 0,1 ${x},${(y + ringR).toFixed(1)}" fill="none" stroke="${hub.color2}" stroke-width="2.4" opacity="${ringOp}"/>`
          : `<circle cx="${x}" cy="${y}" r="${ringR.toFixed(1)}" fill="none" stroke="${hub.color}" stroke-width="2.2" opacity="${ringOp}"/>`;
      const dot = hub.allFour
        ? `<path d="M ${x},${y} L ${x},${(y - r).toFixed(1)} A ${r},${r} 0 0,1 ${(x + r).toFixed(1)},${y} Z" fill="${COL_JOHNSON}"/>
           <path d="M ${x},${y} L ${(x + r).toFixed(1)},${y} A ${r},${r} 0 0,1 ${x},${(y + r).toFixed(1)} Z" fill="${COL_EVANS}"/>
           <path d="M ${x},${y} L ${x},${(y + r).toFixed(1)} A ${r},${r} 0 0,1 ${(x - r).toFixed(1)},${y} Z" fill="${COL_GOODWIN}"/>
           <path d="M ${x},${y} L ${(x - r).toFixed(1)},${y} A ${r},${r} 0 0,1 ${x},${(y - r).toFixed(1)} Z" fill="${COL_YOUNG}"/>
           <circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#F7F2E7" stroke-width="2.6"/>`
        : hub.color2
          ? `<path d="M ${x},${(y - r).toFixed(1)} A ${r},${r} 0 0,0 ${x},${(y + r).toFixed(1)} Z" fill="${hub.color}"/>
             <path d="M ${x},${(y - r).toFixed(1)} A ${r},${r} 0 0,1 ${x},${(y + r).toFixed(1)} Z" fill="${hub.color2}"/>
             <circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#F7F2E7" stroke-width="2.6"/>`
          : `<circle cx="${x}" cy="${y}" r="${r}" fill="${hub.color}" stroke="#F7F2E7" stroke-width="2.6"/>`;
      const ov = act.hubLabelOverrides?.[hub.id];
      const dx = ov?.dx ?? hub.dx;
      const dy = ov?.dy ?? hub.dy;
      const anchor = ov?.anchor ?? hub.anchor;
      const subSvg = hub.sub
        ? `<text x="${x + dx}" y="${y + dy + 20}" text-anchor="${anchor}" font-family="Georgia, serif" font-size="14" font-style="italic" fill="#474238" stroke="#F4EFE4" stroke-width="4" paint-order="stroke" opacity="${(alpha * 0.92).toFixed(2)}">${escapeXml(hub.sub)}</text>`
        : '';
      return `
        <g opacity="${alpha.toFixed(2)}">
          ${ring}
          ${dot}
          <text x="${x + dx}" y="${y + dy}" text-anchor="${anchor}" font-family="Georgia, serif" font-size="19" font-weight="700" fill="#1E2420" stroke="#F4EFE4" stroke-width="5" paint-order="stroke">${escapeXml(hub.label)}</text>
          ${subSvg}
        </g>
      `;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <defs>
    <radialGradient id="oceanGrad" cx="52%" cy="48%" r="65%">
      <stop offset="0%" stop-color="#D7E0DB"/>
      <stop offset="100%" stop-color="#B9C7C1"/>
    </radialGradient>
    <radialGradient id="vignette" cx="50%" cy="50%" r="72%">
      <stop offset="68%" stop-color="#141916" stop-opacity="0"/>
      <stop offset="100%" stop-color="#141916" stop-opacity="0.48"/>
    </radialGradient>
  </defs>

  <rect width="1920" height="1080" fill="url(#oceanGrad)"/>

  <g transform="translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${zoom.toFixed(4)})">
    ${statePathsSvg}
    ${stateLabelsSvg}
    ${staticArcsSvg}
    ${staticDotsSvg}
    ${animArcsSvg}
    ${hubsSvg}
  </g>

  <rect width="1920" height="1080" fill="url(#vignette)"/>
  <rect x="28" y="28" width="1864" height="1024" fill="none" stroke="#2C5B46" stroke-opacity="0.28" stroke-width="1.5"/>

  <g transform="translate(56, 54)">
    <rect x="0" y="0" width="710" height="92" rx="10" fill="#18211C" fill-opacity="0.86" stroke="#C7B793" stroke-opacity="0.45" stroke-width="1.2"/>
    <text x="24" y="34" font-family="sans-serif" font-size="16" font-weight="700" letter-spacing="2.4" fill="#D5BA82">${escapeXml(act.chapterTag)}</text>
    <text x="24" y="70" font-family="Georgia, serif" font-size="27" font-weight="700" fill="#FAF6EE">${escapeXml(act.title)}</text>
  </g>

  <g transform="translate(1690, 54)">
    <rect x="0" y="0" width="174" height="72" rx="10" fill="#18211C" fill-opacity="0.86" stroke="#C7B793" stroke-opacity="0.45" stroke-width="1.2"/>
    <text x="87" y="49" text-anchor="middle" font-family="Georgia, serif" font-size="38" font-weight="700" fill="#F2E4C6">${yearNow}</text>
  </g>

  <g transform="translate(56, 158)">
    <rect x="0" y="0" width="546" height="34" rx="17" fill="#18211C" fill-opacity="0.82" stroke="#C7B793" stroke-opacity="0.38" stroke-width="1"/>
    <circle cx="22" cy="17" r="5" fill="#68C49C"/><text x="34" y="21.5" font-family="sans-serif" font-size="12" font-weight="700" letter-spacing="0.8" fill="#BCF2DA">JOHNSON</text>
    <circle cx="152" cy="17" r="5" fill="#6CB5DF"/><text x="164" y="21.5" font-family="sans-serif" font-size="12" font-weight="700" letter-spacing="0.8" fill="#C5E8FC">EVANS</text>
    <circle cx="268" cy="17" r="5" fill="#E5B75B"/><text x="280" y="21.5" font-family="sans-serif" font-size="12" font-weight="700" letter-spacing="0.8" fill="#FCE5B2">GOODWIN</text>
    <circle cx="412" cy="17" r="5" fill="#E38472"/><text x="424" y="21.5" font-family="sans-serif" font-size="12" font-weight="700" letter-spacing="0.8" fill="#FCD5CD">YOUNG</text>
  </g>
</svg>`;
}

const RENDER_FPS = 30;
const ONLY = process.argv[2];

for (const act of ACTS) {
  if (ONLY && act.name !== ONLY) continue;
  const frameDir = path.join(MAPS_DIR, act.name);
  fs.mkdirSync(frameDir, { recursive: true });
  const totalFrames = Math.ceil(act.durationSec * RENDER_FPS);
  console.log(`Rendering ${act.name} (${totalFrames} frames @ ${RENDER_FPS}fps)...`);

  for (let i = 0; i < totalFrames; i++) {
    const frac = totalFrames > 1 ? i / (totalFrames - 1) : 1;
    const svg = renderSvgFrame(act, frac);
    fs.writeFileSync(path.join(frameDir, `f_${String(i).padStart(4, '0')}.svg`), svg);
  }

  const cmd = `find "${frameDir}" -name '*.svg' | sort | xargs -P $(nproc) -I{} sh -c 'rsvg-convert -w 1920 -h 1080 "$1" -o "${frameDir}/$(basename "$1" .svg).png"' _ {}`;
  const r = spawnSync('bash', ['-c', cmd], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`rsvg-convert failed for ${act.name}`);

  const outMp4 = path.join(MAPS_DIR, `${act.name}.mp4`);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      String(RENDER_FPS),
      '-i',
      path.join(frameDir, 'f_%04d.png'),
      '-vf',
      'fps=30,format=yuv420p',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      outMp4,
    ],
    { stdio: 'pipe' },
  );
  fs.rmSync(frameDir, { recursive: true, force: true });
  console.log(`Done: ${outMp4}`);
}
