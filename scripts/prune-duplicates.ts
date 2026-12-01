import fs from 'node:fs';
import path from 'node:path';
import type {
  Citation,
  CustomEvent,
  EventDetail,
  Family,
  FamilyTreeData,
  MediaItem,
  MediaRef,
  Person,
  PersonNote,
  ResidenceEvent,
  WebTag,
} from '../../family-tree-app/src/types/familyTree.ts';
import { getNoteBody, getNoteTitle, noteMergeKey, toPersonNote } from '../../family-tree-app/src/lib/noteFormat.ts';

const ROOT = process.cwd();

function dedupeWebTags(tags?: WebTag[]): WebTag[] | undefined {
  if (!tags || tags.length === 0) return undefined;
  const seen = new Map<string, WebTag>();
  for (const t of tags) {
    if (!t.url) continue;
    const key = t.url.trim();
    const existing = seen.get(key);
    if (!existing || (!existing.name && t.name)) {
      seen.set(key, { ...(t.name ? { name: t.name } : {}), url: key });
    }
  }
  return seen.size > 0 ? [...seen.values()] : undefined;
}

function dedupeMediaRefs(refs?: MediaRef[]): MediaRef[] | undefined {
  if (!refs || refs.length === 0) return undefined;
  const seen = new Map<string, MediaRef>();
  for (const r of refs) {
    const existing = seen.get(r.mediaId);
    if (!existing) {
      seen.set(r.mediaId, { ...r });
    } else {
      seen.set(r.mediaId, {
        ...existing,
        title: existing.title || r.title,
        date: existing.date || r.date,
        note: existing.note || r.note,
        isPrimary: existing.isPrimary || r.isPrimary || undefined,
        scrapbook: existing.scrapbook || r.scrapbook || undefined,
      });
    }
  }
  return [...seen.values()];
}

