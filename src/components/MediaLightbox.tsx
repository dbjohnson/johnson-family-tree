import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Highlighter,
  RotateCcw,
  RotateCw,
  Trash2,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MediaHighlight, MediaItem, Person } from '../types/familyTree.ts';
import {
  formatBytes,
  formatMediaUrl,
  getMediaAssetUrl,
  isDocumentMedia,
  isVideoMedia,
} from '../lib/dates.ts';
import { getRemoteAuthHeaders, useStaticAssetPaths } from '../lib/staticSite.ts';
import { NoteContent } from './NoteContent.tsx';

interface MediaLightboxProps {
  item: MediaItem;
  linkedPeople?: Person[];
  activePersonId?: string | null;
  contextNote?: string;
  onClose: () => void;
  onSelectPerson?: (personId: string) => void;
  onUpdateHighlights?: (mediaId: string, highlights: MediaHighlight[]) => void;
}

function stripLegacyInlineColors(styleText: string): string {
  return styleText
    .split(';')
    .map((decl) => decl.trim())
    .filter((decl) => {
      if (!decl) return false;
      const prop = decl.split(':')[0]?.trim().toLowerCase() || '';
      return !['color', 'background', 'background-color', 'mso-highlight', 'font-family'].includes(prop);
    })
    .join('; ');
}

