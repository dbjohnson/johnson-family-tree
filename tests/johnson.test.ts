import { auditHistoryLinks } from '../../family-tree-app/src/lib/historyLinkAudit.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  findVisibleRawRecordIds,
  resolvePersonAncestorHistory,
} from '../../family-tree-app/src/lib/ancestorHistory.ts';
import { setActiveFamilyContent } from '../../family-tree-app/src/lib/familyContent.ts';
import { packGedcom, unpackGedcom } from '../../family-tree-app/src/lib/gedcom.ts';
import {
  extractReferencedEntityIds,
  getHistoryDocumentPlates,
  matchHistoryDocumentPlateIds,
} from '../../family-tree-app/src/lib/historyDocuments.ts';
import {
  getHistoryInsetMaps,
  matchHistoryInsetMapId,
} from '../../family-tree-app/src/lib/historyInsetMaps.ts';
import { buildMigrationData, resolveRawPlace } from '../../family-tree-app/src/lib/migration.ts';
import { cleanupTreeData } from '../../family-tree-app/src/lib/normalize.ts';
import { parseNoteBlocks } from '../../family-tree-app/src/lib/noteFormat.ts';
import { buildGrandparentalLineIndex } from '../../family-tree-app/src/lib/relationships.ts';
import {
  getLocalWikiFallback,
  getWikiTopics,
  linkWikipediaTopicsInMarkdown,
} from '../../family-tree-app/src/lib/wikiLinks.ts';
import { loadFamilyContentFromDisk } from '../../family-tree-app/src/server/familyContentLoader.ts';
import { loadTreeFromDisk } from '../../family-tree-app/src/server/treeApi.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const content = loadFamilyContentFromDisk(ROOT);
setActiveFamilyContent(content);
const data = loadTreeFromDisk(ROOT);

test('seed GEDCOM is preserved in seeds/ and unpacked data/ matches media/', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'seeds', 'Johnson.ged')));
  assert.equal(content.config.title, 'Johnson Family Tree');
  assert.equal(content.config.r2Bucket, 'johnson-family-tree');
  assert.equal(content.config.defaultRootPersonId, 'I1');
  assert.equal(data.meta.rootPersonId, 'I1');
  assert.ok(Object.keys(data.people).length >= 485);
  assert.ok(Object.keys(data.families).length >= 120);

  // Every person in the archive should be connected to root person I1
  const visited = new Set<string>(['I1']);
  const queue = ['I1'];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const p = data.people[id];
    if (!p) continue;
    for (const fid of [...p.familyAsChildIds, ...p.familyAsSpouseIds]) {
      const f = data.families[fid];
      if (!f) continue;
      for (const next of [f.husbandId, f.wifeId, ...f.childIds]) {
        if (next && data.people[next] && !visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
  }
  const disconnected = Object.keys(data.people).filter((id) => !visited.has(id));
  assert.deepEqual(disconnected, [], `Expected 0 disconnected people, found: ${disconnected.join(', ')}`);

  for (const item of Object.values(data.media)) {
    if (!item.remoteUrl && item.file.startsWith('./media/')) {
      const fullPath = path.join(ROOT, item.file.slice(2));
      assert.ok(fs.existsSync(fullPath), `Missing local media file: ${item.file}`);
    }
  }
});

test('GEDCOM pack/unpack round-trip preserves Johnson archive integrity', () => {
  const ged = packGedcom(data);
  const unpacked = unpackGedcom(ged, { sourceFileName: data.meta.sourceFile });
  assert.equal(Object.keys(unpacked.people).length, Object.keys(data.people).length);
  assert.equal(Object.keys(unpacked.families).length, Object.keys(data.families).length);
});

test('places and dates stay normalized and idempotent', () => {
  const first = cleanupTreeData(data);
  const second = cleanupTreeData(first.data);
  assert.equal(second.summary.placeFieldsChanged, 0);
  assert.equal(second.summary.dateFieldsChanged, 0);
});

