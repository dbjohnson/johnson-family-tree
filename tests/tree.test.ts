import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { packGedcom, unpackGedcom } from '../src/lib/gedcom.ts';
import { computeTreeLayout } from '../src/lib/treeLayout.ts';
import {
  buildGrandparentalLineIndex,
  computeTreeStats,
  consumeInlineLineChips,
  createInlineLineChipTracker,
  describeRelationship,
  getGrandparentalLinesForPerson,
} from '../src/lib/relationships.ts';
import {
  addChildToPerson,
  addParentToPerson,
  addSpouseToPerson,
  createPerson,
  deletePerson,
  getMediaBacklinks,
  getPersonResearchLinks,
  getPrimaryPortrait,
  removeMediaPersonTag,
  unlinkChildFromFamily,
  updateFamilyMarriage,
  updatePerson,
  updatePersonMediaCrop,
  upsertMediaPersonTag,
} from '../src/lib/treeOps.ts';
import { createTreeMiddleware, loadTreeFromDisk, saveTreeToDisk } from '../src/server/treeApi.ts';
import {
  normalizeDate,
  normalizePlace,
  validateTreeDates,
} from '../src/lib/normalize.ts';
import { parseInlineTokens, parseNoteBlocks, sanitizeLinkUrl } from '../src/lib/noteFormat.ts';
import { buildRootPersonUrl, getPersonSlug, resolvePersonFromParam } from '../src/lib/personLinks.ts';
import { buildMigrationData, resolveRawPlace } from '../src/lib/migration.ts';
import { deriveFolderSecret, deriveFolderSecretSync } from '../src/lib/staticSite.ts';
import { mergeTrees } from '../src/lib/treeSync.ts';
import { buildUiStateUrl, parseUiStateFromSearch } from '../src/lib/urlState.ts';
import {
  extractReferencedEntityIds,
  HISTORY_DOCUMENT_PLATES,
  matchHistoryDocumentPlateIds,
} from '../src/lib/historyDocuments.ts';
import {
  exportHistoryAsMarkdown,
  findVisibleRawRecordIds,
  generateAncestorHistory,
  resolvePersonAncestorHistory,
} from '../src/lib/ancestorHistory.ts';
import {
  getLocalWikiFallback,
  linkWikipediaTopicsInMarkdown,
  parseWikipediaSlug,
} from '../src/lib/wikiLinks.ts';

const rootDir = process.cwd();

test('unpacked data/ integrity and ./media link redirection', () => {
  const data = loadTreeFromDisk(rootDir);
  assert.ok(Object.keys(data.people).length >= 400);
  assert.ok(Object.keys(data.families).length >= 90);
  assert.ok(Object.keys(data.sources).length >= 56);
  assert.ok(Object.keys(data.repositories).length >= 2);
  assert.ok(Object.keys(data.media).length >= 189);
  assert.equal(data.meta.stats.unresolvedMediaRefs, 0);

  // Verify zero broken person/family references and zero duplicate residences/citations/parent-families
  for (const p of Object.values(data.people)) {
    assert.equal(
      new Set(p.familyAsSpouseIds).size,
      p.familyAsSpouseIds.length,
      `Duplicate spouse family ID on ${p.id}`,
    );
    assert.equal(
      new Set(p.familyAsChildIds).size,
      p.familyAsChildIds.length,
      `Duplicate child family ID on ${p.id}`,
    );
    assert.ok(
      p.familyAsChildIds.length <= 1,
      `Person ${p.id} (${p.fullName}) belongs to multiple parent families: ${p.familyAsChildIds.join(', ')}`,
    );
    for (const fid of [...p.familyAsSpouseIds, ...p.familyAsChildIds]) {
      assert.ok(data.families[fid], `Broken family ref ${fid} on ${p.id}`);
    }
    const resKeys = new Set<string>();
    for (const r of p.residences) {
      const k = `${(r.date || '').trim().toLowerCase()}|${(r.place || '').trim().toLowerCase()}`;
      assert.ok(!resKeys.has(k), `Duplicate residence on ${p.id} (${p.fullName}): ${k}`);
      resKeys.add(k);
    }
    const checkUniqueCits = (label: string, cits?: Array<{ sourceId: string; page?: string }>) => {
      if (!cits) return;
      const seen = new Set<string>();
      for (const c of cits) {
        const k = `${c.sourceId}|${(c.page || '').trim().replace(/\s+/g, ' ').toLowerCase()}`;
        assert.ok(!seen.has(k), `Duplicate citation on ${p.id} ${label}: ${k}`);
        seen.add(k);
      }
    };
    checkUniqueCits('name', p.nameCitations);
    checkUniqueCits('general', p.citations);
    checkUniqueCits('birth', p.birth?.citations);
    checkUniqueCits('death', p.death?.citations);
    checkUniqueCits('burial', p.burial?.citations);
    for (const r of p.residences) checkUniqueCits(`residence ${r.date || ''}`, r.citations);
    for (const e of p.events) checkUniqueCits(`event ${e.type}`, e.citations);
  }
  for (const f of Object.values(data.families)) {
    assert.equal(new Set(f.childIds).size, f.childIds.length, `Duplicate childId in ${f.id}`);
    for (const pid of [f.husbandId, f.wifeId, ...f.childIds].filter(Boolean)) {
      assert.ok(data.people[pid!], `Broken person ref ${pid} on ${f.id}`);
    }
  }

  // Verify zero ancestry.com URLs remain on U.S. Federal Census citations
  const federalCensusSources = new Set([
    'S1', 'S4', 'S6', 'S7', 'S9', 'S10', 'S16', 'S17', 'S19', 'S29', 'S30', 'S39', 'S46', 'S54',
  ]);
  let naraLinkCount = 0;
  for (const p of Object.values(data.people)) {
    const allCits = [
      ...p.nameCitations,
      ...p.citations,
      ...(p.birth?.citations || []),
      ...(p.death?.citations || []),
      ...(p.burial?.citations || []),
      ...p.residences.flatMap((r) => r.citations || []),
      ...p.events.flatMap((e) => e.citations || []),
    ];
    for (const c of allCits) {
      if (!federalCensusSources.has(c.sourceId)) continue;
      for (const wt of c.webTags || []) {
        assert.ok(
          !/ancestry\.com/i.test(wt.url),
          `Found ancestry.com URL on federal census citation (${c.sourceId}): ${wt.url}`,
        );
        if (/archives\.gov/i.test(wt.url)) naraLinkCount++;
      }
    }
  }
  assert.ok(naraLinkCount > 1000, `Expected >1000 official NARA census links, got ${naraLinkCount}`);

  // Ensure I1 and I333 share a single family with no duplicate union
  const i1i333Fams = Object.values(data.families).filter(
    (f) => f.husbandId === 'I1' && f.wifeId === 'I333',
  );
  assert.equal(i1i333Fams.length, 1, 'I1 and I333 should have exactly one shared family');
  assert.ok(i1i333Fams[0].childIds.includes('I424'), 'Eliza Jane (I424) should be in F1');

  let remoteCensusCount = 0;
  for (const item of Object.values(data.media)) {
    assert.ok(item.file.startsWith('./media/'), `Expected ./media/ prefix, got ${item.file}`);
    assert.ok(!item.missing, `Media marked missing: ${item.file}`);
    if (item.iconFile) {
      assert.ok(item.iconFile.startsWith('./media/'), `Expected ./media/ prefix on iconFile, got ${item.iconFile}`);
      assert.ok(fs.existsSync(path.join(rootDir, item.iconFile)), `Icon file missing on disk: ${item.iconFile}`);
    }
    if (item.remoteUrl) {
      remoteCensusCount++;
      assert.ok(item.sourceUrl?.startsWith('https://'), `Missing sourceUrl on remote media ${item.id}`);
      const ext = path.extname(item.filename) || '.jpg';
      const cachePath = path.join(rootDir, '.cache', 'media', `${item.id}${ext}`);
      assert.ok(fs.existsSync(cachePath), `Cached file missing on disk for ${item.id}: ${cachePath}`);
    } else {
      assert.ok(fs.existsSync(path.join(rootDir, item.file)), `File missing on disk: ${item.file}`);
    }
  }
  assert.ok(remoteCensusCount >= 40, `Expected migrated remote census scans, got ${remoteCensusCount}`);

  // Verify the GUID-suffixed Hodges Bible record redirected cleanly to ./media/Hodges Bible record.htm
  const hodges = Object.values(data.media).find((m) => m.filename === 'Hodges Bible record.htm');
  assert.ok(hodges, 'Hodges Bible record.htm should exist in media catalog');
  assert.ok(
    hodges.originalPaths?.some((p) => p.includes('F35770DC3E52498BADEA9E173DCCE490')),
    'GUID-suffixed Hodges Bible path should be redirected to Hodges Bible record.htm',
  );
});

test('GEDCOM export and round-trip unpack preserves records and ./media paths', () => {
  const original = loadTreeFromDisk(rootDir);
  const exported = packGedcom(original);
  assert.ok(exported.includes('0 HEAD'));
  assert.ok(exported.includes('0 TRLR'));

  const fileLines = exported
    .split('\n')
    .filter((l) => /^\d+\s+FILE\s+/.test(l) && !l.startsWith('1 FILE '));
  assert.ok(fileLines.length > 1000, 'Should export media FILE references');
  for (const line of fileLines) {
    assert.ok(line.includes('FILE ./media/'), `Exported FILE tag not redirected: ${line}`);
  }

  const mediaFiles = new Map<string, number>();
  for (const name of fs.readdirSync(path.join(rootDir, 'media'))) {
    mediaFiles.set(name, fs.statSync(path.join(rootDir, 'media', name)).size);
  }
  // Include remote-hosted media items whose local copies were replaced by .cache/media/
  for (const item of Object.values(original.media)) {
    if (item.remoteUrl && !mediaFiles.has(item.filename)) {
      mediaFiles.set(item.filename, item.sizeBytes || 0);
    }
  }
  const reparsed = unpackGedcom(exported, { mediaFiles });
  assert.equal(Object.keys(reparsed.people).length, Object.keys(original.people).length);
  assert.equal(Object.keys(reparsed.families).length, Object.keys(original.families).length);
  assert.equal(Object.keys(reparsed.sources).length, Object.keys(original.sources).length);
  assert.equal(reparsed.meta.stats.unresolvedMediaRefs, 0);
});