function sanitizeArchivalHtml(raw: string): string {
  const contentMatch = raw.match(/<content>([\s\S]*?)<\/content>/i);
  const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  let html = contentMatch ? contentMatch[1] : bodyMatch ? bodyMatch[1] : raw;
  html = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(?:meta|link)[^>]*>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    // Strip legacy HTML presentational color/background attributes (<font color="blue">, bgcolor, etc.)
    .replace(/\s(?:color|bgcolor|background|text|link|vlink|alink)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Strip inline color/background/font-family CSS declarations so documents follow light/dark theme cleanly
    .replace(/\sstyle\s*=\s*"([^"]*)"/gi, (_m, css: string) => {
      const cleaned = stripLegacyInlineColors(css);
      return cleaned ? ` style="${cleaned}"` : '';
    })
    .replace(/\sstyle\s*=\s*'([^']*)'/gi, (_m, css: string) => {
      const cleaned = stripLegacyInlineColors(css);
      return cleaned ? ` style='${cleaned}'` : '';
    });
  return html.trim();
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({
  item,
  linkedPeople = [],
  activePersonId,
  contextNote,
  onClose,
  onSelectPerson,
  onUpdateHighlights,
}) => {
  const isDoc = isDocumentMedia(item);
  const isVideo = isVideoMedia(item);
  const isImage = !isDoc && !isVideo;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [showHighlights, setShowHighlights] = useState(true);
  const [markingRow, setMarkingRow] = useState(false);
  const [markDraft, setMarkDraft] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [vpSize, setVpSize] = useState<{ w: number; h: number } | null>(null);
  const [docHtml, setDocHtml] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement>(null);
  const imageWrapRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);

  // Use cached proxy endpoint (or static cached folder) for remote census scans, or direct media path for local files
  const mediaUrl = getMediaAssetUrl(item);

  const highlights = item.highlights || [];

  const matchesPerson = useCallback((h: MediaHighlight, pid: string | null | undefined) => {
    if (!pid) return false;
    return h.personId === pid || Boolean(h.personIds?.includes(pid));
  }, []);

  // Prioritize highlights matching the currently inspected person
  const activeHighlights = useMemo(() => {
    if (!activePersonId) return highlights;
    const exact = highlights.filter((h) => matchesPerson(h, activePersonId));
    return exact.length > 0 ? exact : highlights;
  }, [highlights, activePersonId, matchesPerson]);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRotation(0);
  }, []);

  const focusHighlight = useCallback((h: MediaHighlight) => {
    const vp = viewportRef.current;
    const imgEl = imgRef.current || imageWrapRef.current;
    if (!vp || !imgEl) return;
    const targetZoom = 2.2;
    const midY = (h.yStartPct + h.yEndPct) / 2;
    const midX = ((h.xStartPct ?? 2) + (h.xEndPct ?? 98)) / 2;
    // Shift so the highlighted row sits near the center of the viewport
    const imgW = imgEl.offsetWidth || vp.clientWidth * 0.7;
    const imgH = imgEl.offsetHeight || vp.clientHeight * 0.7;
    const offsetX = (0.5 - midX / 100) * imgW * targetZoom;
    const offsetY = (0.5 - midY / 100) * imgH * targetZoom;
    setRotation(0);
    setZoom(targetZoom);
    setPan({ x: offsetX, y: offsetY });
  }, []);

  // Measure the viewport so <img> fits strictly inside it and imageWrapRef matches <img> 1:1
  useEffect(() => {
    if (!isImage) return;
    const vp = viewportRef.current;
    if (!vp) return;
    const update = () => {
      const w = Math.max(120, vp.clientWidth - 32);
      const h = Math.max(120, vp.clientHeight - 32);
      setVpSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(vp);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [isImage]);

  // Reset pan/zoom when switching items
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRotation(0);
    setMarkingRow(false);
    setMarkDraft(null);
  }, [item.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (markingRow) {
          setMarkingRow(false);
          setMarkDraft(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, markingRow]);

  // Auto-start videos when the lightbox opens (falls back to muted autoplay if blocked by browser policy)
  useEffect(() => {
    if (!isVideo) return;
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = 0;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        el.muted = true;
        void el.play().catch(() => {});
      });
    }
  }, [isVideo, mediaUrl]);

  useEffect(() => {
    if (!isDoc) return;
    let active = true;
    setDocHtml(null);
    setDocError(null);
    const loadDoc = useStaticAssetPaths()
      ? fetch(formatMediaUrl(item.file)).then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.text();
        })
      : fetch(`/api/media/document?file=${encodeURIComponent(item.filename)}`, {
          headers: getRemoteAuthHeaders(),
          credentials: 'same-origin',
        })
          .then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json() as Promise<{ html: string }>;
          })
          .then((res) => res.html);

    loadDoc
      .then((rawHtml) => {
        if (active) setDocHtml(sanitizeArchivalHtml(rawHtml));
      })
      .catch((err) => {
        if (active) setDocError(err instanceof Error ? err.message : 'Failed to load document');
      });
    return () => {
      active = false;
    };
  }, [isDoc, item.filename, item.file]);

  // Non-passive wheel listener so cursor-centered zooming never scrolls the page behind the lightbox
  useEffect(() => {
    if (!isImage) return;
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);

      const factor = e.deltaY < 0 ? 1.16 : 0.86;
      setZoom((prevZoom) => {
        const nextZoom = Math.min(5, Math.max(0.5, prevZoom * factor));
        if (nextZoom <= 1.01) {
          setPan({ x: 0, y: 0 });
          return nextZoom < 1 ? nextZoom : 1;
        }
        const ratio = nextZoom / prevZoom;
        setPan((p) => ({
          x: cx - (cx - p.x) * ratio,
          y: cy - (cy - p.y) * ratio,
        }));
        return nextZoom;
      });
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, [isImage]);

  // Map client pointer coordinates into exact image-local percentages (accounts for zoom, pan, and rotation)
  const clientToImagePct = useCallback(
    (clientX: number, clientY: number): { xPct: number; yPct: number } | null => {
      const target = imgRef.current || imageWrapRef.current;
      if (!target) return null;
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const normRot = ((rotation % 360) + 360) % 360;
      const rad = (-normRot * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const localX = dx * cos - dy * sin;
      const localY = dx * sin + dy * cos;
      const swapped = normRot === 90 || normRot === 270;
      const unrotatedW = swapped ? rect.height : rect.width;
      const unrotatedH = swapped ? rect.width : rect.height;
      const xPct = Math.max(0, Math.min(100, (localX / unrotatedW + 0.5) * 100));
      const yPct = Math.max(0, Math.min(100, (localY / unrotatedH + 0.5) * 100));
      return { xPct, yPct };
    },
    [rotation],
  );

  // Single geometry calculation shared by both live drag preview and saved highlight
  const resolveDraftBox = useCallback(
    (draft: { x1: number; y1: number; x2: number; y2: number }, finalize: boolean) => {
      const rawYStart = Math.min(draft.y1, draft.y2);
      const rawYEnd = Math.max(draft.y1, draft.y2);
      const ySpan = rawYEnd - rawYStart;
      const yStartPct =
        finalize && ySpan < 0.5 ? Math.max(0, rawYStart - 0.8) : rawYStart;
      const yEndPct =
        finalize && ySpan < 0.5
          ? Math.min(100, yStartPct + 1.6)
          : Math.min(100, Math.max(rawYEnd, rawYStart + (finalize ? 0.5 : 0.4)));

      const xSpan = Math.abs(draft.x2 - draft.x1);
      // Mostly vertical drag highlights full row width; horizontal/diagonal drag preserves exact box width
      const useCustomX = xSpan >= 6;
      const xStartPct = useCustomX ? Math.min(draft.x1, draft.x2) : 2;
      const xEndPct = useCustomX ? Math.max(draft.x1, draft.x2) : 98;

      return {
        yStartPct: Number(yStartPct.toFixed(2)),
        yEndPct: Number(yEndPct.toFixed(2)),
        xStartPct: Number(xStartPct.toFixed(2)),
        xEndPct: Number(xEndPct.toFixed(2)),
        useCustomX,
      };
    },
    [],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isImage || e.button !== 0) return;

    // Row-marking mode: drag vertically (full row) or diagonally (exact box) over the image
    if (markingRow) {
      const pt = clientToImagePct(e.clientX, e.clientY);
      if (pt) {
        setMarkDraft({ x1: pt.xPct, y1: pt.yPct, x2: pt.xPct, y2: pt.yPct });
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }

    if (zoom <= 1) return;
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (markingRow && markDraft) {
      const pt = clientToImagePct(e.clientX, e.clientY);
      if (pt) {
        setMarkDraft((prev) => (prev ? { ...prev, x2: pt.xPct, y2: pt.yPct } : null));
      }
      return;
    }

    const d = dragRef.current;
    if (!d) return;
    setPan({
      x: d.panX + (e.clientX - d.startX),
      y: d.panY + (e.clientY - d.startY),
    });
  };

  const handlePointerUp = () => {
    if (markingRow && markDraft && onUpdateHighlights) {
      const box = resolveDraftBox(markDraft, true);
      const activePerson = linkedPeople.find((p) => p.id === activePersonId);
      const label = activePerson?.fullName || linkedPeople[0]?.fullName || 'Highlighted row';
      const nextHighlight: MediaHighlight = {
        ...(activePersonId ? { personId: activePersonId } : {}),
        label,
        yStartPct: box.yStartPct,
        yEndPct: box.yEndPct,
        ...(box.useCustomX ? { xStartPct: box.xStartPct, xEndPct: box.xEndPct } : {}),
      };
      onUpdateHighlights(item.id, [...highlights, nextHighlight]);
      setMarkDraft(null);
      setMarkingRow(false);
      setShowHighlights(true);
      return;
    }
    setIsDragging(false);
    dragRef.current = null;
  };

  const handleDoubleClick = () => {
    if (!isImage || markingRow) return;
    if (zoom > 1.05) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    } else {
      setZoom(2.25);
    }
  };

  const adjustZoom = (delta: number) => {
    setZoom((z) => {
      const next = Math.min(5, Math.max(0.5, Number((z + delta).toFixed(2))));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181C19]/80 p-3 backdrop-blur-xs sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#DDD5C7] bg-[#FFFDF9] shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E0D3] bg-[#FAF6EE] px-5 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {isDoc && <FileText className="h-4 w-4 shrink-0 text-[#8C4D2D]" />}
              {isVideo && <Film className="h-4 w-4 shrink-0 text-[#2C5B46]" />}
              <h3 className="truncate font-display text-xl font-bold text-[#1E2420]">
                {item.title}
              </h3>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#6B736D]">
              {item.sourceUrl ? (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#2C5B46] hover:underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  {item.sourceLabel || 'View public source roll'}
                </a>
              ) : (
                <span className="font-mono-code text-[11px]">{item.file}</span>
              )}
              {item.sizeBytes && <span>({formatBytes(item.sizeBytes)})</span>}
              {item.date && <span>Dated {item.date}</span>}
              {contextNote && <span className="text-[#5C655F]">· {contextNote}</span>}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {isImage && (
              <>
                {highlights.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowHighlights((v) => !v)}
                      title={showHighlights ? 'Hide row highlights' : 'Show row highlights'}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium transition ${
                        showHighlights
                          ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                          : 'text-[#4A534D] hover:bg-[#ECE5D8]'
                      }`}
                    >
                      {showHighlights ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      <span className="hidden sm:inline">Rows ({activeHighlights.length})</span>
                    </button>
                    {activeHighlights[0] && (
                      <button
                        type="button"
                        onClick={() => focusHighlight(activeHighlights[0])}
                        title={`Zoom to ${activeHighlights[0].label}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D8D0C2] bg-white px-2 text-xs font-medium text-[#2C5B46] transition hover:border-[#2C5B46]"
                      >
                        <Crosshair className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">Focus row</span>
                      </button>
                    )}
                  </>
                )}

                {onUpdateHighlights && (
                  <button
                    type="button"
                    onClick={() => {
                      setMarkingRow((v) => !v);
                      setMarkDraft(null);
                    }}
                    title="Drag across image to highlight a row"
                    className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium transition ${
                      markingRow
                        ? 'bg-[#2C5B46] text-white'
                        : 'text-[#4A534D] hover:bg-[#ECE5D8]'
                    }`}
                  >
                    <Highlighter className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">{markingRow ? 'Drag row...' : 'Mark row'}</span>
                  </button>
                )}

                <div className="mx-1 h-4 w-px bg-[#DFD7C8]" />

                <button
                  type="button"
                  onClick={() => adjustZoom(-0.35)}
                  title="Zoom out"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4A534D] hover:bg-[#ECE5D8]"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="w-11 text-center font-mono-code text-xs text-[#4A534D] tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => adjustZoom(0.35)}
                  title="Zoom in"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4A534D] hover:bg-[#ECE5D8]"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  title="Rotate 90 degrees"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4A534D] hover:bg-[#ECE5D8]"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
                {(zoom !== 1 || pan.x !== 0 || pan.y !== 0 || rotation !== 0) && (
                  <button
                    type="button"
                    onClick={resetView}
                    title="Reset zoom and pan"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4A534D] hover:bg-[#ECE5D8]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            )}

            <a
              href={item.sourceUrl || mediaUrl}
              target="_blank"
              rel="noreferrer"
              title={item.sourceUrl ? 'Open source archive in new tab' : 'Open raw file in new tab'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4A534D] hover:bg-[#ECE5D8]"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
            <a
              href={mediaUrl}
              download={item.filename}
              title="Download cached image"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4A534D] hover:bg-[#ECE5D8]"
            >
              <Download className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-[#4A534D] hover:bg-[#ECE5D8]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Viewer Area */}
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          className={`relative min-h-0 flex-1 ${
            isDoc
              ? 'overflow-y-auto bg-[#F1ECE2] select-text'
              : isVideo
                ? 'flex items-center justify-center overflow-hidden bg-[#1D211E] p-4 select-none'
                : `overflow-hidden bg-[#1D211E] select-none ${
                    markingRow
                      ? 'cursor-crosshair'
                      : zoom > 1
                        ? isDragging
                          ? 'cursor-grabbing'
                          : 'cursor-grab'
                        : 'cursor-zoom-in'
                  }`
          }`}
        >
          {isDoc ? (
            <div className="mx-auto max-w-3xl bg-[#FFFDF9] px-8 py-8 shadow-xs sm:my-6 sm:rounded-xl sm:border sm:border-[#E6DFD2]">
              {docError ? (
                <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{docError}</div>
              ) : docHtml === null ? (
                <div className="py-12 text-center text-sm text-[#6B736D]">Loading archival document...</div>
              ) : (
                <div
                  className="archival-doc text-[15px] text-[#282E2A]"
                  dangerouslySetInnerHTML={{ __html: docHtml }}
                />
              )}
            </div>
          ) : isVideo ? (
            <video
              ref={videoRef}
              src={mediaUrl}
              autoPlay
              controls
              playsInline
              className="max-h-[78vh] max-w-full rounded bg-black shadow-2xl"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center p-4">
              <div
                ref={imageWrapRef}
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                  transition: isDragging || markingRow ? 'none' : 'transform 120ms ease-out',
                }}
                className="relative inline-block leading-none will-change-transform"
              >
                <img
                  ref={imgRef}
                  src={mediaUrl}
                  alt={item.title}
                  draggable={false}
                  style={
                    vpSize
                      ? { maxWidth: `${vpSize.w}px`, maxHeight: `${vpSize.h}px` }
                      : { maxWidth: '100%', maxHeight: '70vh' }
                  }
                  className="block rounded shadow-2xl"
                />

                {/* Saved Row Highlights */}
                {showHighlights &&
                  highlights.map((h, idx) => {
                    const isPrimary = !activePersonId || matchesPerson(h, activePersonId);
                    const hasExactMatch = Boolean(activePersonId && highlights.some((x) => matchesPerson(x, activePersonId)));
                    // When viewing a specific person who has an exact highlight, keep non-matching rows subtle without colliding label pills
                    const showLabel = isPrimary || !hasExactMatch;
                    const left = h.xStartPct ?? 2;
                    const width = Math.max(0.5, (h.xEndPct ?? 98) - left);
                    return (
                      <div
                        key={idx}
                        style={{
                          top: `${h.yStartPct}%`,
                          height: `${Math.max(0.4, h.yEndPct - h.yStartPct)}%`,
                          left: `${left}%`,
                          width: `${width}%`,
                        }}
                        className={`pointer-events-none absolute rounded-xs transition ${
                          isPrimary
                            ? 'border-2 border-amber-400 bg-amber-300/28 shadow-[0_0_0_1px_rgba(245,158,11,0.35)]'
                            : 'border border-emerald-400/50 bg-emerald-300/10'
                        }`}
                      >
                        {showLabel && (
                          <span
                            className={`absolute -top-4 left-0 rounded px-1.5 py-0.5 text-[9px] leading-none font-semibold whitespace-nowrap shadow-xs ${
                              isPrimary
                                ? 'bg-amber-400 text-[#1E2420]'
                                : 'bg-emerald-700/90 text-white'
                            }`}
                          >
                            {h.label}
                            {h.lineStart ? ` (Line ${h.lineStart}${h.lineEnd && h.lineEnd !== h.lineStart ? `-${h.lineEnd}` : ''})` : ''}
                          </span>
                        )}
                      </div>
                    );
                  })}

                {/* Active Drag Preview while Marking a Row */}
                {markDraft && (() => {
                  const box = resolveDraftBox(markDraft, false);
                  return (
                    <div
                      style={{
                        top: `${box.yStartPct}%`,
                        height: `${Math.max(0.4, box.yEndPct - box.yStartPct)}%`,
                        left: `${box.xStartPct}%`,
                        width: `${Math.max(0.5, box.xEndPct - box.xStartPct)}%`,
                      }}
                      className="pointer-events-none absolute rounded-xs border-2 border-dashed border-amber-300 bg-amber-300/35"
                    />
                  );
                })()}
              </div>

              {/* Subtle Pan/Zoom Hint Pill */}
              <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[11px] text-white/85 backdrop-blur-xs">
                {markingRow
                  ? 'Drag vertically for a full row or diagonally for an exact box (Esc to cancel)'
                  : zoom > 1
                    ? 'Drag to pan · Scroll to zoom · Double-click to reset'
                    : 'Scroll or double-click to zoom in and pan'}
              </div>
            </div>
          )}
        </div>

        {/* Footer Notes, Highlights List & Linked People */}
        {(item.note || linkedPeople.length > 0 || highlights.length > 0) && (
          <div className="border-t border-[#E7E0D3] bg-[#FAF6EE] px-5 py-2.5 text-xs">
            {item.note && (
              <div className="mb-1.5">
                <NoteContent text={item.note} />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {linkedPeople.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-[#6B736D]">Referenced by:</span>
                  {linkedPeople.map((p) => {
                    const personHighlight = highlights.find((h) => matchesPerson(h, p.id));
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          if (personHighlight && isImage) {
                            focusHighlight(personHighlight);
                          } else {
                            onSelectPerson?.(p.id);
                            onClose();
                          }
                        }}
                        title={
                          personHighlight
                            ? `Jump to ${p.fullName}'s highlighted row`
                            : `Inspect ${p.fullName}`
                        }
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                          p.id === activePersonId
                            ? 'border-amber-400 bg-amber-100 text-amber-950'
                            : 'border-[#D9D0C1] bg-[#FFFDF9] text-[#1E2420] hover:border-[#2C5B46] hover:text-[#2C5B46]'
                        }`}
                      >
                        <User className="h-3 w-3 text-[#6B736D]" />
                        {p.fullName}
                      </button>
                    );
                  })}
                </div>
              )}

              {isImage && highlights.length > 0 && onUpdateHighlights && (
                <div className="flex items-center gap-1.5">
                  {highlights.map((h, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => onUpdateHighlights(item.id, highlights.filter((_, idx) => idx !== i))}
                      title={`Remove highlight for ${h.label}`}
                      className="inline-flex items-center gap-1 rounded border border-[#DDD5C7] bg-white px-1.5 py-0.5 text-[10px] text-[#7D847E] hover:border-red-300 hover:text-red-600"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                      {h.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
