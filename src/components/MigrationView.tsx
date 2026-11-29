import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Users,
} from 'lucide-react';
import type { FamilyTreeData } from '../types/familyTree.ts';
import type { GrandparentSlot } from '../lib/relationships.ts';
import {
  buildMigrationData,
  describeMigrationEra,
  projectLonLat,
  TENNESSEE_RIVER_PTS,
  US_STATES_GEO,
  type MigrationHubNode,
  type MigrationLineKey,
  type MigrationRegion,
  type MigrationRoute,
  type MigrationScope,
} from '../lib/migration.ts';

interface MigrationViewProps {
  data: FamilyTreeData;
  selectedPersonId: string | null;
  onSelectPerson: (personId: string) => void;
  onFocusInTree: (personId: string) => void;
}

const LINE_COLOR_VAR: Record<MigrationLineKey, string> = {
  'paternal-grandfather': 'var(--mig-line-pat-gf)',
  'paternal-grandmother': 'var(--mig-line-pat-gm)',
  'maternal-grandfather': 'var(--mig-line-mat-gf)',
  'maternal-grandmother': 'var(--mig-line-mat-gm)',
  combined: 'var(--mig-line-combined)',
};

const REGION_COLOR_VAR: Record<MigrationRegion, string> = {
  'fr-md': 'var(--mig-reg-frmd)',
  va: 'var(--mig-reg-va)',
  'nc-sc': 'var(--mig-reg-ncsc)',
  tn: 'var(--mig-reg-tn)',
  other: 'var(--mig-reg-other)',
};

const REGION_LEGEND: Array<{ region: MigrationRegion; label: string }> = [
  { region: 'fr-md', label: 'France / Maryland' },
  { region: 'va', label: 'Virginia' },
  { region: 'nc-sc', label: 'North & South Carolina' },
  { region: 'tn', label: 'Tennessee' },
  { region: 'other', label: 'KY / AL / IL / Other' },
];

type Selection =
  | { kind: 'hub'; id: string }
  | { kind: 'route'; id: string }
  | null;

function buildQuadPath(
  fromLon: number,
  fromLat: number,
  toLon: number,
  toLat: number,
  bend: number,
): string {
  const [x1, y1] = projectLonLat(fromLon, fromLat);
  const [x2, y2] = projectLonLat(toLon, toLat);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (mx + nx * bend).toFixed(1);
  const cy = (my + ny * bend).toFixed(1);
  return `M ${x1},${y1} Q ${cx},${cy} ${x2},${y2}`;
}