test('I1 and sibling I334 resolve curated Johnson ancestor history with zero visible raw IDs', () => {
  const bryan = resolvePersonAncestorHistory(data, 'I1');
  const brent = resolvePersonAncestorHistory(data, 'I334');

  assert.equal(bryan.source, 'own');
  assert.ok(bryan.markdown.length > 5000);
  assert.deepEqual(findVisibleRawRecordIds(bryan.markdown), []);

  assert.equal(brent.source, 'sibling');
  assert.match(brent.markdown, /^# History of Jay Wolbert Johnson and Linda Evonne Goodwin$/m);
  assert.deepEqual(findVisibleRawRecordIds(brent.markdown), []);
});

test('Johnson history document plates and inset maps load from history/*.json and match I1 headings', () => {
  const plates = getHistoryDocumentPlates();
  const insetMaps = getHistoryInsetMaps();
  assert.equal(Object.keys(plates).length, 29);
  assert.equal(Object.keys(insetMaps).length, 14);

  const historyMd = data.people.I1?.ancestorHistory || '';
  const referencedIds = extractReferencedEntityIds(historyMd);
  const gpIndex = buildGrandparentalLineIndex(data, 'I1');
  assert.equal(gpIndex.lines.length, 4);

  for (const spec of Object.values(plates)) {
    assert.ok(
      spec.requiredAnyIds.some((id) => referencedIds.has(id)),
      `Plate ${spec.id} did not match any referenced ID in I1 ancestorHistory`,
    );
    for (const item of spec.items) {
      assert.ok(
        fs.existsSync(path.join(ROOT, item.file.replace(/^\.\//, ''))),
        `Missing plate image ${item.file}`,
      );
    }
  }

  const blocks = parseNoteBlocks(historyMd);
  const matchedPlates = new Set<string>();
  const matchedMaps = new Set<string>();
  for (const block of blocks) {
    if (block.kind !== 'heading' || block.level === 1) continue;
    const text = block.tokens
      .map((t) => (t.kind === 'text' || t.kind === 'bold' || t.kind === 'italic' || t.kind === 'code' ? t.text : t.label))
      .join('');
    for (const pid of matchHistoryDocumentPlateIds(text)) matchedPlates.add(pid);
    const mid = matchHistoryInsetMapId(text);
    if (mid) matchedMaps.add(mid);
  }

  for (const plateId of Object.keys(plates)) {
    assert.ok(matchedPlates.has(plateId), `Plate ${plateId} did not match any heading in I1 ancestorHistory`);
  }
  assert.ok(matchedMaps.size >= 10, `Expected at least 10 inset maps to match headings, got ${matchedMaps.size}`);
});

test('Johnson migration config and Wikipedia catalog load cleanly from history/*.json', () => {
  assert.equal(resolveRawPlace('France')?.hubId, 'france');
  assert.equal(resolveRawPlace('Nansemond County, Virginia, USA')?.hubId, 'nansemond');
  assert.equal(resolveRawPlace('Prince George County, Virginia, USA')?.hubId, 'halifax');
  assert.equal(resolveRawPlace('Brunswick County, Virginia, USA')?.hubId, 'halifax');
  assert.equal(resolveRawPlace('Iredell County, North Carolina, USA')?.hubId, 'guilford');
  assert.equal(resolveRawPlace("Prince George's County, Maryland, USA")?.hubId, 'calvert');
  assert.equal(resolveRawPlace('Civil District 6, Decatur County, Tennessee, USA')?.hubId, 'westtn');
  assert.equal(resolveRawPlace('Andersonville, Sumter County, Georgia, USA')?.hubId, 'andersonville');
  assert.equal(resolveRawPlace('Columbus, Ohio, USA')?.hubId, 'ohio');
  assert.equal(resolveRawPlace('Chelsea, Michigan, USA')?.hubId, 'michigan');

  const mig = buildMigrationData(data, 'I1', 'ancestors');
  assert.ok(mig.hubs.length >= 15);
  assert.ok(mig.routes.length >= 15);
  assert.equal(mig.regions.length, 5);
  assert.ok(mig.riverOverlay.length > 0);

  assert.ok(Object.keys(getWikiTopics()).length >= 180);
  assert.equal(getLocalWikiFallback('Battle_of_Guilford_Court_House')?.kind, 'event');
  assert.match(
    linkWikipediaTopicsInMarkdown('Fought at the Battle of Shiloh in West Tennessee.'),
    /wikipedia\.org\/wiki\/Battle_of_Shiloh/,
  );
});

test('history links resolve and full names link to people in the tree', () => {
  const report = auditHistoryLinks(data, content);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.unlinkedPersonNames, []);
});
