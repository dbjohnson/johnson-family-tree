export type LineColorKey = 'johnson' | 'evans' | 'goodwin' | 'young';

export const INSET_LINE_COLORS: Record<LineColorKey, { label: string; color: string; pillDot: string }> = {
  johnson: { label: 'Johnson', color: '#2C5B46', pillDot: '#68C49C' },
  evans: { label: 'Evans', color: '#2B5B78', pillDot: '#6CB5DF' },
  goodwin: { label: 'Goodwin', color: '#A6721B', pillDot: '#E5B75B' },
  young: { label: 'Young', color: '#9E3E31', pillDot: '#E38472' },
};

export interface InsetMapPin {
  lon: number;
  lat: number;
  label: string;
  sub?: string;
  dx?: number;
  dy?: number;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  color2?: string;
  r?: number;
  ring?: boolean;
  muted?: boolean;
  shape?: 'circle' | 'diamond';
}

export interface InsetMapArc {
  from: [number, number];
  to: [number, number];
  color: string;
  curve?: number;
  dashed?: boolean;
  arrow?: boolean;
  label?: string;
  labelDx?: number;
  labelDy?: number;
  labelAnchor?: 'start' | 'middle' | 'end';
}

export interface InsetMapRegion {
  lon: number;
  lat: number;
  rx: number;
  ry: number;
  color: string;
  label?: string;
  labelDx?: number;
  labelDy?: number;
  labelAnchor?: 'start' | 'middle' | 'end';
}

export interface HistoryInsetMapSpec {
  id: string;
  caption: string;
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
  mode?: 'us' | 'europe' | 'europe_uk';
  focalStates?: string[];
  stateLabels?: string[];
  pins: InsetMapPin[];
  arcs?: InsetMapArc[];
  regions?: InsetMapRegion[];
  legendLines?: LineColorKey[];
}

export const EVENT_MARKER_COLOR = '#3B3A37';

const C = {
  johnson: INSET_LINE_COLORS.johnson.color,
  evans: INSET_LINE_COLORS.evans.color,
  goodwin: INSET_LINE_COLORS.goodwin.color,
  young: INSET_LINE_COLORS.young.color,
};

