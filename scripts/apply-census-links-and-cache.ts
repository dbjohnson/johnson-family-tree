import fs from 'node:fs';
import path from 'node:path';
import type { Citation, Family, MediaItem, Person } from '../../family-tree-app/src/types/familyTree.ts';

interface MatchedEntry {
  mediaId: string;
  filename: string;
  year: string;
  pub: string;
  roll: string;
  state: string;
  county: string;
  frame: number;
  iaId: string;
  leaf: number;
  corr: number;
  margin: number;
  sourceUrl: string;
  remoteUrl: string;
}

interface UnmatchedEntry {
  mediaId: string;
  filename: string;
  year: string;
  pub?: string;
  roll?: string;
  state: string;
  county: string;
  page: string;
  iaId?: string;
  reason?: string;
}

const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, '.cache', 'media');
fs.mkdirSync(CACHE_DIR, { recursive: true });

const matchFile = '/tmp/ia_page_matches.json';
if (!fs.existsSync(matchFile)) {
  throw new Error(`Missing ${matchFile}. Run scripts/match-archive-pages.py first.`);
}

const { matched, unmatched } = JSON.parse(fs.readFileSync(matchFile, 'utf8')) as {
  matched: Record<string, MatchedEntry>;
  unmatched: UnmatchedEntry[];
};

const media = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/media.json'), 'utf8')) as Record<string, MediaItem>;
const people = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/people.json'), 'utf8')) as Record<string, Person>;
const families = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/families.json'), 'utf8')) as Record<string, Family>;

async function downloadWithRetry(url: string, destPath: string, retries = 3): Promise<number> {
  if (fs.existsSync(destPath)) {
    const buf = fs.readFileSync(destPath);
    if (buf.length > 15_000 && buf[0] === 0xff && buf[1] === 0xd8) {
      return buf.length;
    }
  }
  let lastErr: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'JohnsonFamilyTree/1.0' },
        redirect: 'follow',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 15_000 || buf[0] !== 0xff || buf[1] !== 0xd8) {
        throw new Error(`Invalid JPEG (${buf.length} bytes)`);
      }
      const tmp = `${destPath}.tmp.${process.pid}`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, destPath);
      return buf.length;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  throw lastErr;
}

async function runPool<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>): Promise<void> {
  let idx = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (idx < items.length) {
      const current = items[idx++];
      await fn(current);
    }
  });
  await Promise.all(workers);
}

function addWebTagToCitations(
  cits: Citation[] | undefined,
  linkByMediaId: Map<string, { url: string; name: string }>,
): number {
  if (!cits) return 0;
  let added = 0;
  for (const c of cits) {
    for (const mr of c.mediaRefs || []) {
      const link = linkByMediaId.get(mr.mediaId);
      if (!link) continue;
      c.webTags ||= [];
      const existingIdx = c.webTags.findIndex((wt) => wt.url.includes('archive.org/details/'));
      if (existingIdx >= 0) {
        c.webTags[existingIdx] = link;
      } else if (!c.webTags.some((wt) => wt.url === link.url)) {
        c.webTags.push(link);
        added++;
      }
    }
  }
  return added;
}

async function main() {
  const matchedList = Object.values(matched);
  let cachedOk = 0;
  let removedLocal = 0;
  let cacheFailures = 0;

  const linkByMediaId = new Map<string, { url: string; name: string }>();

  await runPool(matchedList, 10, async (entry) => {
    const item = media[entry.mediaId];
    if (!item) return;
    const ext = path.extname(item.filename) || '.jpg';
    const cachePath = path.join(CACHE_DIR, `${item.id}${ext}`);
    try {
      const sizeBytes = await downloadWithRetry(entry.remoteUrl, cachePath);
      item.remoteUrl = entry.remoteUrl;
      item.sourceUrl = entry.sourceUrl;
      item.sourceLabel = `Internet Archive: ${entry.year} U.S. Census (${entry.pub} Roll ${entry.roll}, Page n${entry.leaf})`;
      item.sizeBytes = sizeBytes;
      item.missing = false;
      cachedOk++;

      linkByMediaId.set(item.id, {
        url: entry.sourceUrl,
        name: `${entry.year} U.S. Census microfilm page (${entry.pub} Roll ${entry.roll}, Internet Archive)`,
      });

      const localPath = path.join(ROOT, 'media', item.filename);
      if (fs.existsSync(localPath)) {
        fs.unlinkSync(localPath);
        removedLocal++;
      }
    } catch (err) {
      cacheFailures++;
      console.error(`[FAIL] ${entry.mediaId} (${entry.filename}): ${String(err)}`);
    }
  });

  // Attach public catalog/roll links to unmatched census items while keeping their local files intact
  let linkedLocalOnly = 0;
  for (const u of unmatched) {
    const item = media[u.mediaId];
    if (!item) continue;
    if (u.year === '1940') {
      item.sourceUrl = 'https://catalog.archives.gov/id/16660414';
      item.sourceLabel = 'NARA Catalog: 1940 U.S. Census (T627)';
    } else if (u.year === '1930' && /decatur/i.test(u.county)) {
      item.sourceUrl = 'https://www.archives.gov/research/census/1930';
      item.sourceLabel = 'NARA: 1930 U.S. Census (T626 Roll 2245, local copy retained)';
    } else if (u.iaId) {
      item.sourceUrl = `https://archive.org/details/${u.iaId}`;
      item.sourceLabel = `Internet Archive: ${u.year} U.S. Census roll (${u.pub || ''} Roll ${u.roll || ''})`.replace(/\(\s+/, '(');
      linkByMediaId.set(item.id, {
        url: item.sourceUrl,
        name: `${u.year} U.S. Census microfilm roll (${u.pub || ''} Roll ${u.roll || ''}, Internet Archive)`.replace(/\(\s+/, '('),
      });
    } else {
      item.sourceUrl = `https://www.archives.gov/research/census/${u.year}`;
      item.sourceLabel = `NARA: ${u.year} U.S. Census`;
    }
    linkedLocalOnly++;
  }

  let webTagsAdded = 0;
  for (const p of Object.values(people)) {
    webTagsAdded += addWebTagToCitations(p.nameCitations, linkByMediaId);
    webTagsAdded += addWebTagToCitations(p.citations, linkByMediaId);
    webTagsAdded += addWebTagToCitations(p.birth?.citations, linkByMediaId);
    webTagsAdded += addWebTagToCitations(p.death?.citations, linkByMediaId);
    webTagsAdded += addWebTagToCitations(p.burial?.citations, linkByMediaId);
    for (const r of p.residences) webTagsAdded += addWebTagToCitations(r.citations, linkByMediaId);
    for (const e of p.events) webTagsAdded += addWebTagToCitations(e.citations, linkByMediaId);
  }
  for (const f of Object.values(families)) {
    webTagsAdded += addWebTagToCitations(f.marriage?.citations, linkByMediaId);
  }

  fs.writeFileSync(path.join(ROOT, 'data/media.json'), JSON.stringify(media, null, 2) + '\n');
  fs.writeFileSync(path.join(ROOT, 'data/people.json'), JSON.stringify(people, null, 2) + '\n');
  fs.writeFileSync(path.join(ROOT, 'data/families.json'), JSON.stringify(families, null, 2) + '\n');

  console.log(
    JSON.stringify(
      {
        matchedAttempted: matchedList.length,
        cachedOk,
        removedLocal,
        cacheFailures,
        linkedLocalOnly,
        webTagsAdded,
        remainingFilesInMediaDir: fs.readdirSync(path.join(ROOT, 'media')).length,
        cachedFilesInDotCache: fs.readdirSync(CACHE_DIR).length,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