export const MigrationView: React.FC<MigrationViewProps> = ({
  data,
  selectedPersonId,
  onSelectPerson,
  onFocusInTree,
}) => {
  const rootId = data.meta.rootPersonId;
  const [scope, setScope] = useState<MigrationScope>('ancestors');

  const dataset = useMemo(
    () => buildMigrationData(data, rootId, scope),
    [data, rootId, scope],
  );

  const [currentYear, setCurrentYear] = useState<number>(dataset.maxYear);
  const [playing, setPlaying] = useState(false);
  const [disabledLines, setDisabledLines] = useState<Set<GrandparentSlot>>(() => new Set());
  const [selection, setSelection] = useState<Selection>(() =>
    dataset.hubById.westtn
      ? { kind: 'hub', id: 'westtn' }
      : dataset.hubs[0]
        ? { kind: 'hub', id: dataset.hubs[0].spec.id }
        : null,
  );
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null);

  // Keep currentYear within bounds when root or scope changes
  useEffect(() => {
    setPlaying(false);
    setCurrentYear(dataset.maxYear);
    setDisabledLines(new Set());
    setSelection((prev) => {
      if (prev?.kind === 'hub' && dataset.hubById[prev.id]) return prev;
      if (dataset.hubById.westtn) return { kind: 'hub', id: 'westtn' };
      return dataset.hubs[0] ? { kind: 'hub', id: dataset.hubs[0].spec.id } : null;
    });
  }, [dataset.rootPersonId, dataset.scope, dataset.maxYear, dataset.hubById, dataset.hubs]);

  // Playback timer
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setCurrentYear((prev) => {
        if (prev >= dataset.maxYear) {
          setPlaying(false);
          return dataset.maxYear;
        }
        return Math.min(dataset.maxYear, prev + 6);
      });
    }, 90);
    return () => window.clearInterval(id);
  }, [playing, dataset.maxYear]);

  const activeLineSlots = useMemo(() => {
    const active = new Set<GrandparentSlot>();
    for (const l of dataset.lines) {
      if (!disabledLines.has(l.slot)) active.add(l.slot);
    }
    return active;
  }, [dataset.lines, disabledLines]);

  const hasLineFilter = dataset.lines.length > 0;

  const isLineVisible = (lineKey: MigrationLineKey): boolean => {
    if (!hasLineFilter) return true;
    if (lineKey === 'combined') return activeLineSlots.size > 0;
    return activeLineSlots.has(lineKey);
  };

  const isHubVisible = (hub: MigrationHubNode): boolean => {
    if (hub.earliestYear > currentYear) return false;
    if (!hasLineFilter) return true;
    if (hub.lineSlots.length === 0) return activeLineSlots.size > 0;
    return hub.lineSlots.some((s) => activeLineSlots.has(s));
  };

  const visibleRoutes = useMemo(() => {
    return dataset.routes.filter(
      (r) =>
        r.earliestYear <= currentYear &&
        isLineVisible(r.lineKey) &&
        dataset.hubById[r.fromHubId] &&
        dataset.hubById[r.toHubId],
    );
  }, [dataset.routes, dataset.hubById, currentYear, activeLineSlots, hasLineFilter]);

  const visibleHubs = useMemo(() => {
    return dataset.hubs.filter((h) => isHubVisible(h));
  }, [dataset.hubs, currentYear, activeLineSlots, hasLineFilter]);

  // Static SVG paths for real Census Bureau state boundaries and Tennessee River
  const statePaths = useMemo(
    () =>
      US_STATES_GEO.map((st) => ({
        abbr: st.abbr,
        d: st.rings
          .map(
            (ring) =>
              ring
                .map((pt, i) => `${i === 0 ? 'M' : 'L'}${projectLonLat(pt[0], pt[1]).join(',')}`)
                .join(' ') + ' Z',
          )
          .join(' '),
        labelPos: st.label ? projectLonLat(st.label[0], st.label[1]) : null,
      })),
    [],
  );

  const riverPath = useMemo(
    () =>
      TENNESSEE_RIVER_PTS.map(
        (pt, i) => `${i === 0 ? 'M' : 'L'}${projectLonLat(pt[0], pt[1]).join(',')}`,
      ).join(' '),
    [],
  );

  const eraPresets = useMemo(() => {
    const candidates = [1774, 1818, 1860, 1865];
    const valid = candidates.filter((y) => y >= dataset.minYear && y < dataset.maxYear);
    return [
      ...valid.map((y) => ({ label: String(y), year: y })),
      { label: 'All', year: dataset.maxYear },
    ];
  }, [dataset.minYear, dataset.maxYear]);

  const selectedHub: MigrationHubNode | null =
    selection?.kind === 'hub' ? dataset.hubById[selection.id] || null : null;
  const selectedRoute: MigrationRoute | null =
    selection?.kind === 'route'
      ? dataset.routes.find((r) => r.id === selection.id) || null
      : null;

  const filteredHubPeople = useMemo(() => {
    if (!selectedHub) return [];
    return selectedHub.people.filter((p) => {
      if (p.earliestYear !== null && p.earliestYear > currentYear) return false;
      if (!hasLineFilter || p.lineSlots.length === 0) return true;
      return p.lineSlots.some((s) => activeLineSlots.has(s));
    });
  }, [selectedHub, currentYear, activeLineSlots, hasLineFilter]);

  const filteredRouteMoves = useMemo(() => {
    if (!selectedRoute) return [];
    return selectedRoute.moves.filter((m) => m.year <= currentYear);
  }, [selectedRoute, currentYear]);

  const lineLabelMap = useMemo(() => {
    const map: Partial<Record<MigrationLineKey, string>> = {
      combined: 'Shared / Root line',
    };
    for (const l of dataset.lines) {
      map[l.slot] = l.label;
    }
    return map;
  }, [dataset.lines]);

  const handleToggleLine = (slot: GrandparentSlot) => {
    setDisabledLines((prev) => {
      const next = new Set(prev);
      if (next.has(slot)) {
        next.delete(slot);
      } else {
        // Keep at least one line active
        const remaining = dataset.lines.filter((l) => !next.has(l.slot) && l.slot !== slot);
        if (remaining.length === 0) {
          return new Set();
        }
        next.add(slot);
      }
      return next;
    });
  };

  const handleTogglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (currentYear >= dataset.maxYear) {
      setCurrentYear(dataset.minYear);
    }
    setPlaying(true);
  };

  return (
    <div className="h-full overflow-y-auto bg-[#F6F2EA] p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold text-[#1E2420]">
              Ancestral migration
            </h1>
            <p className="mt-0.5 text-xs text-[#6B736D]">
              Derived live from{' '}
              <button
                type="button"
                onClick={() => onSelectPerson(dataset.rootPersonId)}
                className="font-semibold text-[#2C5B46] underline decoration-[#2C5B46]/40 underline-offset-2 hover:decoration-[#2C5B46]"
              >
                {dataset.rootPersonName}
              </button>
              {' · '}
              {dataset.totalScopePeople - dataset.unlocatedPeopleCount} of {dataset.totalScopePeople}{' '}
              {scope === 'ancestors' ? 'direct ancestors' : 'people'} mapped across{' '}
              {dataset.hubs.length} settlements
            </p>
          </div>

          {/* Scope switcher */}
          <div className="flex items-center gap-1 rounded-lg border border-[#DDD5C7] bg-[#F3EEE4] p-0.5">
            <button
              type="button"
              onClick={() => setScope('ancestors')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                scope === 'ancestors'
                  ? 'bg-[#FFFDF9] text-[#2C5B46] shadow-2xs'
                  : 'text-[#5C655F] hover:text-[#1E2420]'
              }`}
            >
              Direct ancestors
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                scope === 'all'
                  ? 'bg-[#FFFDF9] text-[#2C5B46] shadow-2xs'
                  : 'text-[#5C655F] hover:text-[#1E2420]'
              }`}
            >
              Entire tree
            </button>
          </div>
        </div>

        {/* Interactive Map Card */}
        <section className="rounded-2xl border border-[#DFD7C8] bg-[#FFFDF9] p-5 shadow-xs">
          {/* Timeline Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono-code text-2xl font-bold tracking-tight text-[#1E2420] tabular-nums">
                {currentYear}
              </span>
              <span className="text-xs font-medium text-[#6B736D]">
                {describeMigrationEra(currentYear, dataset.maxYear)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#2C5B46] px-3 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#224837]"
              >
                {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>

              {currentYear < dataset.maxYear && (
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setCurrentYear(dataset.maxYear);
                  }}
                  title="Reset to all years"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#DDD5C7] bg-[#FAF6EE] text-[#5C655F] transition hover:border-[#B9AF9E] hover:text-[#1E2420]"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}

              <div className="mx-0.5 hidden h-4 w-px bg-[#E5DDD0] sm:block" />

              {eraPresets.map((preset) => {
                const active = currentYear === preset.year;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setCurrentYear(preset.year);
                    }}
                    className={`h-7 rounded-full border px-2.5 font-mono-code text-[11px] font-semibold transition ${
                      active
                        ? 'border-[#2C5B46] bg-[#2C5B46]/12 text-[#2C5B46]'
                        : 'border-[#DDD5C7] bg-[#FAF6EE] text-[#5C655F] hover:border-[#B9AF9E] hover:text-[#1E2420]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Year Scrubber */}
          <div className="mt-3 flex items-center gap-3">
            <span className="font-mono-code text-[11px] text-[#7D847E] tabular-nums">
              {dataset.minYear}
            </span>
            <input
              type="range"
              min={dataset.minYear}
              max={dataset.maxYear}
              step={1}
              value={currentYear}
              aria-label="Migration timeline year"
              onChange={(e) => {
                setPlaying(false);
                setCurrentYear(Number(e.target.value));
              }}
              className="h-1.5 flex-1 cursor-pointer accent-[#2C5B46]"
            />
            <span className="font-mono-code text-[11px] text-[#7D847E] tabular-nums">
              {dataset.maxYear}
            </span>
          </div>

          {/* Grandparental Line Filter Chips */}
          {dataset.lines.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {dataset.lines.map((line) => {
                const isActive = !disabledLines.has(line.slot);
                const count = dataset.linePersonCounts[line.slot] || 0;
                return (
                  <button
                    key={line.slot}
                    type="button"
                    onClick={() => handleToggleLine(line.slot)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      isActive
                        ? 'border-[#DDD5C7] bg-[#FAF6EE] text-[#1E2420] hover:border-[#B9AF9E]'
                        : 'border-[#E7E0D3] bg-[#FAF6EE]/50 text-[#7D847E] opacity-45 hover:opacity-75'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: LINE_COLOR_VAR[line.slot] }}
                    />
                    <span>{line.label}</span>
                    <span className="font-mono-code text-[10px] text-[#7D847E]">({count})</span>
                  </button>
                );
              })}
              {disabledLines.size > 0 && (
                <button
                  type="button"
                  onClick={() => setDisabledLines(new Set())}
                  className="text-[11px] font-medium text-[#2C5B46] underline underline-offset-2 hover:opacity-80"
                >
                  Show all lines
                </button>
              )}
            </div>
          )}

          {/* SVG Geographic Map */}
          <div
            className="mt-3.5 overflow-hidden rounded-xl border border-[#E5DDD0]"
            style={{ backgroundColor: 'var(--mig-map-bg)' }}
          >
            <svg
              viewBox="0 0 700 410"
              className="block h-[380px] w-full sm:h-[440px]"
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="Interactive ancestral migration map"
            >
              <defs>
                <clipPath id="mig-map-clip">
                  <rect x="0" y="0" width="700" height="410" />
                </clipPath>
                {(Object.keys(LINE_COLOR_VAR) as MigrationLineKey[]).map((key) => (
                  <marker
                    key={key}
                    id={`mig-arrow-${key}`}
                    viewBox="0 0 10 10"
                    refX="7.5"
                    refY="5"
                    markerWidth="5"
                    markerHeight="5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={LINE_COLOR_VAR[key]} />
                  </marker>
                ))}
              </defs>

              <g clipPath="url(#mig-map-clip)">
              {/* Real Census Bureau State Polygons */}
              <g>
                {statePaths.map((st) => (
                  <g key={st.abbr}>
                    <path
                      d={st.d}
                      fill="var(--mig-state-fill)"
                      stroke="var(--mig-state-stroke)"
                      strokeWidth={0.9}
                      strokeLinejoin="round"
                    />
                    {st.labelPos &&
                      st.labelPos[0] > 18 &&
                      st.labelPos[0] < 682 &&
                      st.labelPos[1] > 16 &&
                      st.labelPos[1] < 398 && (
                        <text
                          x={st.labelPos[0]}
                          y={st.labelPos[1]}
                          textAnchor="middle"
                          fontSize={9}
                          fontWeight={600}
                          fill="var(--mig-state-label)"
                          opacity={0.72}
                          style={{ pointerEvents: 'none', userSelect: 'none' }}
                        >
                          {st.abbr}
                        </text>
                      )}
                  </g>
                ))}
                {/* Tennessee River */}
                <path
                  d={riverPath}
                  fill="none"
                  stroke="var(--mig-river)"
                  strokeWidth={2}
                  strokeLinecap="round"
                  style={{ pointerEvents: 'none' }}
                />
              </g>

              {/* Migration Arcs */}
              <g>
                {visibleRoutes.map((route) => {
                  const fromHub = dataset.hubById[route.fromHubId];
                  const toHub = dataset.hubById[route.toHubId];
                  if (!fromHub || !toHub) return null;
                  const d = buildQuadPath(
                    fromHub.spec.lon,
                    fromHub.spec.lat,
                    toHub.spec.lon,
                    toHub.spec.lat,
                    route.curve,
                  );
                  const isSelected = selection?.kind === 'route' && selection.id === route.id;
                  const isHovered = hoveredRouteId === route.id;
                  const isRecent = currentYear - route.earliestYear <= 25;
                  const baseWidth = Math.min(3.4, 1.45 + route.moves.length * 0.25);
                  const strokeWidth = isSelected || isHovered ? baseWidth + 1.2 : baseWidth;

                  return (
                    <g key={route.id}>
                      {/* Invisible wider hit target for easy clicking */}
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={12}
                        className="cursor-pointer"
                        onClick={() => setSelection({ kind: 'route', id: route.id })}
                        onMouseEnter={() => setHoveredRouteId(route.id)}
                        onMouseLeave={() => setHoveredRouteId(null)}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={LINE_COLOR_VAR[route.lineKey]}
                        strokeWidth={strokeWidth}
                        strokeOpacity={
                          isSelected || isHovered ? 1 : isRecent ? 0.9 : 0.68
                        }
                        strokeDasharray={route.dashed ? '5 4' : undefined}
                        strokeLinecap="round"
                        markerEnd={`url(#mig-arrow-${route.lineKey})`}
                        style={{ pointerEvents: 'none', transition: 'stroke-width 0.15s, stroke-opacity 0.2s' }}
                      />
                    </g>
                  );
                })}
              </g>

              {/* Settlement Hub Nodes */}
              <g>
                {visibleHubs.map((hub) => {
                  const [x, y] = projectLonLat(hub.spec.lon, hub.spec.lat);
                  const isSelected = selection?.kind === 'hub' && selection.id === hub.spec.id;
                  const colorKey: MigrationLineKey =
                    hub.lineSlots.length === 1 ? hub.lineSlots[0] : 'combined';
                  const dotColor =
                    hub.spec.id === 'westtn'
                      ? 'var(--mig-line-pat-gf)'
                      : LINE_COLOR_VAR[colorKey];
                  const baseRadius = hub.spec.id === 'westtn'
                    ? 6.8
                    : hub.isMajorHub
                      ? 5.6
                      : 4.3;
                  const r = isSelected ? baseRadius + 1.8 : baseRadius;
                  const [ox, oy, anchor] = hub.spec.labelOffset;

                  return (
                    <g
                      key={hub.spec.id}
                      className="cursor-pointer"
                      onClick={() => setSelection({ kind: 'hub', id: hub.spec.id })}
                    >
                      {(isSelected || hub.spec.id === 'westtn') && (
                        <circle
                          cx={x}
                          cy={y}
                          r={r + 4.5}
                          fill="none"
                          stroke={dotColor}
                          strokeWidth={isSelected ? 2 : 1.3}
                          opacity={isSelected ? 0.75 : 0.4}
                        />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r={r}
                        fill={dotColor}
                        stroke="var(--mig-map-bg)"
                        strokeWidth={1.6}
                      />
                      <text
                        x={x + ox}
                        y={y + oy}
                        textAnchor={anchor}
                        fontSize={9.5}
                        fontWeight={isSelected ? 700 : 600}
                        fill="var(--mig-label-text)"
                        stroke="var(--mig-label-halo)"
                        strokeWidth={3.2}
                        strokeLinejoin="round"
                        paintOrder="stroke"
                        style={{ pointerEvents: 'none', userSelect: 'none' }}
                      >
                        {hub.spec.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </g>
              </g>
            </svg>
          </div>

          {/* Interactive Detail Inspector */}
          <div className="mt-4 rounded-xl border border-[#EAE2D4] bg-[#FAF6EE] p-4">
            {selectedHub ? (
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0 text-[#2C5B46]" />
                    <h2 className="font-display text-lg font-bold text-[#1E2420]">
                      {selectedHub.spec.name}
                    </h2>
                  </div>
                  <span className="font-mono-code text-xs text-[#6B736D]">
                    {selectedHub.earliestYear === selectedHub.latestYear
                      ? String(selectedHub.earliestYear)
                      : `${selectedHub.earliestYear} to ${selectedHub.latestYear}`}
                    {' · '}
                    {filteredHubPeople.length} {filteredHubPeople.length === 1 ? 'person' : 'people'}
                  </span>
                </div>

                {selectedHub.countyCounts.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedHub.countyCounts.map((c) => (
                      <span
                        key={c.label}
                        className="rounded-md border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-0.5 text-[11px] text-[#5C655F]"
                      >
                        {c.label}{' '}
                        <span className="font-mono-code text-[10px] text-[#7D847E]">({c.count})</span>
                      </span>
                    ))}
                  </div>
                )}

                {filteredHubPeople.length === 0 ? (
                  <p className="mt-3 text-xs text-[#6B736D]">
                    No individuals match the current year ({currentYear}) and grandparental line filter at this settlement.
                  </p>
                ) : (
                  <div className="mt-3 grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredHubPeople.map((person) => {
                      const isPicked = selectedPersonId === person.personId;
                      return (
                        <button
                          key={person.personId}
                          type="button"
                          onClick={() => onSelectPerson(person.personId)}
                          className={`group flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                            isPicked
                              ? 'border-[#2C5B46] bg-[#2C5B46]/10'
                              : 'border-[#E5DDD0] bg-[#FFFDF9] hover:border-[#B9AF9E] hover:bg-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-[#1E2420] group-hover:text-[#2C5B46]">
                                {person.fullName}
                              </span>
                              {person.lineSlots.length > 0 && (
                                <span className="flex shrink-0 items-center gap-0.5">
                                  {person.lineSlots.map((sl) => (
                                    <span
                                      key={sl}
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: LINE_COLOR_VAR[sl] }}
                                    />
                                  ))}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[#6B736D]">
                              {person.lifespan}
                              {person.relationship ? ` · ${person.relationship}` : ''}
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-[#F3EEE4] px-1.5 py-0.5 text-[10px] font-medium text-[#5C655F]">
                            {person.roles.join(', ')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : selectedRoute ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Compass className="h-4 w-4 shrink-0 text-[#2C5B46]" />
                    <h2 className="flex flex-wrap items-center gap-1.5 font-display text-lg font-bold text-[#1E2420]">
                      <span>{dataset.hubById[selectedRoute.fromHubId]?.spec.shortLabel}</span>
                      <ArrowRight className="h-4 w-4 text-[#7D847E]" />
                      <span>{dataset.hubById[selectedRoute.toHubId]?.spec.shortLabel}</span>
                    </h2>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD5C7] bg-[#FFFDF9] px-2 py-0.5 text-[11px] font-medium text-[#4E5751]">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: LINE_COLOR_VAR[selectedRoute.lineKey] }}
                      />
                      {lineLabelMap[selectedRoute.lineKey] || 'Migration route'}
                    </span>
                  </div>
                  <span className="font-mono-code text-xs text-[#6B736D]">
                    {selectedRoute.earliestYear === selectedRoute.latestYear
                      ? `c. ${selectedRoute.earliestYear}`
                      : `${selectedRoute.earliestYear} to ${selectedRoute.latestYear}`}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5">
                  {filteredRouteMoves.map((move) => (
                    <div
                      key={`${move.personId}-${move.year}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5DDD0] bg-[#FFFDF9] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectPerson(move.personId)}
                          className="font-semibold text-[#2C5B46] hover:underline"
                        >
                          {move.fullName}
                        </button>
                        <span className="ml-1.5 text-[11px] text-[#6B736D]">
                          ({move.lifespan}
                          {move.relationship ? `, ${move.relationship}` : ''})
                        </span>
                        <div className="mt-0.5 text-[11px] text-[#5C655F]">{move.summary}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-[11px] text-[#6B736D]">
                          c. {move.year}
                        </span>
                        <button
                          type="button"
                          onClick={() => onFocusInTree(move.personId)}
                          className="rounded-md border border-[#DDD5C7] bg-[#FAF6EE] px-2 py-0.5 text-[11px] font-medium text-[#4E5751] transition hover:border-[#2C5B46] hover:text-[#2C5B46]"
                        >
                          View in tree
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[#6B736D]">
                <Users className="h-4 w-4 text-[#2C5B46]" />
                <span>Click any settlement dot or migration arc on the map to inspect the ancestors documented there.</span>
              </div>
            )}
          </div>
        </section>

        {/* Documented Birthplaces by Era */}
        <section className="rounded-2xl border border-[#DFD7C8] bg-[#FFFDF9] p-5 shadow-xs">
          <h2 className="font-display text-xl font-bold text-[#1E2420]">
            Documented birthplaces by era
          </h2>
          <p className="mt-0.5 text-xs text-[#6B736D]">
            Share of {scope === 'ancestors' ? 'direct ancestors' : 'people in the tree'} with both a recorded birth year and birthplace (total N = {dataset.datedLocatedBirthCount}).
          </p>

          <div className="mt-4 space-y-2.5">
            {dataset.eraBirthplaces.map((row) => (
              <div
                key={row.era}
                className="grid grid-cols-[96px_1fr_34px] items-center gap-2.5 sm:grid-cols-[112px_1fr_38px]"
              >
                <span className="text-right font-mono-code text-[11px] text-[#646D67]">
                  {row.era}
                </span>
                <div className="flex h-5 overflow-hidden rounded-md border border-[#E5DDD0] bg-[#FAF6EE]">
                  {row.segments.map((seg) => {
                    const pct = (seg.count / row.total) * 100;
                    const showLabel = pct >= 15;
                    return (
                      <div
                        key={seg.region}
                        style={{
                          width: `${pct.toFixed(2)}%`,
                          backgroundColor: REGION_COLOR_VAR[seg.region],
                        }}
                        title={`${row.era}: ${seg.label} (${seg.count} of ${row.total})`}
                        className="flex h-full items-center justify-center overflow-hidden px-1 text-[10px] font-bold whitespace-nowrap text-white"
                      >
                        {showLabel ? `${seg.label} ${seg.count}` : ''}
                      </div>
                    );
                  })}
                </div>
                <span className="text-right font-mono-code text-[11px] font-semibold text-[#646D67] tabular-nums">
                  {row.total}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-[#6B736D]">
            {REGION_LEGEND.map((item) => (
              <span key={item.region} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: REGION_COLOR_VAR[item.region] }}
                />
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
