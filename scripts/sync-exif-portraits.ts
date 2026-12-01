import fs from 'node:fs';
import path from 'node:path';
import type { FamilyTreeData, MediaItem, Person } from '../../family-tree-app/src/types/familyTree.ts';

const BASE = 'https://nas.tail54747.ts.net:8670';
const ROOT = process.cwd();
const MEDIA_DIR = path.join(ROOT, 'media');
const ICONS_DIR = path.join(MEDIA_DIR, 'icons');

interface CoverMatch {
  personId: string;
  exifName: string;
  faceId: string;
  path: string;
  rotation: number;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// 16 verified matches traced from exif-db's family relationship graph + shared photo verification (Reid -> Reed Costello)
const EXIF_TREE_MATCHES: Array<{
  personId: string;
  exifName: string;
  overrideCover?: { faceId: string; path: string; rotation: number };
}> = [
  { personId: 'I1', exifName: 'Bryan' },
  { personId: 'I333', exifName: 'Susan' },
  { personId: 'I335', exifName: 'Clara' },
  { personId: 'I336', exifName: 'Lucy' },
  { personId: 'I424', exifName: 'Jane' },
  { personId: 'I2', exifName: 'Jay' },
  { personId: 'I3', exifName: 'Linda' },
  { personId: 'I10', exifName: 'Maye' },
  { personId: 'I337', exifName: 'Aunt Paulette' },
  { personId: 'I334', exifName: 'Brent' },
  { personId: 'I393', exifName: 'Tori' },
  { personId: 'I394', exifName: 'Casey' },
  {
    personId: 'I395',
    exifName: 'Sarah',
    overrideCover: {
      faceId: '6a079130828a7ac92147b3f03fc974db',
      path: '/photo/MobileBackup/susan/iPhone/2026/09/IMG_7133.PNG',
      rotation: 0,
    },
  },
  { personId: 'I396', exifName: 'Maia' },
  { personId: 'I397', exifName: 'Lil Jay' },
  { personId: 'I429', exifName: 'Reid' },
];

function encodePhotoPath(photoPath: string): string {
  return photoPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function formatExifDate(raw?: string, photoPath?: string): string | undefined {
  if (raw) {
    const m = raw.match(/^(\d{4})[:-](\d{2})[:-](\d{2})/);
    if (m) {
      const y = Number(m[1]);
      const mo = Number(m[2]);
      const d = Number(m[3]);
      if (y >= 1900 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        return `${d} ${MONTHS[mo - 1]} ${y}`;
      }
    }
  }
  if (photoPath) {
    const m = photoPath.match(/\b((?:19|20)\d{2})[./-](\d{2})\b/);
    if (m) {
      const mo = Number(m[2]);
      if (mo >= 1 && mo <= 12) return `${MONTHS[mo - 1]} ${m[1]}`;
    }
    const y = photoPath.match(/\b((?:19|20)\d{2})\b/);
    if (y) return y[1];
  }
  return undefined;
}

async function fetchCoverFaceMap(): Promise<Map<string, string>> {
  const res = await fetch(`${BASE}/people`);
  if (!res.ok) throw new Error(`GET /people failed (${res.status})`);
  const html = await res.text();
  const map = new Map<string, string>();
  const tileRe = /<a[^>]*class="[^"]*person-tile[^"]*"[^>]*href="\/people\/([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  let m: RegExpExecArray | null;
  while ((m = tileRe.exec(html))) {
    const name = decodeURIComponent(m[1]);
    const fm = m[2].match(/\/api\/face\/([a-f0-9]+)/);
    if (fm) map.set(name, fm[1]);
  }
  return map;
}

async function resolveCoverFace(
  personId: string,
  exifName: string,
  preferredFaceId: string,
  fallbackFaceId?: string,
): Promise<CoverMatch> {
  const targets = [preferredFaceId, ...(fallbackFaceId ? [fallbackFaceId] : [])];
  for (const targetId of targets) {
    for (let page = 1; page <= 25; page++) {
      const res = await fetch(`${BASE}/people/${encodeURIComponent(exifName)}/faces?page=${page}`);
      if (!res.ok) break;
      const html = await res.text();
      const fm = html.match(/const FACES = new Map\((\[[\s\S]*?\])\.map/);
      if (!fm) break;
      const faces = JSON.parse(fm[1]) as Array<{ id: string; path: string; rotation: number }>;
      const hit = faces.find((f) => f.id === targetId);
      if (hit) {
        return {
          personId,
          exifName,
          faceId: hit.id,
          path: hit.path,
          rotation: hit.rotation || 0,
        };
      }
      if (!html.includes(`page=${page + 1}`)) break;
    }
  }
  throw new Error(`Could not resolve cover face for ${exifName} (${personId})`);
}

async function fetchExifDate(photoPath: string): Promise<string | undefined> {
  try {
    const res = await fetch(`${BASE}/api/exif?source_file=${encodeURIComponent(photoPath)}`);
    if (!res.ok) return formatExifDate(undefined, photoPath);
    const row = (await res.json()) as Record<string, string>;
    const raw = row.DateTimeOriginal || row.CreateDate || row.ModifyDate || '';
    return formatExifDate(raw, photoPath);
  } catch {
    return formatExifDate(undefined, photoPath);
  }
}

async function downloadJpeg(url: string, destPath: string): Promise<number> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error(`Not a valid JPEG (${buf.length} bytes) from ${url}`);
  }
  fs.writeFileSync(destPath, buf);
  return buf.length;
}

function nextMediaId(media: Record<string, MediaItem>): string {
  let max = 0;
  for (const id of Object.keys(media)) {
    const n = Number(id.replace(/^M/, ''));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `M${max + 1}`;
}

async function main() {
  fs.mkdirSync(ICONS_DIR, { recursive: true });

  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/meta.json'), 'utf8')) as FamilyTreeData['meta'];
  const people = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/people.json'), 'utf8')) as Record<string, Person>;
  const media = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/media.json'), 'utf8')) as Record<string, MediaItem>;

  const coverMap = await fetchCoverFaceMap();
  const summary: Array<{
    personId: string;
    fullName: string;
    exifName: string;
    mediaId: string;
    portraitFile: string;
    iconFile: string;
    portraitBytes: number;
    iconBytes: number;
    date?: string;
  }> = [];

  for (const match of EXIF_TREE_MATCHES) {
    const person = people[match.personId];
    if (!person) throw new Error(`Missing person ${match.personId}`);
    const preferred = coverMap.get(match.exifName);
    if (!preferred) throw new Error(`Missing cover face for ${match.exifName}`);

    const cover = match.overrideCover
      ? { personId: match.personId, exifName: match.exifName, ...match.overrideCover }
      : await resolveCoverFace(match.personId, match.exifName, preferred);

    const safeName = person.fullName.replace(/[<>:"/\\|?*]/g, '_');
    const portraitFilename = `${safeName} - Portrait.jpg`;
    const portraitRel = `./media/${portraitFilename}`;
    const portraitDest = path.join(MEDIA_DIR, portraitFilename);

    const iconRel = `./media/icons/${person.id}-face.jpg`;
    const iconDest = path.join(ICONS_DIR, `${person.id}-face.jpg`);

    const fullUrl = `${BASE}/api/image${encodePhotoPath(cover.path)}${cover.rotation ? `?rotate=${cover.rotation}` : ''}`;
    const faceUrl = `${BASE}/api/face/${cover.faceId}`;

    const [portraitBytes, iconBytes, captureDate] = await Promise.all([
      downloadJpeg(fullUrl, portraitDest),
      downloadJpeg(faceUrl, iconDest),
      fetchExifDate(cover.path),
    ]);

    // Reuse existing portrait MediaItem if already synced for this file
    const existing = Object.values(media).find((m) => m.filename === portraitFilename);
    const mediaId = existing ? existing.id : nextMediaId(media);

    media[mediaId] = {
      id: mediaId,
      file: portraitRel,
      filename: portraitFilename,
      format: 'jpg',
      type: 'PHOTO',
      title: `${person.fullName} (Portrait)`,
      ...(captureDate ? { date: captureDate } : {}),
      sizeBytes: portraitBytes,
      missing: false,
      iconFile: iconRel,
      sourceUrl: `${BASE}/people/${encodeURIComponent(match.exifName)}`,
      sourceLabel: `Family Photo Library: ${match.exifName}`,
    };

    // Attach to person's direct media list and mark as primary portrait
    const otherRefs = person.media
      .filter((ref) => ref.mediaId !== mediaId)
      .map((ref) => ({ ...ref, isPrimary: false }));
    person.media = [
      {
        mediaId,
        title: `${person.fullName} (Portrait)`,
        ...(captureDate ? { date: captureDate } : {}),
        isPrimary: true,
      },
      ...otherRefs,
    ];

    summary.push({
      personId: person.id,
      fullName: person.fullName,
      exifName: match.exifName,
      mediaId,
      portraitFile: portraitRel,
      iconFile: iconRel,
      portraitBytes,
      iconBytes,
      date: captureDate,
    });
    console.log(
      `[OK] ${person.id.padEnd(4)} ${person.fullName.padEnd(25)} <- ${match.exifName.padEnd(14)} (${Math.round(portraitBytes / 1024)} KB full, ${Math.round(iconBytes / 1024)} KB face, ${captureDate || 'no date'})`,
    );
  }

  meta.updatedAt = new Date().toISOString();
  meta.stats.mediaCount = Object.keys(media).length;

  fs.writeFileSync(path.join(ROOT, 'data/meta.json'), JSON.stringify(meta, null, 2) + '\n');
  fs.writeFileSync(path.join(ROOT, 'data/people.json'), JSON.stringify(people, null, 2) + '\n');
  fs.writeFileSync(path.join(ROOT, 'data/media.json'), JSON.stringify(media, null, 2) + '\n');

  console.log(`\nSynced ${summary.length} portraits and face icons (total media items: ${meta.stats.mediaCount}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
