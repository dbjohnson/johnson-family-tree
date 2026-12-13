import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { US_STATES_GEO } from '../../family-tree-app/src/lib/migration.ts';
import { EUROPE_COUNTRIES_GEO } from './europeGeo.ts';

const CARDS = path.join(import.meta.dirname, 'cards');

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================================
// COHESIVE 4-LINE COLOR PALETTE (used consistently on pills, card accents, maps)
// ============================================================================
export type LineKey = 'johnson' | 'evans' | 'goodwin' | 'young';

export const EVENT_MARKER_COLOR = '#3B3A37';

export const LINES: Record<
  LineKey,
  {
    label: string;
    short: string;
    pillBg: string;
    pillBorder: string;
    pillText: string;
    accent: string;
    mapColor: string;
    cardTint: string;
  }
> = {
  johnson: {
    label: 'PATERNAL · JOHNSON',
    short: 'Paternal Johnson',
    pillBg: '#1A362B',
    pillBorder: '#68C49C',
    pillText: '#BCF2DA',
    accent: '#56B38B',
    mapColor: '#2C5B46',
    cardTint: '#36161E',
  },
  evans: {
    label: 'PATERNAL · EVANS',
    short: 'Paternal Evans',
    pillBg: '#192F40',
    pillBorder: '#6CB5DF',
    pillText: '#C5E8FC',
    accent: '#58A4D1',
    mapColor: '#2B5B78',
    cardTint: '#2D1623',
  },
  goodwin: {
    label: 'MATERNAL · GOODWIN',
    short: 'Maternal Goodwin',
    pillBg: '#3A2C16',
    pillBorder: '#E5B75B',
    pillText: '#FCE5B2',
    accent: '#D9A648',
    mapColor: '#A6721B',
    cardTint: '#361D17',
  },
  young: {
    label: 'MATERNAL · YOUNG',
    short: 'Maternal Young',
    pillBg: '#3D201E',
    pillBorder: '#E38472',
    pillText: '#FCD5CD',
    accent: '#D47260',
    mapColor: '#9E3E31',
    cardTint: '#3D191B',
  },
};

function linePill(
  key: LineKey,
  x: number,
  y: number,
  customText?: string,
  compact = false,
  width?: number,
): string {
  const L = LINES[key];
  const txt = customText ?? L.label;
  const fsSize = compact ? 11.0 : 12.0;
  const h = compact ? 24 : 26;
  const charW = compact ? 9.0 : 9.8;
  const w = width ?? Math.round(txt.length * charW + 34);
  const dotR = compact ? 3.5 : 4;
  return `<g transform="translate(${x}, ${y})">
    <rect x="0" y="0" width="${w}" height="${h}" rx="${h / 2}" fill="${L.pillBg}" stroke="${L.pillBorder}" stroke-width="1.2"/>
    <circle cx="12" cy="${h / 2}" r="${dotR}" fill="${L.pillBorder}"/>
    <text x="22" y="${h / 2 + (compact ? 4 : 4.5)}" font-family="Noto Sans" font-size="${fsSize}" font-weight="700" letter-spacing="1.0" fill="${L.pillText}">${esc(txt)}</text>
  </g>`;
}

function lineLegendStrip(y = 874): string {
  const items: Array<{ key: LineKey; x: number; w: number }> = [
    { key: 'johnson', x: 256, w: 328 },
    { key: 'evans', x: 604, w: 328 },
    { key: 'goodwin', x: 952, w: 344 },
    { key: 'young', x: 1316, w: 348 },
  ];
  const subs: Record<LineKey, string> = {
    johnson: 'Johnson · Brashear · Creasy · Adkisson',
    evans: 'Evans · Rains · Hays · York',
    goodwin: 'Goodwin · Harwell · Jarman · Sewell · Bishop',
    young: 'Young · Bailey · Hodges · Echols · Moss',
  };
  return `<g transform="translate(0, ${y})">
    ${items
      .map(({ key, x, w }) => {
        const L = LINES[key];
        return `<rect x="${x}" y="0" width="${w}" height="46" rx="10" fill="${L.pillBg}" fill-opacity="0.88" stroke="${L.pillBorder}" stroke-opacity="0.6" stroke-width="1.2"/>
        <circle cx="${x + 18}" cy="17" r="4.5" fill="${L.pillBorder}"/>
        <text x="${x + 30}" y="21" font-family="Noto Sans" font-size="12" font-weight="700" letter-spacing="1.4" fill="${L.pillText}">${L.label}</text>
        <text x="${x + 18}" y="38" font-family="Noto Sans" font-size="11.5" fill="#D5D0C5">${esc(subs[key])}</text>`;
      })
      .join('\n')}
  </g>`;
}

// Western Europe & British Isles polygons live in ./europeGeo.ts (Natural Earth 1:50m)

interface MapPin {
  lon: number;
  lat: number;
  label: string;
  sub?: string | string[];
  dx?: number;
  dy?: number;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  color2?: string;
  colors?: string[];
  r?: number;
  ring?: boolean;
  muted?: boolean;
  shape?: 'circle' | 'diamond';
}

interface MapArc {
  from: [number, number];
  to: [number, number];
  color: string;
  colors?: string[];
  spread?: 'fan' | 'parallel';
  curve?: number;
  dashed?: boolean;
  arrow?: boolean;
  label?: string;
  labelDx?: number;
  labelDy?: number;
  labelAnchor?: 'start' | 'middle' | 'end';
}

interface MapRegion {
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

interface InsetMapSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  clipId: string;
  caption: string;
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
  mode?: 'us' | 'europe' | 'europe_uk';
  focalStates?: string[];
  stateLabels?: string[];
  pins: MapPin[];
  arcs?: MapArc[];
  regions?: MapRegion[];
  borderColor?: string;
}

function renderInsetMap(spec: InsetMapSpec): string {
  const { x, y, w, h, clipId, caption, lonMin, lonMax, latMin, latMax } = spec;
  const headerH = 44;
  const mapY = y + headerH;
  const mapH = h - headerH;
  const midLatRad = (((latMin + latMax) / 2) * Math.PI) / 180;
  const cosLat = Math.cos(midLatRad);

  const spanLon = (lonMax - lonMin) * cosLat;
  const spanLat = latMax - latMin;
  const scale = Math.min((w - 24) / spanLon, (mapH - 24) / spanLat);
  const cx = (lonMin + lonMax) / 2;
  const cy = (latMin + latMax) / 2;

  const proj = (lon: number, lat: number): [number, number] => {
    const px = x + w / 2 + (lon - cx) * cosLat * scale;
    const py = mapY + mapH / 2 - (lat - cy) * scale;
    return [Number(px.toFixed(1)), Number(py.toFixed(1))];
  };

  let polySvg = '';
  let stateLabelSvg = '';

  if (spec.mode === 'europe' || spec.mode === 'europe_uk') {
    polySvg = EUROPE_COUNTRIES_GEO.map((p) => {
      const d = p.rings
        .map((ring) =>
          ring
            .map(([lo, la], idx) => {
              const [px, py] = proj(lo, la);
              return `${idx === 0 ? 'M' : 'L'}${px},${py}`;
            })
            .join(' ') + ' Z',
        )
        .join(' ');
      const fill = p.focal ? '#EFE7D6' : '#E0D7C5';
      return `<path d="${d}" fill="${fill}" stroke="#9E937D" stroke-width="1.3" stroke-linejoin="round"/>`;
    }).join('\n');

    stateLabelSvg = EUROPE_COUNTRIES_GEO.filter(
      (p) =>
        p.label &&
        p.name &&
        (spec.mode !== 'europe_uk' || (p.id !== 'GB' && p.id !== 'IE' && p.id !== 'FR')) &&
        (spec.mode !== 'europe' || p.id !== 'IE'),
    )
      .map((p) => {
        const [lx, ly] = proj(p.label![0], p.label![1]);
        return `<text x="${lx}" y="${ly}" text-anchor="middle" font-family="Liberation Serif" font-size="14" font-weight="700" letter-spacing="2" fill="#746A57" opacity="0.68">${esc(p.name!)}</text>`;
      })
      .join('\n');

    const [ox, oy] = spec.mode === 'europe_uk' ? proj(-8.8, 48.8) : proj(-6.2, 46.8);
    stateLabelSvg += `\n<text x="${ox}" y="${oy}" text-anchor="middle" font-family="Liberation Serif" font-size="13" font-style="italic" letter-spacing="2" fill="#4D6660" opacity="0.78">ATLANTIC</text>`;
    stateLabelSvg += `\n<text x="${ox}" y="${oy + 17}" text-anchor="middle" font-family="Liberation Serif" font-size="13" font-style="italic" letter-spacing="2" fill="#4D6660" opacity="0.78">OCEAN</text>`;
  } else {
    const focal = new Set(spec.focalStates ?? []);
    const showLabels = new Set(spec.stateLabels ?? []);
    polySvg = US_STATES_GEO.map((st) => {
      const d = st.rings
        .map((ring) =>
          ring
            .map(([lo, la], idx) => {
              const [px, py] = proj(lo, la);
              return `${idx === 0 ? 'M' : 'L'}${px},${py}`;
            })
            .join(' ') + ' Z',
        )
        .join(' ');
      const fill = focal.has(st.abbr) ? '#EFE7D6' : '#E0D7C5';
      return `<path d="${d}" fill="${fill}" stroke="#9E937D" stroke-width="1.5" stroke-linejoin="round"/>`;
    }).join('\n');

    stateLabelSvg = US_STATES_GEO.filter((st) => st.label && showLabels.has(st.abbr))
      .map((st) => {
        const [lx, ly] = proj(st.label![0], st.label![1]);
        return `<text x="${lx}" y="${ly}" text-anchor="middle" font-family="Liberation Serif" font-size="15" font-weight="700" letter-spacing="2" fill="#7C725E" opacity="0.58">${st.abbr}</text>`;
      })
      .join('\n');
  }

  const regionsSvg = (spec.regions ?? [])
    .map((rg) => {
      const [rx, ry] = proj(rg.lon, rg.lat);
      const labelX = rx + (rg.labelDx ?? 0);
      const labelY = ry + (rg.labelDy ?? rg.ry + 16);
      const labelAnchor = rg.labelAnchor ?? 'start';
      const labelSvg = rg.label
        ? `<text x="${labelX}" y="${labelY}" text-anchor="${labelAnchor}" font-family="Liberation Serif" font-size="13" font-style="italic" font-weight="600" fill="${rg.color}" stroke="#EFE7D6" stroke-width="4" paint-order="stroke">${esc(rg.label)}</text>`
        : '';
      return `
        <ellipse cx="${rx}" cy="${ry}" rx="${rg.rx}" ry="${rg.ry}" fill="${rg.color}" fill-opacity="0.20" stroke="${rg.color}" stroke-opacity="0.55" stroke-width="1.5" stroke-dasharray="5 4"/>
        ${labelSvg}
      `;
    })
    .join('\n');

  // Pre-compute projected pin radii so arrowheads stop cleanly right outside each marker
  const projectedPins = spec.pins.map((pin) => {
    const [px, py] = proj(pin.lon, pin.lat);
    const r = pin.r ?? (pin.muted ? 4.5 : 6.5);
    const extra = pin.shape === 'diamond' ? 1.28 : 1;
    return { px, py, clearR: r * extra + 3.5 };
  });

  const arcsSvg = (spec.arcs ?? [])
    .map((a) => {
      const p1 = proj(a.from[0], a.from[1]);
      const p2 = proj(a.to[0], a.to[1]);
      const curve = a.curve ?? 0.14;
      const mx = (p1[0] + p2[0]) / 2;
      const my = (p1[1] + p2[1]) / 2;
      const dx = p2[0] - p1[0];
      const dy = p2[1] - p1[1];
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const cxp = mx + nx * curve * dist;
      const cyp = my + ny * curve * dist;

      // Check destination pin clearance
      const destPin = projectedPins.find((pp) => Math.hypot(pp.px - p2[0], pp.py - p2[1]) < 6);
      const destClear = destPin ? destPin.clearR + 3 : 4;

      const renderStrand = (
        sp1: [number, number],
        sc: [number, number],
        sp2: [number, number],
        strandColor: string,
        strokeW: number,
        dashAttr: string,
        arrowS: number,
      ): string => {
        const evalPoint = (t: number): [number, number] => [
          (1 - t) * (1 - t) * sp1[0] + 2 * (1 - t) * t * sc[0] + t * t * sp2[0],
          (1 - t) * (1 - t) * sp1[1] + 2 * (1 - t) * t * sc[1] + t * t * sp2[1],
        ];
        const evalTangent = (t: number): [number, number] => [
          2 * (1 - t) * (sc[0] - sp1[0]) + 2 * t * (sp2[0] - sc[0]),
          2 * (1 - t) * (sc[1] - sp1[1]) + 2 * t * (sp2[1] - sc[1]),
        ];

        const sDist = Math.hypot(sp2[0] - sp1[0], sp2[1] - sp1[1]) || 1;
        const arcLen = Math.hypot(sc[0] - sp1[0], sc[1] - sp1[1]) + Math.hypot(sp2[0] - sc[0], sp2[1] - sc[1]);
        const effLen = (sDist + arcLen) / 2;

        const tTip = a.arrow
          ? Math.max(0.58, Math.min(0.95, 1 - destClear / Math.max(effLen, 1)))
          : 1;
        const tLineEnd = a.arrow
          ? Math.max(0.45, tTip - (arrowS * 0.35) / Math.max(effLen, 1))
          : 1;

        const q1x = sp1[0] + (sc[0] - sp1[0]) * tLineEnd;
        const q1y = sp1[1] + (sc[1] - sp1[1]) * tLineEnd;
        const r1x = sc[0] + (sp2[0] - sc[0]) * tLineEnd;
        const r1y = sc[1] + (sp2[1] - sc[1]) * tLineEnd;
        const q2x = q1x + (r1x - q1x) * tLineEnd;
        const q2y = q1y + (r1y - q1y) * tLineEnd;
        const d = `M ${sp1[0].toFixed(1)},${sp1[1].toFixed(1)} Q ${q1x.toFixed(1)},${q1y.toFixed(1)} ${q2x.toFixed(1)},${q2y.toFixed(1)}`;

        let arrowSvg = '';
        if (a.arrow) {
          const [tipX, tipY] = evalPoint(tTip);
          const [tx, ty] = evalTangent(tTip);
          const ang = Math.atan2(ty, tx);
          const ax1 = tipX - arrowS * Math.cos(ang - 0.44);
          const ay1 = tipY - arrowS * Math.sin(ang - 0.44);
          const ax2 = tipX - arrowS * Math.cos(ang + 0.44);
          const ay2 = tipY - arrowS * Math.sin(ang + 0.44);
          const notchX = tipX - arrowS * 0.72 * Math.cos(ang);
          const notchY = tipY - arrowS * 0.72 * Math.sin(ang);
          const pts = `${tipX.toFixed(1)},${tipY.toFixed(1)} ${ax1.toFixed(1)},${ay1.toFixed(1)} ${notchX.toFixed(1)},${notchY.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}`;
          arrowSvg = `<polygon points="${pts}" fill="${strandColor}" stroke="#FAF6EE" stroke-width="1.6" stroke-linejoin="round" paint-order="stroke" opacity="0.96"/>`;
        }

        return `
          <path d="${d}" fill="none" stroke="${strandColor}" stroke-width="${(strokeW * 2.2).toFixed(1)}" stroke-opacity="0.12" stroke-linecap="round"/>
          <path d="${d}" fill="none" stroke="${strandColor}" stroke-width="${strokeW.toFixed(1)}" stroke-opacity="0.92"${dashAttr} stroke-linecap="round"/>
          ${arrowSvg}
        `;
      };

      const strandColors = a.colors && a.colors.length >= 2 ? a.colors : [a.color];
      let strandsSvg = '';
      if (strandColors.length === 1) {
        const dash = a.dashed ? ` stroke-dasharray="8 6"` : '';
        strandsSvg = renderStrand(p1, [cxp, cyp], p2, strandColors[0], 3.0, dash, 12);
      } else {
        const n = strandColors.length;
        const spreadMode = a.spread ?? (destPin ? 'parallel' : 'fan');
        const dash = a.dashed ? ` stroke-dasharray="7 5"` : '';
        strandsSvg = strandColors
          .map((col, idx) => {
            const k = idx - (n - 1) / 2;
            const off0 = spreadMode === 'fan' ? k * 2.4 : k * 3.8;
            const offM = spreadMode === 'fan' ? k * 5.6 : k * 3.8;
            const off1 = spreadMode === 'fan' ? k * 9.0 : k * 3.8;
            const sp1: [number, number] = [p1[0] + nx * off0, p1[1] + ny * off0];
            const sc: [number, number] = [cxp + nx * offM, cyp + ny * offM];
            const sp2: [number, number] = [p2[0] + nx * off1, p2[1] + ny * off1];
            return renderStrand(sp1, sc, sp2, col, 2.5, dash, 9.0);
          })
          .join('\n');
      }

      let labelSvg = '';
      if (a.label) {
        const midX = 0.25 * p1[0] + 0.5 * cxp + 0.25 * p2[0];
        const midY = 0.25 * p1[1] + 0.5 * cyp + 0.25 * p2[1];
        const lx = Number((midX + (a.labelDx ?? 0)).toFixed(1));
        const ly = Number((midY + (a.labelDy ?? -8)).toFixed(1));
        const la = a.labelAnchor ?? 'middle';
        labelSvg = `<text x="${lx}" y="${ly}" text-anchor="${la}" font-family="Liberation Serif" font-size="13" font-style="italic" font-weight="600" fill="${a.color}" stroke="#EFE7D6" stroke-width="4" paint-order="stroke">${esc(a.label)}</text>`;
      }

      return `${strandsSvg}\n${labelSvg}`;
    })
    .join('\n');

  const pinsSvg = spec.pins
    .map((pin) => {
      const [px, py] = proj(pin.lon, pin.lat);
      const col = pin.color ?? '#2C5B46';
      const col2 = pin.color2;
      const r = pin.r ?? (pin.muted ? 4.5 : 6.5);
      const dr = r * 1.28;
      const dx = pin.dx ?? 12;
      const dy = pin.dy ?? 4;
      const anchor = pin.anchor ?? 'start';
      const markerSvg =
        pin.shape === 'diamond'
          ? `<polygon points="${px},${(py - dr).toFixed(1)} ${(px + dr).toFixed(1)},${py} ${px},${(py + dr).toFixed(1)} ${(px - dr).toFixed(1)},${py}" fill="${EVENT_MARKER_COLOR}"/>`
          : pin.colors && pin.colors.length >= 2
            ? `${pin.colors
                .map((c, idx) => {
                  const n = pin.colors!.length;
                  const a0 = -Math.PI / 2 + (2 * Math.PI * idx) / n;
                  const a1 = -Math.PI / 2 + (2 * Math.PI * (idx + 1)) / n;
                  const x0 = px + r * Math.cos(a0);
                  const y0 = py + r * Math.sin(a0);
                  const x1 = px + r * Math.cos(a1);
                  const y1 = py + r * Math.sin(a1);
                  const large = a1 - a0 > Math.PI ? 1 : 0;
                  return `<path d="M ${px},${py} L ${x0.toFixed(2)},${y0.toFixed(2)} A ${r},${r} 0 ${large},1 ${x1.toFixed(2)},${y1.toFixed(2)} Z" fill="${c}"/>`;
                })
                .join('\n')}<circle cx="${px}" cy="${py}" r="${r}" fill="none" stroke="#FAF6EE" stroke-width="1.4"/>`
            : col2
              ? `<path d="M ${px},${(py - r).toFixed(1)} A ${r},${r} 0 0,0 ${px},${(py + r).toFixed(1)} Z" fill="${col}"/>
                 <path d="M ${px},${(py - r).toFixed(1)} A ${r},${r} 0 0,1 ${px},${(py + r).toFixed(1)} Z" fill="${col2}"/>`
              : `<circle cx="${px}" cy="${py}" r="${r}" fill="${col}"/>`;
      const fSize = pin.muted ? 13 : 15.5;
      const fWeight = pin.muted ? '600' : '700';
      const fFill = pin.muted ? '#5A5346' : '#1A211D';
      const subSvg = Array.isArray(pin.sub)
        ? pin.sub
            .map(
              (line, i) =>
                `<text x="${px + dx}" y="${py + dy + 17 + i * 15}" text-anchor="${anchor}" font-family="Liberation Serif" font-size="12.5" font-style="italic" fill="#464035" stroke="#EFE7D6" stroke-width="4" paint-order="stroke">${esc(line)}</text>`,
            )
            .join('\n')
        : pin.sub
          ? `<text x="${px + dx}" y="${py + dy + 17}" text-anchor="${anchor}" font-family="Liberation Serif" font-size="13" font-style="italic" fill="#464035" stroke="#EFE7D6" stroke-width="4" paint-order="stroke">${esc(pin.sub)}</text>`
          : '';
      return `
        ${markerSvg}
        <text x="${px + dx}" y="${py + dy}" text-anchor="${anchor}" font-family="Liberation Serif" font-size="${fSize}" font-weight="${fWeight}" fill="${fFill}" stroke="#EFE7D6" stroke-width="4.5" paint-order="stroke">${esc(pin.label)}</text>
        ${subSvg}
      `;
    })
    .join('\n');

  const compX = x + w - 34;
  const compY = y + h - 34;
  const borderCol = spec.borderColor ?? '#C9B382';

  const hasEventPins = spec.pins.some((p) => p.shape === 'diamond');
  const eventKeySvg = hasEventPins
    ? `<g transform="translate(${x + w - 78}, ${y + 23})">
        <polygon points="4,-5 9,0 4,5 -1,0" fill="${EVENT_MARKER_COLOR}" stroke="#D5D0C5" stroke-width="1.3"/>
        <text x="15" y="4" font-family="Noto Sans" font-size="12" font-weight="600" fill="#D5D0C5">Event</text>
      </g>`
    : '';

  return `
  <defs>
    <clipPath id="${clipId}">
      <rect x="${x}" y="${mapY}" width="${w}" height="${mapH}" rx="0"/>
    </clipPath>
    <clipPath id="${clipId}_outer">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/>
    </clipPath>
  </defs>
  <g clip-path="url(#${clipId}_outer)">
    <rect x="${x}" y="${y}" width="${w}" height="${headerH}" fill="#210F13"/>
    <text x="${x + 22}" y="${y + 28}" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.4" fill="#D5BA82">${esc(caption)}</text>
    ${eventKeySvg}
    <rect x="${x}" y="${mapY}" width="${w}" height="${mapH}" fill="#C8D6D0"/>
    <g clip-path="url(#${clipId})">
      ${polySvg}
      ${stateLabelSvg}
      ${regionsSvg}
      ${arcsSvg}
      ${pinsSvg}
      <g transform="translate(${compX}, ${compY})" opacity="0.62">
        <circle cx="0" cy="0" r="15" fill="#EFE7D6" fill-opacity="0.72" stroke="#7A705D" stroke-width="1"/>
        <polygon points="0,-11 3.2,0 0,3 -3.2,0" fill="#2C5B46"/>
        <polygon points="0,11 3.2,0 0,-3 -3.2,0" fill="#7A705D"/>
        <text x="0" y="-13" text-anchor="middle" font-family="Noto Sans" font-size="9" font-weight="700" fill="#2C5B46">N</text>
      </g>
    </g>
    <line x1="${x}" y1="${mapY}" x2="${x + w}" y2="${mapY}" stroke="${borderCol}" stroke-opacity="0.4" stroke-width="1.2"/>
  </g>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="none" stroke="${borderCol}" stroke-opacity="0.52" stroke-width="1.6"/>
  `;
}