test('tree editing operations preserve referential integrity', () => {
  const base = loadTreeFromDisk(rootDir);
  const { data: d1, personId: newId } = createPerson(base, {
    givenName: 'Test',
    surname: 'Johnson',
    sex: 'F',
    birthDate: '1 JAN 2025',
  });
  assert.equal(d1.people[newId].fullName, 'Test Johnson');

  const d2 = addChildToPerson(d1, 'I1', newId);
  const f1 = d2.families['F1'];
  assert.ok(f1.childIds.includes(newId));
  assert.ok(d2.people[newId].familyAsChildIds.includes('F1'));

  const d3 = unlinkChildFromFamily(d2, 'F1', newId);
  assert.ok(!d3.families['F1'].childIds.includes(newId));
  assert.ok(!d3.people[newId].familyAsChildIds.includes('F1'));

  const { data: d4, personId: spouseId } = createPerson(d3, {
    givenName: 'Partner',
    surname: 'Smith',
    sex: 'M',
  });
  const { data: d5, familyId: newFamId } = addSpouseToPerson(d4, newId, spouseId, '2026', 'Chicago, IL');
  assert.equal(d5.families[newFamId].marriage?.date, '2026');

  const d6 = updateFamilyMarriage(d5, newFamId, '2027', 'Boston, MA');
  assert.equal(d6.families[newFamId].marriage?.place, 'Boston, Massachusetts, USA');

  const { data: d7, personId: fatherId } = createPerson(d6, { givenName: 'Dad', surname: 'Test', sex: 'M' });
  const d8 = addParentToPerson(d7, newId, fatherId, 'father');
  assert.ok(d8.people[newId].familyAsChildIds.length === 1);

  const d9 = deletePerson(d8, newId);
  assert.equal(d9.people[newId], undefined);

  // Regression: adding Father I1 then Mother I333 to a standalone child must merge into existing F1
  const { data: s1, personId: kidId } = createPerson(base, {
    givenName: 'Standalone',
    surname: 'Johnson',
    sex: 'F',
  });
  const s2 = addParentToPerson(s1, kidId, 'I1', 'father');
  const s3 = addParentToPerson(s2, kidId, 'I333', 'mother');
  const shared = Object.values(s3.families).filter(
    (f) => f.husbandId === 'I1' && f.wifeId === 'I333',
  );
  assert.equal(shared.length, 1, 'Should merge into F1 instead of creating duplicate family');
  assert.ok(shared[0].childIds.includes(kidId));
  assert.deepEqual(s3.people['I333'].familyAsSpouseIds, ['F1']);

  const layout = computeTreeLayout(s3, 'I1', 'vertical', 2, 2);
  const susanNodes = layout.nodes.filter((n) => n.personId === 'I333');
  assert.equal(susanNodes.length, 1, 'Susan should appear once in tree layout');
});

test('tree layouts and relationship calculator work on Johnson data', () => {
  const data = loadTreeFromDisk(rootDir);

  for (const mode of ['vertical', 'horizontal'] as const) {
    for (const focusId of ['I1', 'I2']) {
      const layout = computeTreeLayout(data, focusId, mode, 3, 2);
      assert.ok(layout.nodes.length > 0, `Layout ${mode} for ${focusId} should produce nodes`);
      // Ensure no two nodes overlap
      for (let i = 0; i < layout.nodes.length; i++) {
        for (let j = i + 1; j < layout.nodes.length; j++) {
          const a = layout.nodes[i];
          const b = layout.nodes[j];
          const overlapsX = a.x < b.x + b.width && a.x + a.width > b.x;
          const overlapsY = a.y < b.y + b.height && a.y + a.height > b.y;
          assert.ok(!(overlapsX && overlapsY), `Overlap in ${mode} (${focusId}) between ${a.personId} and ${b.personId}`);
        }
      }
    }
  }

  // Horizontal layout includes ancestors to the right and descendants + spouse to the left/center
  const horiz = computeTreeLayout(data, 'I1', 'horizontal', 3, 2);
  const focus = horiz.nodes.find((n) => n.personId === 'I1')!;
  const father = horiz.nodes.find((n) => n.personId === 'I2')!;
  const daughter = horiz.nodes.find((n) => n.personId === 'I335')!;
  const spouse = horiz.nodes.find((n) => n.personId === 'I333')!;
  assert.ok(focus && father && daughter && spouse);
  assert.ok(father.x > focus.x, 'Ancestors should sit to the right of root in horizontal layout');
  assert.ok(daughter.x < focus.x, 'Descendants should sit to the left of root in horizontal layout');
  assert.equal(spouse.x, focus.x, 'Spouse should sit in the focus column in horizontal layout');

  assert.equal(describeRelationship(data, 'I1', 'I1'), 'Root person');
  assert.equal(describeRelationship(data, 'I1', 'I2'), 'Father');

  // Verify describeRelationship never crashes or recurses infinitely on any person in the archive
  for (const p of Object.values(data.people)) {
    describeRelationship(data, data.meta.rootPersonId, p.id);
  }

  const stats = computeTreeStats(data);
  assert.equal(stats.disconnectedPeople.length, 8);
});

test('places and dates are normalized and idempotent with zero format errors', () => {
  const data = loadTreeFromDisk(rootDir);

  assert.equal(normalizePlace('Decatur Co., TN'), 'Decatur County, Tennessee, USA');
  assert.equal(normalizePlace('Decatur'), 'Decatur County, Tennessee, USA');
  assert.equal(normalizePlace('Parsons, Decatur Co., YN'), 'Parsons, Decatur County, Tennessee, USA');
  assert.equal(normalizePlace('Halifax County, Virgina'), 'Halifax County, Virginia, USA');
  assert.equal(normalizePlace("Prince George's County, Maryland"), "Prince George's County, Maryland, USA");
  assert.equal(normalizePlace('Jonesboro, Ak'), 'Jonesboro, Arkansas, USA');

  assert.equal(normalizeDate('31 JULY 2021').value, '31 JUL 2021');
  assert.equal(normalizeDate('16 aug 2019').value, '16 AUG 2019');
  assert.equal(normalizeDate('1770S').value, 'BET 1770 AND 1779');
  assert.equal(normalizeDate('1782–1785').value, 'BET 1782 AND 1785');
  assert.equal(normalizeDate('31 FEB 1920').valid, false);
  assert.equal(normalizeDate('29 FEB 1816').valid, true);

  // Idempotency across all saved places and zero date-format errors
  for (const p of Object.values(data.people)) {
    for (const pl of [p.birth?.place, p.death?.place, p.burial?.place, ...p.residences.map((r) => r.place)]) {
      if (pl) assert.equal(normalizePlace(pl), pl, `Non-normalized place: ${pl}`);
    }
  }
  const formatIssues = validateTreeDates(data).filter((i) => i.category === 'date-format');
  assert.equal(formatIssues.length, 0, `Found unnormalized/invalid dates: ${JSON.stringify(formatIssues)}`);
});

test('note formatter parses links, bare URLs, lists, quotes, and rejects unsafe URLs', () => {
  assert.equal(sanitizeLinkUrl('https://archives.gov/census'), 'https://archives.gov/census');
  assert.equal(sanitizeLinkUrl('www.findagrave.com/memorial/123'), 'https://www.findagrave.com/memorial/123');
  assert.equal(sanitizeLinkUrl('javascript:alert(1)'), null);

  const inline = parseInlineTokens('See [Find a Grave](https://findagrave.com/1) and https://archives.gov/1930. Also **bold** and *italic*.');
  assert.ok(inline.some((t) => t.kind === 'link' && t.label === 'Find a Grave' && t.url === 'https://findagrave.com/1'));
  assert.ok(inline.some((t) => t.kind === 'link' && t.url === 'https://archives.gov/1930'));
  assert.ok(inline.some((t) => t.kind === 'bold' && t.text === 'bold'));
  assert.ok(inline.some((t) => t.kind === 'italic' && t.text === 'italic'));

  const unsafe = parseInlineTokens('Bad [click](javascript:alert(1))');
  assert.ok(!unsafe.some((t) => t.kind === 'link'));

  const blocks = parseNoteBlocks('## Obituary\n> Born in Decatur County.\n- Married 1940\n- Lived in Parsons');
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].kind, 'heading');
  assert.equal(blocks[1].kind, 'quote');
  assert.equal(blocks[2].kind, 'ul');
});

test('static site PBKDF2-SHA256 folder derivation matches Node crypto bit-for-bit', async () => {
  const saltHex = '0123456789abcdef0123456789abcdef';
  const expected = crypto
    .pbkdf2Sync(Buffer.from('family-secret', 'utf8'), Buffer.from(saltHex, 'hex'), 2000, 32, 'sha256')
    .toString('hex')
    .slice(0, 32);
  assert.equal(deriveFolderSecretSync('family-secret', saltHex, 2000), expected);
  assert.equal(await deriveFolderSecret('family-secret', saltHex, 2000), expected);
});

test('URL root person slugs resolve uniquely by slug, name, and ID', () => {
  const data = loadTreeFromDisk(rootDir);

  assert.equal(getPersonSlug(data, 'I1'), 'david-bryan-johnson');
  assert.equal(getPersonSlug(data, 'I2'), 'jay-wolbert-johnson');
  assert.equal(resolvePersonFromParam(data, 'jay-wolbert-johnson'), 'I2');
  assert.equal(resolvePersonFromParam(data, 'Jay Wolbert Johnson'), 'I2');
  assert.equal(resolvePersonFromParam(data, 'i2'), 'I2');
  assert.equal(resolvePersonFromParam(data, 'nonexistent-person'), null);

  // Every person in the tree must produce a slug that round-trips back to the exact same person
  for (const id of Object.keys(data.people)) {
    const slug = getPersonSlug(data, id);
    assert.equal(resolvePersonFromParam(data, slug), id, `Slug ${slug} did not round-trip to ${id}`);
  }

  const shareUrl = buildRootPersonUrl(data, 'I334', 'https://example.org/johnson-family-tree/?foo=1');
  assert.equal(shareUrl, 'https://example.org/johnson-family-tree/?foo=1&root=brent-paul-johnson');
});