export const HISTORY_INSET_MAPS: Record<string, HistoryInsetMapSpec> = {
  west_tn: {
    id: 'west_tn',
    caption: 'WEST TENNESSEE  ·  FOUR CORE COUNTIES',
    lonMin: -90.6,
    lonMax: -86.2,
    latMin: 34.4,
    latMax: 36.9,
    focalStates: ['TN'],
    stateLabels: ['TN', 'MS', 'AL', 'KY', 'AR'],
    legendLines: ['johnson', 'evans', 'goodwin', 'young'],
    pins: [
      { lon: -88.12, lat: 35.61, label: 'Decatur Co.', sub: 'Paternal Johnson', dx: 12, dy: -6, anchor: 'start', color: C.johnson, ring: true },
      { lon: -88.39, lat: 35.65, label: 'Henderson Co.', sub: 'Paternal Evans', dx: -14, dy: -16, anchor: 'end', color: C.evans, ring: true },
      { lon: -88.62, lat: 35.44, label: 'Chester Co.', sub: 'Maternal Goodwin', dx: -14, dy: 6, anchor: 'end', color: C.goodwin, ring: true },
      { lon: -88.56, lat: 35.18, label: 'McNairy Co.', sub: 'Maternal Young', dx: 12, dy: 14, anchor: 'start', color: C.young, ring: true },
      { lon: -90.05, lat: 35.15, label: 'Memphis', dx: 10, dy: 4, anchor: 'start', color: '#6E6656', muted: true },
      { lon: -86.78, lat: 36.16, label: 'Nashville', dx: -10, dy: -8, anchor: 'end', color: '#6E6656', muted: true },
    ],
  },

  huguenot_france: {
    id: 'huguenot_france',
    caption: 'WESTERN EUROPE  ·  HUGUENOT FLIGHT (1620s TO 1640s)',
    mode: 'europe',
    lonMin: -8.5,
    lonMax: 9.2,
    latMin: 42.2,
    latMax: 54.4,
    legendLines: ['johnson'],
    arcs: [
      { from: [-1.15, 46.16], to: [1.4, 51.35], color: C.johnson, curve: -0.22, dashed: true, arrow: true },
      { from: [1.4, 51.35], to: [-7.4, 49.3], color: C.johnson, curve: -0.14, dashed: true, arrow: true },
      { from: [-1.15, 46.16], to: [4.9, 52.37], color: '#6E6656', curve: 0.08, dashed: true, arrow: true },
    ],
    pins: [
      { lon: -1.15, lat: 46.16, label: 'La Rochelle', sub: 'Siege 1627 to 1628', dx: 12, dy: 6, anchor: 'start', color: EVENT_MARKER_COLOR, r: 7, shape: 'diamond' },
      { lon: -1.55, lat: 47.22, label: 'Nantes', sub: '1598 Edict', dx: -12, dy: -8, anchor: 'end', color: EVENT_MARKER_COLOR, shape: 'diamond' },
      { lon: 2.35, lat: 48.86, label: 'Paris', dx: 10, dy: 4, anchor: 'start', color: '#6E6656', muted: true },
      { lon: 1.4, lat: 51.35, label: 'Kent, England', sub: 'Isle of Thanet · Brasseuir', dx: 12, dy: 6, anchor: 'start', color: C.johnson, ring: true },
      { lon: 4.9, lat: 52.37, label: 'Dutch Republic', dx: 10, dy: -4, anchor: 'start', color: '#6E6656', muted: true },
      { lon: -7.4, lat: 49.3, label: 'To Virginia & MD', sub: 'Brasseuir (Johnson)', dx: 6, dy: 24, anchor: 'start', color: C.johnson, ring: true },
    ],
  },

  europe_origins: {
    id: 'europe_origins',
    caption: 'BRITISH ISLES & FRANCE  ·  EUROPEAN ROOTS',
    mode: 'europe_uk',
    lonMin: -11.2,
    lonMax: 6.5,
    latMin: 43.2,
    latMax: 59.2,
    legendLines: ['johnson', 'evans', 'goodwin', 'young'],
    arcs: [
      { from: [-1.15, 46.16], to: [1.4, 51.2], color: C.johnson, curve: -0.18, dashed: true, arrow: true },
      { from: [1.4, 51.2], to: [-10.0, 47.4], color: C.johnson, curve: -0.09, dashed: true, arrow: true },
      { from: [-3.8, 52.3], to: [-10.2, 51.6], color: C.evans, curve: -0.1, dashed: true, arrow: true },
      { from: [-1.5, 52.6], to: [-10.0, 49.8], color: C.goodwin, curve: 0.08, dashed: true, arrow: true },
      { from: [-5.4, 55.3], to: [-10.4, 54.4], color: C.young, curve: -0.1, dashed: true, arrow: true },
    ],
    pins: [
      { lon: -4.2, lat: 56.2, label: 'Scotland & Ulster', sub: 'Young & Bailey (Young) · Hays (Evans)', dx: 12, dy: -6, anchor: 'start', color: C.young, color2: C.evans, ring: true },
      { lon: -3.7, lat: 52.3, label: 'Wales', sub: 'Evans (Evans) · Jarman (Goodwin)', dx: -14, dy: -12, anchor: 'end', color: C.evans, color2: C.goodwin, ring: true },
      { lon: -1.5, lat: 52.6, label: 'England', sub: 'Goodwin (Goodwin) · Hodges (Young)', dx: 12, dy: -8, anchor: 'start', color: C.goodwin, color2: C.young, ring: true },
      { lon: 1.4, lat: 51.2, label: 'Kent, England', sub: 'Brasseuir stop (Johnson)', dx: 12, dy: 8, anchor: 'start', color: C.johnson, ring: true },
      { lon: -1.15, lat: 46.16, label: 'France (La Rochelle)', sub: 'Brasseuir (Johnson)', dx: 12, dy: 4, anchor: 'start', color: C.johnson, ring: true },
    ],
  },

  colonial_maryland: {
    id: 'colonial_maryland',
    caption: 'CHESAPEAKE BAY  ·  COLONIAL MARYLAND (1659 TO 1753)',
    lonMin: -78.1,
    lonMax: -74.9,
    latMin: 37.8,
    latMax: 39.9,
    focalStates: ['MD'],
    stateLabels: ['VA', 'PA', 'DE'],
    legendLines: ['johnson', 'goodwin'],
    pins: [
      { lon: -76.38, lat: 39.42, label: 'Gunpowder River', sub: 'Tydings (Johnson)', dx: -14, dy: -6, anchor: 'end', color: C.johnson, ring: true },
      { lon: -76.55, lat: 38.8, label: 'Anne Arundel Co.', sub: 'Dowell (Johnson)', dx: -14, dy: -6, anchor: 'end', color: C.johnson, ring: true },
      { lon: -76.58, lat: 38.52, label: 'Calvert County', sub: 'Brashear (Johnson) · Jarman (Goodwin)', dx: -14, dy: 12, anchor: 'end', color: C.johnson, color2: C.goodwin, ring: true },
      { lon: -76.08, lat: 38.77, label: 'Eastern Shore', sub: 'Nicks (Johnson) · Jarman (Goodwin)', dx: 12, dy: 0, anchor: 'start', color: C.johnson, color2: C.goodwin, ring: true },
    ],
  },

  colonial_virginia: {
    id: 'colonial_virginia',
    caption: 'COLONIAL VIRGINIA  ·  PIEDMONT & TIDEWATER (1680 TO 1794)',
    lonMin: -81.8,
    lonMax: -75.6,
    latMin: 35.8,
    latMax: 39.5,
    focalStates: ['VA'],
    stateLabels: ['VA', 'NC', 'MD', 'WV'],
    legendLines: ['johnson', 'evans', 'young'],
    pins: [
      { lon: -77.35, lat: 38.03, label: 'Caroline Co.', sub: 'Rains (Evans)', dx: 12, dy: -6, anchor: 'start', color: C.evans, ring: true },
      { lon: -79.52, lat: 37.33, label: 'Bedford Co.', sub: 'Creasy & Dowdy (Johnson)', dx: -12, dy: -8, anchor: 'end', color: C.johnson, ring: true },
      { lon: -78.24, lat: 36.95, label: 'Lunenburg Co.', sub: 'Hodges & Echols (Young)', dx: 12, dy: 2, anchor: 'start', color: C.young, ring: true },
      { lon: -78.93, lat: 36.77, label: 'Halifax Co.', sub: 'Hodges & Moss (Young)', dx: 12, dy: 18, anchor: 'start', color: C.young, ring: true },
      { lon: -79.4, lat: 36.82, label: 'Pittsylvania Co.', sub: 'Hodges & Puckett (Young)', dx: -12, dy: 14, anchor: 'end', color: C.young, ring: true },
    ],
  },

  nc_regulators: {
    id: 'nc_regulators',
    caption: 'NORTH CAROLINA  ·  PIEDMONT & COASTAL PLAIN',
    lonMin: -82.4,
    lonMax: -76.2,
    latMin: 33.8,
    latMax: 37.2,
    focalStates: ['NC'],
    stateLabels: ['NC', 'VA', 'SC'],
    legendLines: ['johnson', 'evans', 'goodwin', 'young'],
    regions: [{ lon: -79.7, lat: 35.85, rx: 56, ry: 38, color: '#8C4D2D', label: 'Regulator backcountry', labelDx: 68, labelDy: 24 }],
    pins: [
      { lon: -79.79, lat: 36.1, label: 'Buffalo Creek', sub: 'Brashear (Johnson)', dx: -14, dy: -12, anchor: 'end', color: C.johnson },
      { lon: -79.52, lat: 36.02, label: 'Alamance Creek', sub: 'May 16, 1771', dx: 14, dy: -6, anchor: 'start', color: EVENT_MARKER_COLOR, r: 7, shape: 'diamond' },
      { lon: -79.81, lat: 35.71, label: 'Randolph Co.', sub: 'Rains & Hays (Evans)', dx: -14, dy: 14, anchor: 'end', color: C.evans },
      { lon: -80.42, lat: 34.98, label: 'Union & Anson Cos.', sub: 'Holley, Bennett & Stewart (Young)', dx: 12, dy: 16, anchor: 'start', color: C.young },
      { lon: -77.9, lat: 34.95, label: 'Duplin & Onslow', sub: 'Sewell & Jarman (Goodwin)', dx: 12, dy: -8, anchor: 'start', color: C.goodwin },
    ],
  },

  guilford_courthouse: {
    id: 'guilford_courthouse',
    caption: '1781 SOUTHERN CAMPAIGN  ·  GUILFORD COURT HOUSE',
    lonMin: -82.4,
    lonMax: -75.8,
    latMin: 35.15,
    latMax: 37.75,
    focalStates: ['NC', 'VA'],
    stateLabels: ['VA'],
    legendLines: ['evans', 'young'],
    arcs: [
      // Jesse Hodges (Maternal Young): Pittsylvania Co., VA -> Guilford Court House
      { from: [-79.4, 36.82], to: [-79.84, 36.13], color: C.young, curve: 0.28, dashed: true, arrow: true },
      // Anthony Rains (Paternal Evans): Randolph Co., NC -> north to Guilford Court House
      { from: [-79.81, 35.58], to: [-79.84, 36.13], color: C.evans, curve: -0.32, dashed: true, arrow: true },
      // Lord Cornwallis's British army (muted gray, not an ancestor line): Guilford -> Yorktown
      { from: [-79.84, 36.13], to: [-76.51, 37.23], color: '#6E6656', curve: -0.14, dashed: true, arrow: true, label: "Cornwallis's retreat", labelDy: -10 },
    ],
    pins: [
      { lon: -79.4, lat: 36.82, label: 'Pittsylvania Co., VA', sub: 'Jesse Hodges (Young)', dx: -14, dy: -8, anchor: 'end', color: C.young, ring: true },
      { lon: -79.72, lat: 36.31, label: 'Troublesome Iron Works', sub: 'Greene supply camp (Young)', dx: 14, dy: -4, anchor: 'start', color: C.young, r: 5, ring: true },
      { lon: -79.84, lat: 36.13, label: 'Guilford Court House', sub: 'March 15, 1781', dx: -16, dy: 4, anchor: 'end', color: EVENT_MARKER_COLOR, r: 7.5, shape: 'diamond' },
      { lon: -79.81, lat: 35.58, label: 'Randolph Co., NC', sub: 'Anthony Rains (Evans)', dx: 14, dy: 6, anchor: 'start', color: C.evans },
      { lon: -76.51, lat: 37.23, label: 'Yorktown, VA', sub: 'British surrender · Oct 1781', dx: -12, dy: -20, anchor: 'end', color: EVENT_MARKER_COLOR, muted: true, r: 6, shape: 'diamond' },
    ],
  },

  frontier_1812: {
    id: 'frontier_1812',
    caption: '1794 TO 1818  ·  ROANE COUNTY, HORSESHOE BEND & DECATUR COUNTY',
    lonMin: -89.5,
    lonMax: -82.6,
    latMin: 31.6,
    latMax: 37.2,
    focalStates: ['TN', 'AL'],
    stateLabels: ['MS', 'KY'],
    legendLines: ['johnson'],
    arcs: [
      {
        from: [-84.52, 35.86],
        to: [-85.74, 32.98],
        color: '#8C4D2D',
        curve: -0.18,
        dashed: true,
        arrow: true,
        label: 'Sgt. Joseph Adkisson · Creek War march (1814)',
        labelDx: 12,
        labelDy: 4,
        labelAnchor: 'start',
      },
      {
        from: [-84.52, 35.86],
        to: [-88.12, 35.61],
        color: C.johnson,
        curve: 0.16,
        dashed: true,
        arrow: true,
        label: 'After 1818 Chickasaw Cession',
        labelDy: -12,
      },
    ],
    pins: [
      { lon: -84.52, lat: 35.86, label: 'Roane County, TN', sub: 'Brashear & Adkisson (Johnson)', dx: 12, dy: -8, anchor: 'start', color: C.johnson },
      { lon: -85.74, lat: 32.98, label: 'Horseshoe Bend, AL', sub: 'Mar 27, 1814 · Red Stick Creeks defeated', dx: 14, dy: 4, anchor: 'start', color: EVENT_MARKER_COLOR, r: 7.5, shape: 'diamond' },
      { lon: -88.12, lat: 35.61, label: 'Decatur Co., TN', sub: 'Brashear & Adkisson (Johnson)', dx: 12, dy: 18, anchor: 'start', color: C.johnson },
    ],
  },

  slavery_1860: {
    id: 'slavery_1860',
    caption: '1860 CENSUS  ·  WEST TENNESSEE REGIONAL DIVIDE',
    lonMin: -90.8,
    lonMax: -86.6,
    latMin: 34.4,
    latMax: 36.8,
    focalStates: ['TN'],
    stateLabels: ['TN', 'MS', 'AR', 'KY'],
    legendLines: ['johnson', 'evans', 'goodwin', 'young'],
    regions: [
      { lon: -89.45, lat: 35.38, rx: 66, ry: 54, color: '#5A5346', label: 'Cotton plantation belt', labelDx: -16, labelDy: -64, labelAnchor: 'middle' },
      { lon: -88.36, lat: 35.46, rx: 64, ry: 54, color: C.johnson, label: 'Tennessee River counties', labelDx: 10, labelDy: -86, labelAnchor: 'middle' },
    ],
    pins: [
      { lon: -89.41, lat: 35.2, label: 'Fayette Co.', sub: '63.6% enslaved', dx: -14, dy: 12, anchor: 'end', color: '#5A5346' },
      { lon: -89.28, lat: 35.58, label: 'Haywood Co.', sub: '57.3% enslaved', dx: -14, dy: -6, anchor: 'end', color: '#5A5346' },
      { lon: -88.39, lat: 35.65, label: 'Henderson Co.', sub: '22.7% enslaved (Evans)', dx: 0, dy: -30, anchor: 'middle', color: C.evans },
      { lon: -88.12, lat: 35.61, label: 'Decatur Co.', sub: '12.5% enslaved (Johnson)', dx: 14, dy: 2, anchor: 'start', color: C.johnson },
      { lon: -88.56, lat: 35.18, label: 'McNairy Co.', sub: '12.9% enslaved (Goodwin & Young)', dx: 14, dy: 14, anchor: 'start', color: C.goodwin, color2: C.young },
    ],
  },

  secession_1861: {
    id: 'secession_1861',
    caption: 'JUNE 1861  ·  UNIONIST POCKET IN WEST TENNESSEE',
    lonMin: -90.6,
    lonMax: -86.2,
    latMin: 34.4,
    latMax: 36.9,
    focalStates: ['TN'],
    stateLabels: ['TN', 'MS', 'AL', 'KY', 'AR'],
    legendLines: ['johnson', 'evans', 'goodwin', 'young'],
    regions: [{ lon: -88.25, lat: 35.62, rx: 56, ry: 44, color: C.johnson }],
    pins: [
      { lon: -88.12, lat: 35.61, label: 'Decatur Co.', sub: '64.0% Unionist (Johnson)', dx: 12, dy: -6, anchor: 'start', color: C.johnson, ring: true },
      { lon: -88.39, lat: 35.65, label: 'Henderson Co.', sub: '55.9% Unionist (Evans)', dx: -14, dy: -12, anchor: 'end', color: C.evans, ring: true },
      { lon: -88.56, lat: 35.18, label: 'McNairy Co.', sub: 'Divided (Goodwin & Young)', dx: 14, dy: 12, anchor: 'start', color: C.goodwin, color2: C.young, ring: true },
      { lon: -90.05, lat: 35.15, label: 'Memphis', sub: 'Strongly Confederate', dx: 10, dy: 4, anchor: 'start', color: '#5A5346', muted: true },
    ],
  },

  civil_war_homefront: {
    id: 'civil_war_homefront',
    caption: '1862  ·  WEST TN HOMEFRONT & BATTLEFIELDS',
    lonMin: -89.8,
    lonMax: -87.0,
    latMin: 34.4,
    latMax: 36.4,
    focalStates: ['TN', 'MS'],
    stateLabels: ['TN', 'MS', 'AL'],
    legendLines: ['johnson', 'evans', 'goodwin', 'young'],
    pins: [
      { lon: -88.39, lat: 35.8, label: "Parker's Cross Roads", sub: 'Dec 31, 1862', dx: 14, dy: -10, anchor: 'start', color: EVENT_MARKER_COLOR, r: 7, shape: 'diamond' },
      { lon: -88.39, lat: 35.65, label: 'Henderson Co.', sub: 'Evans (Evans) · Holley & Moss (Young)', dx: -14, dy: 4, anchor: 'end', color: C.evans, color2: C.young },
      { lon: -88.12, lat: 35.61, label: 'Decatur Co.', sub: 'Creasy & Brasher (Johnson)', dx: 14, dy: 8, anchor: 'start', color: C.johnson },
      { lon: -88.56, lat: 35.18, label: 'McNairy Co.', sub: 'Sewell (Goodwin)', dx: -14, dy: -4, anchor: 'end', color: C.goodwin },
      { lon: -88.34, lat: 35.15, label: 'Battle of Shiloh', sub: 'April 6 to 7, 1862', dx: 14, dy: 2, anchor: 'start', color: EVENT_MARKER_COLOR, r: 7, shape: 'diamond' },
      { lon: -88.52, lat: 34.93, label: 'Corinth, MS', sub: 'Joseph Moss (Young)', dx: -14, dy: 14, anchor: 'end', color: C.young },
    ],
  },

  civic_arc: {
    id: 'civic_arc',
    caption: '1661 TO 1890s  ·  THREE CENTURIES OF CIVIC ROOTS',
    lonMin: -90.6,
    lonMax: -75.0,
    latMin: 33.4,
    latMax: 40.6,
    focalStates: ['MD', 'TN'],
    stateLabels: ['MD', 'VA', 'NC', 'TN', 'KY'],
    legendLines: ['johnson', 'young'],
    arcs: [
      { from: [-76.58, 38.52], to: [-84.52, 35.86], color: C.johnson, curve: -0.14, dashed: true, arrow: true },
      { from: [-84.52, 35.86], to: [-88.12, 35.61], color: C.johnson, curve: -0.12, dashed: true, arrow: true },
    ],
    pins: [
      { lon: -76.58, lat: 38.52, label: 'Calvert Co., MD', sub: 'Brasseuir (Johnson)', dx: -12, dy: -14, anchor: 'end', color: C.johnson, ring: true },
      { lon: -84.52, lat: 35.86, label: 'Roane Co., TN', sub: 'Brashears (Johnson)', dx: 0, dy: -26, anchor: 'middle', color: C.johnson, ring: true },
      { lon: -88.12, lat: 35.61, label: 'Decatur & Chester', sub: 'Brasher (Johnson) · Moss (Young)', dx: 10, dy: 24, anchor: 'start', color: C.johnson, color2: C.young, ring: true },
    ],
  },
};

const HEADING_MAP_RULES: Array<[RegExp, string]> = [
  [/overview of the lineage/i, 'west_tn'],
  [/french huguenot immigration/i, 'huguenot_france'],
  [/how far back each main line reaches/i, 'europe_origins'],
  [/colonial maryland planters/i, 'colonial_maryland'],
  [/colonial(?: and early)? virginia/i, 'colonial_virginia'],
  [/colonial north carolina|north carolina piedmont/i, 'nc_regulators'],
  [/guilford court house|american revolution/i, 'guilford_courthouse'],
  [/war of 1812/i, 'frontier_1812'],
  [/1860 west tennessee|regional context.*1860/i, 'slavery_1860'],
  [/unionist pocket|secession/i, 'secession_1861'],
  [/home front.*shiloh|parker's cross roads/i, 'civil_war_homefront'],
  [/^civic leadership$/i, 'civic_arc'],
];

export function matchHistoryInsetMapId(headingText: string): string | null {
  const clean = headingText.trim();
  for (const [re, id] of HEADING_MAP_RULES) {
    if (re.test(clean)) return id;
  }
  return null;
}
