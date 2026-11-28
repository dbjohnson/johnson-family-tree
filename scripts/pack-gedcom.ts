import fs from 'node:fs';
import path from 'node:path';
import { packGedcom } from '../src/lib/gedcom.ts';
import type { FamilyTreeData } from '../src/types/familyTree.ts';

const rootDir = process.cwd();
const dataDir = path.join(rootDir, 'data');
const outPath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(rootDir, 'Johnson.export.ged');

function readJson<T>(filename: string): T {
  return JSON.parse(fs.readFileSync(path.join(dataDir, filename), 'utf-8')) as T;
}

const data: FamilyTreeData = {
  meta: readJson('meta.json'),
  people: readJson('people.json'),
  families: readJson('families.json'),
  sources: readJson('sources.json'),
  repositories: readJson('repositories.json'),
  media: readJson('media.json'),
};

const gedcom = packGedcom(data);
fs.writeFileSync(outPath, gedcom, 'utf-8');
console.log(`Exported GEDCOM 5.5.1 with ./media links -> ${outPath} (${gedcom.split('\n').length} lines)`);