function mergeCitationList(lists: Array<Citation[] | undefined>): { list: Citation[]; removed: number } {
  const raw = lists.flatMap((l) => l || []);
  const byKey = new Map<string, Citation>();
  let removed = 0;

  for (const c of raw) {
    const pageNorm = (c.page || '').trim().replace(/\s+/g, ' ');
    const key = `${c.sourceId}|${pageNorm.toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        ...c,
        ...(pageNorm ? { page: pageNorm } : {}),
        ...(c.webTags ? { webTags: dedupeWebTags(c.webTags) } : {}),
        ...(c.mediaRefs ? { mediaRefs: dedupeMediaRefs(c.mediaRefs) } : {}),
      });
    } else {
      removed++;
      const mergedWebTags = dedupeWebTags([...(existing.webTags || []), ...(c.webTags || [])]);
      const mergedMedia = dedupeMediaRefs([...(existing.mediaRefs || []), ...(c.mediaRefs || [])]);
      // Prefer longer non-empty text/note/name
      const text =
        (existing.text || '').length >= (c.text || '').length ? existing.text : c.text;
      const note =
        (existing.note || '').length >= (c.note || '').length ? existing.note : c.note;
      const name = existing.name || c.name;
      byKey.set(key, {
        sourceId: existing.sourceId,
        ...(existing.page ? { page: existing.page } : {}),
        ...(name ? { name } : {}),
        ...(text ? { text } : {}),
        ...(note ? { note } : {}),
        ...(mergedWebTags ? { webTags: mergedWebTags } : {}),
        ...(mergedMedia ? { mediaRefs: mergedMedia } : {}),
      });
    }
  }

  return { list: [...byKey.values()], removed };
}

function mergeEventDetail(a?: EventDetail, b?: EventDetail): EventDetail | undefined {
  if (!a && !b) return undefined;
  const cits = mergeCitationList([a?.citations, b?.citations]).list;
  const mediaRefs = dedupeMediaRefs([...(a?.mediaRefs || []), ...(b?.mediaRefs || [])]);
  const pickBetterDate = (d1?: string, d2?: string) => {
    if (!d1) return d2;
    if (!d2) return d1;
    // Prefer exact date over ABT/BEF/AFT, or longer more specific date
    const approx1 = /^(ABT|EST|CAL|BEF|AFT|BET)\b/i.test(d1);
    const approx2 = /^(ABT|EST|CAL|BEF|AFT|BET)\b/i.test(d2);
    if (approx1 && !approx2) return d2;
    if (!approx1 && approx2) return d1;
    return d1.length >= d2.length ? d1 : d2;
  };
  const pickBetterPlace = (p1?: string, p2?: string) => {
    if (!p1) return p2;
    if (!p2) return p1;
    return p1.length >= p2.length ? p1 : p2;
  };
  return {
    ...(pickBetterDate(a?.date, b?.date) ? { date: pickBetterDate(a?.date, b?.date) } : {}),
    ...(pickBetterPlace(a?.place, b?.place) ? { place: pickBetterPlace(a?.place, b?.place) } : {}),
    ...(a?.cause || b?.cause ? { cause: a?.cause || b?.cause } : {}),
    ...(cits.length > 0 ? { citations: cits } : {}),
    ...(mediaRefs && mediaRefs.length > 0 ? { mediaRefs } : {}),
  };
}

function dedupeResidences(residences: ResidenceEvent[]): { list: ResidenceEvent[]; removed: number } {
  let removed = 0;
  // Pass 1: exact (date, place) deduplication
  const exactMap = new Map<string, ResidenceEvent>();
  for (const r of residences) {
    const date = r.date?.trim() || '';
    const place = r.place?.trim() || '';
    const key = `${date.toLowerCase()}|${place.toLowerCase()}`;
    const existing = exactMap.get(key);
    if (!existing) {
      const cits = mergeCitationList([r.citations]).list;
      const mediaRefs = dedupeMediaRefs(r.mediaRefs);
      exactMap.set(key, {
        ...(date ? { date } : {}),
        ...(place ? { place } : {}),
        ...(cits.length > 0 ? { citations: cits } : {}),
        ...(mediaRefs && mediaRefs.length > 0 ? { mediaRefs } : {}),
      });
    } else {
      removed++;
      const cits = mergeCitationList([existing.citations, r.citations]).list;
      const mediaRefs = dedupeMediaRefs([...(existing.mediaRefs || []), ...(r.mediaRefs || [])]);
      exactMap.set(key, {
        ...(existing.date ? { date: existing.date } : {}),
        ...(existing.place ? { place: existing.place } : {}),
        ...(cits.length > 0 ? { citations: cits } : {}),
        ...(mediaRefs && mediaRefs.length > 0 ? { mediaRefs } : {}),
      });
    }
  }

  // Pass 2: same exact single year where one place is a strict suffix of a more specific place
  // (e.g. "Decatur County, Tennessee, USA" subsumed by "Civil District 1, Decatur County, Tennessee, USA")
  const items = [...exactMap.values()];
  const merged: ResidenceEvent[] = [];
  const consumed = new Set<number>();

  for (let i = 0; i < items.length; i++) {
    if (consumed.has(i)) continue;
    let cur = items[i];
    const d1 = (cur.date || '').trim();
    const isExactYear1 = /^\d{4}$/.test(d1);
    if (isExactYear1 && cur.place) {
      for (let j = i + 1; j < items.length; j++) {
        if (consumed.has(j)) continue;
        const other = items[j];
        const curPlace = cur.place;
        const otherPlace = other.place;
        if ((other.date || '').trim() !== d1 || !curPlace || !otherPlace) continue;
        const p1 = curPlace.toLowerCase();
        const p2 = otherPlace.toLowerCase();
        if (p1.endsWith(`, ${p2}`) || p2.endsWith(`, ${p1}`)) {
          const betterPlace = curPlace.length >= otherPlace.length ? curPlace : otherPlace;
          const cits = mergeCitationList([cur.citations, other.citations]).list;
          const mediaRefs = dedupeMediaRefs([...(cur.mediaRefs || []), ...(other.mediaRefs || [])]);
          cur = {
            date: d1,
            place: betterPlace,
            ...(cits.length > 0 ? { citations: cits } : {}),
            ...(mediaRefs && mediaRefs.length > 0 ? { mediaRefs } : {}),
          };
          consumed.add(j);
          removed++;
        }
      }
    }
    merged.push(cur);
  }

  return { list: merged, removed };
}

function dedupeEvents(events: CustomEvent[]): { list: CustomEvent[]; removed: number } {
  const byKey = new Map<string, CustomEvent>();
  let removed = 0;
  for (const e of events) {
    const key = [e.type, e.date, e.place, e.description]
      .map((v) => (v || '').trim().toLowerCase())
      .join('|');
    const existing = byKey.get(key);
    if (!existing) {
      const cits = mergeCitationList([e.citations]).list;
      byKey.set(key, { ...e, ...(cits.length > 0 ? { citations: cits } : {}) });
    } else {
      removed++;
      const cits = mergeCitationList([existing.citations, e.citations]).list;
      byKey.set(key, { ...existing, ...(cits.length > 0 ? { citations: cits } : {}) });
    }
  }
  return { list: [...byKey.values()], removed };
}

function mergePersonInto(
  people: Record<string, Person>,
  families: Record<string, Family>,
  media: Record<string, MediaItem>,
  keepId: string,
  dropId: string,
) {
  const keep = people[keepId];
  const drop = people[dropId];
  if (!keep || !drop) return false;

  keep.birth = mergeEventDetail(keep.birth, drop.birth);
  if (keep.death || drop.death) {
    const mergedDeath = mergeEventDetail(keep.death, drop.death);
    keep.death = {
      deceased: Boolean(keep.death?.deceased || drop.death?.deceased),
      ...mergedDeath,
    };
  }
  keep.burial = mergeEventDetail(keep.burial, drop.burial);
  keep.residences = [...keep.residences, ...drop.residences];
  keep.events = [...keep.events, ...drop.events];
  keep.notes = [...keep.notes, ...drop.notes];
  keep.nameCitations = [...keep.nameCitations, ...drop.nameCitations];
  keep.citations = [...keep.citations, ...drop.citations];
  keep.media = dedupeMediaRefs([...keep.media, ...drop.media]) || [];

  // Rewire all family references from dropId -> keepId
  for (const f of Object.values(families)) {
    if (f.husbandId === dropId) f.husbandId = keepId;
    if (f.wifeId === dropId) f.wifeId = keepId;
    if (f.childIds.includes(dropId)) {
      f.childIds = [...new Set(f.childIds.map((cid) => (cid === dropId ? keepId : cid)))];
    }
  }
  keep.familyAsSpouseIds = [...new Set([...keep.familyAsSpouseIds, ...drop.familyAsSpouseIds])];
  keep.familyAsChildIds = [...new Set([...keep.familyAsChildIds, ...drop.familyAsChildIds])];

  // Update any MediaHighlight personId/personIds referencing dropId
  for (const m of Object.values(media)) {
    if (!m.highlights) continue;
    for (const h of m.highlights) {
      if (h.personId === dropId) h.personId = keepId;
      if (h.personIds?.includes(dropId)) {
        h.personIds = [...new Set(h.personIds.map((pid) => (pid === dropId ? keepId : pid)))];
      }
    }
  }

  delete people[dropId];
  return true;
}

function mergeFamilyInto(
  people: Record<string, Person>,
  families: Record<string, Family>,
  keepFamId: string,
  dropFamId: string,
) {
  const keep = families[keepFamId];
  const drop = families[dropFamId];
  if (!keep || !drop) return false;

  if (!keep.husbandId && drop.husbandId) keep.husbandId = drop.husbandId;
  if (!keep.wifeId && drop.wifeId) keep.wifeId = drop.wifeId;
  keep.childIds = [...new Set([...keep.childIds, ...drop.childIds])];
  keep.marriage = mergeEventDetail(keep.marriage, drop.marriage);

  for (const p of Object.values(people)) {
    if (p.familyAsSpouseIds.includes(dropFamId)) {
      p.familyAsSpouseIds = [
        ...new Set(p.familyAsSpouseIds.map((fid) => (fid === dropFamId ? keepFamId : fid))),
      ];
    }
    if (p.familyAsChildIds.includes(dropFamId)) {
      p.familyAsChildIds = [
        ...new Set(p.familyAsChildIds.map((fid) => (fid === dropFamId ? keepFamId : fid))),
      ];
    }
  }

  delete families[dropFamId];
  return true;
}

function main() {
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/meta.json'), 'utf8')) as FamilyTreeData['meta'];
  const people = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/people.json'), 'utf8')) as Record<string, Person>;
  const families = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/families.json'), 'utf8')) as Record<string, Family>;
  const media = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/media.json'), 'utf8')) as Record<string, MediaItem>;

  // 1. Merge verified duplicate people (census transcription duplicates and duplicated Oxford branch)
  const personMerges: Array<[string, string, string]> = [
    ['I14', 'I29', 'Laurina Young (1930 transcription) -> Matilda Luvenia Bailey'],
    ['I10', 'I383', 'Mary Young (1940 "May" transcription) -> Ruby Maye Young'],
    ['I25', 'I76', 'Covy Evans (1910) -> Coviel Evans (1920)'],
    ['I379', 'I408', 'Duplicate Sampson Oxford'],
    ['I380', 'I409', 'Duplicate Julia F Oxford'],
    ['I404', 'I410', 'Duplicate Clara M Oxford'],
    ['I405', 'I411', 'Duplicate Mary M Oxford'],
    ['I406', 'I412', 'Duplicate Katie G Oxford'],
    ['I407', 'I413', 'Duplicate Bennie L Oxford'],
  ];

  let mergedPeople = 0;
  for (const [keepId, dropId, reason] of personMerges) {
    if (mergePersonInto(people, families, media, keepId, dropId)) {
      mergedPeople++;
      console.log(`[MERGE PERSON] ${dropId} -> ${keepId}: ${reason}`);
    }
  }

  // 2. Merge duplicate families resulting from the person merges
  const familyMerges: Array<[string, string, string]> = [
    ['F8', 'F78', 'Laurina Young family -> Hugh Calvin Young & Matilda Luvenia Bailey'],
    ['F76', 'F77', 'Duplicate Sampson & Julia F Oxford family'],
  ];

  let mergedFamilies = 0;
  for (const [keepFamId, dropFamId, reason] of familyMerges) {
    if (mergeFamilyInto(people, families, keepFamId, dropFamId)) {
      mergedFamilies++;
      console.log(`[MERGE FAMILY] ${dropFamId} -> ${keepFamId}: ${reason}`);
    }
  }

  // 3. Deduplicate residences, events, notes, mediaRefs, citations, and array IDs on every person & family
  let prunedResidences = 0;
  let prunedEvents = 0;
  let prunedNotes = 0;
  let prunedCitations = 0;

  for (const p of Object.values(people)) {
    p.familyAsSpouseIds = [...new Set(p.familyAsSpouseIds)].filter((fid) => Boolean(families[fid]));
    p.familyAsChildIds = [...new Set(p.familyAsChildIds)].filter((fid) => Boolean(families[fid]));

    const res = dedupeResidences(p.residences || []);
    p.residences = res.list;
    prunedResidences += res.removed;

    const ev = dedupeEvents(p.events || []);
    p.events = ev.list;
    prunedEvents += ev.removed;

    const seenNoteKeys = new Set<string>();
    const uniqueNotes: PersonNote[] = [];
    for (const rawNote of p.notes || []) {
      const normalized = toPersonNote(getNoteTitle(rawNote), getNoteBody(rawNote));
      if (!normalized) continue;
      const key = noteMergeKey(normalized);
      if (!seenNoteKeys.has(key)) {
        seenNoteKeys.add(key);
        uniqueNotes.push(normalized);
      }
    }
    prunedNotes += (p.notes || []).length - uniqueNotes.length;
    p.notes = uniqueNotes;

    p.media = dedupeMediaRefs(p.media) || [];

    const nc = mergeCitationList([p.nameCitations]);
    p.nameCitations = nc.list;
    prunedCitations += nc.removed;

    const gc = mergeCitationList([p.citations]);
    p.citations = gc.list;
    prunedCitations += gc.removed;

    for (const detail of [p.birth, p.death, p.burial]) {
      if (detail?.citations) {
        const dc = mergeCitationList([detail.citations]);
        detail.citations = dc.list;
        prunedCitations += dc.removed;
      }
      if (detail?.mediaRefs) {
        detail.mediaRefs = dedupeMediaRefs(detail.mediaRefs);
      }
    }
  }

  for (const f of Object.values(families)) {
    f.childIds = [...new Set(f.childIds)].filter((pid) => Boolean(people[pid]));
    if (f.marriage?.citations) {
      const mc = mergeCitationList([f.marriage.citations]);
      f.marriage.citations = mc.list;
      prunedCitations += mc.removed;
    }
    if (f.marriage?.mediaRefs) {
      f.marriage.mediaRefs = dedupeMediaRefs(f.marriage.mediaRefs);
    }
  }

  meta.updatedAt = new Date().toISOString();
  meta.stats.peopleCount = Object.keys(people).length;
  meta.stats.familiesCount = Object.keys(families).length;
  meta.stats.mediaCount = Object.keys(media).length;

  fs.writeFileSync(path.join(ROOT, 'data/meta.json'), JSON.stringify(meta, null, 2) + '\n');
  fs.writeFileSync(path.join(ROOT, 'data/people.json'), JSON.stringify(people, null, 2) + '\n');
  fs.writeFileSync(path.join(ROOT, 'data/families.json'), JSON.stringify(families, null, 2) + '\n');
  fs.writeFileSync(path.join(ROOT, 'data/media.json'), JSON.stringify(media, null, 2) + '\n');

  console.log(
    JSON.stringify(
      {
        mergedPeople,
        mergedFamilies,
        prunedResidences,
        prunedEvents,
        prunedNotes,
        prunedCitations,
        peopleCount: meta.stats.peopleCount,
        familiesCount: meta.stats.familiesCount,
      },
      null,
      2,
    ),
  );
}

main();