function buildSplitCardSvg(opts: {
  bg?: string;
  tagColor?: string;
  tag: string;
  title: string;
  leftContent: string;
  map: InsetMapSpec;
  showLegend?: boolean;
}): string {
  const bg = opts.bg ?? '#241115';
  const tagCol = opts.tagColor ?? '#D5BA82';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="${bg}"/>
  <rect x="32" y="32" width="1856" height="1016" fill="none" stroke="#C9B382" stroke-opacity="0.34" stroke-width="1.5"/>
  <text x="960" y="106" text-anchor="middle" font-family="Noto Sans" font-size="18" font-weight="700" letter-spacing="5" fill="${tagCol}">${esc(opts.tag)}</text>
  <text x="960" y="164" text-anchor="middle" font-family="Liberation Serif" font-size="48" font-weight="700" fill="#FAF6EE">${esc(opts.title)}</text>
  ${opts.leftContent}
  ${renderInsetMap(opts.map)}
  ${opts.showLegend ? lineLegendStrip(866) : ''}
</svg>`;
}

// Left-accent stripe helper for cards
function accentBar(x: number, y: number, h: number, key: LineKey): string {
  return `<rect x="${x}" y="${y}" width="6" height="${h}" rx="3" fill="${LINES[key].pillBorder}"/>`;
}

function multiAccentBar(x: number, y: number, h: number, keys: LineKey[], clipId: string): string {
  const segH = h / keys.length;
  return `<defs><clipPath id="${clipId}"><rect x="${x}" y="${y}" width="6" height="${h}" rx="3"/></clipPath></defs><g clip-path="url(#${clipId})">${keys
    .map(
      (k, i) =>
        `<rect x="${x}" y="${(y + i * segH).toFixed(1)}" width="6" height="${(segH + 0.5).toFixed(1)}" fill="${LINES[k].pillBorder}"/>`,
    )
    .join('')}</g>`;
}

const ALL_CARDS: Array<{ name: string; svg: string }> = [
  {
    name: 'title_card',
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#241115"/>
  <rect x="44" y="44" width="1832" height="992" fill="none" stroke="#C9B382" stroke-opacity="0.42" stroke-width="2"/>
  <rect x="58" y="58" width="1804" height="964" fill="none" stroke="#C9B382" stroke-opacity="0.22"/>
  <image x="138" y="125" width="578" height="790" xlink:href="data:image/jpeg;base64,${fs.readFileSync(path.join(CARDS, '../../media/Brashear Family Bible.jpg')).toString('base64')}"/>
  <text x="427" y="957" text-anchor="middle" font-family="Noto Sans" font-size="25" fill="#DFD5C0">Births in the Brashear family Bible</text>
  <g text-anchor="middle">
    <text x="1280" y="322" font-family="Noto Sans" font-size="21" letter-spacing="5" fill="#D5BA82">FROM THE JOHNSON FAMILY ARCHIVE</text>
    <line x1="1060" y1="365" x2="1500" y2="365" stroke="#C9B382" stroke-opacity="0.55"/>
    <text x="1280" y="500" font-family="Liberation Serif" font-size="101" font-weight="700" fill="#FAF6EE">The Johnson</text>
    <text x="1280" y="610" font-family="Liberation Serif" font-size="101" font-weight="700" fill="#FAF6EE">Family History</text>
    <text x="1280" y="702" font-family="Liberation Serif" font-size="39" font-style="italic" fill="#DFD5C0">Eleven generations before Jay and Linda</text>
    <text x="1280" y="787" font-family="Noto Sans" font-size="23" letter-spacing="5" fill="#C9B382">1620  ·  2026</text>
  </g>
</svg>`,
  },
  // ==========================================================================
  // 0. OVERVIEW CARD (introduces the 4-line color legend right at the start!)
  // ==========================================================================
  {
    name: 'overview_card',
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#241115"/>
  <rect x="32" y="32" width="1856" height="1016" fill="none" stroke="#C9B382" stroke-opacity="0.32" stroke-width="1.5"/>
  <text x="960" y="108" text-anchor="middle" font-family="Noto Sans" font-size="18" font-weight="700" letter-spacing="5" fill="#D5BA82">DOCUMENTARY OVERVIEW  |  FOUR ACTS ACROSS 350 YEARS</text>
  <text x="960" y="166" text-anchor="middle" font-family="Liberation Serif" font-size="48" font-weight="700" fill="#FAF6EE">Eleven generations before Jay and Linda Johnson</text>
  <line x1="560" y1="196" x2="1360" y2="196" stroke="#C9B382" stroke-opacity="0.4" stroke-width="1.4"/>

  <g transform="translate(120, 224)">
    <rect x="0" y="0" width="800" height="270" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.4" stroke-width="1.3"/>
    <text x="36" y="50" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="3" fill="#D5BA82">ACT I  ·  1620 TO 1783</text>
    <text x="36" y="94" font-family="Liberation Serif" font-size="31" font-weight="700" fill="#FAF6EE">European Roots, Colonies &amp; Revolution</text>
    <text x="36" y="142" font-family="Noto Sans" font-size="20" fill="#E2DCD0">Maryland land grants and Virginia wills</text>
    <text x="36" y="174" font-family="Noto Sans" font-size="20" fill="#E2DCD0">help trace the early families. Seven people in the tree</text>
    <text x="36" y="206" font-family="Noto Sans" font-size="20" fill="#C9C3B6">supported the Revolution at home or in the field.</text>

    <rect x="880" y="0" width="800" height="270" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.4" stroke-width="1.3"/>
    <text x="916" y="50" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="3" fill="#D5BA82">ACT II  ·  1794 TO 1850</text>
    <text x="916" y="94" font-family="Liberation Serif" font-size="31" font-weight="700" fill="#FAF6EE">Across the Mountains to West Tennessee</text>
    <text x="916" y="142" font-family="Noto Sans" font-size="20" fill="#E2DCD0">After the 1818 Chickasaw cession, families moved west</text>
    <text x="916" y="174" font-family="Noto Sans" font-size="20" fill="#E2DCD0">to farms near the Tennessee River. Their descendants</text>
    <text x="916" y="206" font-family="Noto Sans" font-size="20" fill="#C9C3B6">lived in Decatur, Henderson, McNairy and Chester counties.</text>

    <rect x="0" y="300" width="800" height="270" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.4" stroke-width="1.3"/>
    <text x="36" y="350" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="3" fill="#D5BA82">ACT III  ·  1850 TO 1865</text>
    <text x="36" y="394" font-family="Liberation Serif" font-size="31" font-weight="700" fill="#FAF6EE">Slavery, Secession &amp; Civil War</text>
    <text x="36" y="442" font-family="Noto Sans" font-size="20" fill="#E2DCD0">Wills name Bango, Beck and Moll. A family biography</text>
    <text x="36" y="474" font-family="Noto Sans" font-size="20" fill="#E2DCD0">recalls Bill. During the Civil War, Union soldier Wiley</text>
    <text x="36" y="506" font-family="Noto Sans" font-size="20" fill="#C9C3B6">Evans became a prisoner at Andersonville.</text>

    <rect x="880" y="300" width="800" height="270" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.4" stroke-width="1.3"/>
    <text x="916" y="350" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="3" fill="#D5BA82">ACT IV  ·  1865 TO 2026</text>
    <text x="916" y="394" font-family="Liberation Serif" font-size="31" font-weight="700" fill="#FAF6EE">Civic Life, Naming Customs &amp; Living Voices</text>
    <text x="916" y="442" font-family="Noto Sans" font-size="20" fill="#E2DCD0">County founders, possible presidential namesakes,</text>
    <text x="916" y="474" font-family="Noto Sans" font-size="20" fill="#E2DCD0">middle-name traditions, six faiths, and the June 2002</text>
    <text x="916" y="506" font-family="Noto Sans" font-size="20" fill="#C9C3B6">recorded memories of Mamaw Lucille and Grandma Maye.</text>
  </g>

  <text x="960" y="838" text-anchor="middle" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="3" fill="#D5BA82">COLOR KEY  ·  FOUR MAIN GRANDPARENT LINES FOLLOWED THROUGHOUT</text>
  ${lineLegendStrip(854)}
</svg>`,
  },

  // ==========================================================================
  // 1. WEST TENNESSEE CROSSROADS & PEDIGREE COLLAPSE (with inset map + pills)
  // ==========================================================================
  {
    name: 'west_tn_pedigree_card',
    svg: buildSplitCardSvg({
      tag: 'CONVERGENCE  |  FOUR NEIGHBORING COUNTIES',
      title: 'West Tennessee Crossroads & Pedigree Collapse',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="332" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.38" stroke-width="1.3"/>
        <text x="34" y="44" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">THE FOUR CORE COUNTIES</text>
        <text x="34" y="84" font-family="Liberation Serif" font-size="29" font-weight="700" fill="#FAF6EE">Where All Four Main Lines Met</text>
        ${linePill('johnson', 34, 108, 'PATERNAL · JOHNSON', true)}
        <text x="248" y="126" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0"><tspan font-weight="700" fill="#F2E4C6">Decatur Co.:</tspan> Johnson, Creasy, Brashear, Adkisson</text>
        ${linePill('evans', 34, 152, 'PATERNAL · EVANS', true)}
        <text x="248" y="170" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0"><tspan font-weight="700" fill="#F2E4C6">Henderson Co.:</tspan> Evans, Rains, Hays, York</text>
        ${linePill('goodwin', 34, 196, 'MATERNAL · GOODWIN', true)}
        <text x="248" y="214" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0"><tspan font-weight="700" fill="#F2E4C6">Chester &amp; McNairy:</tspan> Goodwin, Harwell, Sewell, Bishop, McCollum</text>
        ${linePill('young', 34, 240, 'MATERNAL · YOUNG', true)}
        <text x="248" y="258" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0"><tspan font-weight="700" fill="#F2E4C6">Chester &amp; McNairy:</tspan> Young, Bailey, Hodges, Moss</text>
        <text x="34" y="308" font-family="Liberation Serif" font-size="19" font-style="italic" fill="#D5C8AE">Nearly every line settled within thirty miles along the western Tennessee River valley.</text>

        <rect x="0" y="352" width="980" height="282" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.38" stroke-width="1.3"/>
        <text x="34" y="396" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">TWO DOCUMENTED PEDIGREE COLLAPSES</text>
        ${accentBar(20, 418, 86, 'johnson')}
        ${linePill('johnson', 42, 418, 'PATERNAL · JOHNSON', true)}
        <text x="256" y="438" font-family="Liberation Serif" font-size="23.5" font-weight="700" fill="#F2E4C6">1. Dual Descent from Benois Brasseuir</text>
        <text x="42" y="476" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0">Two separate Decatur County branches (Brashear &amp; Adkisson) trace back to Benois Brasseuir.</text>
        <line x1="34" y1="518" x2="946" y2="518" stroke="#C9B382" stroke-opacity="0.28" stroke-width="1.1"/>
        ${accentBar(20, 534, 84, 'evans')}
        ${linePill('evans', 42, 534, 'PATERNAL · EVANS', true)}
        <text x="240" y="554" font-family="Liberation Serif" font-size="23.5" font-weight="700" fill="#F2E4C6">2. Dual Descent from Anthony Rains &amp; Edmond Hays</text>
        <text x="42" y="592" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0">Intermarriage among Decatur and Henderson County neighbors links the family twice to both veterans.</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_wtn_ped',
        caption: 'WEST TENNESSEE  |  FOUR CORE COUNTIES',
        lonMin: -90.6, lonMax: -86.2, latMin: 34.4, latMax: 36.9,
        focalStates: ['TN'],
        stateLabels: ['TN', 'MS', 'AL', 'KY', 'AR'],
        pins: [
          { lon: -88.12, lat: 35.61, label: 'Decatur Co.', sub: 'Paternal Johnson', dx: 12, dy: -6, anchor: 'start', color: LINES.johnson.mapColor },
          { lon: -88.39, lat: 35.65, label: 'Henderson Co.', sub: 'Paternal Evans', dx: -14, dy: -16, anchor: 'end', color: LINES.evans.mapColor },
          { lon: -88.62, lat: 35.44, label: 'Chester Co.', sub: 'Maternal Goodwin', dx: -14, dy: 6, anchor: 'end', color: LINES.goodwin.mapColor },
          { lon: -88.56, lat: 35.18, label: 'McNairy Co.', sub: 'Maternal Young', dx: 12, dy: 14, anchor: 'start', color: LINES.young.mapColor },
          { lon: -90.05, lat: 35.15, label: 'Memphis', dx: 10, dy: 4, anchor: 'start', color: '#6E6656', muted: true },
          { lon: -86.78, lat: 36.16, label: 'Nashville', dx: -10, dy: -8, anchor: 'end', color: '#6E6656', muted: true },
        ],
      },
    }),
  },

  // ==========================================================================
  // 2. HUGUENOT CONTEXT CARD (Paternal Johnson Sage-Green Accented!)
  // ==========================================================================
  {
    name: 'huguenot_context_card',
    svg: buildSplitCardSvg({
      tag: 'ACT I  |  SEVENTEENTH-CENTURY FRANCE',
      title: 'Why the Huguenots Fled Europe',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="364" rx="14" fill="#31171D" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.45" stroke-width="1.4"/>
        ${accentBar(0, 14, 336, 'johnson')}
        <text x="34" y="48" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">THE HUGUENOT CRISIS</text>
        ${linePill('johnson', 708, 26)}
        <text x="34" y="90" font-family="Liberation Serif" font-size="30" font-weight="700" fill="#FAF6EE">From Fragile Truce to Crown Siege</text>
        <text x="34" y="140" font-family="Noto Sans" font-size="20" fill="#E2DCD0"><tspan font-weight="700" fill="#E8D8B3">1598 Edict of Nantes:</tspan> Granted French Calvinist Protestants limited</text>
        <text x="34" y="168" font-family="Noto Sans" font-size="20" fill="#C9C3B6">freedom of worship and fortified refuge towns inside Catholic France.</text>
        <text x="34" y="218" font-family="Noto Sans" font-size="20" fill="#E2DCD0"><tspan font-weight="700" fill="#E8D8B3">1627 to 1628 Siege of La Rochelle:</tspan> King Louis XIII and Cardinal Richelieu</text>
        <text x="34" y="246" font-family="Noto Sans" font-size="20" fill="#C9C3B6">starved out the Protestant port, stripping Huguenot political protections.</text>
        <text x="34" y="296" font-family="Noto Sans" font-size="20" fill="#E2DCD0"><tspan font-weight="700" fill="#E8D8B3">European Exodus:</tspan> Royal pressure, restrictions on worship, and fears of</text>
        <text x="34" y="324" font-family="Noto Sans" font-size="20" fill="#C9C3B6">forced conversion drove thousands of Huguenots to England, Holland, and America.</text>

        <rect x="0" y="388" width="980" height="246" rx="14" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.55" stroke-width="1.4"/>
        ${accentBar(0, 402, 218, 'johnson')}
        <text x="34" y="434" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="${LINES.johnson.pillText}">ATLANTIC SANCTUARY</text>
        <text x="34" y="476" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">Benois Brasseuir (about 1620 to 1663)</text>
        <text x="34" y="524" font-family="Noto Sans" font-size="19.5" fill="#E2DCD0">•  Born in France about 1620; genealogies place him and Mary in Kent.</text>
        <text x="34" y="562" font-family="Noto Sans" font-size="19.5" fill="#E2DCD0">•  Crossed to Nansemond County, Virginia (1640s); moved to Calvert County, MD (1658).</text>
        <text x="34" y="600" font-family="Liberation Serif" font-size="20" font-style="italic" fill="#F2E4C6">Granted denization by Governor Charles Calvert in 1662; served as county magistrate.</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_huguenot_eu',
        caption: 'WESTERN EUROPE  |  HUGUENOT FLIGHT (1620s TO 1640s)',
        mode: 'europe',
        lonMin: -8.5, lonMax: 9.2, latMin: 42.2, latMax: 54.4,
        borderColor: LINES.johnson.pillBorder,
        arcs: [
          { from: [-1.15, 46.16], to: [1.4, 51.35], color: LINES.johnson.mapColor, curve: -0.22, dashed: true, arrow: true },
          { from: [1.4, 51.35], to: [-7.4, 49.3], color: LINES.johnson.mapColor, curve: -0.14, dashed: true, arrow: true },
          { from: [-1.15, 46.16], to: [4.9, 52.37], color: '#6E6656', curve: 0.08, dashed: true, arrow: true },
        ],
        pins: [
          { lon: -1.15, lat: 46.16, label: 'La Rochelle', sub: 'Siege 1627 to 1628', dx: 12, dy: 6, anchor: 'start', color: EVENT_MARKER_COLOR, r: 7.5, shape: 'diamond' },
          { lon: -1.55, lat: 47.22, label: 'Nantes', sub: '1598 Edict', dx: -12, dy: -22, anchor: 'end', color: EVENT_MARKER_COLOR, shape: 'diamond' },
          { lon: 2.35, lat: 48.86, label: 'Paris', dx: 10, dy: 4, anchor: 'start', color: '#6E6656', muted: true },
          { lon: 1.4, lat: 51.35, label: 'Kent, England', sub: 'Isle of Thanet · Brasseuir', dx: 14, dy: 22, anchor: 'start', color: LINES.johnson.mapColor, ring: true },
          { lon: 4.9, lat: 52.37, label: 'Dutch Republic', dx: 10, dy: -4, anchor: 'start', color: '#6E6656', muted: true },
          { lon: -7.4, lat: 49.3, label: 'To Virginia & Maryland', sub: 'Brasseuir (Johnson)', dx: 6, dy: 24, anchor: 'start', color: LINES.johnson.mapColor, ring: true },
        ],
      },
    }),
  },

  // ==========================================================================
  // 2C. BRITISH ISLES ORIGINS (English, Welsh, Scottish & Ulster Scots)
  // ==========================================================================
  {
    name: 'british_origins_card',
    svg: buildSplitCardSvg({
      tag: 'ACT I  |  BRITISH ISLES ORIGINS',
      title: 'English, Welsh, Scottish & Ulster Scots Roots',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="270" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.42" stroke-width="1.3"/>
        <text x="34" y="42" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">CROWN SUBJECTS &amp; PRIMARY ATLANTIC LINKS</text>
        <text x="34" y="82" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">Why British Trails Start at the Colonial Coast</text>
        <text x="34" y="122" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0">British subjects needed no Crown naturalization decree like French-born colonists,</text>
        <text x="34" y="148" font-family="Noto Sans" font-size="18.5" fill="#C9C3B6">and few early ship lists survived. Records begin at colonial ports:</text>
        <text x="34" y="188" font-family="Noto Sans" font-size="18" fill="#E2DCD0">•  <tspan font-weight="700" fill="#F2E4C6">1659 Maryland Indenture:</tspan> Richard Tydings claimed 50 acres after servitude.</text>
        <text x="34" y="218" font-family="Noto Sans" font-size="18" fill="#E2DCD0">•  <tspan font-weight="700" fill="#F2E4C6">Clues:</tspan> Mary Richford may be Benois's wife. Daniel McCollum came from Scotland.</text>
        <text x="34" y="248" font-family="Noto Sans" font-size="18" fill="#E2DCD0">•  <tspan font-weight="700" fill="#F2E4C6">Early Chesapeake Parishes:</tspan> Jarman, Jones, Meade, Nicks &amp; Price in 1600s MD.</text>

        <rect x="0" y="292" width="980" height="342" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.42" stroke-width="1.3"/>
        <text x="34" y="334" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">THREE BRITISH ISLES STREAMS ACROSS ALL FOUR LINES</text>

        ${multiAccentBar(22, 354, 74, ['johnson', 'evans', 'goodwin', 'young'], 'bar_eng_4')}
        <text x="44" y="376" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#FAF6EE">English Colonists  (All Four Lines)</text>
        <text x="44" y="406" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Largest Tidewater &amp; Chesapeake group: Adkisson, Bennett, Creasy, Dowell, Echols,</text>
        <text x="44" y="428" font-family="Noto Sans" font-size="17" fill="#C9C3B6">Goodwin, Harwell, Hodges, Holley, Jackson, Moss, Nicks, Rains, Sewell, Thrasher, Tydings.</text>

        <line x1="34" y1="444" x2="946" y2="444" stroke="#C9B382" stroke-opacity="0.24" stroke-width="1"/>
        ${multiAccentBar(22, 458, 62, ['evans', 'goodwin', 'johnson'], 'bar_wal_3')}
        <text x="44" y="480" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#FAF6EE">Welsh Colonists  (Evans, Goodwin &amp; Johnson)</text>
        <text x="44" y="510" font-family="Noto Sans" font-size="17.5" fill="#E2DCD0">Chesapeake &amp; Carolina lines: Edwards, Evans, Jarman, Jones, Morgan &amp; Price.</text>

        <line x1="34" y1="534" x2="946" y2="534" stroke="#C9B382" stroke-opacity="0.24" stroke-width="1"/>
        ${multiAccentBar(22, 548, 70, ['johnson', 'evans', 'goodwin', 'young'], 'bar_sco_4')}
        <text x="44" y="570" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#FAF6EE">Scottish &amp; Ulster Scots  (All Four Lines)</text>
        <text x="44" y="600" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Backcountry Presbyterians: Bailey, Burns, Graham, Hays, McCollum, Orr, Ross, Stewart &amp; Young.</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_british_origins',
        caption: 'BRITISH ISLES  |  THREE COLONIAL STREAMS',
        mode: 'europe_uk',
        lonMin: -11.4, lonMax: 4.8, latMin: 48.0, latMax: 59.4,
        arcs: [
          {
            from: [-4.9, 55.3],
            to: [-10.7, 54.8],
            color: LINES.young.mapColor,
            colors: [LINES.johnson.mapColor, LINES.evans.mapColor, LINES.goodwin.mapColor, LINES.young.mapColor],
            curve: -0.09,
            dashed: true,
            arrow: true,
          },
          {
            from: [-3.7, 52.3],
            to: [-10.6, 51.8],
            color: LINES.evans.mapColor,
            colors: [LINES.evans.mapColor, LINES.goodwin.mapColor, LINES.johnson.mapColor],
            curve: -0.08,
            dashed: true,
            arrow: true,
          },
          {
            from: [-1.5, 52.2],
            to: [-10.5, 49.6],
            color: LINES.goodwin.mapColor,
            colors: [LINES.johnson.mapColor, LINES.evans.mapColor, LINES.goodwin.mapColor, LINES.young.mapColor],
            curve: 0.10,
            dashed: true,
            arrow: true,
          },
        ],
        pins: [
          {
            lon: -4.9,
            lat: 55.3,
            label: 'Scotland & Ulster',
            sub: ['Bailey · Burns · Graham · Hays', 'McCollum · Orr · Ross · Stewart · Young'],
            dx: 16,
            dy: -18,
            anchor: 'start',
            colors: [LINES.johnson.mapColor, LINES.evans.mapColor, LINES.goodwin.mapColor, LINES.young.mapColor],
            r: 7.5,
          },
          {
            lon: -3.7,
            lat: 52.3,
            label: 'Wales',
            sub: ['Edwards · Evans · Jarman', 'Jones · Morgan · Price'],
            dx: -14,
            dy: -34,
            anchor: 'end',
            colors: [LINES.evans.mapColor, LINES.goodwin.mapColor, LINES.johnson.mapColor],
            r: 7.5,
          },
          {
            lon: -1.5,
            lat: 52.2,
            label: 'England',
            sub: [
              'Adkisson · Bennett · Creasy · Dowell',
              'Echols · Goodwin · Harwell · Hodges',
              'Holley · Jackson · Moss · Nicks',
              'Rains · Sewell · Thrasher · Tydings',
            ],
            dx: 22,
            dy: -16,
            anchor: 'start',
            colors: [LINES.johnson.mapColor, LINES.evans.mapColor, LINES.goodwin.mapColor, LINES.young.mapColor],
            r: 7.5,
          },
        ],
      },
    }),
  },

  // ==========================================================================
  // 2C-B. HISTORICAL FORCES DRIVING BRITISH ISLES MIGRATIONS
  // ==========================================================================
  {
    name: 'british_push_factors_card',
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#241115"/>
  <rect x="32" y="32" width="1856" height="1016" fill="none" stroke="#C9B382" stroke-opacity="0.34" stroke-width="1.5"/>
  <text x="960" y="106" text-anchor="middle" font-family="Noto Sans" font-size="18" font-weight="700" letter-spacing="5" fill="#D5BA82">ACT I  |  HISTORICAL PUSH FORCES (1620s TO 1775)</text>
  <text x="960" y="164" text-anchor="middle" font-family="Liberation Serif" font-size="48" font-weight="700" fill="#FAF6EE">Why Families Left England, Wales, Scotland &amp; Ulster</text>

  <!-- Column 1: England -->
  <g transform="translate(96, 214)">
    <rect x="0" y="0" width="556" height="634" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.45" stroke-width="1.4"/>
    <defs><clipPath id="top_eng_4"><rect x="18" y="0" width="520" height="6" rx="3"/></clipPath></defs>
    <g clip-path="url(#top_eng_4)">
      <rect x="18" y="0" width="131" height="6" fill="${LINES.johnson.pillBorder}"/>
      <rect x="148" y="0" width="131" height="6" fill="${LINES.evans.pillBorder}"/>
      <rect x="278" y="0" width="131" height="6" fill="${LINES.goodwin.pillBorder}"/>
      <rect x="408" y="0" width="131" height="6" fill="${LINES.young.pillBorder}"/>
    </g>
    <text x="32" y="46" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.4" fill="#D5BA82">1620s TO 1730s  ·  ALL FOUR LINES</text>
    <text x="32" y="88" font-family="Liberation Serif" font-size="32" font-weight="700" fill="#FAF6EE">England</text>
    <line x1="32" y1="108" x2="524" y2="108" stroke="#C9B382" stroke-opacity="0.28" stroke-width="1.1"/>

    <text x="32" y="150" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#F2E4C6">Enclosure &amp; Stagnant Wages</text>
    <text x="32" y="180" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Population growth outpaced rural work as landlords</text>
    <text x="32" y="205" font-family="Noto Sans" font-size="17" fill="#E2DCD0">enclosed common pastures for commercial grazing,</text>
    <text x="32" y="230" font-family="Noto Sans" font-size="17" fill="#C9C3B6">displacing cottagers and younger sons.</text>

    <line x1="32" y1="258" x2="524" y2="258" stroke="#C9B382" stroke-opacity="0.20" stroke-width="1"/>
    <text x="32" y="298" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#F2E4C6">Tobacco &amp; Indentured Passage</text>
    <text x="32" y="328" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Chesapeake labor shortages and 50-acre headrights</text>
    <text x="32" y="353" font-family="Noto Sans" font-size="17" fill="#E2DCD0">financed passage for workers trading 4 to 7 years</text>
    <text x="32" y="378" font-family="Noto Sans" font-size="17" fill="#C9C3B6">of labor for land (as Richard Tydings did in 1659).</text>

    <line x1="32" y1="406" x2="524" y2="406" stroke="#C9B382" stroke-opacity="0.20" stroke-width="1"/>
    <text x="32" y="446" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#F2E4C6">Civil War &amp; Restoration</text>
    <text x="32" y="476" font-family="Noto Sans" font-size="17" fill="#E2DCD0">The English Civil Wars (1642 to 1651) and 1660</text>
    <text x="32" y="501" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Restoration displaced Royalists and dissenters alike,</text>
    <text x="32" y="526" font-family="Noto Sans" font-size="17" fill="#C9C3B6">driving minorities toward Maryland toleration.</text>
  </g>

  <!-- Column 2: Wales -->
  <g transform="translate(682, 214)">
    <rect x="0" y="0" width="556" height="634" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.45" stroke-width="1.4"/>
    <defs><clipPath id="top_wal_3"><rect x="18" y="0" width="520" height="6" rx="3"/></clipPath></defs>
    <g clip-path="url(#top_wal_3)">
      <rect x="18" y="0" width="174" height="6" fill="${LINES.evans.pillBorder}"/>
      <rect x="191" y="0" width="174" height="6" fill="${LINES.goodwin.pillBorder}"/>
      <rect x="364" y="0" width="175" height="6" fill="${LINES.johnson.pillBorder}"/>
    </g>
    <text x="32" y="46" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.4" fill="#D5BA82">1660s TO 1760s  ·  EVANS, GOODWIN &amp; JOHNSON</text>
    <text x="32" y="88" font-family="Liberation Serif" font-size="32" font-weight="700" fill="#FAF6EE">Wales</text>
    <line x1="32" y1="108" x2="524" y2="108" stroke="#C9B382" stroke-opacity="0.28" stroke-width="1.1"/>

    <text x="32" y="150" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#F2E4C6">Anglican Penal Laws</text>
    <text x="32" y="180" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Post-1660 laws fined, jailed, and barred Quakers</text>
    <text x="32" y="205" font-family="Noto Sans" font-size="17" fill="#E2DCD0">and Baptists from public life while forcing tithes</text>
    <text x="32" y="230" font-family="Noto Sans" font-size="17" fill="#C9C3B6">to the Church of England, spurring group exits.</text>

    <line x1="32" y1="258" x2="524" y2="258" stroke="#C9B382" stroke-opacity="0.20" stroke-width="1"/>
    <text x="32" y="298" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#F2E4C6">Primogeniture &amp; Hill Farms</text>
    <text x="32" y="328" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Shifting from divided inheritances to English</text>
    <text x="32" y="353" font-family="Noto Sans" font-size="17" fill="#E2DCD0">primogeniture concentrated steep Welsh estates,</text>
    <text x="32" y="378" font-family="Noto Sans" font-size="17" fill="#C9C3B6">leaving younger sons and artisans without land.</text>

    <line x1="32" y1="406" x2="524" y2="406" stroke="#C9B382" stroke-opacity="0.20" stroke-width="1"/>
    <text x="32" y="446" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#F2E4C6">Penn's 1682 Welsh Tract</text>
    <text x="32" y="476" font-family="Noto Sans" font-size="17" fill="#E2DCD0">A 40,000-acre Pennsylvania grant drew Welsh</text>
    <text x="32" y="501" font-family="Noto Sans" font-size="17" fill="#E2DCD0">congregations who later expanded south through</text>
    <text x="32" y="526" font-family="Noto Sans" font-size="17" fill="#C9C3B6">Delaware into Maryland and the Carolina valleys.</text>
  </g>

  <!-- Column 3: Scotland & Ulster -->
  <g transform="translate(1268, 214)">
    <rect x="0" y="0" width="556" height="634" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.45" stroke-width="1.4"/>
    <defs><clipPath id="top_sco_4"><rect x="18" y="0" width="520" height="6" rx="3"/></clipPath></defs>
    <g clip-path="url(#top_sco_4)">
      <rect x="18" y="0" width="131" height="6" fill="${LINES.johnson.pillBorder}"/>
      <rect x="148" y="0" width="131" height="6" fill="${LINES.evans.pillBorder}"/>
      <rect x="278" y="0" width="131" height="6" fill="${LINES.goodwin.pillBorder}"/>
      <rect x="408" y="0" width="131" height="6" fill="${LINES.young.pillBorder}"/>
    </g>
    <text x="32" y="46" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.4" fill="#D5BA82">1717 TO 1775  ·  ALL FOUR LINES</text>
    <text x="32" y="88" font-family="Liberation Serif" font-size="32" font-weight="700" fill="#FAF6EE">Scotland &amp; Ulster</text>
    <line x1="32" y1="108" x2="524" y2="108" stroke="#C9B382" stroke-opacity="0.28" stroke-width="1.1"/>

    <text x="32" y="150" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#F2E4C6">Expiring Leases &amp; Rack-Rents</text>
    <text x="32" y="180" font-family="Noto Sans" font-size="17" fill="#E2DCD0">When 1600s Ulster Plantation leases expired after</text>
    <text x="32" y="205" font-family="Noto Sans" font-size="17" fill="#E2DCD0">1717, landlords doubled and tripled rents, pushing</text>
    <text x="32" y="230" font-family="Noto Sans" font-size="17" fill="#C9C3B6">Scottish Presbyterian tenants off their farms.</text>

    <line x1="32" y1="258" x2="524" y2="258" stroke="#C9B382" stroke-opacity="0.20" stroke-width="1"/>
    <text x="32" y="298" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#F2E4C6">Woolens Act &amp; Famines</text>
    <text x="32" y="328" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Britain's 1699 Woolens Act banned Irish wool</text>
    <text x="32" y="353" font-family="Noto Sans" font-size="17" fill="#E2DCD0">exports, while severe droughts and crop failures</text>
    <text x="32" y="378" font-family="Noto Sans" font-size="17" fill="#C9C3B6">in 1717, 1727, and 1740 sparked mass exits.</text>

    <line x1="32" y1="406" x2="524" y2="406" stroke="#C9B382" stroke-opacity="0.20" stroke-width="1"/>
    <text x="32" y="446" font-family="Liberation Serif" font-size="22" font-weight="700" fill="#F2E4C6">1704 Test Act &amp; Clearances</text>
    <text x="32" y="476" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Ulster laws barred Presbyterians from office and</text>
    <text x="32" y="501" font-family="Noto Sans" font-size="17" fill="#E2DCD0">levied Anglican tithes, while Lowland consolidation</text>
    <text x="32" y="526" font-family="Noto Sans" font-size="17" fill="#C9C3B6">and breakup of Highland clan lands after 1745.</text>
  </g>
</svg>`,
  },

  // ==========================================================================
  // 2D. COLONIAL SETTLEMENT TRENDS ACROSS EUROPEAN GROUPS
  // ==========================================================================
  {
    name: 'settlement_trends_card',
    svg: buildSplitCardSvg({
      tag: 'ACT I  |  COLONIAL SETTLEMENT TRENDS',
      title: 'How Four European Waves Settled the South',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="145" rx="12" fill="#31171D" stroke="#C9B382" stroke-opacity="0.48" stroke-width="1.3"/>
        ${multiAccentBar(0, 10, 125, ['johnson', 'evans', 'goodwin', 'young'], 'bar_st_eng')}
        <text x="28" y="34" font-family="Noto Sans" font-size="13.5" font-weight="700" letter-spacing="2.2" fill="#D5BA82">1620s TO 1730s  ·  CHESAPEAKE &amp; TIDEWATER  ·  ALL FOUR LINES</text>
        <text x="28" y="68" font-family="Liberation Serif" font-size="24" font-weight="700" fill="#FAF6EE">English Planters &amp; Indentured Servants</text>
        <text x="28" y="100" font-family="Noto Sans" font-size="17.5" fill="#E2DCD0">Half to two-thirds arrived under 4-to-7-year indentures for tobacco creeks in MD &amp; VA.</text>
        <text x="28" y="126" font-family="Noto Sans" font-size="17.5" fill="#C9C3B6">Soil exhaustion pushed younger families inland to Southside Virginia &amp; coastal NC.</text>

        <rect x="0" y="163" width="980" height="145" rx="12" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.52" stroke-width="1.3"/>
        ${accentBar(0, 173, 125, 'johnson')}
        <text x="28" y="197" font-family="Noto Sans" font-size="13.5" font-weight="700" letter-spacing="2.2" fill="${LINES.johnson.pillText}">1620s TO 1700s  ·  TOLERANT CHESAPEAKE ENCLAVES  ·  JOHNSON</text>
        <text x="28" y="231" font-family="Liberation Serif" font-size="24" font-weight="700" fill="#FAF6EE">French Huguenot Exiles</text>
        <text x="28" y="263" font-family="Noto Sans" font-size="17.5" fill="#E2DCD0">Fled via England &amp; Holland for Maryland and Virginia; required Crown denization.</text>
        <text x="28" y="289" font-family="Noto Sans" font-size="17.5" fill="#C9C3B6">Anglicized names (Brasseuir to Brashear) and intermarried within two or three generations.</text>

        <rect x="0" y="326" width="980" height="145" rx="12" fill="#31171D" stroke="#C9B382" stroke-opacity="0.48" stroke-width="1.3"/>
        ${multiAccentBar(0, 336, 125, ['evans', 'goodwin', 'johnson'], 'bar_st_wal')}
        <text x="28" y="360" font-family="Noto Sans" font-size="13.5" font-weight="700" letter-spacing="2.2" fill="#D5BA82">1660s TO 1760s  ·  CHESAPEAKE, WELSH TRACT &amp; CAROLINAS  ·  3 LINES</text>
        <text x="28" y="394" font-family="Liberation Serif" font-size="24" font-weight="700" fill="#FAF6EE">Welsh Planters &amp; Dissenting Communities</text>
        <text x="28" y="426" font-family="Noto Sans" font-size="17.5" fill="#E2DCD0">Settled early Maryland parishes, Pennsylvania's Welsh Tract, and the Cape Fear &amp; Pee Dee.</text>
        <text x="28" y="452" font-family="Noto Sans" font-size="17.5" fill="#C9C3B6">Artisans, smallholders, and Baptist or Quaker churches blended rapidly into NC counties.</text>

        <rect x="0" y="489" width="980" height="145" rx="12" fill="#31171D" stroke="#C9B382" stroke-opacity="0.48" stroke-width="1.3"/>
        ${multiAccentBar(0, 499, 125, ['johnson', 'evans', 'goodwin', 'young'], 'bar_st_sco')}
        <text x="28" y="523" font-family="Noto Sans" font-size="13.5" font-weight="700" letter-spacing="2.2" fill="#D5BA82">1717 TO 1775  ·  GREAT WAGON ROAD &amp; BACKCOUNTRY  ·  ALL FOUR LINES</text>
        <text x="28" y="557" font-family="Liberation Serif" font-size="24" font-weight="700" fill="#FAF6EE">Scottish &amp; Ulster Scots (Scots-Irish) Wave</text>
        <text x="28" y="589" font-family="Noto Sans" font-size="17.5" fill="#E2DCD0">200,000+ entered via Philadelphia &amp; Charleston, bypassing the crowded Tidewater coast.</text>
        <text x="28" y="615" font-family="Noto Sans" font-size="17.5" fill="#C9C3B6">Mixed grain &amp; livestock farms, Presbyterian kin networks, and Carolina Regulator politics.</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_settlement_trends',
        caption: 'COLONIAL CORRIDORS  |  FUSING IN THE CAROLINA PIEDMONT',
        lonMin: -85.0, lonMax: -73.2, latMin: 31.8, latMax: 41.2,
        focalStates: ['MD', 'VA', 'NC', 'SC', 'PA'],
        stateLabels: ['PA', 'MD', 'VA', 'NC', 'SC', 'GA'],
        arcs: [
          { from: [-75.16, 39.95], to: [-78.90, 38.45], color: LINES.young.mapColor, colors: [LINES.young.mapColor, LINES.evans.mapColor, LINES.johnson.mapColor], spread: 'parallel', curve: -0.14, dashed: true, arrow: true },
          { from: [-78.90, 38.45], to: [-79.95, 35.85], color: LINES.young.mapColor, colors: [LINES.young.mapColor, LINES.evans.mapColor, LINES.johnson.mapColor], spread: 'parallel', curve: -0.10, dashed: true, arrow: true },
          { from: [-76.55, 38.60], to: [-79.95, 35.85], color: LINES.johnson.mapColor, colors: [LINES.johnson.mapColor, LINES.evans.mapColor], spread: 'parallel', curve: 0.14, dashed: true, arrow: true },
          { from: [-76.55, 38.60], to: [-77.85, 34.95], color: LINES.goodwin.mapColor, curve: 0.16, dashed: true, arrow: true },
          { from: [-79.93, 32.78], to: [-81.65, 34.35], color: LINES.evans.mapColor, colors: [LINES.evans.mapColor, LINES.young.mapColor], spread: 'parallel', curve: -0.14, dashed: true, arrow: true },
        ],
        pins: [
          { lon: -75.16, lat: 39.95, label: 'Philadelphia', sub: 'Ulster Scots & Welsh', dx: -12, dy: -12, anchor: 'end', colors: [LINES.young.mapColor, LINES.evans.mapColor, LINES.johnson.mapColor], r: 7 },
          { lon: -76.55, lat: 38.60, label: 'Chesapeake Bay', sub: 'English & Huguenots', dx: 12, dy: 4, anchor: 'start', colors: [LINES.johnson.mapColor, LINES.evans.mapColor, LINES.goodwin.mapColor], r: 7 },
          { lon: -78.90, lat: 38.45, label: 'Shenandoah Valley', sub: 'Great Wagon Road', dx: -12, dy: -8, anchor: 'end', colors: [LINES.young.mapColor, LINES.evans.mapColor, LINES.johnson.mapColor], r: 6.5 },
          { lon: -79.95, lat: 35.85, label: 'Carolina Piedmont', sub: 'All 4 waves converge', dx: -14, dy: -6, anchor: 'end', colors: [LINES.goodwin.mapColor, LINES.johnson.mapColor, LINES.evans.mapColor, LINES.young.mapColor], r: 7.5 },
          { lon: -77.85, lat: 34.95, label: 'Coastal NC', sub: 'English & Welsh planters', dx: 12, dy: 6, anchor: 'start', color: LINES.goodwin.mapColor, r: 7 },
          { lon: -81.65, lat: 34.35, label: 'Interior SC', sub: 'Scottish, Ulster Scots & Welsh', dx: -12, dy: -4, anchor: 'end', colors: [LINES.evans.mapColor, LINES.young.mapColor], r: 7 },
          { lon: -79.93, lat: 32.78, label: 'Charleston', sub: 'Scottish, Ulster Scots & Welsh', dx: 12, dy: 4, anchor: 'start', colors: [LINES.evans.mapColor, LINES.young.mapColor], r: 7 },
        ],
      },
    }),
  },

  // ==========================================================================
  // 3. COLONIAL MARYLAND PLANTERS (Paternal Johnson + Maternal Goodwin pills!)
  // ==========================================================================
  {
    name: 'md_planters_card',
    svg: buildSplitCardSvg({
      tag: 'COLONIAL MARYLAND  |  1659 TO 1753',
      title: 'Four More Ancestral Lines Along the Chesapeake',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="304" rx="14" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.5" stroke-width="1.3"/>
        ${accentBar(0, 12, 280, 'johnson')}
        <text x="34" y="44" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">ANNE ARUNDEL &amp; CALVERT COUNTIES</text>
        ${linePill('johnson', 708, 22)}
        <text x="34" y="84" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">Richard Tydings &amp; Philip Dowell</text>
        <text x="34" y="130" font-family="Noto Sans" font-size="19" fill="#E2DCD0">•  1659: Richard Tydings claimed 50 acres in Anne Arundel County after servitude.</text>
        <text x="34" y="166" font-family="Noto Sans" font-size="19" fill="#E2DCD0">•  Built a 500-acre estate along Maryland's Gunpowder River.</text>
        <text x="34" y="202" font-family="Noto Sans" font-size="19" fill="#E2DCD0">•  1702: Mary Tydings married Philip Dowell at Old Herring Creek Church.</text>
        <text x="34" y="252" font-family="Liberation Serif" font-size="20" font-style="italic" fill="#F2E4C6">Daughter Charity Dowell married Robert C. Brashears in 1728,</text>
        <text x="34" y="280" font-family="Liberation Serif" font-size="20" font-style="italic" fill="#F2E4C6">uniting the Tydings, Dowell, and Brashear lines.</text>

        <rect x="0" y="328" width="980" height="306" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.4" stroke-width="1.3"/>
        <text x="34" y="372" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">CALVERT COUNTY &amp; EASTERN SHORE</text>
        <text x="34" y="412" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">Jones, Nicks, Price, Jarman &amp; Meade</text>
        ${linePill('johnson', 34, 434, 'PATERNAL · JOHNSON', true)}
        <text x="248" y="452" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0">William Jones (Calvert Co.) &amp; George Blake Nicks / Phoebe Price (Talbot Co.)</text>
        ${linePill('goodwin', 34, 480, 'MATERNAL · GOODWIN', true)}
        <text x="248" y="498" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0">Robert Jarman &amp; Mary Meade (Calvert &amp; Queen Anne's Counties to NC)</text>
        <text x="34" y="556" font-family="Liberation Serif" font-size="20" font-style="italic" fill="#F2E4C6">For nearly ninety years (1658 to the 1740s), these five Maryland lines raised</text>
        <text x="34" y="586" font-family="Liberation Serif" font-size="20" font-style="italic" fill="#F2E4C6">tobacco along the Chesapeake until depleted soils pushed younger families south.</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_md_ches',
        caption: 'CHESAPEAKE BAY  |  COLONIAL MARYLAND (1659 TO 1753)',
        lonMin: -78.1, lonMax: -74.9, latMin: 37.8, latMax: 39.9,
        focalStates: ['MD'],
        stateLabels: ['VA', 'PA', 'DE'],
        pins: [
          { lon: -76.38, lat: 39.42, label: 'Gunpowder River', sub: 'Tydings (Johnson)', dx: -14, dy: -6, anchor: 'end', color: LINES.johnson.mapColor, ring: true },
          { lon: -76.55, lat: 38.80, label: 'Anne Arundel Co.', sub: 'Dowell (Johnson)', dx: -14, dy: -6, anchor: 'end', color: LINES.johnson.mapColor },
          { lon: -76.58, lat: 38.52, label: 'Calvert County', sub: 'Brashear (Johnson) · Jarman (Goodwin)', dx: -14, dy: 12, anchor: 'end', color: LINES.johnson.mapColor, color2: LINES.goodwin.mapColor, ring: true },
          { lon: -76.08, lat: 38.77, label: 'Eastern Shore', sub: 'Nicks (Johnson) · Jarman (Goodwin)', dx: 12, dy: 0, anchor: 'start', color: LINES.johnson.mapColor, color2: LINES.goodwin.mapColor, ring: true },
        ],
      },
    }),
  },

  // ==========================================================================
  // 4. COLONIAL VIRGINIA ROOTS (Young, Johnson, Goodwin, Evans color-coded!)
  // ==========================================================================
  {
    name: 'virginia_roots_card',
    svg: buildSplitCardSvg({
      tag: 'COLONIAL VIRGINIA  |  1680 TO 1845',
      title: 'Seven Ancestral Branches Across Virginia',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="176" rx="14" fill="${LINES.young.cardTint}" stroke="${LINES.young.pillBorder}" stroke-opacity="0.5" stroke-width="1.3"/>
        ${accentBar(0, 12, 152, 'young')}
        <text x="34" y="38" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">LUNENBURG &amp; HALIFAX COUNTIES</text>
        ${linePill('young', 728, 18)}
        <text x="34" y="76" font-family="Liberation Serif" font-size="27" font-weight="700" fill="#FAF6EE">James Hodges &amp; Martha Echols</text>
        <text x="34" y="116" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0">Patented creek-bottom tobacco and grain tracts along Childrey and Bradley</text>
        <text x="34" y="144" font-family="Noto Sans" font-size="18.5" fill="#C9C3B6">Creeks (1748 tithe list); lore recalls Mary Collins's passage paid in tobacco.</text>

        <rect x="0" y="192" width="980" height="176" rx="14" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.5" stroke-width="1.3"/>
        ${accentBar(0, 204, 152, 'johnson')}
        <text x="34" y="230" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">BLUE RIDGE FOOTHILLS · BEDFORD COUNTY</text>
        ${linePill('johnson', 708, 210)}
        <text x="34" y="268" font-family="Liberation Serif" font-size="27" font-weight="700" fill="#FAF6EE">John Creasy &amp; William Dowdy</text>
        <text x="34" y="308" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0">Farmed adjoining Goose Creek smallholdings for three generations (1735 to</text>
        <text x="34" y="336" font-family="Noto Sans" font-size="18.5" fill="#C9C3B6">1830), raising corn, grain, and livestock before moving west to Tennessee.</text>

        <rect x="0" y="384" width="980" height="250" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.4" stroke-width="1.3"/>
        <text x="34" y="420" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">BRUNSWICK, DINWIDDIE, CAROLINE, HALIFAX &amp; PITTSYLVANIA</text>
        <text x="34" y="454" font-family="Liberation Serif" font-size="26" font-weight="700" fill="#FAF6EE">Harwell, Jackson, Rains, Adkisson, Moss &amp; Puckett</text>
        ${linePill('goodwin', 34, 472, 'MATERNAL · GOODWIN', true)}
        <text x="248" y="489" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Ambrose Jackson (1745 will) &amp; Samuel "Little Sam" Harwell (Brunswick/Dinwiddie)</text>
        ${linePill('evans', 34, 512, 'PATERNAL · EVANS', true)}
        <text x="248" y="529" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Henry &amp; Anthony Rains (Caroline County to Piedmont North Carolina)</text>
        ${linePill('johnson', 34, 552, 'PATERNAL · JOHNSON', true)}
        <text x="248" y="569" font-family="Noto Sans" font-size="17" fill="#E2DCD0">David &amp; Joseph Adkisson (Halifax County to Roane County, Tennessee)</text>
        ${linePill('young', 34, 592, 'MATERNAL · YOUNG', true)}
        <text x="248" y="609" font-family="Noto Sans" font-size="17" fill="#C9C3B6">Moss &amp; Puckett yeoman farms across Halifax &amp; Pittsylvania Counties</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_va_roots',
        caption: 'COLONIAL VIRGINIA  |  PIEDMONT & TIDEWATER',
        lonMin: -81.8, lonMax: -75.0, latMin: 35.8, latMax: 39.5,
        focalStates: ['VA'],
        stateLabels: ['VA', 'NC', 'MD', 'WV'],
        pins: [
          { lon: -77.35, lat: 38.03, label: 'Caroline Co.', sub: 'Rains (Evans)', dx: 12, dy: -6, anchor: 'start', color: LINES.evans.mapColor, ring: true },
          { lon: -79.52, lat: 37.33, label: 'Bedford Co.', sub: 'Creasy & Dowdy (Johnson)', dx: -12, dy: -8, anchor: 'end', color: LINES.johnson.mapColor, ring: true },
          { lon: -78.24, lat: 36.95, label: 'Lunenburg Co.', sub: 'Hodges & Echols (Young)', dx: 0, dy: -28, anchor: 'middle', color: LINES.young.mapColor },
          { lon: -77.84, lat: 36.77, label: 'Brunswick & Dinwiddie', sub: 'Harwell & Jackson (Goodwin)', dx: 14, dy: 4, anchor: 'start', color: LINES.goodwin.mapColor },
          { lon: -78.93, lat: 36.77, label: 'Halifax Co.', sub: ['Hodges & Moss (Young)', 'Adkisson (Johnson)'], dx: -24, dy: 40, anchor: 'middle', color: LINES.young.mapColor, color2: LINES.johnson.mapColor },
          { lon: -79.40, lat: 36.82, label: 'Pittsylvania Co.', sub: 'Hodges & Puckett (Young)', dx: -14, dy: 4, anchor: 'end', color: LINES.young.mapColor, ring: true },
        ],
      },
    }),
  },

  // ==========================================================================
  // 5. NC REGULATORS & BUFFALO CREEK (color-coded!)
  // ==========================================================================
  {
    name: 'nc_regulators_card',
    svg: buildSplitCardSvg({
      tag: 'NORTH CAROLINA PIEDMONT  |  1746 TO 1775',
      title: 'Buffalo Creek & the War of the Regulation',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="314" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.48" stroke-width="1.3"/>
        ${multiAccentBar(0, 12, 290, ['johnson', 'evans', 'goodwin', 'young'], 'bar_nc_4')}
        <text x="34" y="44" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">GUILFORD, RANDOLPH &amp; COASTAL PLAIN</text>
        <text x="34" y="84" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">Settling the Carolina Frontier</text>
        <text x="34" y="130" font-family="Noto Sans" font-size="19" fill="#E2DCD0"><tspan font-weight="700" fill="#F2E4C6">1746:</tspan> Robert C. Brashears &amp; Charity Dowell settle Buffalo Creek.</text>
        <text x="34" y="166" font-family="Noto Sans" font-size="19" fill="#E2DCD0"><tspan font-weight="700" fill="#F2E4C6">1756:</tspan> Co-founders of Buffalo Presbyterian Church; Grant #171 (1760).</text>
        <line x1="34" y1="192" x2="946" y2="192" stroke="#C9B382" stroke-opacity="0.22" stroke-width="1"/>
        <g transform="translate(34, 212)">
          ${linePill('johnson', 0, 0, 'JOHNSON', true, 98)}
          <text x="114" y="17.5" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Brashear · Nicks · Austin</text>
          ${linePill('evans', 488, 0, 'EVANS', true, 80)}
          <text x="584" y="17.5" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Rains · Hays</text>
        </g>
        <g transform="translate(34, 252)">
          ${linePill('goodwin', 0, 0, 'GOODWIN', true, 98)}
          <text x="114" y="17.5" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Harwell · Sewell · Jarman · McCollum · Rogers</text>
          ${linePill('young', 488, 0, 'YOUNG', true, 80)}
          <text x="584" y="17.5" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Holley · Bennett · Stewart</text>
        </g>

        <rect x="0" y="338" width="980" height="296" rx="14" fill="#231D18" stroke="#D5BA82" stroke-opacity="0.45" stroke-width="1.3"/>
        <text x="34" y="382" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.5" fill="#D5BA82">MAY 16, 1771  ·  ORANGE &amp; GUILFORD COUNTIES</text>
        <text x="34" y="422" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">The Battle of Alamance</text>
        <text x="34" y="468" font-family="Noto Sans" font-size="19" fill="#E2DCD0">Backcountry farmers organized as "Regulators" to protest corrupt</text>
        <text x="34" y="498" font-family="Noto Sans" font-size="19" fill="#E2DCD0">royal tax collectors and excessive colonial court fees.</text>
        <text x="34" y="542" font-family="Noto Sans" font-size="19" fill="#E2DCD0">Governor Tryon defeated 2,000 Regulators at Alamance Creek, just</text>
        <text x="34" y="572" font-family="Noto Sans" font-size="19" fill="#E2DCD0">miles from the Brashear farms on Buffalo Creek.</text>
        <text x="34" y="612" font-family="Liberation Serif" font-size="19" font-style="italic" fill="#F2E4C6">Four years later, the same Piedmont backcountry became a Revolutionary proving ground.</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_nc_reg',
        caption: 'NORTH CAROLINA  |  PIEDMONT & COASTAL PLAIN',
        lonMin: -82.4, lonMax: -76.2, latMin: 33.8, latMax: 37.2,
        focalStates: ['NC'],
        stateLabels: ['NC', 'SC'],
        regions: [{ lon: -79.7, lat: 35.85, rx: 60, ry: 42, color: '#8C4D2D', label: 'Regulator backcountry', labelDx: 72, labelDy: 24 }],
        pins: [
          { lon: -79.79, lat: 36.10, label: 'Buffalo Creek', sub: 'Brashear & Nicks (Johnson)', dx: -14, dy: -12, anchor: 'end', color: LINES.johnson.mapColor },
          { lon: -79.52, lat: 36.02, label: 'Alamance Creek', sub: 'May 16, 1771', dx: 14, dy: -6, anchor: 'start', color: EVENT_MARKER_COLOR, r: 7.5, shape: 'diamond' },
          { lon: -79.81, lat: 35.71, label: 'Randolph Co.', sub: 'Rains & Hays (Evans)', dx: -14, dy: 14, anchor: 'end', color: LINES.evans.mapColor },
          { lon: -80.42, lat: 34.98, label: 'Union & Anson Cos.', sub: ['Holley, Bennett & Stewart (Young)', 'Austin (Johnson)'], dx: 12, dy: 18, anchor: 'start', color: LINES.young.mapColor, color2: LINES.johnson.mapColor },
          { lon: -77.90, lat: 34.95, label: 'Duplin & Onslow', sub: 'Sewell & Jarman (Goodwin)', dx: 12, dy: -8, anchor: 'start', color: LINES.goodwin.mapColor },
        ],
      },
    }),
  },

  // ==========================================================================
  // 6. REVOLUTIONARY WAR ROSTER (all 7 documented direct ancestors, color-coded!)
  // ==========================================================================
  {
    name: 'revolution_roster',
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#241115"/>
  <rect x="32" y="32" width="1856" height="1016" fill="none" stroke="#C9B382" stroke-opacity="0.34" stroke-width="1.5"/>
  <text x="960" y="98" text-anchor="middle" font-family="Noto Sans" font-size="18" font-weight="700" letter-spacing="5" fill="#D5BA82">THE AMERICAN REVOLUTION  |  1775 TO 1783</text>
  <text x="960" y="152" text-anchor="middle" font-family="Liberation Serif" font-size="45" font-weight="700" fill="#FAF6EE">Seven people in the tree who supported the Revolution</text>
  <text x="960" y="190" text-anchor="middle" font-family="Liberation Serif" font-size="22" font-style="italic" fill="#D5C8AE">The link to Daniel McCollum and Mary Thrasher through Nancy rests on indirect evidence.</text>

  <g transform="translate(110, 218)">
    <!-- Jesse Hodges: Maternal Young -->
    <rect x="0" y="0" width="820" height="156" rx="14" fill="${LINES.young.cardTint}" stroke="${LINES.young.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
    ${accentBar(0, 10, 136, 'young')}
    ${linePill('young', 30, 14)}
    <text x="292" y="32" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">LINDA'S 5TH GREAT-GRANDFATHER · DAR #A056171</text>
    <text x="30" y="72" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Jesse Hodges (1754 to 1842)</text>
    <text x="30" y="104" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Virginia Militia · Gen. Nathanael Greene's Southern Army</text>
    <text x="30" y="132" font-family="Noto Sans" font-size="16" fill="#C9C3B6">Volunteered in October 1780. Drove a supply wagon during the campaign.</text>

    <!-- Anthony Rains: Paternal Evans -->
    <rect x="880" y="0" width="820" height="156" rx="14" fill="${LINES.evans.cardTint}" stroke="${LINES.evans.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
    ${accentBar(880, 10, 136, 'evans')}
    ${linePill('evans', 910, 14)}
    <text x="1168" y="32" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">JAY'S DOUBLE LINE · 1835 NC PENSION ROLL</text>
    <text x="910" y="72" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Anthony Rains (1757 to 1837)</text>
    <text x="910" y="104" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Private, North Carolina Militia &amp; Continental Line</text>
    <text x="910" y="132" font-family="Noto Sans" font-size="16" fill="#C9C3B6">Served in the Guilford Court House campaign in March 1781.</text>

    <!-- Edmond Hays: Paternal Evans -->
    <rect x="0" y="172" width="820" height="156" rx="14" fill="${LINES.evans.cardTint}" stroke="${LINES.evans.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
    ${accentBar(0, 182, 136, 'evans')}
    ${linePill('evans', 30, 186)}
    <text x="288" y="204" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">JAY'S DOUBLE LINE · 1835 NC PENSION ROLL</text>
    <text x="30" y="244" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Edmond Hays (1760 to 1856)</text>
    <text x="30" y="276" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Private, South Carolina Militia (Old Ninety-Six District)</text>
    <text x="30" y="304" font-family="Noto Sans" font-size="16" fill="#C9C3B6">Later settled beside Anthony Rains in Randolph County, NC.</text>

    <!-- Samuel Sewell: Maternal Goodwin -->
    <rect x="880" y="172" width="820" height="156" rx="14" fill="${LINES.goodwin.cardTint}" stroke="${LINES.goodwin.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
    ${accentBar(880, 182, 136, 'goodwin')}
    ${linePill('goodwin', 910, 186)}
    <text x="1188" y="204" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">LINDA'S 4TH GREAT-GRANDFATHER · DAR #A207211</text>
    <text x="910" y="244" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Samuel Sewell (about 1755 to 1809)</text>
    <text x="910" y="276" font-family="Noto Sans" font-size="17" fill="#E2DCD0">North Carolina Revolutionary Patriot · Duplin &amp; Onslow Counties</text>
    <text x="910" y="304" font-family="Noto Sans" font-size="16" fill="#C9C3B6">Recognized DAR Patriot; estate probated in Onslow County (1809).</text>

    <!-- Daniel McCollum: Maternal Goodwin -->
    <rect x="0" y="344" width="820" height="156" rx="14" fill="${LINES.goodwin.cardTint}" stroke="${LINES.goodwin.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
    ${accentBar(0, 354, 136, 'goodwin')}
    ${linePill('goodwin', 30, 358)}
    <text x="308" y="376" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">LINDA'S 5TH GREAT-GRANDFATHER · DAR #A213524</text>
    <text x="30" y="416" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Daniel McCollum (about 1729 to 1779)</text>
    <text x="30" y="448" font-family="Noto Sans" font-size="17" fill="#E2DCD0">North Carolina Patriot · Hogan's Creek, Guilford County (born Scotland)</text>
    <text x="30" y="476" font-family="Noto Sans" font-size="16" fill="#C9C3B6">Oath of Allegiance &amp; 1779 land entry; original will destroyed by British troops.</text>

    <!-- Mary Thrasher McCollum: Maternal Goodwin -->
    <rect x="880" y="344" width="820" height="156" rx="14" fill="${LINES.goodwin.cardTint}" stroke="${LINES.goodwin.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
    ${accentBar(880, 354, 136, 'goodwin')}
    ${linePill('goodwin', 910, 358)}
    <text x="1188" y="376" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">LINDA'S 5TH GREAT-GRANDMOTHER · DAR #A075396</text>
    <text x="910" y="416" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Mary Thrasher McCollum (about 1743 to 1783)</text>
    <text x="910" y="448" font-family="Noto Sans" font-size="17" fill="#E2DCD0">North Carolina Woman Patriot · Guilford County (wife of Daniel McCollum)</text>
    <text x="910" y="476" font-family="Noto Sans" font-size="16" fill="#C9C3B6">Furnished supplies to the American Army (NC Revolutionary War Pay Voucher #814).</text>

    <!-- Samuel "Little Sam" Harwell: Maternal Goodwin (full-width 7th patriot banner) -->
    <rect x="0" y="516" width="1700" height="122" rx="14" fill="${LINES.goodwin.cardTint}" stroke="${LINES.goodwin.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
    ${accentBar(0, 526, 102, 'goodwin')}
    ${linePill('goodwin', 30, 530)}
    <text x="308" y="548" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">LINDA'S 6TH GREAT-GRANDFATHER · DAR #A052251</text>
    <text x="30" y="588" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Samuel "Little Sam" Harwell (about 1710 to about 1794)</text>
    <text x="30" y="618" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Virginia Patriotic Service (Brunswick &amp; Dinwiddie Counties)  ·  Documented on 1748 Brunswick Poll List &amp; March 1792 Deed of Gift.</text>
  </g>
</svg>`,
  },

  // Highlighted Revolution roster: spotlights Jesse Hodges & Anthony Rains (opposite sides at Guilford Court House)
  {
    name: 'revolution_roster_guilford_hl',
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#241115"/>
  <rect x="32" y="32" width="1856" height="1016" fill="none" stroke="#C9B382" stroke-opacity="0.34" stroke-width="1.5"/>
  <text x="960" y="98" text-anchor="middle" font-family="Noto Sans" font-size="18" font-weight="700" letter-spacing="5" fill="#D5BA82">THE AMERICAN REVOLUTION  |  1775 TO 1783</text>
  <text x="960" y="152" text-anchor="middle" font-family="Liberation Serif" font-size="45" font-weight="700" fill="#FAF6EE">Seven people in the tree who supported the Revolution</text>
  <text x="960" y="190" text-anchor="middle" font-family="Liberation Serif" font-size="22" font-style="italic" fill="#F2D086">Jesse Hodges and Anthony Rains served in the Guilford Court House campaign.</text>

  <g transform="translate(110, 218)">
    <!-- Jesse Hodges: Maternal Young (HIGHLIGHTED) -->
    <rect x="-4" y="-4" width="828" height="164" rx="17" fill="none" stroke="#F2D086" stroke-opacity="0.28" stroke-width="8"/>
    <rect x="0" y="0" width="820" height="156" rx="14" fill="#341F1C" stroke="#F2D086" stroke-opacity="0.95" stroke-width="3.2"/>
    ${accentBar(0, 10, 136, 'young')}
    ${linePill('young', 30, 14)}
    <text x="292" y="32" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#F2D086">LINDA'S 5TH GREAT-GRANDFATHER · DAR #A056171</text>
    <text x="30" y="70" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FFFFFF">Jesse Hodges (1754 to 1842)</text>
    <text x="30" y="98" font-family="Noto Sans" font-size="17" fill="#F2ECE0">Virginia Militia · Gen. Nathanael Greene's Southern Army</text>
    <rect x="30" y="114" width="440" height="28" rx="14" fill="#3B2E18" stroke="#F2D086" stroke-opacity="0.85" stroke-width="1.4"/>
    <text x="50" y="133" font-family="Noto Sans" font-size="12.5" font-weight="700" letter-spacing="1.8" fill="#F6DC9E">GUILFORD COURT HOUSE · MARCH 15, 1781</text>

    <!-- Anthony Rains: Paternal Evans (HIGHLIGHTED) -->
    <rect x="876" y="-4" width="828" height="164" rx="17" fill="none" stroke="#F2D086" stroke-opacity="0.28" stroke-width="8"/>
    <rect x="880" y="0" width="820" height="156" rx="14" fill="#3F1924" stroke="#F2D086" stroke-opacity="0.95" stroke-width="3.2"/>
    ${accentBar(880, 10, 136, 'evans')}
    ${linePill('evans', 910, 14)}
    <text x="1168" y="32" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#F2D086">JAY'S DOUBLE LINE · 1835 NC PENSION ROLL</text>
    <text x="910" y="70" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FFFFFF">Anthony Rains (1757 to 1837)</text>
    <text x="910" y="98" font-family="Noto Sans" font-size="17" fill="#F2ECE0">Private, North Carolina Militia &amp; Continental Line</text>
    <rect x="910" y="114" width="440" height="28" rx="14" fill="#3B2E18" stroke="#F2D086" stroke-opacity="0.85" stroke-width="1.4"/>
    <text x="930" y="133" font-family="Noto Sans" font-size="12.5" font-weight="700" letter-spacing="1.8" fill="#F6DC9E">GUILFORD COURT HOUSE · MARCH 15, 1781</text>

    <!-- Dimmed non-Guilford ancestors -->
    <g opacity="0.34">
      <rect x="0" y="172" width="820" height="156" rx="14" fill="${LINES.evans.cardTint}" stroke="${LINES.evans.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
      ${accentBar(0, 182, 136, 'evans')}
      ${linePill('evans', 30, 186)}
      <text x="288" y="204" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">JAY'S DOUBLE LINE · 1835 NC PENSION ROLL</text>
      <text x="30" y="244" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Edmond Hays (1760 to 1856)</text>
      <text x="30" y="276" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Private, South Carolina Militia (Old Ninety-Six District)</text>
      <text x="30" y="304" font-family="Noto Sans" font-size="16" fill="#C9C3B6">Later settled beside Anthony Rains in Randolph County, NC.</text>

      <rect x="880" y="172" width="820" height="156" rx="14" fill="${LINES.goodwin.cardTint}" stroke="${LINES.goodwin.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
      ${accentBar(880, 182, 136, 'goodwin')}
      ${linePill('goodwin', 910, 186)}
      <text x="1188" y="204" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">LINDA'S 4TH GREAT-GRANDFATHER · DAR #A207211</text>
      <text x="910" y="244" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Samuel Sewell (about 1755 to 1809)</text>
      <text x="910" y="276" font-family="Noto Sans" font-size="17" fill="#E2DCD0">North Carolina Revolutionary Patriot · Duplin &amp; Onslow Counties</text>
      <text x="910" y="304" font-family="Noto Sans" font-size="16" fill="#C9C3B6">Recognized DAR Patriot; estate probated in Onslow County (1809).</text>

      <rect x="0" y="344" width="820" height="156" rx="14" fill="${LINES.goodwin.cardTint}" stroke="${LINES.goodwin.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
      ${accentBar(0, 354, 136, 'goodwin')}
      ${linePill('goodwin', 30, 358)}
      <text x="308" y="376" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">LINDA'S 5TH GREAT-GRANDFATHER · DAR #A213524</text>
      <text x="30" y="416" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Daniel McCollum (about 1729 to 1779)</text>
      <text x="30" y="448" font-family="Noto Sans" font-size="17" fill="#E2DCD0">North Carolina Patriot · Hogan's Creek, Guilford County (born Scotland)</text>
      <text x="30" y="476" font-family="Noto Sans" font-size="16" fill="#C9C3B6">Oath of Allegiance &amp; 1779 land entry; original will destroyed by British troops.</text>

      <rect x="880" y="344" width="820" height="156" rx="14" fill="${LINES.goodwin.cardTint}" stroke="${LINES.goodwin.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
      ${accentBar(880, 354, 136, 'goodwin')}
      ${linePill('goodwin', 910, 358)}
      <text x="1188" y="376" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">LINDA'S 5TH GREAT-GRANDMOTHER · DAR #A075396</text>
      <text x="910" y="416" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Mary Thrasher McCollum (about 1743 to 1783)</text>
      <text x="910" y="448" font-family="Noto Sans" font-size="17" fill="#E2DCD0">North Carolina Woman Patriot · Guilford County (wife of Daniel McCollum)</text>
      <text x="910" y="476" font-family="Noto Sans" font-size="16" fill="#C9C3B6">Furnished supplies to the American Army (NC Revolutionary War Pay Voucher #814).</text>

      <rect x="0" y="516" width="1700" height="122" rx="14" fill="${LINES.goodwin.cardTint}" stroke="${LINES.goodwin.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
      ${accentBar(0, 526, 102, 'goodwin')}
      ${linePill('goodwin', 30, 530)}
      <text x="308" y="548" font-family="Noto Sans" font-size="13" font-weight="700" letter-spacing="1.6" fill="#D5BA82">LINDA'S 6TH GREAT-GRANDFATHER · DAR #A052251</text>
      <text x="30" y="588" font-family="Liberation Serif" font-size="25.5" font-weight="700" fill="#FAF6EE">Samuel "Little Sam" Harwell (about 1710 to about 1794)</text>
      <text x="30" y="618" font-family="Noto Sans" font-size="17" fill="#E2DCD0">Virginia Patriotic Service (Brunswick &amp; Dinwiddie Counties)  ·  Documented on 1748 Brunswick Poll List &amp; March 1792 Deed of Gift.</text>
    </g>
  </g>
</svg>`,
  },

  // ==========================================================================
  // 7. GUILFORD COURT HOUSE (Maternal Young vs Paternal Evans color-coded!)
  // ==========================================================================
  {
    name: 'guilford_courthouse_card',
    svg: buildSplitCardSvg({
      tag: 'MARCH 15, 1781  |  THE SOUTHERN CAMPAIGN',
      title: 'Two Ancestors at the Battle of Guilford Court House',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="304" rx="14" fill="${LINES.young.cardTint}" stroke="${LINES.young.pillBorder}" stroke-opacity="0.6" stroke-width="1.4"/>
        ${accentBar(0, 12, 280, 'young')}
        ${linePill('young', 34, 22)}
        <text x="296" y="40" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.2" fill="#D5BA82">VIRGINIA MILITIA · GEN. GREENE'S ARMY</text>
        <text x="34" y="88" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">Jesse Hodges's Wagon &amp; Team</text>
        <text x="34" y="136" font-family="Noto Sans" font-size="19" fill="#E2DCD0">•  October 1780: Volunteered at age 26 in Pittsylvania County, VA for Gen. Greene.</text>
        <text x="34" y="176" font-family="Noto Sans" font-size="19" fill="#E2DCD0">•  Sent home with three guards to retrieve his own wagon and team when</text>
        <text x="34" y="204" font-family="Noto Sans" font-size="19" fill="#C9C3B6">   the Southern Army ran short of military transport.</text>
        <text x="34" y="246" font-family="Noto Sans" font-size="19" fill="#E2DCD0">•  Drove supplies through "Ramouis Mills" (likely Ramsey's Mill), Guilford</text>
        <text x="34" y="274" font-family="Noto Sans" font-size="19" fill="#C9C3B6">   Court House, and Troublesome Iron Works across the NC Piedmont.</text>

        <rect x="0" y="328" width="980" height="306" rx="14" fill="${LINES.evans.cardTint}" stroke="${LINES.evans.pillBorder}" stroke-opacity="0.6" stroke-width="1.4"/>
        ${accentBar(0, 340, 282, 'evans')}
        ${linePill('evans', 34, 350)}
        <text x="292" y="368" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.2" fill="#D5BA82">NORTH CAROLINA CONTINENTAL LINE</text>
        <text x="34" y="416" font-family="Liberation Serif" font-size="28" font-weight="700" fill="#FAF6EE">Anthony Rains Across the Same Field</text>
        <text x="34" y="464" font-family="Noto Sans" font-size="19" fill="#E2DCD0">•  Born 1757 in Caroline Co., VA; served in the NC Continental Line.</text>
        <text x="34" y="502" font-family="Noto Sans" font-size="19" fill="#E2DCD0">•  Served in the Guilford Court House campaign.</text>
        <text x="34" y="540" font-family="Noto Sans" font-size="19" fill="#E2DCD0">•  Cornwallis lost a quarter of his force, leading to Yorktown 7 months later.</text>
        <text x="34" y="592" font-family="Liberation Serif" font-size="20" font-style="italic" fill="#F2E4C6">183 years later, descendants of both soldiers married in Henderson County (1964).</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_guilford_ch',
        caption: '1781 SOUTHERN CAMPAIGN  |  GUILFORD COURT HOUSE',
        lonMin: -82.4, lonMax: -75.8, latMin: 35.15, latMax: 37.75,
        focalStates: ['NC', 'VA'],
        stateLabels: ['VA'],
        arcs: [
          { from: [-79.4, 36.82], to: [-79.84, 36.13], color: LINES.young.mapColor, curve: 0.28, dashed: true, arrow: true },
          { from: [-79.81, 35.58], to: [-79.84, 36.13], color: LINES.evans.mapColor, curve: -0.32, dashed: true, arrow: true },
          { from: [-79.84, 36.13], to: [-76.51, 37.23], color: '#6E6656', curve: -0.14, dashed: true, arrow: true, label: "Cornwallis's retreat", labelDy: -10 },
        ],
        pins: [
          { lon: -79.4, lat: 36.82, label: 'Pittsylvania Co., VA', sub: 'Jesse Hodges (Young)', dx: -14, dy: -8, anchor: 'end', color: LINES.young.mapColor },
          { lon: -79.72, lat: 36.31, label: 'Troublesome Iron Works', sub: 'Greene supply camp (Young)', dx: 14, dy: 12, anchor: 'start', color: LINES.young.mapColor, r: 5.5 },
          { lon: -79.84, lat: 36.13, label: 'Guilford Court House', sub: 'March 15, 1781', dx: -16, dy: 4, anchor: 'end', color: EVENT_MARKER_COLOR, r: 8, shape: 'diamond' },
          { lon: -79.81, lat: 35.58, label: 'Randolph Co., NC', sub: 'Anthony Rains (Evans)', dx: 14, dy: 6, anchor: 'start', color: LINES.evans.mapColor },
          { lon: -76.51, lat: 37.23, label: 'Yorktown, VA', sub: 'British surrender · October 1781', dx: -12, dy: -22, anchor: 'end', color: EVENT_MARKER_COLOR, muted: true, r: 6, shape: 'diamond' },
        ],
      },
    }),
  },

  // ==========================================================================
  // 8. WAR OF 1812: SGT. JOSEPH ADKISSON (Paternal Johnson!)
  // ==========================================================================
  {
    name: 'frontier_1812_card',
    svg: buildSplitCardSvg({
      tag: 'WAR OF 1812  |  THE CREEK WAR CAMPAIGN (1813 TO 1814)',
      title: 'Sgt. Joseph Adkisson & Horseshoe Bend',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="634" rx="14" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.55" stroke-width="1.4"/>
        ${accentBar(0, 14, 606, 'johnson')}
        ${linePill('johnson', 38, 28)}
        <text x="38" y="82" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.8" fill="#D5BA82">2ND REGIMENT, EAST TENNESSEE MOUNTED GUNMEN</text>
        <text x="38" y="128" font-family="Liberation Serif" font-size="32" font-weight="700" fill="#FAF6EE">Riding South Under Andrew Jackson</text>
        <line x1="38" y1="156" x2="942" y2="156" stroke="#C9B382" stroke-opacity="0.32" stroke-width="1.2"/>
        <text x="38" y="212" font-family="Noto Sans" font-size="21" fill="#E2DCD0">•  Sergeant Joseph Adkisson (born 1788, Halifax County, VA)</text>
        <text x="38" y="244" font-family="Noto Sans" font-size="21" fill="#C9C3B6">   enlisted from Roane County, Tennessee.</text>
        <text x="38" y="304" font-family="Noto Sans" font-size="21" fill="#E2DCD0">•  Rode south into Creek territory in Alabama with</text>
        <text x="38" y="336" font-family="Noto Sans" font-size="21" fill="#C9C3B6">   General Andrew Jackson's mounted Tennessee volunteers.</text>
        <text x="38" y="396" font-family="Noto Sans" font-size="21" fill="#E2DCD0">•  Fought in the Creek War campaign culminating at the</text>
        <text x="38" y="428" font-family="Noto Sans" font-size="21" fill="#C9C3B6">   Battle of Horseshoe Bend on March 27, 1814.</text>
        <text x="38" y="488" font-family="Noto Sans" font-size="21" fill="#E2DCD0">•  After the war, Joseph joined the Brashear, Bailey, and</text>
        <text x="38" y="520" font-family="Noto Sans" font-size="21" fill="#C9C3B6">   Hodges migration west across the Tennessee River after</text>
        <text x="38" y="552" font-family="Noto Sans" font-size="21" fill="#C9C3B6">   the October 19, 1818 Chickasaw Cession.</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_1812_creek',
        caption: '1794 TO 1818  |  ROANE CO., HORSESHOE BEND & DECATUR CO.',
        lonMin: -89.5, lonMax: -82.6, latMin: 31.6, latMax: 37.2,
        focalStates: ['TN', 'AL'],
        stateLabels: ['MS', 'KY'],
        borderColor: LINES.johnson.pillBorder,
        arcs: [
          {
            from: [-84.52, 35.86],
            to: [-85.74, 32.98],
            color: LINES.johnson.mapColor,
            curve: -0.18,
            dashed: true,
            arrow: true,
            label: 'Sgt. Joseph Adkisson · Creek War march (1814)',
            labelDx: -14,
            labelDy: 4,
            labelAnchor: 'end',
          },
          {
            from: [-84.52, 35.86],
            to: [-88.12, 35.61],
            color: LINES.johnson.mapColor,
            curve: 0.16,
            dashed: true,
            arrow: true,
            label: 'After 1818 Chickasaw Cession',
            labelDy: -12,
          },
        ],
        pins: [
          { lon: -84.52, lat: 35.86, label: 'Roane County, TN', sub: 'Brashear & Adkisson (Johnson)', dx: 12, dy: -8, anchor: 'start', color: LINES.johnson.mapColor },
          { lon: -85.74, lat: 32.98, label: 'Horseshoe Bend, AL', sub: 'March 27, 1814 · Red Stick Creeks defeated', dx: 14, dy: 4, anchor: 'start', color: EVENT_MARKER_COLOR, r: 8, shape: 'diamond' },
          { lon: -88.12, lat: 35.61, label: 'Decatur Co., TN', sub: 'Brashear & Adkisson (Johnson)', dx: 12, dy: 18, anchor: 'start', color: LINES.johnson.mapColor },
        ],
      },
    }),
  },

  // ==========================================================================
  // 9. 1860 REGIONAL SLAVERY DIVIDE (color-coded counties!)
  // ==========================================================================
  {
    name: 'regional_slavery_1860_card',
    svg: buildSplitCardSvg({
      bg: '#200E12',
      tag: '1860 U.S. CENSUS  |  TWO DIFFERENT WEST TENNESSEES',
      title: 'Enslaved Share of Population on the Eve of War',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="236" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.5" stroke-width="1.5"/>
        ${multiAccentBar(0, 12, 212, ['johnson', 'evans', 'goodwin', 'young'], 'bar_upland_4')}
        <text x="36" y="44" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.8" fill="#D5BA82">TENNESSEE RIVER UPLAND COUNTIES</text>
        <text x="36" y="130" font-family="Liberation Serif" font-size="82" font-weight="700" fill="#FAF6EE">~13%</text>
        <text x="284" y="94" font-family="Noto Sans" font-size="19.5" font-weight="600" fill="#E2DCD0">Decatur: 12.5%  ·  McNairy: 12.9%  ·  Henderson: 22.7%</text>
        <text x="284" y="128" font-family="Noto Sans" font-size="18.5" fill="#B5C4BC">Small family farms along the Tennessee River valley.</text>
        <g transform="translate(284, 152)">
          ${linePill('johnson', 0, 0, 'JOHNSON (Decatur)', true)}
          ${linePill('evans', 214, 0, 'EVANS (Henderson)', true)}
          ${linePill('goodwin', 0, 36, 'GOODWIN (McNairy)', true)}
          ${linePill('young', 222, 36, 'YOUNG (McNairy)', true)}
        </g>

        <rect x="0" y="256" width="980" height="218" rx="14" fill="#261E1C" stroke="#C99A82" stroke-opacity="0.5" stroke-width="1.5"/>
        <text x="36" y="300" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.8" fill="#E0A88A">MISSISSIPPI RIVER PLANTATION BELT</text>
        <text x="36" y="390" font-family="Liberation Serif" font-size="82" font-weight="700" fill="#FAF6EE">~60%</text>
        <text x="284" y="356" font-family="Noto Sans" font-size="21" font-weight="600" fill="#E2DCD0">Fayette County: 63.6%  ·  Haywood County: 57.3%</text>
        <text x="284" y="392" font-family="Noto Sans" font-size="19" fill="#C9B8B0">Large cotton plantation estates dominating</text>
        <text x="284" y="420" font-family="Noto Sans" font-size="19" fill="#C9B8B0">far western Tennessee beside the Mississippi.</text>

        <rect x="0" y="496" width="980" height="138" rx="12" fill="#31171D" stroke="#C9B382" stroke-opacity="0.35" stroke-width="1.2"/>
        <text x="36" y="552" font-family="Liberation Serif" font-size="24" font-style="italic" fill="#F2E4C6">That sharp economic divide along the Tennessee River directly</text>
        <text x="36" y="588" font-family="Liberation Serif" font-size="24" font-style="italic" fill="#F2E4C6">shaped how Decatur and Henderson Counties voted on secession.</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_slavery_1860',
        caption: '1860 CENSUS  |  WEST TENNESSEE REGIONAL DIVIDE',
        lonMin: -90.8, lonMax: -86.6, latMin: 34.4, latMax: 36.8,
        focalStates: ['TN'],
        stateLabels: ['MS', 'AR', 'KY'],
        regions: [
          { lon: -89.45, lat: 35.38, rx: 68, ry: 56, color: '#5A5346', label: 'Cotton plantation belt', labelDx: -16, labelDy: -74, labelAnchor: 'middle' },
          { lon: -88.36, lat: 35.46, rx: 66, ry: 56, color: '#5A7268', label: 'Tennessee River counties', labelDx: 10, labelDy: -96, labelAnchor: 'middle' },
        ],
        pins: [
          { lon: -89.41, lat: 35.2, label: 'Fayette Co.', sub: '63.6% enslaved', dx: -14, dy: 12, anchor: 'end', color: '#5A5346' },
          { lon: -89.28, lat: 35.58, label: 'Haywood Co.', sub: '57.3% enslaved', dx: -14, dy: -6, anchor: 'end', color: '#5A5346' },
          { lon: -88.39, lat: 35.65, label: 'Henderson Co.', sub: '22.7% enslaved (Evans)', dx: 0, dy: -32, anchor: 'middle', color: LINES.evans.mapColor },
          { lon: -88.12, lat: 35.61, label: 'Decatur Co.', sub: '12.5% enslaved (Johnson)', dx: 14, dy: 2, anchor: 'start', color: LINES.johnson.mapColor },
          { lon: -88.56, lat: 35.18, label: 'McNairy Co.', sub: '12.9% enslaved (Goodwin & Young)', dx: 14, dy: 14, anchor: 'start', color: LINES.goodwin.mapColor, color2: LINES.young.mapColor },
        ],
      },
    }),
  },

  // ==========================================================================
  // 10. JUNE 8, 1861 SECESSION REFERENDUM (color-coded counties!)
  // ==========================================================================
  {
    name: 'secession_homefront_card',
    svg: buildSplitCardSvg({
      bg: '#1D1615',
      tagColor: '#E0A88A',
      tag: 'JUNE 8, 1861  |  TENNESSEE SECESSION REFERENDUM',
      title: "West Tennessee's Unionist Enclave",
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="474" height="242" rx="14" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
        ${linePill('johnson', 132, 18, 'PATERNAL · JOHNSON', true)}
        <text x="237" y="68" text-anchor="middle" font-family="Noto Sans" font-size="16" font-weight="700" letter-spacing="2.8" fill="#9FD0B9">DECATUR COUNTY</text>
        <text x="237" y="148" text-anchor="middle" font-family="Liberation Serif" font-size="72" font-weight="700" fill="#FAF6EE">64.0%</text>
        <text x="237" y="190" text-anchor="middle" font-family="Noto Sans" font-size="19" font-weight="600" fill="#D8E5DD">Voted AGAINST Secession</text>
        <text x="237" y="218" text-anchor="middle" font-family="Noto Sans" font-size="16.5" fill="#9EB0A6">550 Against  ·  310 For</text>

        <rect x="506" y="0" width="474" height="242" rx="14" fill="${LINES.evans.cardTint}" stroke="${LINES.evans.pillBorder}" stroke-opacity="0.6" stroke-width="1.5"/>
        ${linePill('evans', 654, 18, 'PATERNAL · EVANS', true)}
        <text x="743" y="68" text-anchor="middle" font-family="Noto Sans" font-size="16" font-weight="700" letter-spacing="2.8" fill="${LINES.evans.pillText}">HENDERSON COUNTY</text>
        <text x="743" y="148" text-anchor="middle" font-family="Liberation Serif" font-size="72" font-weight="700" fill="#FAF6EE">55.9%</text>
        <text x="743" y="190" text-anchor="middle" font-family="Noto Sans" font-size="19" font-weight="600" fill="#D8E5DD">Voted AGAINST Secession</text>
        <text x="743" y="218" text-anchor="middle" font-family="Noto Sans" font-size="16.5" fill="#9EB0A6">1,013 Against  ·  801 For</text>

        <rect x="0" y="264" width="980" height="178" rx="14" fill="#261E1C" stroke="${LINES.goodwin.pillBorder}" stroke-opacity="0.5" stroke-width="1.4"/>
        <text x="36" y="308" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.8" fill="#D5BA82">MCNAIRY COUNTY · DIVIDED</text>
        ${linePill('goodwin', 520, 286, 'MATERNAL · GOODWIN', true)}
        ${linePill('young', 742, 286, 'MATERNAL · YOUNG', true)}
        <text x="36" y="354" font-family="Liberation Serif" font-size="27" font-weight="700" fill="#FAF6EE">Northern Unionist Farms vs. Southern Cotton Belt</text>
        <text x="36" y="396" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0">Rejected secession in February 1861; flipped 1,318 to 586 (69.2%) in June.</text>

        <rect x="0" y="464" width="980" height="170" rx="12" fill="#261E1C" stroke="#C9B382" stroke-opacity="0.35" stroke-width="1.2"/>
        <text x="36" y="518" font-family="Liberation Serif" font-size="24" font-style="italic" fill="#F2E4C6">While West Tennessee as a whole swung strongly Confederate,</text>
        <text x="36" y="554" font-family="Liberation Serif" font-size="24" font-style="italic" fill="#F2E4C6">these Tennessee River counties stood out as a Unionist island,</text>
        <text x="36" y="590" font-family="Liberation Serif" font-size="24" font-style="italic" fill="#F2E4C6">supplying volunteers for the 6th and 7th Tennessee Union Cavalry.</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_secession_1861',
        caption: 'JUNE 1861  |  UNIONIST POCKET IN WEST TENNESSEE',
        lonMin: -90.6, lonMax: -86.2, latMin: 34.4, latMax: 36.9,
        focalStates: ['TN'],
        stateLabels: ['MS', 'AL', 'KY', 'AR'],
        borderColor: '#E0A88A',
        pins: [
          { lon: -88.12, lat: 35.61, label: 'Decatur Co.', sub: '64.0% Unionist (Johnson)', dx: 12, dy: -16, anchor: 'start', color: LINES.johnson.mapColor },
          { lon: -88.39, lat: 35.65, label: 'Henderson Co.', sub: '55.9% Unionist (Evans)', dx: -14, dy: -12, anchor: 'end', color: LINES.evans.mapColor },
          { lon: -88.56, lat: 35.18, label: 'McNairy Co.', sub: 'Divided (Goodwin & Young)', dx: 14, dy: 14, anchor: 'start', color: LINES.goodwin.mapColor, color2: LINES.young.mapColor },
          { lon: -90.05, lat: 35.15, label: 'Memphis', sub: 'Strongly Confederate', dx: 10, dy: 4, anchor: 'start', color: '#5A5346', muted: true },
        ],
      },
    }),
  },

  // ==========================================================================
  // 11. DIVIDED LINES (Union across Paternal & Maternal vs Confederate Moss!)
  // ==========================================================================
  {
    name: 'divided_lines_card',
    svg: buildSplitCardSvg({
      bg: '#1D1615',
      tagColor: '#E0A88A',
      tag: 'A HOUSE DIVIDED  |  1861 TO 1865',
      title: 'Both Sides of the War Inside One Family Tree',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="294" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.5" stroke-width="1.4"/>
        ${multiAccentBar(0, 12, 270, ['evans', 'johnson', 'young'], 'bar_union_3')}
        <text x="34" y="38" font-family="Noto Sans" font-size="13.5" font-weight="700" letter-spacing="2.0" fill="#D5BA82">UNION LOYALTY · BOTH SIDES</text>
        ${linePill('evans', 382, 18, 'PATERNAL · EVANS', true)}
        ${linePill('johnson', 570, 18, 'PATERNAL · JOHNSON', true)}
        ${linePill('young', 776, 18, 'MATERNAL · YOUNG', true)}
        <text x="34" y="78" font-family="Liberation Serif" font-size="26.5" font-weight="700" fill="#FAF6EE">Wiley Evans, Thomas R. Holley &amp; Stephen Creasy</text>
        <text x="34" y="118" font-family="Noto Sans" font-size="18" fill="#E2DCD0">•  Wiley Evans &amp; brother-in-law Charles James Johnson (Co. C, 7th TN Cavalry</text>
        <text x="34" y="144" font-family="Noto Sans" font-size="18" fill="#C9C3B6">   USA, Henderson County); Wiley died at Andersonville Prison on May 3, 1864.</text>
        <text x="34" y="182" font-family="Noto Sans" font-size="18" fill="#E2DCD0">•  Thomas R. Holley (Maternal Young line, Henderson County) served for the Union</text>
        <text x="34" y="208" font-family="Noto Sans" font-size="18" fill="#C9C3B6">   and died in 1864. Records disagree on the cavalry regiment.</text>
        <text x="34" y="246" font-family="Noto Sans" font-size="18" fill="#E2DCD0">•  Stephen Creasy (Decatur County) named his daughters Alice Grant (Feb. 1865)</text>
        <text x="34" y="272" font-family="Noto Sans" font-size="18" fill="#C9C3B6">   and Margaret Sherman (Sept. 1867). The generals are possible namesakes.</text>

        <rect x="0" y="310" width="980" height="190" rx="14" fill="${LINES.young.cardTint}" stroke="${LINES.young.pillBorder}" stroke-opacity="0.55" stroke-width="1.4"/>
        ${multiAccentBar(0, 322, 166, ['young', 'goodwin'], 'bar_csa_2')}
        <text x="34" y="348" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.4" fill="#E0A88A">MOSS AND BISHOP FAMILY RECORDS</text>
        ${linePill('young', 540, 326, 'MATERNAL · YOUNG', true)}
        ${linePill('goodwin', 746, 326, 'MATERNAL · GOODWIN', true)}
        <text x="34" y="388" font-family="Liberation Serif" font-size="26" font-weight="700" fill="#FAF6EE">Moss Brothers &amp; William Marshall Bishop</text>
        <text x="34" y="424" font-family="Noto Sans" font-size="17.5" fill="#E2DCD0">•  Joseph Moss died in Corinth, MS on March 19, 1862, 18 days before Shiloh.</text>
        <text x="34" y="448" font-family="Noto Sans" font-size="17.5" fill="#C9C3B6">   The place of death alone cannot establish his allegiance.</text>
        <text x="34" y="480" font-family="Noto Sans" font-size="17.5" fill="#E2DCD0">•  The 1890 schedule lists Mary Bishop five lines above Sophia Holley.</text>

        <rect x="0" y="516" width="980" height="118" rx="14" fill="#211B1A" stroke="#C9B382" stroke-opacity="0.38" stroke-width="1.3"/>
        <text x="34" y="554" font-family="Liberation Serif" font-size="24" font-weight="700" fill="#F2E4C6">Farming Beside Active Battlefields</text>
        <text x="34" y="588" font-family="Noto Sans" font-size="18.5" fill="#E2DCD0">Battle of Shiloh (April 1862) to the south  ·  Battle of Parker's Cross Roads</text>
        <text x="34" y="614" font-family="Noto Sans" font-size="18.5" fill="#C9C3B6">fought right inside Henderson County (December 31, 1862).</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_divided_1862',
        caption: '1862  |  WEST TENNESSEE HOME FRONT & BATTLEFIELDS',
        lonMin: -89.8, lonMax: -87.0, latMin: 34.4, latMax: 36.4,
        focalStates: ['TN', 'MS'],
        stateLabels: ['TN', 'MS', 'AL'],
        borderColor: '#E0A88A',
        pins: [
          { lon: -88.39, lat: 35.80, label: "Parker's Cross Roads", sub: 'December 31, 1862', dx: 14, dy: -10, anchor: 'start', color: EVENT_MARKER_COLOR, r: 7.5, shape: 'diamond' },
          { lon: -88.39, lat: 35.65, label: 'Henderson Co.', sub: 'Wiley Evans (Evans) · Holley & Moss (Young)', dx: -14, dy: 4, anchor: 'end', color: LINES.evans.mapColor, color2: LINES.young.mapColor },
          { lon: -88.12, lat: 35.61, label: 'Decatur Co.', sub: 'Creasy & Brasher (Johnson)', dx: 14, dy: 8, anchor: 'start', color: LINES.johnson.mapColor },
          { lon: -88.56, lat: 35.18, label: 'McNairy Co.', sub: 'Sewell (Goodwin)', dx: -14, dy: -4, anchor: 'end', color: LINES.goodwin.mapColor },
          { lon: -88.34, lat: 35.15, label: 'Battle of Shiloh', sub: 'April 6 to 7, 1862', dx: 14, dy: 2, anchor: 'start', color: EVENT_MARKER_COLOR, r: 7.5, shape: 'diamond' },
          { lon: -88.52, lat: 34.93, label: 'Corinth, MS', sub: 'Joseph Moss (Young)', dx: -14, dy: 14, anchor: 'end', color: LINES.young.mapColor },
        ],
      },
    }),
  },

  // ==========================================================================
  // 12. CIVIC LEADERSHIP (color-coded by Johnson & Young lines!)
  // ==========================================================================
  {
    name: 'civic_leadership_card',
    svg: buildSplitCardSvg({
      tag: 'ACT IV  |  CIVIC LEADERSHIP ACROSS GENERATIONS',
      title: 'Building Counties, Courts, Schools & Cemeteries',
      leftContent: `
      <g transform="translate(96, 214)">
        <rect x="0" y="0" width="980" height="144" rx="12" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.5" stroke-width="1.3"/>
        ${accentBar(0, 10, 124, 'johnson')}
        <text x="32" y="48" font-family="Liberation Serif" font-size="25" font-weight="700" fill="#FAF6EE">Benois Brasseuir (1661 to 1663)</text>
        ${linePill('johnson', 708, 22)}
        <text x="32" y="86" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Justice of the Peace and County Commissioner of Calvert County,</text>
        <text x="32" y="114" font-family="Noto Sans" font-size="19" fill="#B6AFA2">Province of Maryland.</text>

        <rect x="0" y="164" width="980" height="144" rx="12" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.5" stroke-width="1.3"/>
        ${accentBar(0, 174, 124, 'johnson')}
        <text x="32" y="212" font-family="Liberation Serif" font-size="25" font-weight="700" fill="#FAF6EE">Robert Samuel &amp; Isaac Brashear (1801)</text>
        ${linePill('johnson', 708, 186)}
        <text x="32" y="250" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Petitioned to create Roane County, TN; grandson Robert Samuel</text>
        <text x="32" y="278" font-family="Noto Sans" font-size="19" fill="#B6AFA2">Gilliland served as Roane County's second sheriff.</text>

        <rect x="0" y="328" width="980" height="144" rx="12" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.5" stroke-width="1.3"/>
        ${accentBar(0, 338, 124, 'johnson')}
        <text x="32" y="376" font-family="Liberation Serif" font-size="25" font-weight="700" fill="#FAF6EE">Samuel Brasher (1846)</text>
        ${linePill('johnson', 708, 350)}
        <text x="32" y="414" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Co-purchased 35 acres to organize Decatur County, TN, serving as</text>
        <text x="32" y="442" font-family="Noto Sans" font-size="19" fill="#B6AFA2">founding commissioner, county trustee, and first County Judge.</text>

        <rect x="0" y="492" width="980" height="144" rx="12" fill="#31171D" stroke="#C9B382" stroke-opacity="0.48" stroke-width="1.3"/>
        ${multiAccentBar(0, 502, 124, ['young', 'johnson'], 'bar_civic_2')}
        <text x="32" y="540" font-family="Liberation Serif" font-size="25" font-weight="700" fill="#FAF6EE">William Hardy Moss &amp; Ellender Adkisson</text>
        ${linePill('young', 540, 514, 'YOUNG: Moss', true)}
        ${linePill('johnson', 706, 514, 'JOHNSON: Adkisson', true)}
        <text x="32" y="578" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Moss deeded land for Cabo School in Chester County; the Adkissons</text>
        <text x="32" y="606" font-family="Noto Sans" font-size="19" fill="#B6AFA2">donated land for Pleasant Hill Cemetery in Decatur County.</text>
      </g>`,
      map: {
        x: 1108, y: 214, w: 716, h: 634,
        clipId: 'map_civic_arc',
        caption: '1661 TO 1890s  |  THREE CENTURIES OF CIVIC ROOTS',
        lonMin: -90.6, lonMax: -75.0, latMin: 33.4, latMax: 40.6,
        focalStates: ['MD', 'TN'],
        stateLabels: ['MD', 'VA', 'NC', 'TN', 'KY'],
        arcs: [
          { from: [-76.58, 38.52], to: [-84.52, 35.86], color: LINES.johnson.mapColor, curve: -0.14, dashed: true, arrow: true },
          { from: [-84.52, 35.86], to: [-88.12, 35.61], color: LINES.johnson.mapColor, curve: -0.12, dashed: true, arrow: true },
        ],
        pins: [
          { lon: -76.58, lat: 38.52, label: 'Calvert Co., MD', sub: 'Brasseuir (Johnson · 1661)', dx: -12, dy: -14, anchor: 'end', color: LINES.johnson.mapColor, ring: true },
          { lon: -84.52, lat: 35.86, label: 'Roane Co., TN', sub: 'Brashears (Johnson · 1801)', dx: 0, dy: -28, anchor: 'middle', color: LINES.johnson.mapColor, ring: true },
          { lon: -88.12, lat: 35.61, label: 'Decatur & Chester', sub: 'Brasher (Johnson) · Moss (Young)', dx: 10, dy: 24, anchor: 'start', color: LINES.johnson.mapColor, color2: LINES.young.mapColor, ring: true },
        ],
      },
    }),
  },

  // ==========================================================================
  // 13. POLITICAL NAMING CARD (9 strictly chronological, uniform single-line rows)
  // ==========================================================================
  {
    name: 'political_naming_card',
    svg: (() => {
      type AlignStyle = {
        label: string;
        fill: string;
        stroke: string;
        text: string;
      };

      const ALIGN_STYLES: Record<string, AlignStyle> = {
        earlyRepublic: {
          label: 'Early Republic',
          fill: '#2B271E',
          stroke: '#C9B382',
          text: '#E8D8B0',
        },
        revolutionary: {
          label: 'Revolutionary',
          fill: '#2B271E',
          stroke: '#C9B382',
          text: '#E8D8B0',
        },
        foundingEra: {
          label: 'Founding Era',
          fill: '#2B271E',
          stroke: '#C9B382',
          text: '#E8D8B0',
        },
        whig: {
          label: 'Whig Party',
          fill: '#2F2418',
          stroke: '#D49B54',
          text: '#F0C78E',
        },
        demFreeSoil: {
          label: 'Dem. / Free Soil',
          fill: '#1B2A2E',
          stroke: '#6EA8B8',
          text: '#B5DCE8',
        },
        proUnion: {
          label: 'Pro-Union',
          fill: '#182738',
          stroke: '#6DA4DC',
          text: '#B7D8F8',
        },
        republican: {
          label: 'Republican',
          fill: '#311D1E',
          stroke: '#D47E78',
          text: '#F2BBB6',
        },
      };

      const alignBadge = (
        x: number,
        y: number,
        style: AlignStyle,
        width = 170
      ): string => {
        const h = 28;
        return `<g transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${width}" height="${h}" rx="6" fill="${style.fill}" stroke="${style.stroke}" stroke-opacity="0.85" stroke-width="1.2"/>
      <text x="${width / 2}" y="19" text-anchor="middle" font-family="Noto Sans" font-size="13.5" font-weight="700" letter-spacing="0.8" fill="${style.text}">${esc(style.label)}</text>
    </g>`;
      };

      const xYear = 30;
      const xLine = 134;
      const xRelative = 352;
      const xAlign = 804;
      const alignW = 170;
      const xContext = 1004;

      const rows: Array<{
        year: string;
        pills: Array<{ key: LineKey; label: string; x: number }>;
        relative: string;
        alignment: AlignStyle;
        context: string;
      }> = [
        {
          year: '~1793',
          pills: [{ key: 'goodwin', label: 'MATERNAL · GOODWIN', x: xLine }],
          relative: 'German Washington Sewell',
          alignment: ALIGN_STYLES.earlyRepublic,
          context: 'George Washington · Early Republic patriotism',
        },
        {
          year: '1828',
          pills: [{ key: 'young', label: 'MATERNAL · YOUNG', x: xLine }],
          relative: 'Marguis D. L. Hodges',
          alignment: ALIGN_STYLES.revolutionary,
          context: 'Marquis de Lafayette · After his 1824 to 1825 U.S. tour',
        },
        {
          year: '1830s',
          pills: [{ key: 'goodwin', label: 'MATERNAL · GOODWIN', x: xLine }],
          relative: 'Hugh L. W. Bishop',
          alignment: ALIGN_STYLES.whig,
          context: 'Hugh Lawson White · Tennessee opposition to Jackson',
        },
        {
          year: '1840s',
          pills: [{ key: 'johnson', label: 'PATERNAL · JOHNSON', x: xLine }],
          relative: 'Jefferson & Benjamin Brasher',
          alignment: ALIGN_STYLES.foundingEra,
          context: "Thomas Jefferson & Benjamin Franklin (Samuel Brasher's sons)",
        },
        {
          year: '1845',
          pills: [{ key: 'goodwin', label: 'MATERNAL · GOODWIN', x: xLine }],
          relative: 'Thomas Jefferson Goodwin',
          alignment: ALIGN_STYLES.foundingEra,
          context: "Thomas Jefferson · Jesse Goodwin & Sarah Bailey's son",
        },
        {
          year: '1848/56',
          pills: [
            { key: 'johnson', label: 'JOHNSON', x: xLine },
            { key: 'young', label: 'YOUNG', x: xLine + 107 },
          ],
          relative: 'Martin V. Brasher & Young',
          alignment: ALIGN_STYLES.demFreeSoil,
          context: 'Martin Van Buren · 8th President & 1848 Free Soil nominee',
        },
        {
          year: '1850/56',
          pills: [{ key: 'goodwin', label: 'MATERNAL · GOODWIN', x: xLine }],
          relative: 'Marcus L. Goodwin & Frederick L. Smith',
          alignment: ALIGN_STYLES.revolutionary,
          context: 'Marquis de Lafayette · West Tennessee Lafayette namesakes',
        },
        {
          year: '1856',
          pills: [{ key: 'johnson', label: 'PATERNAL · JOHNSON', x: xLine }],
          relative: 'Byrd Fillmore Creasy',
          alignment: ALIGN_STYLES.whig,
          context: 'Millard Fillmore · Born Dec. 15, 1856 after the 1856 election',
        },
        {
          year: '1865/67',
          pills: [{ key: 'johnson', label: 'PATERNAL · JOHNSON', x: xLine }],
          relative: 'Alice Grant & Margaret Sherman',
          alignment: ALIGN_STYLES.proUnion,
          context: 'Ulysses S. Grant & William T. Sherman · Union generals',
        },
        {
          year: '1920',
          pills: [{ key: 'goodwin', label: 'MATERNAL · GOODWIN', x: xLine }],
          relative: 'Warren G. Goodwin',
          alignment: ALIGN_STYLES.republican,
          context: 'Warren G. Harding · Born Nov. 20, 1920, 18 days after election',
        },
      ];

      const headerBottom = 60;
      const rowHeight = 60;
      const tableHeight = headerBottom + rows.length * rowHeight + 8;

      const renderedRows = rows
        .map((row, idx) => {
          const yMid = headerBottom + idx * rowHeight + rowHeight / 2;
          const yText = yMid + 7;
          const yPill = yMid - 12;
          const yBadge = yMid - 14;
          const yDivider = headerBottom + (idx + 1) * rowHeight;
          const pillsSvg = row.pills
            .map((p) => linePill(p.key, p.x, yPill, p.label, true))
            .join('\n    ');
          const badgeSvg = alignBadge(xAlign, yBadge, row.alignment, alignW);
          const dividerSvg =
            idx < rows.length - 1
              ? `\n    <line x1="30" y1="${yDivider}" x2="1690" y2="${yDivider}" stroke="#C9B382" stroke-opacity="0.16" stroke-width="1"/>`
              : '';
          return `    <text x="${xYear}" y="${yText}" font-family="Noto Sans" font-size="18" font-weight="700" fill="#D5BA82">${esc(row.year)}</text>
    ${pillsSvg}
    <text x="${xRelative}" y="${yText}" font-family="Liberation Serif" font-size="21" font-weight="700" fill="#FAF6EE">${esc(row.relative)}</text>
    ${badgeSvg}
    <text x="${xContext}" y="${yText}" font-family="Noto Sans" font-size="17.5" fill="#E2DCD0">${esc(row.context)}</text>${dividerSvg}`;
        })
        .join('\n\n');

      return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#241115"/>
  <rect x="32" y="32" width="1856" height="1016" fill="none" stroke="#C9B382" stroke-opacity="0.32" stroke-width="1.5"/>
  <text x="960" y="106" text-anchor="middle" font-family="Noto Sans" font-size="18" font-weight="700" letter-spacing="5" fill="#D5BA82">ACT IV  |  POLITICAL MEMORY IN GIVEN NAMES</text>
  <text x="960" y="164" text-anchor="middle" font-family="Liberation Serif" font-size="48" font-weight="700" fill="#FAF6EE">Possible namesakes in the Johnson and Goodwin families</text>
  <g transform="translate(100, 210)">
    <rect x="0" y="0" width="1720" height="${tableHeight}" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.35" stroke-width="1.3"/>
    <text x="${xYear}" y="46" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.5" fill="#D5BA82">YEAR</text>
    <text x="${xLine}" y="46" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.5" fill="#D5BA82">LINE</text>
    <text x="${xRelative}" y="46" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.5" fill="#D5BA82">RELATIVE</text>
    <text x="${xAlign}" y="46" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.5" fill="#D5BA82">NAMESAKE</text>
    <text x="${xContext}" y="46" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.5" fill="#D5BA82">POSSIBLE NAMESAKE AND CONTEXT</text>
    <line x1="30" y1="${headerBottom}" x2="1690" y2="${headerBottom}" stroke="#C9B382" stroke-opacity="0.4" stroke-width="1.2"/>

${renderedRows}
  </g>
</svg>`;
    })(),
  },

  // ==========================================================================
  // 14. SIX FAITHS CARD (every tradition box color-coded by line!)
  // ==========================================================================
  {
    name: 'six_faiths_card',
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#241115"/>
  <rect x="32" y="32" width="1856" height="1016" fill="none" stroke="#C9B382" stroke-opacity="0.32" stroke-width="1.5"/>
  <text x="960" y="114" text-anchor="middle" font-family="Noto Sans" font-size="18" font-weight="700" letter-spacing="5" fill="#D5BA82">ELEVEN ANCESTRAL GENERATIONS OF SPIRITUAL HERITAGE</text>
  <text x="960" y="172" text-anchor="middle" font-family="Liberation Serif" font-size="48" font-weight="700" fill="#FAF6EE">Six Religious Traditions Across One Family Tree</text>
  <g transform="translate(120, 232)">
    <rect x="0" y="0" width="530" height="286" rx="14" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.55" stroke-width="1.4"/>
    ${accentBar(0, 12, 262, 'johnson')}
    <text x="30" y="42" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.2" fill="#D5BA82">1620s TO 1660s</text>
    ${linePill('johnson', 30, 56, 'PATERNAL · JOHNSON', true)}
    <text x="30" y="118" font-family="Liberation Serif" font-size="29" font-weight="700" fill="#FAF6EE">French Huguenot</text>
    <text x="30" y="162" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Benois Brasseuir fled religious</text>
    <text x="30" y="194" font-family="Noto Sans" font-size="19" fill="#D8D2C5">persecution in France for Virginia</text>
    <text x="30" y="226" font-family="Noto Sans" font-size="19" fill="#D8D2C5">and Calvert County, Maryland.</text>

    <rect x="575" y="0" width="530" height="286" rx="14" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.55" stroke-width="1.4"/>
    ${accentBar(575, 12, 262, 'johnson')}
    <text x="605" y="42" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.2" fill="#D5BA82">1690s TO 1740s</text>
    ${linePill('johnson', 605, 56, 'PATERNAL · JOHNSON', true)}
    <text x="605" y="118" font-family="Liberation Serif" font-size="29" font-weight="700" fill="#FAF6EE">Colonial Anglican</text>
    <text x="605" y="162" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Samuel Brashear at St. Barnabas</text>
    <text x="605" y="194" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Church; Philip Dowell &amp; Mary Tydings</text>
    <text x="605" y="226" font-family="Noto Sans" font-size="19" fill="#D8D2C5">at Old Herring Creek Parish, MD.</text>

    <rect x="1150" y="0" width="530" height="286" rx="14" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.55" stroke-width="1.4"/>
    ${accentBar(1150, 12, 262, 'johnson')}
    <text x="1180" y="42" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.2" fill="#D5BA82">1756 · NORTH CAROLINA</text>
    ${linePill('johnson', 1180, 56, 'PATERNAL · JOHNSON', true)}
    <text x="1180" y="118" font-family="Liberation Serif" font-size="29" font-weight="700" fill="#FAF6EE">Presbyterian</text>
    <text x="1180" y="162" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Robert C. &amp; Robert Samuel Brashear</text>
    <text x="1180" y="194" font-family="Noto Sans" font-size="19" fill="#D8D2C5">helped establish Buffalo Presbyterian</text>
    <text x="1180" y="226" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Church in Guilford County, NC.</text>

    <rect x="0" y="318" width="530" height="286" rx="14" fill="${LINES.johnson.cardTint}" stroke="${LINES.johnson.pillBorder}" stroke-opacity="0.55" stroke-width="1.4"/>
    ${accentBar(0, 330, 262, 'johnson')}
    <text x="30" y="360" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.2" fill="#D5BA82">EARLY 1830s TO PRESENT</text>
    ${linePill('johnson', 30, 374, 'PATERNAL · JOHNSON', true)}
    <text x="30" y="436" font-family="Liberation Serif" font-size="29" font-weight="700" fill="#FAF6EE">Frontier Methodist</text>
    <text x="30" y="480" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Mary Polly Dowdy Creasy and eight</text>
    <text x="30" y="512" font-family="Noto Sans" font-size="19" fill="#D8D2C5">generations of Creasy descendants at</text>
    <text x="30" y="544" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Corinth Methodist Church, Decatur Co.</text>

    <rect x="575" y="318" width="530" height="286" rx="14" fill="${LINES.young.cardTint}" stroke="${LINES.young.pillBorder}" stroke-opacity="0.55" stroke-width="1.4"/>
    ${accentBar(575, 330, 262, 'young')}
    <text x="605" y="360" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.2" fill="#D5BA82">1840s TO 1870s</text>
    ${linePill('young', 605, 374, 'MATERNAL · YOUNG', true)}
    <text x="605" y="436" font-family="Liberation Serif" font-size="29" font-weight="700" fill="#FAF6EE">Primitive Baptist</text>
    <text x="605" y="480" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Tabitha Puckett Moss carried her</text>
    <text x="605" y="512" font-family="Noto Sans" font-size="19" fill="#D8D2C5">letter from Mt. Ararat Primitive</text>
    <text x="605" y="544" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Baptist Church in Virginia to TN.</text>

    <rect x="1150" y="318" width="530" height="286" rx="14" fill="${LINES.young.cardTint}" stroke="${LINES.young.pillBorder}" stroke-opacity="0.55" stroke-width="1.4"/>
    ${accentBar(1150, 330, 262, 'young')}
    <text x="1180" y="360" font-family="Noto Sans" font-size="14" font-weight="700" letter-spacing="2.2" fill="#D5BA82">1854 TO 1928 · REAGAN, TN</text>
    ${linePill('young', 1180, 374, 'MATERNAL · YOUNG', true)}
    <text x="1180" y="436" font-family="Liberation Serif" font-size="29" font-weight="700" fill="#FAF6EE">Universal Faith</text>
    <text x="1180" y="480" font-family="Noto Sans" font-size="19" fill="#D8D2C5">Robert Tillman &amp; Parthenia Bailey</text>
    <text x="1180" y="512" font-family="Noto Sans" font-size="19" fill="#D8D2C5">belonged to no organized church, yet</text>
    <text x="1180" y="544" font-family="Noto Sans" font-size="19" fill="#D8D2C5">studied history and the Bible daily.</text>
  </g>
</svg>`,
  },

  // ==========================================================================
  // 15. MIDDLE NAMES CARD (every call-name group color-coded by line!)
  // ==========================================================================
  {
    name: 'middle_names_card',
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#241115"/>
  <rect x="32" y="32" width="1856" height="1016" fill="none" stroke="#C9B382" stroke-opacity="0.32" stroke-width="1.5"/>
  <text x="960" y="114" text-anchor="middle" font-family="Noto Sans" font-size="18" font-weight="700" letter-spacing="5" fill="#D5BA82">ACT IV  |  A SOUTHERN NAMING TRADITION</text>
  <text x="960" y="172" text-anchor="middle" font-family="Liberation Serif" font-size="48" font-weight="700" fill="#FAF6EE">Why Both Sides of the Tree Went by Their Middle Names</text>

  <g transform="translate(110, 228)">
    <rect x="0" y="0" width="800" height="606" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.38" stroke-width="1.3"/>
    <text x="36" y="52" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.5" fill="#D5BA82">THE HISTORICAL SHIFT IN THIS ARCHIVE</text>
    <text x="36" y="98" font-family="Liberation Serif" font-size="30" font-weight="700" fill="#FAF6EE">From Rare in 1650 to Standard by 1890</text>
    <text x="36" y="154" font-family="Noto Sans" font-size="20" fill="#E2DCD0">•  1600s: Only 6% (1 of 17) of dated relatives had a middle name</text>
    <text x="36" y="192" font-family="Noto Sans" font-size="20" fill="#E2DCD0">•  1700s: 19%   ·   1800 to 1849: 50%   ·   1850 to 1899: 73%</text>
    <line x1="36" y1="232" x2="764" y2="232" stroke="#C9B382" stroke-opacity="0.3" stroke-width="1.2"/>
    <text x="36" y="280" font-family="Liberation Serif" font-size="26" font-weight="700" fill="#F2E4C6">Why Families Used the Middle Name</text>
    <text x="36" y="330" font-family="Noto Sans" font-size="20" fill="#E2DCD0">•  Disambiguating repeated ancestral first names shared</text>
    <text x="36" y="362" font-family="Noto Sans" font-size="20" fill="#C9C3B6">   by cousins and uncles across tight-knit rural counties</text>
    <text x="36" y="416" font-family="Noto Sans" font-size="20" fill="#E2DCD0">•  Carrying surname-style middle names (Byrd, Woodson,</text>
    <text x="36" y="448" font-family="Noto Sans" font-size="20" fill="#C9C3B6">   Tillman, Kinchin) alongside traditional first names</text>
    <text x="36" y="504" font-family="Noto Sans" font-size="20" fill="#E2DCD0">•  A lasting Upland South cadence passed across generations</text>

    <rect x="840" y="0" width="860" height="606" rx="14" fill="#31171D" stroke="#C9B382" stroke-opacity="0.38" stroke-width="1.3"/>
    <text x="876" y="52" font-family="Noto Sans" font-size="15" font-weight="700" letter-spacing="2.5" fill="#D5BA82">TWO CENTURIES ACROSS THE LINES</text>
    <text x="876" y="98" font-family="Liberation Serif" font-size="30" font-weight="700" fill="#FAF6EE">Documented Call Names in the Lineage</text>

    ${accentBar(860, 128, 108, 'johnson')}
    ${linePill('johnson', 880, 128, 'PATERNAL · JOHNSON', true)}
    <text x="880" y="182" font-family="Noto Sans" font-size="19.5" fill="#E2DCD0">Vernon Byrd "Bird" Creasy (1766)  ·  Mary "Polly" Dowdy (1780)</text>
    <text x="880" y="216" font-family="Noto Sans" font-size="19.5" fill="#E2DCD0">Albert "Thomas" Creasy (1863)  ·  E. "Maynard" Creasy (1899)</text>

    <line x1="876" y1="254" x2="1664" y2="254" stroke="#C9B382" stroke-opacity="0.28" stroke-width="1.1"/>
    ${accentBar(860, 276, 108, 'young')}
    ${linePill('young', 880, 276, 'MATERNAL · YOUNG', true)}
    <text x="880" y="330" font-family="Noto Sans" font-size="19.5" fill="#E2DCD0">Lydia "Margaret" Holley (1857)  ·  Matilda "Luvenia" Bailey (1886)</text>
    <text x="880" y="364" font-family="Noto Sans" font-size="19.5" fill="#E2DCD0">Ruby "Maye" Young (1923)</text>

    <line x1="876" y1="400" x2="1664" y2="400" stroke="#C9B382" stroke-opacity="0.28" stroke-width="1.1"/>
    ${accentBar(860, 420, 56, 'goodwin')}
    ${linePill('goodwin', 880, 420, 'MATERNAL · GOODWIN', true)}
    <text x="1106" y="440" font-family="Noto Sans" font-size="19.5" fill="#E2DCD0">Malcolm "Paul" Goodwin (1915)</text>

    <line x1="876" y1="494" x2="1664" y2="494" stroke="#C9B382" stroke-opacity="0.28" stroke-width="1.1"/>
    <text x="880" y="526" font-family="Noto Sans" font-size="13.5" font-weight="700" letter-spacing="2" fill="#D5BA82">MODERN GENERATIONS · ALL FOUR LINES UNITED</text>
    <text x="880" y="564" font-family="Liberation Serif" font-size="25" font-weight="700" fill="#FAF6EE">David "Bryan" Johnson (1974)  ·  Eliza "Jane" Johnson (2012)</text>
  </g>
</svg>`,
  },
];

function buildActIntroCardSvg(opts: {
  actLabel: string;
  title: string;
  subtitle: string;
  years: string;
}): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#241115"/>
  <rect x="40" y="40" width="1840" height="1000" fill="none" stroke="#C9B382" stroke-opacity="0.34" stroke-width="1.5"/>
  <rect x="54" y="54" width="1812" height="972" fill="none" stroke="#C9B382" stroke-opacity="0.16" stroke-width="1.0"/>
  <text x="960" y="382" text-anchor="middle" font-family="Noto Sans" font-size="22" font-weight="700" letter-spacing="8" fill="#D5BA82">${esc(opts.actLabel)}</text>
  <line x1="740" y1="418" x2="1180" y2="418" stroke="#C9B382" stroke-opacity="0.45" stroke-width="1.4"/>
  <text x="960" y="518" text-anchor="middle" font-family="Liberation Serif" font-size="68" font-weight="700" fill="#FAF6EE">${esc(opts.title)}</text>
  <text x="960" y="586" text-anchor="middle" font-family="Liberation Serif" font-size="31" font-style="italic" fill="#DFD8CA">${esc(opts.subtitle)}</text>
  <line x1="810" y1="636" x2="1110" y2="636" stroke="#C9B382" stroke-opacity="0.42" stroke-width="1.3"/>
  <text x="960" y="690" text-anchor="middle" font-family="Noto Sans" font-size="22" font-weight="600" letter-spacing="6" fill="#C9B382">${esc(opts.years)}</text>
</svg>`;
}

const ACT_INTRO_CARDS: Array<{ name: string; svg: string }> = [
  {
    name: 'act1_intro_card',
    svg: buildActIntroCardSvg({
      actLabel: 'ACT I',
      title: 'European Roots, Colonies & Revolution',
      subtitle: 'Maryland land grants, Virginia wills and the Revolutionary War',
      years: '1620  ·  1783',
    }),
  },
  {
    name: 'act2_intro_card',
    svg: buildActIntroCardSvg({
      actLabel: 'ACT II',
      title: 'Across the Mountains to West Tennessee',
      subtitle: 'Roane County pioneers, Horseshoe Bend in the War of 1812 & the 1818 Chickasaw Cession',
      years: '1794  ·  1850',
    }),
  },
  {
    name: 'act3_intro_card',
    svg: buildActIntroCardSvg({
      actLabel: 'ACT III',
      title: 'Slavery, Secession & Civil War',
      subtitle: 'Federal Slave Schedules, West Tennessee Unionists, Andersonville & divided lines',
      years: '1850  ·  1865',
    }),
  },
  {
    name: 'act4_intro_card',
    svg: buildActIntroCardSvg({
      actLabel: 'ACT IV',
      title: 'Civic Life, Naming Customs & Living Voices',
      subtitle: 'Possible namesakes, six faiths and the June 2002 family recordings',
      years: '1865  ·  2026',
    }),
  },
  {
    name: 'pause_card',
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#241115"/>
  <rect x="40" y="40" width="1840" height="1000" fill="none" stroke="#C9B382" stroke-opacity="0.20" stroke-width="1.2"/>
</svg>`,
  },
];

for (const c of [...ALL_CARDS, ...ACT_INTRO_CARDS]) {
  const svgPath = path.join(CARDS, `${c.name}.svg`);
  const pngPath = path.join(CARDS, `${c.name}.png`);
  fs.writeFileSync(svgPath, c.svg, 'utf-8');
  execFileSync('rsvg-convert', ['-w', '1920', '-h', '1080', svgPath, '-o', pngPath]);
  console.log(`Rendered ${c.name}.png`);
}
console.log(`Done: ${ALL_CARDS.length + ACT_INTRO_CARDS.length} themed slides rebuilt with cohesive 4-line color coding, inset maps & act intros.`);
