import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { packGedcom, unpackGedcom } from '../src/lib/gedcom.ts';
import { computeTreeLayout } from '../src/lib/treeLayout.ts';
import { computeTreeStats, describeRelationship } from '../src/lib/relationships.ts';
import {
  addChildToPerson,
  addParentToPerson,
  addSpouseToPerson,
  createPerson,
  deletePerson,
  getPrimaryPortrait,
  unlinkChildFromFamily,
  updateFamilyMarriage,
  updatePersonMediaCrop,
} from '../src/lib/treeOps.ts';
import { createTreeMiddleware, loadTreeFromDisk, saveTreeToDisk } from '../src/server/treeApi.ts';
import {
  normalizeDate,
  normalizePlace,
  validateTreeDates,
} from '../src/lib/normalize.ts';
import { parseInlineTokens, parseNoteBlocks, sanitizeLinkUrl } from '../src/lib/noteFormat.ts';
import { buildRootPersonUrl, getPersonSlug, resolvePersonFromParam } from '../src/lib/personLinks.ts';
import { deriveFolderSecret, deriveFolderSecretSync } from '../src/lib/staticSite.ts';
import { mergeTrees } from '../src/lib/treeSync.ts';
import { buildUiStateUrl, parseUiStateFromSearch } from '../src/lib/urlState.ts';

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
  for (const id of ['I87', 'I110', 'I117', 'I178', 'I179', 'I188']) {
    assert.equal(
      getPrimaryPortrait(data, id),
      undefined,
      `Expected no default thumbnail for ${id} (${data.people[id]?.fullName})`,
    );
  }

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
});