test('HTTP API serves tree JSON, ./media files, archival docs, and GEDCOM export', async () => {
  const mw = createTreeMiddleware(rootDir);
  const server = http.createServer((req, res) => {
    void mw(req, res, () => {
      res.statusCode = 404;
      res.end('Not found');
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const treeRes = await fetch(`${baseUrl}/api/tree`);
    assert.equal(treeRes.status, 200);
    const treeJson = (await treeRes.json()) as { meta: { stats: { peopleCount: number } } };
    assert.ok(treeJson.meta.stats.peopleCount >= 400);

    const imgRes = await fetch(`${baseUrl}/media/${encodeURIComponent('Lou Nell Johnson.jpg')}`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/jpeg');

    const iconRes = await fetch(`${baseUrl}/media/icons/I1-face.jpg`);
    assert.equal(iconRes.status, 200);
    assert.equal(iconRes.headers.get('content-type'), 'image/jpeg');

    const treeData = loadTreeFromDisk(rootDir);
    const remoteSample = Object.values(treeData.media).find((m) => Boolean(m.remoteUrl));
    assert.ok(remoteSample, 'Expected at least one remote-cached census media item');
    const cachedRes = await fetch(`${baseUrl}/api/media/cached/${encodeURIComponent(remoteSample.id)}`);
    assert.equal(cachedRes.status, 200);
    assert.equal(cachedRes.headers.get('content-type'), 'image/jpeg');

    const docRes = await fetch(
      `${baseUrl}/api/media/document?file=${encodeURIComponent('Hodges Bible record.htm')}`,
    );
    assert.equal(docRes.status, 200);
    const docJson = (await docRes.json()) as { html: string };
    assert.ok(docJson.html.length > 100);

    const gedRes = await fetch(`${baseUrl}/api/export/gedcom`);
    assert.equal(gedRes.status, 200);
    const gedText = await gedRes.text();
    assert.ok(gedText.includes('FILE ./media/'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('HTTP API supports streaming video uploads and byte-range playback', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'family-tree-video-'));
  fs.cpSync(path.join(rootDir, 'data'), path.join(tmpRoot, 'data'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, 'media'), { recursive: true });

  const mw = createTreeMiddleware(tmpRoot);
  const server = http.createServer((req, res) => {
    void mw(req, res, () => {
      res.statusCode = 404;
      res.end('Not found');
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const sampleVideo = Buffer.from('00000018667479706d703432000000006d70343269736f6d', 'hex');
    const uploadRes = await fetch(
      `${baseUrl}/api/media/upload?filename=${encodeURIComponent('Family Reunion.mp4')}&title=${encodeURIComponent('Family Reunion')}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'video/mp4' },
        body: sampleVideo,
      },
    );
    assert.equal(uploadRes.status, 201);
    const uploaded = (await uploadRes.json()) as { item: { id: string; type: string; format: string; filename: string; sizeBytes: number } };
    assert.equal(uploaded.item.type, 'VIDEO');
    assert.equal(uploaded.item.format, 'mp4');
    assert.equal(uploaded.item.sizeBytes, sampleVideo.length);

    const rangeRes = await fetch(`${baseUrl}/media/${encodeURIComponent(uploaded.item.filename)}`, {
      headers: { Range: 'bytes=0-7' },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get('content-type'), 'video/mp4');
    assert.equal(rangeRes.headers.get('accept-ranges'), 'bytes');
    assert.equal(rangeRes.headers.get('content-range'), `bytes 0-7/${sampleVideo.length}`);
    const slice = Buffer.from(await rangeRes.arrayBuffer());
    assert.equal(slice.length, 8);
    assert.deepEqual(slice, sampleVideo.subarray(0, 8));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('per-person thumbnail crops stay isolated across people sharing one source image', () => {
  const data = loadTreeFromDisk(rootDir);
  const { data: d1, personId: pA } = createPerson(data, { givenName: 'Alice', surname: 'Test', sex: 'F' });
  const { data: d2, personId: pB } = createPerson(d1, { givenName: 'Bob', surname: 'Test', sex: 'M' });
  const sharedMediaId = Object.keys(d2.media).find((id) => d2.media[id].format === 'jpg' && !d2.media[id].iconCrop);
  assert.ok(sharedMediaId, 'Expected at least one jpg media item');

  const linked = {
    ...d2,
    people: {
      ...d2.people,
      [pA]: { ...d2.people[pA], media: [{ mediaId: sharedMediaId, isPrimary: true }] },
      [pB]: { ...d2.people[pB], media: [{ mediaId: sharedMediaId, isPrimary: true }] },
    },
  };

  const cropA = { x: 25, y: 30, zoom: 2.5, aspect: 1.5 };
  const cropB = { x: 72, y: 40, zoom: 3.2, aspect: 1.5 };

  const afterA = updatePersonMediaCrop(linked, pA, sharedMediaId, cropA);
  assert.deepEqual(getPrimaryPortrait(afterA, pA)?.crop, cropA);
  assert.equal(getPrimaryPortrait(afterA, pB)?.crop, undefined);
  assert.equal(afterA.media[sharedMediaId].iconCrop, undefined);

  const afterB = updatePersonMediaCrop(afterA, pB, sharedMediaId, cropB);
  assert.deepEqual(getPrimaryPortrait(afterB, pA)?.crop, cropA);
  assert.deepEqual(getPrimaryPortrait(afterB, pB)?.crop, cropB);

  const afterResetA = updatePersonMediaCrop(afterB, pA, sharedMediaId, undefined);
  assert.equal(getPrimaryPortrait(afterResetA, pA)?.crop, undefined);
  assert.deepEqual(getPrimaryPortrait(afterResetA, pB)?.crop, cropB);

  // Legacy shared iconCrop on MediaItem is preserved on the other person when one person edits
  const legacyCrop = { x: 40, y: 45, zoom: 1.8, aspect: 1.5 };
  const withLegacy = {
    ...linked,
    media: {
      ...linked.media,
      [sharedMediaId]: { ...linked.media[sharedMediaId], iconCrop: legacyCrop },
    },
  };
  const migrated = updatePersonMediaCrop(withLegacy, pA, sharedMediaId, cropA);
  assert.deepEqual(getPrimaryPortrait(migrated, pA)?.crop, cropA);
  assert.deepEqual(getPrimaryPortrait(migrated, pB)?.crop, legacyCrop);
  assert.equal(migrated.media[sharedMediaId].iconCrop, undefined);
});

test('getPrimaryPortrait does not auto-select un-marked document or census images as thumbnails', () => {
  const data = loadTreeFromDisk(rootDir);

  // People who only have attached document scans (slave schedules, Bible pages, bios, grave registers)
  // without an explicit portrait must not get a default thumbnail.
  for (const id of ['I81', 'I110', 'I117', 'I178', 'I179', 'I188']) {
    assert.equal(
      getPrimaryPortrait(data, id),
      undefined,
      `Expected no default thumbnail for ${id} (${data.people[id]?.fullName})`,
    );
  }
  // Wiley Evans (I87) has an explicitly marked antique portrait (M312) and should resolve it.
  assert.equal(getPrimaryPortrait(data, 'I87')?.photo.id, 'M312');

  // Newly attached unmarked image on a new person does not become a default thumbnail.
  const { data: d1, personId } = createPerson(data, { givenName: 'Doc', surname: 'Holder', sex: 'M' });
  const censusMediaId = Object.keys(d1.media).find((id) => Boolean(d1.media[id].remoteUrl));
  assert.ok(censusMediaId);
  const withDoc = {
    ...d1,
    people: {
      ...d1.people,
      [personId]: { ...d1.people[personId], media: [{ mediaId: censusMediaId }] },
    },
  };
  assert.equal(getPrimaryPortrait(withDoc, personId), undefined);

  // Explicitly marking isPrimary: false clears a portrait even if a crop was saved.
  const cleared = {
    ...withDoc,
    people: {
      ...withDoc.people,
      [personId]: {
        ...withDoc.people[personId],
        media: [{ mediaId: censusMediaId, isPrimary: false, crop: { x: 50, y: 50, zoom: 2, aspect: 1 } }],
      },
    },
  };
  assert.equal(getPrimaryPortrait(cleared, personId), undefined);
});

test('loadTreeFromDisk and saveTreeToDisk sync media sizeBytes with overwritten files on disk', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'family-tree-size-sync-'));
  fs.cpSync(path.join(rootDir, 'data'), path.join(tmpRoot, 'data'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, 'media'), { recursive: true });

  try {
    const mediaPath = path.join(tmpRoot, 'media', '2002.06 Lucille Johnson.mp4');
    fs.writeFileSync(mediaPath, Buffer.alloc(12345));

    const loaded = loadTreeFromDisk(tmpRoot);
    assert.equal(loaded.media.M206.sizeBytes, 12345);

    // Even if a client sends back a stale sizeBytes on save, disk size wins
    const stale = {
      ...loaded,
      media: {
        ...loaded.media,
        M206: { ...loaded.media.M206, sizeBytes: 999999999 },
      },
    };
    const saved = saveTreeToDisk(tmpRoot, stale);
    assert.equal(saved.media.M206.sizeBytes, 12345);
    const persistedMedia = JSON.parse(
      fs.readFileSync(path.join(tmpRoot, 'data', 'media.json'), 'utf-8'),
    );
    assert.equal(persistedMedia.M206.sizeBytes, 12345);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('mergeTrees merges non-overlapping edits, remaps colliding new IDs, and detects true conflicts', () => {
  const base = loadTreeFromDisk(rootDir);

  // Local edits I1 notes and adds a brand-new person + media
  const localWithPerson = createPerson(base, { givenName: 'Local', surname: 'Newcomer', sex: 'M' });
  const localNewPersonId = localWithPerson.personId;
  const localMediaId = 'M999';
  const local = {
    ...localWithPerson.data,
    people: {
      ...localWithPerson.data.people,
      I1: { ...localWithPerson.data.people.I1, notes: [...localWithPerson.data.people.I1.notes, 'Local note'] },
    },
    media: {
      ...localWithPerson.data.media,
      [localMediaId]: {
        id: localMediaId,
        file: './media/local-pic.jpg',
        filename: 'local-pic.jpg',
        format: 'jpg',
        type: 'PHOTO',
        title: 'Local Pic',
      },
    },
  };

  // Remote edits I1 media + adds a DIFFERENT person with the SAME colliding ID and a DIFFERENT media with the SAME colliding ID
  const remoteWithPerson = createPerson(base, { givenName: 'Remote', surname: 'Cousin', sex: 'F' });
  assert.equal(remoteWithPerson.personId, localNewPersonId, 'Both sides should pick the same next ID');
  const remote = {
    ...remoteWithPerson.data,
    people: {
      ...remoteWithPerson.data.people,
      I1: {
        ...remoteWithPerson.data.people.I1,
        notes: [...remoteWithPerson.data.people.I1.notes, 'Remote note'],
        media: [...remoteWithPerson.data.people.I1.media, { mediaId: localMediaId }],
      },
      [remoteWithPerson.personId]: {
        ...remoteWithPerson.data.people[remoteWithPerson.personId],
        media: [{ mediaId: localMediaId, isPrimary: true }],
      },
    },
    media: {
      ...remoteWithPerson.data.media,
      [localMediaId]: {
        id: localMediaId,
        file: './media/remote-pic.jpg',
        filename: 'remote-pic.jpg',
        format: 'jpg',
        type: 'PHOTO',
        title: 'Remote Pic',
      },
    },
  };

  const res = mergeTrees(base, local, remote);
  assert.equal(res.conflicts.length, 0);
  assert.equal(res.summary.remapped.length, 2);

  // Both notes on I1 survived
  assert.ok(res.merged.people.I1.notes.includes('Local note'));
  assert.ok(res.merged.people.I1.notes.includes('Remote note'));

  // Local new person stayed at original ID; remote new person was remapped to a new ID
  assert.equal(res.merged.people[localNewPersonId].givenName, 'Local');
  const remappedPerson = res.summary.remapped.find((r) => r.collection === 'people');
  const remappedMedia = res.summary.remapped.find((r) => r.collection === 'media');
  assert.ok(remappedPerson && remappedMedia);
  assert.equal(res.merged.people[remappedPerson.to].givenName, 'Remote');
  assert.equal(res.merged.media[localMediaId].filename, 'local-pic.jpg');
  assert.equal(res.merged.media[remappedMedia.to].filename, 'remote-pic.jpg');
  // References to the remapped remote media ID were updated on both I1 and the remapped remote person
  assert.ok(res.merged.people.I1.media.some((m) => m.mediaId === remappedMedia.to));
  assert.ok(res.merged.people[remappedPerson.to].media.some((m) => m.mediaId === remappedMedia.to));

  // Same-field conflict on existing person is detected and respects resolution strategy
  const conflictLocal = {
    ...base,
    people: { ...base.people, I1: { ...base.people.I1, givenName: 'Bryan Local' } },
  };
  const conflictRemote = {
    ...base,
    people: { ...base.people, I1: { ...base.people.I1, givenName: 'Bryan Remote' } },
  };
  const aborted = mergeTrees(base, conflictLocal, conflictRemote, { conflictResolution: 'abort' });
  assert.equal(aborted.conflicts.length, 1);
  assert.equal(aborted.conflicts[0].field, 'givenName');

  const preferRemote = mergeTrees(base, conflictLocal, conflictRemote, { conflictResolution: 'remote' });
  assert.equal(preferRemote.merged.people.I1.givenName, 'Bryan Remote');

  const preferLocal = mergeTrees(base, conflictLocal, conflictRemote, { conflictResolution: 'local' });
  assert.equal(preferLocal.merged.people.I1.givenName, 'Bryan Local');
});

test('Cloudflare Worker enforces password auth, ETag concurrency, history backups, uploads, and Range streaming', async () => {
  const workerMod = (await import('../cloudflare/worker.js')) as {
    default: { fetch: (req: Request, env: Record<string, unknown>) => Promise<Response> };
  };
  const worker = workerMod.default;

  // Minimal in-memory R2Bucket mock supporting get/head/put/onlyIf/range/multipart
  interface MockObj {
    data: Buffer;
    etag: string;
    httpMetadata?: { contentType?: string };
  }
  const store = new Map<string, MockObj>();
  const multiparts = new Map<string, { key: string; contentType?: string; parts: Map<number, Buffer> }>();
  let etagSeq = 1;

  const makeBody = (buf: Buffer) =>
    new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(buf));
        controller.close();
      },
    });

  const bucket = {
    async head(key: string) {
      const obj = store.get(key);
      if (!obj) return null;
      return { size: obj.data.length, etag: obj.etag, httpEtag: `"${obj.etag}"`, httpMetadata: obj.httpMetadata };
    },
    async get(key: string, opts?: { range?: { offset: number; length: number } }) {
      const obj = store.get(key);
      if (!obj) return null;
      const slice = opts?.range
        ? obj.data.subarray(opts.range.offset, opts.range.offset + opts.range.length)
        : obj.data;
      return {
        size: obj.data.length,
        etag: obj.etag,
        httpEtag: `"${obj.etag}"`,
        httpMetadata: obj.httpMetadata,
        body: makeBody(slice),
        async text() {
          return slice.toString('utf8');
        },
      };
    },
    async put(
      key: string,
      value: string | ArrayBuffer | ReadableStream,
      opts?: { httpMetadata?: { contentType?: string }; onlyIf?: { etagMatches?: string } },
    ) {
      const existing = store.get(key);
      if (opts?.onlyIf?.etagMatches && existing && existing.etag !== opts.onlyIf.etagMatches) {
        return null;
      }
      let buf: Buffer;
      if (typeof value === 'string') {
        buf = Buffer.from(value, 'utf8');
      } else if (value instanceof ArrayBuffer) {
        buf = Buffer.from(value);
      } else {
        const chunks: Uint8Array[] = [];
        const reader = value.getReader();
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          if (chunk) chunks.push(chunk);
        }
        buf = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      }
      const etag = `etag-${etagSeq++}`;
      store.set(key, { data: buf, etag, httpMetadata: opts?.httpMetadata });
      return { size: buf.length, etag, httpEtag: `"${etag}"` };
    },
    async createMultipartUpload(key: string, opts?: { httpMetadata?: { contentType?: string } }) {
      const uploadId = `up-${etagSeq++}`;
      multiparts.set(uploadId, { key, contentType: opts?.httpMetadata?.contentType, parts: new Map() });
      return { uploadId };
    },
    resumeMultipartUpload(_key: string, uploadId: string) {
      return {
        async uploadPart(partNumber: number, body: ReadableStream) {
          const mp = multiparts.get(uploadId);
          assert.ok(mp);
          const chunks: Uint8Array[] = [];
          const reader = body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) chunks.push(value);
          }
          const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)));
          mp.parts.set(partNumber, buf);
          return { partNumber, etag: `part-${partNumber}` };
        },
        async complete(parts: Array<{ partNumber: number }>) {
          const mp = multiparts.get(uploadId);
          assert.ok(mp);
          const ordered = parts
            .slice()
            .sort((a, b) => a.partNumber - b.partNumber)
            .map((p) => mp.parts.get(p.partNumber)!);
          const mergedBuf = Buffer.concat(ordered);
          const etag = `etag-${etagSeq++}`;
          store.set(mp.key, {
            data: mergedBuf,
            etag,
            httpMetadata: mp.contentType ? { contentType: mp.contentType } : undefined,
          });
          multiparts.delete(uploadId);
          return { size: mergedBuf.length, etag };
        },
        async abort() {
          multiparts.delete(uploadId);
        },
      };
    },
  };

  const salt = '0123456789abcdef0123456789abcdef';
  const token = deriveFolderSecretSync('family-secret', salt, 1000);
  const authHash = crypto.createHash('sha256').update(token).digest('hex');

  const initialTree = loadTreeFromDisk(rootDir);
  await bucket.put('tree.json', JSON.stringify(initialTree), {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
  });

  const env = {
    BUCKET: bucket,
    AUTH_HASH: authHash,
    AUTH_SALT: salt,
    AUTH_ITERATIONS: '1000',
    SITE_TITLE: 'Johnson Family Tree',
    SLUG_PREFIX: '',
  };

  // Public site-config reports editable + protected
  const cfgRes = await worker.fetch(new Request('https://tree.example.org/site-config.json'), env);
  assert.equal(cfgRes.status, 200);
  const cfg = (await cfgRes.json()) as { protected: boolean; editable: boolean; salt: string };
  assert.equal(cfg.protected, true);
  assert.equal(cfg.editable, true);
  assert.equal(cfg.salt, salt);

  // Unauthenticated access to tree and media is blocked
  assert.equal((await worker.fetch(new Request('https://tree.example.org/api/tree'), env)).status, 401);
  assert.equal((await worker.fetch(new Request('https://tree.example.org/media/any.jpg'), env)).status, 401);

  // Wrong password rejected; correct password sets HttpOnly session cookie
  const badLogin = await worker.fetch(
    new Request('https://tree.example.org/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'wrong-token' }),
    }),
    env,
  );
  assert.equal(badLogin.status, 401);

  const goodLogin = await worker.fetch(
    new Request('https://tree.example.org/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    }),
    env,
  );
  assert.equal(goodLogin.status, 200);
  const cookieHeader = goodLogin.headers.get('Set-Cookie') || '';
  assert.ok(cookieHeader.includes(`ft_session=${token}`));
  assert.ok(cookieHeader.includes('HttpOnly'));
  const sessionCookie = `ft_session=${token}`;

  // Authenticated GET /api/tree returns tree + ETag
  const getRes = await worker.fetch(
    new Request('https://tree.example.org/api/tree', { headers: { Cookie: sessionCookie } }),
    env,
  );
  assert.equal(getRes.status, 200);
  const etag1 = getRes.headers.get('ETag')!;
  assert.ok(etag1);

  // PUT /api/tree succeeds with matching If-Match and creates a _history/ backup
  const editedTree = {
    ...initialTree,
    people: {
      ...initialTree.people,
      I1: { ...initialTree.people.I1, notes: [...initialTree.people.I1.notes, 'Cloud edit'] },
    },
  };
  const putRes = await worker.fetch(
    new Request('https://tree.example.org/api/tree', {
      method: 'PUT',
      headers: {
        Cookie: sessionCookie,
        'Content-Type': 'application/json',
        'If-Match': etag1,
      },
      body: JSON.stringify(editedTree),
    }),
    env,
  );
  assert.equal(putRes.status, 200);
  const historyKeys = [...store.keys()].filter((k) => k.startsWith('_history/'));
  assert.equal(historyKeys.length, 1);

  // PUT /api/tree with stale If-Match returns 409 Conflict
  const conflictRes = await worker.fetch(
    new Request('https://tree.example.org/api/tree', {
      method: 'PUT',
      headers: {
        Cookie: sessionCookie,
        'Content-Type': 'application/json',
        'If-Match': etag1,
      },
      body: JSON.stringify(initialTree),
    }),
    env,
  );
  assert.equal(conflictRes.status, 409);

  // Single-request upload + HTTP Range streaming
  const sampleBytes = Buffer.from('0123456789abcdef', 'utf8');
  const upRes = await worker.fetch(
    new Request('https://tree.example.org/api/media/upload?filename=clip.mp4&title=Family+Clip', {
      method: 'POST',
      headers: { Cookie: sessionCookie, 'Content-Type': 'video/mp4' },
      body: sampleBytes,
    }),
    env,
  );
  assert.equal(upRes.status, 201);
  const uploaded = (await upRes.json()) as { item: { id: string; filename: string; type: string; sizeBytes: number } };
  assert.equal(uploaded.item.type, 'VIDEO');
  assert.equal(uploaded.item.sizeBytes, sampleBytes.length);

  const rangeRes = await worker.fetch(
    new Request(`https://tree.example.org/media/${encodeURIComponent(uploaded.item.filename)}`, {
      headers: { Cookie: sessionCookie, Range: 'bytes=2-7' },
    }),
    env,
  );
  assert.equal(rangeRes.status, 206);
  assert.equal(rangeRes.headers.get('Content-Range'), 'bytes 2-7/16');
  assert.equal(Buffer.from(await rangeRes.arrayBuffer()).toString('utf8'), '234567');

  // Chunked multipart upload for large videos
  const initRes = await worker.fetch(
    new Request('https://tree.example.org/api/media/upload/init?filename=big.mp4&title=Big+Video&contentType=video/mp4', {
      method: 'POST',
      headers: { Cookie: sessionCookie },
    }),
    env,
  );
  assert.equal(initRes.status, 200);
  const init = (await initRes.json()) as { uploadId: string; key: string; filename: string; title: string };
  const p1 = (await (
    await worker.fetch(
      new Request(
        `https://tree.example.org/api/media/upload/part?uploadId=${init.uploadId}&key=${encodeURIComponent(init.key)}&partNumber=1`,
        { method: 'PUT', headers: { Cookie: sessionCookie }, body: Buffer.from('AAAA') },
      ),
      env,
    )
  ).json()) as { partNumber: number; etag: string };
  const p2 = (await (
    await worker.fetch(
      new Request(
        `https://tree.example.org/api/media/upload/part?uploadId=${init.uploadId}&key=${encodeURIComponent(init.key)}&partNumber=2`,
        { method: 'PUT', headers: { Cookie: sessionCookie }, body: Buffer.from('BBBBBB') },
      ),
      env,
    )
  ).json()) as { partNumber: number; etag: string };
  const doneRes = await worker.fetch(
    new Request('https://tree.example.org/api/media/upload/complete', {
      method: 'POST',
      headers: { Cookie: sessionCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...init, parts: [p1, p2] }),
    }),
    env,
  );
  assert.equal(doneRes.status, 201);
  const doneJson = (await doneRes.json()) as { item: { filename: string; sizeBytes: number } };
  assert.equal(doneJson.item.sizeBytes, 10);
  assert.equal(store.get(`media/${doneJson.item.filename}`)?.data.toString('utf8'), 'AAAABBBBBB');

  // Worker GEDCOM + Media ZIP export streams valid ZIP containing Johnson.ged + media files
  const zipRes = await worker.fetch(
    new Request('https://tree.example.org/api/export/gedcom-zip', {
      headers: { Cookie: sessionCookie },
    }),
    env,
  );
  assert.equal(zipRes.status, 200);
  assert.equal(zipRes.headers.get('content-type'), 'application/zip');
  const workerZipBuf = Buffer.from(await zipRes.arrayBuffer());
  const tmpWorkerZip = path.join(os.tmpdir(), `worker-gedcom-${Date.now()}.zip`);
  fs.writeFileSync(tmpWorkerZip, workerZipBuf);
  try {
    const pyCheck = execFileSync(
      'python3',
      [
        '-c',
        'import zipfile, sys, json; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps(z.namelist()))',
        tmpWorkerZip,
      ],
      { encoding: 'utf8' },
    );
    const names = JSON.parse(pyCheck) as string[];
    assert.ok(names.includes('Johnson.ged'));
    assert.ok(names.includes(`media/${uploaded.item.filename}`));
    assert.ok(names.includes(`media/${doneJson.item.filename}`));
  } finally {
    fs.rmSync(tmpWorkerZip, { force: true });
  }

  // Worker ZIP with includeVideos=0 excludes .mp4 files
  const zipNoVidRes = await worker.fetch(
    new Request('https://tree.example.org/api/export/gedcom-zip?includeVideos=0', {
      headers: { Cookie: sessionCookie },
    }),
    env,
  );
  assert.equal(zipNoVidRes.status, 200);
  const tmpNoVidZip = path.join(os.tmpdir(), `worker-gedcom-novid-${Date.now()}.zip`);
  fs.writeFileSync(tmpNoVidZip, Buffer.from(await zipNoVidRes.arrayBuffer()));
  try {
    const pyCheck = execFileSync(
      'python3',
      [
        '-c',
        'import zipfile, sys, json; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps(z.namelist()))',
        tmpNoVidZip,
      ],
      { encoding: 'utf8' },
    );
    const names = JSON.parse(pyCheck) as string[];
    assert.ok(names.includes('Johnson.ged'));
    assert.ok(!names.some((n) => n.endsWith('.mp4')));
  } finally {
    fs.rmSync(tmpNoVidZip, { force: true });
  }
});

test('HTTP API streams valid GEDCOM + Media ZIP containing Johnson.ged, local media, and cached census scans', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'family-tree-zip-'));
  fs.cpSync(path.join(rootDir, 'data'), path.join(tmpRoot, 'data'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, 'media'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, '.cache', 'media'), { recursive: true });

  // Populate one photo, one video, and one cached remote census scan
  const tree = loadTreeFromDisk(tmpRoot);
  const photoItem = Object.values(tree.media).find((m) => !m.remoteUrl && m.format === 'jpg');
  const videoItem = Object.values(tree.media).find((m) => m.type === 'VIDEO');
  const remoteItem = Object.values(tree.media).find((m) => Boolean(m.remoteUrl));
  assert.ok(photoItem && videoItem && remoteItem);

  fs.writeFileSync(path.join(tmpRoot, 'media', photoItem.filename), Buffer.from('FAKE_JPG_DATA'));
  fs.writeFileSync(path.join(tmpRoot, 'media', videoItem.filename), Buffer.from('FAKE_MP4_DATA'));
  fs.writeFileSync(
    path.join(tmpRoot, '.cache', 'media', `${remoteItem.id}.${remoteItem.format}`),
    Buffer.from('FAKE_CENSUS_JPG'),
  );

  const mw = createTreeMiddleware(tmpRoot);
  const server = http.createServer((req, res) => {
    void mw(req, res, () => {
      res.statusCode = 404;
      res.end('Not found');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const res = await fetch(`${baseUrl}/api/export/gedcom-zip`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/zip');
    const zipPath = path.join(tmpRoot, 'out.zip');
    fs.writeFileSync(zipPath, Buffer.from(await res.arrayBuffer()));

    const out = execFileSync(
      'python3',
      [
        '-c',
        'import zipfile, sys, json; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; ged=z.read("Johnson.ged").decode("utf-8"); print(json.dumps({"names": z.namelist(), "hasMediaPrefix": "2 FILE media/" in ged and "FILE ./media/" not in ged, "photo": z.read(sys.argv[2]).decode(), "video": z.read(sys.argv[3]).decode(), "census": z.read(sys.argv[4]).decode()}))',
        zipPath,
        `media/${photoItem.filename}`,
        `media/${videoItem.filename}`,
        `media/${remoteItem.filename}`,
      ],
      { encoding: 'utf8' },
    );
    const parsed = JSON.parse(out) as {
      names: string[];
      hasMediaPrefix: boolean;
      photo: string;
      video: string;
      census: string;
    };
    assert.equal(parsed.hasMediaPrefix, true);
    assert.equal(parsed.photo, 'FAKE_JPG_DATA');
    assert.equal(parsed.video, 'FAKE_MP4_DATA');
    assert.equal(parsed.census, 'FAKE_CENSUS_JPG');

    // includeVideos=0 omits video while keeping photo and census
    const resNoVid = await fetch(`${baseUrl}/api/export/gedcom-zip?includeVideos=0`);
    assert.equal(resNoVid.status, 200);
    const zipNoVidPath = path.join(tmpRoot, 'out-novid.zip');
    fs.writeFileSync(zipNoVidPath, Buffer.from(await resNoVid.arrayBuffer()));
    const namesNoVid = JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          'import zipfile, sys, json; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps(z.namelist()))',
          zipNoVidPath,
        ],
        { encoding: 'utf8' },
      ),
    ) as string[];
    assert.ok(namesNoVid.includes(`media/${photoItem.filename}`));
    assert.ok(namesNoVid.includes(`media/${remoteItem.filename}`));
    assert.ok(!namesNoVid.includes(`media/${videoItem.filename}`));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('URL UI state round-trips layout, depths, zoom, pan center, focus, selection, section, and drawer tab', () => {
  const data = loadTreeFromDisk(rootDir);

  // Bare default URL matches selected=none&layout=horizontal&anc=4&zoom=fit
  const defaults = parseUiStateFromSearch(data, '');
  assert.equal(defaults.selectedPersonId, null);
  assert.equal(defaults.viewMode, 'horizontal');
  assert.equal(defaults.ancestorDepth, 4);
  assert.equal(defaults.descendantDepth, 2);
  assert.equal(defaults.viewport.zoom, 'fit');

  const cleanDefaultUrl = buildUiStateUrl(
    data,
    {
      section: 'tree',
      rootPersonId: 'I1',
      focusPersonId: 'I1',
      selectedPersonId: null,
      drawerTab: 'overview',
      viewMode: 'horizontal',
      ancestorDepth: 4,
      descendantDepth: 2,
      viewport: { zoom: 'fit' },
    },
    'https://tree.example.org/?selected=none&layout=horizontal&anc=4&zoom=fit',
    { defaultRootPersonId: 'I1' },
  );
  assert.equal(cleanDefaultUrl, 'https://tree.example.org/');

  const url = buildUiStateUrl(
    data,
    {
      section: 'tree',
      rootPersonId: 'I2',
      focusPersonId: 'I5',
      selectedPersonId: 'I10',
      drawerTab: 'media',
      viewMode: 'vertical',
      ancestorDepth: 5,
      descendantDepth: 4,
      viewport: { zoom: 0.65, center: { x: 245, y: -118 } },
    },
    'https://tree.example.org/',
    { defaultRootPersonId: 'I1' },
  );

  const parsed = parseUiStateFromSearch(data, new URL(url).search);
  assert.equal(parsed.rootPersonId, 'I2');
  assert.equal(parsed.focusPersonId, 'I5');
  assert.equal(parsed.selectedPersonId, 'I10');
  assert.equal(parsed.hasExplicitSelected, true);
  assert.equal(parsed.drawerTab, 'media');
  assert.equal(parsed.section, 'tree');
  assert.equal(parsed.viewMode, 'vertical');
  assert.equal(parsed.ancestorDepth, 5);
  assert.equal(parsed.descendantDepth, 4);
  assert.equal(parsed.viewport.zoom, 0.65);
  assert.deepEqual(parsed.viewport.center, { x: 245, y: -118 });

  // Auto-fit zoom, closed drawer, and non-tree section round-trip cleanly
  const fitUrl = buildUiStateUrl(
    data,
    {
      section: 'people',
      rootPersonId: 'I1',
      focusPersonId: 'I1',
      selectedPersonId: null,
      drawerTab: 'overview',
      viewMode: 'vertical',
      ancestorDepth: 0,
      descendantDepth: 6,
      viewport: { zoom: 'fit' },
    },
    'https://tree.example.org/',
    { defaultRootPersonId: 'I1' },
  );
  const fitParsed = parseUiStateFromSearch(data, new URL(fitUrl).search);
  assert.equal(fitParsed.section, 'people');
  assert.equal(fitParsed.viewMode, 'vertical');
  assert.equal(fitParsed.ancestorDepth, 0);
  assert.equal(fitParsed.descendantDepth, 6);
  assert.equal(fitParsed.selectedPersonId, null);
  assert.equal(fitParsed.viewport.zoom, 'fit');
  assert.equal(fitParsed.viewport.center, undefined);

  // Legacy aliases (?view=pedigree, ?layout=hourglass, ?layout=descendants) and percentage zoom parse cleanly
  const aliasParsed = parseUiStateFromSearch(data, '?view=pedigree&zoom=75%&anc=99');
  assert.equal(aliasParsed.viewMode, 'horizontal');
  assert.equal(aliasParsed.viewport.zoom, 0.75);
  assert.equal(aliasParsed.ancestorDepth, 6);
  assert.equal(parseUiStateFromSearch(data, '?layout=hourglass').viewMode, 'vertical');
  const legacyDesc = parseUiStateFromSearch(data, '?layout=descendants');
  assert.equal(legacyDesc.viewMode, 'vertical');
  assert.equal(legacyDesc.ancestorDepth, 0);
  assert.equal(parseUiStateFromSearch(data, '?tab=timeline').drawerTab, 'timeline');
  assert.equal(parseUiStateFromSearch(data, '?tab=history').drawerTab, 'overview');
});

test('ancestor history docs link people and media directly without visible record IDs and generate per root', () => {
  const data = loadTreeFromDisk(rootDir);

  // 1. Saved history on David Bryan Johnson (I1)
  const saved = data.people.I1?.ancestorHistory || '';
  assert.ok(saved.length > 5000, 'Expected full saved ancestorHistory on I1');
  assert.deepEqual(findVisibleRawRecordIds(saved), [], 'Saved I1 history must not expose raw record IDs');
  assert.ok(saved.includes('(person:I436)'), 'Saved history should directly link Benois Brasseuir');
  assert.ok(saved.includes('(media:M91)'), 'Saved history should directly link 1850 Slave Schedule');

  // Verify markdown parser supports internal person:/media: links, bold links, tables, and hr
  assert.equal(sanitizeLinkUrl('person:I436'), 'person:I436');
  assert.equal(sanitizeLinkUrl('media:M91'), 'media:M91');
  assert.equal(sanitizeLinkUrl('javascript:alert(1)'), null);
  const blocks = parseNoteBlocks(saved);
  assert.ok(blocks.some((b) => b.kind === 'table'), 'Expected Revolutionary War table block');
  assert.ok(blocks.some((b) => b.kind === 'hr'), 'Expected horizontal rule block');

  // 2. Dynamic generation for diverse roots stays branch-accurate and ID-free
  for (const rootId of ['I1', 'I2', 'I3', 'I4', 'I5', 'I10', 'I130', 'I335', 'I333']) {
    const doc = generateAncestorHistory(data, rootId);
    assert.ok(doc.startsWith(`# History of the ancestors of ${data.people[rootId].fullName}`));
    assert.deepEqual(
      findVisibleRawRecordIds(doc),
      [],
      `Generated history for ${rootId} leaked raw record IDs`,
    );
    const exported = exportHistoryAsMarkdown(data, doc, 'https://family.red-cottage.org/');
    assert.deepEqual(findVisibleRawRecordIds(exported), []);
    assert.ok(!exported.includes('(person:'), 'Exported markdown should resolve internal person: links');
    assert.ok(!exported.includes('(media:'), 'Exported markdown should resolve internal media: links');
  }

  // Branch accuracy checks: Linda (maternal) vs OC (paternal)
  const lindaDoc = generateAncestorHistory(data, 'I3');
  assert.ok(lindaDoc.includes('(person:I244)'), 'Linda history should include Jesse Hodges');
  assert.ok(lindaDoc.includes('(person:I311)'), 'Linda history should include Joseph Moss');
  assert.ok(!lindaDoc.includes('(person:I436)'), 'Linda history should not claim Benois Brasseuir');
  assert.ok(!lindaDoc.includes('(person:I87)'), 'Linda history should not claim Wiley Evans');

  const ocDoc = generateAncestorHistory(data, 'I4');
  assert.ok(ocDoc.includes('(person:I436)'), 'OC history should include Benois Brasseuir');
  assert.ok(ocDoc.includes('(person:I110)'), 'OC history should include Samuel Brasher');
  assert.ok(ocDoc.includes('(media:M91)'), 'OC history should link 1850 Slave Schedule');
  assert.ok(!ocDoc.includes('(person:I244)'), 'OC history should not claim Jesse Hodges');

  // Full sibling saved-history sharing: Brent (I334) inherits Bryan's (I1) full saved history
  const bryanResolved = resolvePersonAncestorHistory(data, 'I1');
  const brentResolved = resolvePersonAncestorHistory(data, 'I334');
  assert.equal(bryanResolved.source, 'own');
  assert.equal(brentResolved.source, 'sibling');
  assert.equal(brentResolved.sourcePerson?.id, 'I1');
  assert.ok(brentResolved.markdown.startsWith('# History of the ancestors of Brent Paul Johnson\n'));
  assert.ok(
    brentResolved.markdown.includes(
      '**[Brent Paul Johnson](person:I334)** (born June 16, 1969, in [Knoxville, Tennessee](https://en.wikipedia.org/wiki/Knoxville,_Tennessee))',
    ),
  );
  assert.deepEqual(findVisibleRawRecordIds(brentResolved.markdown), []);
  const bryanLines = bryanResolved.markdown.split('\n');
  const brentLines = brentResolved.markdown.split('\n');
  assert.equal(brentLines.length, bryanLines.length);
  assert.deepEqual(brentLines.slice(3), bryanLines.slice(3), 'Body after intro must match Bryan verbatim');
  // Non-sibling does not inherit I1's saved history
  const lindaResolved = resolvePersonAncestorHistory(data, 'I3');
  assert.equal(lindaResolved.source, 'generated');

  // 3. Newly updated primary-source records on tree people
  assert.ok(
    data.people.I197.events.some((e) => e.type === 'Military' && /South Carolina Militia/i.test(e.description || '')),
    'Edmond Hays should have SC Militia Revolutionary War event',
  );
  assert.equal(data.people.I311.death?.date, '19 MAR 1862');
  assert.ok(/Corinth/i.test(data.people.I311.death?.place || ''));
  assert.ok(
    data.people.I110.events.some((e) => e.type === 'Tax Assessment' && /555 acres/i.test(e.description || '')),
    'Samuel Brasher should record 1862 Direct Tax assessment',
  );
  assert.ok(
    data.people.I485.events.some((e) => e.type === 'Military' && /6th Tennessee Cavalry/i.test(e.description || '')),
    'Thomas R. Holley should record Co. C, 6th Tennessee Cavalry Union service',
  );
  assert.equal(data.people.I131.death?.date, '2 JAN 1918');
  assert.equal(data.people.I130.death?.date, '26 JUL 1928');
  assert.equal(data.people.I65.birth?.place, 'Giles County, Tennessee, USA');
  assert.equal(data.people.I106.fullName, 'Lydia Margaret Holley');
  assert.equal(data.people.I81.fullName, 'Sarah Johnson');
  assert.equal(data.people.I504.surname, '');
  assert.equal(data.people.I519.surname, '');
  assert.equal(data.people.I190.familyAsChildIds.length, 1);
  assert.equal(data.people.I522.death?.date, '25 FEB 1925');
  assert.equal(data.people.I527.birth?.date, 'ABT 1817');
  assert.equal(data.people.I466.familyAsChildIds.length, 0);
  assert.ok(saved.includes('(person:I485)'), 'Saved history should link Thomas R. Holley');
  assert.ok(saved.includes('(person:I522)'), 'Saved history should link James "Jim" Johnson');
  assert.ok(saved.includes('(person:I527)'), 'Saved history should link William "Bill" Johnson Sr.');
  assert.ok(saved.includes('(media:M304)'), 'Saved history should link Jim Johnson 1925 death certificate');
  assert.ok(saved.includes('(media:M305)'), 'Saved history should link Charlie Johnson 1955 death certificate');
  assert.ok(saved.includes('(media:M295)'), 'Saved history should link Thomas R. Holley pension card');
  assert.ok(lindaDoc.includes('(person:I485)'), 'Linda history should include Thomas R. Holley');
});

test('grandparental line index labels all four lines dynamically for any root person', () => {
  const data = loadTreeFromDisk(rootDir);

  // For David Bryan Johnson (I1), the 4 grandparental lines are:
  // Paternal Johnson (OC), Paternal Evans (Lucille), Maternal Goodwin (Malcolm), Maternal Young (Ruby Maye)
  const idx = buildGrandparentalLineIndex(data, 'I1');
  assert.deepEqual(
    idx.lines.map((l) => l.label),
    ['Paternal Johnson', 'Paternal Evans', 'Maternal Goodwin', 'Maternal Young'],
  );

  // Root, parents, siblings, spouse, and children get no grandparental chip
  for (const id of ['I1', 'I2', 'I3', 'I333', 'I334', 'I335']) {
    assert.deepEqual(getGrandparentalLinesForPerson(data, 'I1', id), []);
  }

  // Direct ancestors and collateral blood relatives map to their exact line
  assert.deepEqual(
    getGrandparentalLinesForPerson(data, 'I1', 'I436').map((l) => l.label),
    ['Paternal Johnson'],
  );
  assert.deepEqual(
    getGrandparentalLinesForPerson(data, 'I1', 'I87').map((l) => l.label),
    ['Paternal Evans'],
  );
  assert.deepEqual(
    getGrandparentalLinesForPerson(data, 'I1', 'I65').map((l) => l.label),
    ['Maternal Goodwin'],
  );
  assert.deepEqual(
    getGrandparentalLinesForPerson(data, 'I1', 'I244').map((l) => l.label),
    ['Maternal Young'],
  );
  // Collateral uncle (Joseph Moss, brother of William Hardy Moss) maps cleanly to Maternal Young
  assert.deepEqual(
    getGrandparentalLinesForPerson(data, 'I1', 'I311').map((l) => l.label),
    ['Maternal Young'],
  );
  // Father's brother (Wylie Martin Johnson, son of BOTH OC Johnson and Lucille Evans) is not falsely tagged to one grandparent
  assert.deepEqual(getGrandparentalLinesForPerson(data, 'I1', 'I373'), []);

  // Dynamically recomputes when root shifts to Linda Evonne Goodwin (I3)
  const lindaIdx = buildGrandparentalLineIndex(data, 'I3');
  assert.deepEqual(
    lindaIdx.lines.map((l) => l.label),
    ['Paternal Goodwin', 'Paternal Smith', 'Maternal Young', 'Maternal Bailey'],
  );
  assert.deepEqual(
    getGrandparentalLinesForPerson(data, 'I3', 'I130').map((l) => l.label),
    ['Maternal Bailey'],
  );

  // Consecutive people on the same line skip redundant inline chips until the line changes
  const tracker = createInlineLineChipTracker(null);
  const seq = ['I303', 'I259', 'I235', 'I188', 'I278', 'I101'];
  const emitted = seq.map((id) =>
    consumeInlineLineChips(id, getGrandparentalLinesForPerson(data, 'I1', id), 'all', tracker).map(
      (l) => l.label,
    ),
  );
  assert.deepEqual(emitted, [
    ['Paternal Johnson'], // David Adkisson
    [],                   // Joseph Adkisson (same line as father just labeled)
    ['Maternal Young'],   // Thomas Moss (line switched)
    [],                   // Tabitha Puckett (same line as Thomas Moss)
    ['Maternal Goodwin'], // Edmund Bishop (line switched)
    ['Paternal Johnson'], // Martin V. Brasher (switched back to Paternal Johnson)
  ]);

  // Inside a single-line section, matching mentions do not repeat the section's line chip
  const singleTracker = createInlineLineChipTracker('paternal-grandfather');
  assert.deepEqual(
    consumeInlineLineChips('I303', getGrandparentalLinesForPerson(data, 'I1', 'I303'), 'all', singleTracker),
    [],
  );
  assert.deepEqual(
    consumeInlineLineChips('I235', getGrandparentalLinesForPerson(data, 'I1', 'I235'), 'all', singleTracker).map(
      (l) => l.label,
    ),
    ['Maternal Young'],
  );
});

test('Wikipedia location and historical event links parse cleanly with balanced parens and fallbacks', () => {
  const data = loadTreeFromDisk(rootDir);

  // Balanced-parenthesis Wikipedia URLs and nested links inside bold spans
  const tokens = parseInlineTokens(
    'Fought at [Battle of Horseshoe Bend](https://en.wikipedia.org/wiki/Battle_of_Horseshoe_Bend_(1814)) and **with [Benois Brasseuir](person:I436):**',
  );
  const wikiTok = tokens.find((t) => t.kind === 'link');
  assert.ok(wikiTok && wikiTok.kind === 'link');
  assert.equal(wikiTok.url, 'https://en.wikipedia.org/wiki/Battle_of_Horseshoe_Bend_(1814)');
  assert.equal(parseWikipediaSlug(wikiTok.url), 'Battle_of_Horseshoe_Bend_(1814)');
  assert.equal(parseWikipediaSlug('https://example.org/wiki/Test'), null);
  const boldTok = tokens.find((t) => t.kind === 'bold');
  assert.ok(boldTok && boldTok.kind === 'bold' && boldTok.tokens?.some((x) => x.kind === 'link' && x.url === 'person:I436'));

  // Auto-linker links every occurrence consistently, skips broad states/countries, and stays idempotent
  const sample =
    '## Battle of Shiloh\nFollowing the siege of La Rochelle in France under Louis XIII and Cardinal Richelieu, French Huguenot families fled to Maryland and Virginia. In Tennessee, Decatur County saw Battle of Shiloh and Decatur County saw Battle of Shiloh again.\n## Next section\nAnother French Huguenot note in England.';
  const linkedOnce = linkWikipediaTopicsInMarkdown(sample);
  assert.ok(linkedOnce.startsWith('## Battle of Shiloh\n'), 'Headings must remain plain');
  assert.ok(linkedOnce.includes('[siege of La Rochelle](https://en.wikipedia.org/wiki/Siege_of_La_Rochelle)'));
  assert.ok(linkedOnce.includes('[Louis XIII](https://en.wikipedia.org/wiki/Louis_XIII)'));
  assert.ok(linkedOnce.includes('[Cardinal Richelieu](https://en.wikipedia.org/wiki/Cardinal_Richelieu)'));
  assert.equal(
    (linkedOnce.match(/wikipedia\.org\/wiki\/Battle_of_Shiloh/g) || []).length,
    2,
    'Every occurrence of Battle of Shiloh should be linked consistently',
  );
  assert.equal(
    (linkedOnce.match(/wikipedia\.org\/wiki\/Decatur_County,_Tennessee/g) || []).length,
    2,
    'Every occurrence of Decatur County should be linked consistently',
  );
  for (const broad of ['France', 'England', 'Maryland', 'Virginia', 'Tennessee']) {
    assert.ok(
      !linkedOnce.includes(`wikipedia.org/wiki/${broad})`),
      `Broad state/country ${broad} should not be linked`,
    );
  }
  assert.equal(linkWikipediaTopicsInMarkdown(linkedOnce), linkedOnce, 'Auto-linker must be idempotent');

  // Verify saved I1 history and generated histories carry valid Wikipedia links (no broad states/countries)
  const bannedBroadSlugs = new Set([
    'France',
    'England',
    'British_Isles',
    'Dutch_Republic',
    'Province_of_Maryland',
    'Maryland',
    'Virginia',
    'North_Carolina',
    'South_Carolina',
    'Tennessee',
    'Kentucky',
    'Alabama',
    'Georgia_(U.S._state)',
    'Mississippi',
    'Illinois',
  ]);
  for (const doc of [
    data.people.I1.ancestorHistory || '',
    generateAncestorHistory(data, 'I3'),
    generateAncestorHistory(data, 'I4'),
  ]) {
    const blocks = parseNoteBlocks(doc);
    let wikiCount = 0;
    const walk = (toks: ReturnType<typeof parseInlineTokens>) => {
      for (const t of toks) {
        if (t.kind === 'link') {
          const slug = parseWikipediaSlug(t.url);
          if (slug) {
            wikiCount++;
            assert.ok(!bannedBroadSlugs.has(slug), `Broad state/country link should be removed: ${slug}`);
            assert.ok(getLocalWikiFallback(slug), `Expected local fallback summary for ${slug}`);
          }
        } else if ((t.kind === 'bold' || t.kind === 'italic') && t.tokens) {
          walk(t.tokens);
        } else if (t.kind === 'text') {
          assert.ok(!t.text.includes(']('), `Unparsed markdown link fragment: ${t.text}`);
        }
      }
    };
    for (const b of blocks) {
      if (b.kind === 'heading') walk(b.tokens);
      else if (b.kind === 'paragraph' || b.kind === 'quote') b.lines.forEach(walk);
      else if (b.kind === 'ul' || b.kind === 'ol') b.items.forEach(walk);
      else if (b.kind === 'table') {
        b.headers.forEach(walk);
        b.rows.forEach((r) => r.forEach(walk));
      }
    }
    assert.ok(wikiCount >= 10, `Expected at least 10 Wikipedia links, got ${wikiCount}`);
    assert.deepEqual(findVisibleRawRecordIds(doc), []);
  }
});

test('buildMigrationData derives live settlements, chronological routes, and era birthplaces from tree data', () => {
  const data = loadTreeFromDisk(rootDir);

  assert.equal(resolveRawPlace('France')?.hubId, 'france');
  assert.equal(resolveRawPlace('Nansemond County, Virginia, USA')?.hubId, 'nansemond');
  assert.equal(resolveRawPlace('Knoxville, Tennessee, USA')?.hubId, 'knoxville');
  assert.equal(resolveRawPlace('Civil District 6, Decatur County, Tennessee, USA')?.hubId, 'westtn');
  assert.equal(resolveRawPlace('Andersonville, Sumter County, Georgia, USA')?.hubId, 'andersonville');
  assert.equal(resolveRawPlace('Champaign County, Illinois, USA')?.hubId, 'champaign');
  assert.equal(resolveRawPlace('Columbus, Ohio, USA')?.hubId, 'ohio');
  assert.equal(resolveRawPlace('Chelsea, Michigan, USA')?.hubId, 'michigan');

  assert.equal(resolveRawPlace('Union County, North Carolina, USA')?.hubId, 'anson');
  assert.equal(resolveRawPlace('Marshall County, Tennessee, USA')?.hubId, 'wilson');
  assert.equal(resolveRawPlace('Giles County, Tennessee, USA')?.hubId, 'wilson');
  assert.equal(resolveRawPlace('Fayette County, Tennessee, USA')?.hubId, 'westtn');
  assert.equal(resolveRawPlace('Marshall County, Mississippi, USA')?.hubId, 'corinth');
  assert.equal(resolveRawPlace('Prentiss County, Mississippi, USA')?.hubId, 'corinth');
  assert.equal(resolveRawPlace('Lauderdale County, Alabama, USA')?.hubId, 'alabama');
  assert.equal(resolveRawPlace('Aubrey, Denton County, Texas, USA')?.hubId, 'texas');

  const anc = buildMigrationData(data, 'I1', 'ancestors');
  assert.equal(anc.rootPersonId, 'I1');
  assert.equal(anc.totalScopePeople, 153);
  assert.equal(anc.lines.length, 4);
  assert.ok(anc.hubById.france, 'Expected France hub');
  assert.ok(anc.hubById.nansemond, 'Expected Nansemond Co. VA hub');
  assert.ok(anc.hubById.calvert, 'Expected Chesapeake MD hub');
  assert.ok(anc.hubById.guilford, 'Expected Guilford/Randolph NC hub');
  assert.ok(anc.hubById.roane, 'Expected Roane Co. TN hub');
  assert.ok(anc.hubById.knoxville, 'Expected Knoxville TN hub');
  assert.ok(anc.hubById.westtn, 'Expected West Tennessee hub');
  assert.ok(anc.hubById.andersonville, 'Expected Andersonville GA hub');
  assert.ok(anc.hubById.champaign, 'Expected Champaign Co. IL hub');
  assert.ok(anc.hubById.ohio, 'Expected Columbus OH hub');
  assert.ok(anc.hubById.michigan, 'Expected Chelsea MI hub');

  // Verify no spurious backward routes, bypasses, or same-state general-to-county routes
  assert.ok(!anc.routes.some((r) => r.fromHubId === 'westtn' && r.toHubId === 'anson'));
  assert.ok(!anc.routes.some((r) => r.fromHubId === 'guilford' && r.toHubId === 'nc_general'));
  assert.ok(!anc.routes.some((r) => r.fromHubId === 'france' && r.toHubId === 'calvert'));
  assert.ok(!anc.routes.some((r) => r.fromHubId === 'champaign' && r.toHubId === 'knoxville'));
  assert.ok(!anc.routes.some((r) => r.fromHubId === 'ohio' && r.toHubId === 'champaign'));

  // Verify documentary-aligned chronological paths: France -> Nansemond VA -> Chesapeake MD
  // and West TN -> Knoxville -> Champaign -> Columbus -> Chelsea
  assert.ok(anc.routes.some((r) => r.fromHubId === 'france' && r.toHubId === 'nansemond'));
  assert.ok(anc.routes.some((r) => r.fromHubId === 'nansemond' && r.toHubId === 'calvert'));
  assert.ok(anc.routes.some((r) => r.fromHubId === 'calvert' && r.toHubId === 'duplin'));
  assert.ok(anc.routes.some((r) => r.fromHubId === 'westtn' && r.toHubId === 'andersonville'));
  assert.ok(anc.routes.some((r) => r.fromHubId === 'westtn' && r.toHubId === 'knoxville'));
  assert.ok(anc.routes.some((r) => r.fromHubId === 'knoxville' && r.toHubId === 'champaign'));
  assert.ok(anc.routes.some((r) => r.fromHubId === 'champaign' && r.toHubId === 'ohio'));
  assert.ok(anc.routes.some((r) => r.fromHubId === 'ohio' && r.toHubId === 'michigan'));

  // Era birthplace totals match sum of segments
  const eraSum = anc.eraBirthplaces.reduce((acc, row) => acc + row.total, 0);
  assert.equal(eraSum, anc.datedLocatedBirthCount);
  assert.equal(anc.datedLocatedBirthCount, 123);

  // Entire tree scope expands coverage to include collateral/modern locations like Corinth, MS
  const all = buildMigrationData(data, 'I1', 'all');
  assert.ok(all.totalScopePeople > anc.totalScopePeople);
  assert.ok(all.hubById.corinth, 'Expected Corinth MS hub in entire-tree scope');

  // Supports scoping to any person's lineage (for embedded History view)
  const jayMig = buildMigrationData(data, 'I2', 'ancestors');
  assert.equal(jayMig.rootPersonId, 'I2');
  assert.ok(jayMig.totalScopePeople > 0 && jayMig.totalScopePeople < anc.totalScopePeople);
  assert.ok(jayMig.hubById.westtn, 'Expected West TN hub for Jay');
});

test('person nickname (GEDCOM 2 NICK) persists through treeOps, GEDCOM pack/unpack, and sync', () => {
  const disk = loadTreeFromDisk(rootDir);
  assert.equal(disk.people.I1?.nickname, 'Bryan');
  assert.equal(disk.people.I6?.nickname, 'Pap');

  const created = createPerson(disk, {
    givenName: 'James Edward',
    surname: 'Tester',
    nickname: '  Ed  ',
    sex: 'M',
  });
  assert.equal(created.data.people[created.personId].nickname, 'Ed');

  const ged = packGedcom(created.data);
  assert.ok(ged.includes('2 NICK Bryan'));
  assert.ok(ged.includes('2 NICK Ed'));

  const unpacked = unpackGedcom(ged);
  assert.equal(unpacked.people.I1?.nickname, 'Bryan');
  assert.equal(unpacked.people[created.personId]?.nickname, 'Ed');
  assert.equal(unpacked.people[created.personId]?.fullName, 'James Edward Tester');

  const cleared = updatePerson(created.data, created.personId, (p) => ({
    ...p,
    nickname: '   ',
  }));
  assert.equal(cleared.people[created.personId].nickname, undefined);
  assert.ok(!Object.prototype.hasOwnProperty.call(cleared.people[created.personId], 'nickname'));

  // 3-way merge propagates remote nickname edit without conflict
  const base = structuredClone(disk);
  const local = structuredClone(disk);
  const remote = updatePerson(structuredClone(disk), 'I2', (p) => ({ ...p, nickname: 'Jay' }));
  const merged = mergeTrees(base, local, remote);
  assert.equal(merged.conflicts.length, 0);
  assert.equal(merged.merged.people.I2?.nickname, 'Jay');
});

test('person notes support optional titles, migrated Summary labels, GEDCOM round-trip, and 3-way merge', () => {
  const disk = loadTreeFromDisk(rootDir);
  const i1First = disk.people.I1?.notes[0];
  assert.ok(i1First && typeof i1First === 'object');
  assert.equal(i1First.title, 'Summary');
  assert.ok(!i1First.body.startsWith('**Summary.**'));

  const updated = updatePerson(structuredClone(disk), 'I1', (p) => ({
    ...p,
    notes: [...p.notes, { title: 'Oral History', body: 'Shared on June 2002 video.' }, 'Plain untitled note'],
  }));

  const ged = packGedcom(updated);
  assert.ok(ged.includes('2 _TITL Summary'));
  assert.ok(ged.includes('2 _TITL Oral History'));

  const unpacked = unpackGedcom(ged);
  const unpackedNotes = unpacked.people.I1?.notes || [];
  assert.ok(unpackedNotes.some((n) => typeof n === 'object' && n.title === 'Summary'));
  assert.ok(
    unpackedNotes.some(
      (n) => typeof n === 'object' && n.title === 'Oral History' && n.body === 'Shared on June 2002 video.',
    ),
  );
  assert.ok(unpackedNotes.includes('Plain untitled note'));

  // 3-way merge keeps both local and remote titled notes without duplicates
  const base = structuredClone(disk);
  const local = updatePerson(structuredClone(disk), 'I1', (p) => ({
    ...p,
    notes: [...p.notes, { title: 'Local Title', body: 'Local body' }],
  }));
  const remote = updatePerson(structuredClone(disk), 'I1', (p) => ({
    ...p,
    notes: [...p.notes, { title: 'Remote Title', body: 'Remote body' }],
  }));
  const merged = mergeTrees(base, local, remote);
  assert.equal(merged.conflicts.length, 0);
  const mergedNotes = merged.merged.people.I1.notes;
  assert.ok(mergedNotes.some((n) => typeof n === 'object' && n.title === 'Local Title' && n.body === 'Local body'));
  assert.ok(mergedNotes.some((n) => typeof n === 'object' && n.title === 'Remote Title' && n.body === 'Remote body'));
});

test('photo person tags support click placement, auto-linking, repositioning, deletion, and 3-way merge', () => {
  const disk = loadTreeFromDisk(rootDir);
  const photo = Object.values(disk.media).find((m) => m.type === 'PHOTO');
  assert.ok(photo, 'Expected at least one photo in media');
  const mediaId = photo.id;

  // Tag a tree member not yet linked to this photo -> creates pin and auto-links media to person
  const unlinkedPerson = Object.values(disk.people).find(
    (p) => !p.media.some((ref) => ref.mediaId === mediaId),
  );
  assert.ok(unlinkedPerson, 'Expected a person not yet linked to the photo');

  let state = upsertMediaPersonTag(structuredClone(disk), mediaId, {
    xPct: 34.567,
    yPct: 41.234,
    personId: unlinkedPerson.id,
    label: unlinkedPerson.fullName,
  });
  assert.equal(state.media[mediaId].tags?.length, 1);
  assert.equal(state.media[mediaId].tags?.[0].xPct, 34.57);
  assert.equal(state.media[mediaId].tags?.[0].yPct, 41.23);
  assert.equal(state.media[mediaId].tags?.[0].personId, unlinkedPerson.id);
  assert.ok(
    state.people[unlinkedPerson.id].media.some((m) => m.mediaId === mediaId),
    'Expected tagging a person to auto-link the photo to their profile',
  );
  assert.ok(
    (getMediaBacklinks(state).get(mediaId) || []).some((p) => p.id === unlinkedPerson.id),
    'Expected media backlinks to include the tagged person',
  );

  // Re-tagging the same person moves their existing pin instead of duplicating it
  state = upsertMediaPersonTag(state, mediaId, {
    xPct: 52.1,
    yPct: 28.4,
    personId: unlinkedPerson.id,
    label: unlinkedPerson.fullName,
  });
  assert.equal(state.media[mediaId].tags?.length, 1);
  assert.equal(state.media[mediaId].tags?.[0].xPct, 52.1);
  assert.equal(state.media[mediaId].tags?.[0].yPct, 28.4);

  // Free-text tag for someone not in the tree
  state = upsertMediaPersonTag(state, mediaId, {
    xPct: 75,
    yPct: 45,
    label: 'Family Friend',
  });
  assert.equal(state.media[mediaId].tags?.length, 2);
  assert.equal(state.media[mediaId].tags?.[1].personId, undefined);
  assert.equal(state.media[mediaId].tags?.[1].label, 'Family Friend');

  // Deleting a tagged person clears personId on the tag while keeping the label
  const afterDelete = deletePerson(state, unlinkedPerson.id);
  const preservedTag = afterDelete.media[mediaId].tags?.find((t) => t.label === unlinkedPerson.fullName);
  assert.ok(preservedTag);
  assert.equal(preservedTag.personId, undefined);

  // Removing tags cleans up the tags array when empty
  const firstId = state.media[mediaId].tags![0].id;
  const secondId = state.media[mediaId].tags![1].id;
  const removedOne = removeMediaPersonTag(state, mediaId, firstId);
  assert.equal(removedOne.media[mediaId].tags?.length, 1);
  const removedAll = removeMediaPersonTag(removedOne, mediaId, secondId);
  assert.equal(removedAll.media[mediaId].tags, undefined);

  // 3-way merge combines non-overlapping photo tags added locally and remotely without conflict
  const base = structuredClone(disk);
  const local = upsertMediaPersonTag(structuredClone(disk), mediaId, {
    xPct: 25,
    yPct: 35,
    personId: 'I1',
    label: disk.people.I1.fullName,
  });
  const remote = upsertMediaPersonTag(structuredClone(disk), mediaId, {
    xPct: 70,
    yPct: 38,
    personId: 'I2',
    label: disk.people.I2.fullName,
  });
  const merged = mergeTrees(base, local, remote);
  assert.equal(merged.conflicts.length, 0);
  const mergedTags = merged.merged.media[mediaId].tags || [];
  assert.ok(mergedTags.some((t) => t.personId === 'I1' && t.xPct === 25));
  assert.ok(mergedTags.some((t) => t.personId === 'I2' && t.xPct === 70));
});

test('getPersonResearchLinks aggregates and deduplicates research URLs across citations and media', () => {
  const data = loadTreeFromDisk(rootDir);

  // William Johnson (I190) has FamilySearch + Ancestry links across residences, marriage, person citations, and media
  const billLinks = getPersonResearchLinks(data, 'I190');
  assert.ok(billLinks.length >= 4, `Expected >=4 research links for I190, got ${billLinks.length}`);
  assert.ok(billLinks.some((l) => l.provider === 'FamilySearch' && l.url.includes('NSVW-P2T')));
  assert.ok(billLinks.some((l) => l.provider === 'Ancestry' && l.url.includes('1423345:2376')));

  // No duplicate URLs after trailing-slash normalization
  const normUrls = billLinks.map((l) => l.url.replace(/\/+$/, ''));
  assert.equal(new Set(normUrls).size, normUrls.length);

  // Frederick Lafayette Smith (I65) exposes FamilySearch Tree + death cert + ruled-out 1870 leads
  const fredLinks = getPersonResearchLinks(data, 'I65');
  assert.ok(fredLinks.some((l) => l.url.includes('LWJR-SYZ')));
  assert.ok(fredLinks.some((l) => l.url.includes('NSRB-FZV')));
  assert.ok(fredLinks.some((l) => l.url.includes('MDD8-FMD')));
  assert.ok(fredLinks.some((l) => l.url.includes('MD7R-CDY')));

  // Bryan (I1) and Brent (I334) both resolve updated ancestorHistory with James & William Johnson Sr. and zero raw IDs
  const bryanHist = resolvePersonAncestorHistory(data, 'I1');
  const brentHist = resolvePersonAncestorHistory(data, 'I334');
  assert.equal(bryanHist.source, 'own');
  assert.equal(brentHist.source, 'sibling');
  assert.ok(bryanHist.markdown.includes('James "Jim" Johnson'));
  assert.ok(brentHist.markdown.includes('Brent Paul Johnson'));
  assert.ok(brentHist.markdown.includes('James "Jim" Johnson'));
  assert.deepEqual(findVisibleRawRecordIds(bryanHist.markdown), []);
  assert.deepEqual(findVisibleRawRecordIds(brentHist.markdown), []);
});

test('history document plates map cleanly to existing media files, grandparental lines, and I1 history headings', () => {
  const data = loadTreeFromDisk(rootDir);
  const bryanHist = resolvePersonAncestorHistory(data, 'I1').markdown;
  const blocks = parseNoteBlocks(bryanHist);
  const referencedIds = extractReferencedEntityIds(bryanHist);
  const lineIndex = buildGrandparentalLineIndex(data, 'I1');

  // Every plate's image files must exist on disk and reference valid media items and family lines
  const allPlateIds = Object.keys(HISTORY_DOCUMENT_PLATES);
  assert.ok(allPlateIds.length >= 12, `Expected at least 12 documentary historical document plates, got ${allPlateIds.length}`);

  for (const spec of Object.values(HISTORY_DOCUMENT_PLATES)) {
    for (const item of spec.items) {
      const diskPath = path.join(rootDir, item.file.replace(/^\.\//, ''));
      assert.ok(fs.existsSync(diskPath), `Missing history document image on disk: ${item.file}`);
      assert.ok(data.media[item.mediaId], `Unknown mediaId ${item.mediaId} on plate ${spec.id}`);
    }
    assert.ok(
      spec.requiredAnyIds.some((id) => referencedIds.has(id)),
      `Plate ${spec.id} did not match any referenced ID in I1 ancestorHistory`,
    );
    const resolvedLines = spec.subjectPersonIds.flatMap((pid) => lineIndex.personLines.get(pid) || []);
    assert.ok(
      resolvedLines.length > 0,
      `Plate ${spec.id} resolved no grandparental line chips for subjectPersonIds=${spec.subjectPersonIds.join(',')}`,
    );
  }

  // Every plate should match a heading in I1's ancestorHistory via two-pass (h3 then h2) placement
  const matched = new Set<string>();
  for (const targetLevel of [3, 2] as const) {
    for (const b of blocks) {
      if (b.kind !== 'heading' || b.level !== targetLevel) continue;
      const text = b.tokens.map((t) => (t.kind === 'link' ? t.label : t.text)).join('');
      for (const id of matchHistoryDocumentPlateIds(text)) {
        matched.add(id);
      }
    }
  }
  for (const plateId of allPlateIds) {
    assert.ok(matched.has(plateId), `Plate ${plateId} did not match any heading in I1 ancestorHistory`);
  }
});
