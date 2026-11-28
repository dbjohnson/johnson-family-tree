import fs from 'node:fs';
import path from 'node:path';
import { unpackGedcom } from '../src/lib/gedcom.ts';

const rootDir = process.cwd();
const gedPath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(rootDir, 'Johnson.ged');
const mediaDir = path.join(rootDir, 'media');
const dataDir = path.join(rootDir, 'data');

if (!fs.existsSync(gedPath)) {
  console.error(`GEDCOM file not found: ${gedPath}`);
  process.exit(1);
}

const mediaFiles = new Map<string, number>();
if (fs.existsSync(mediaDir)) {
  for (const entry of fs.readdirSync(mediaDir, { withFileTypes: true })) {
    if (entry.isFile()) {
      const stat = fs.statSync(path.join(mediaDir, entry.name));
      mediaFiles.set(entry.name, stat.size);
    }
  }
}

const gedText = fs.readFileSync(gedPath, 'utf-8');
const tree = unpackGedcom(gedText, {
  sourceFileName: path.basename(gedPath),
  mediaFiles,
});

fs.mkdirSync(dataDir, { recursive: true });

function writeJson(filename: string, value: unknown): void {
  fs.writeFileSync(path.join(dataDir, filename), JSON.stringify(value, null, 2) + '\n', 'utf-8');
}

writeJson('meta.json', tree.meta);
writeJson('people.json', tree.people);
writeJson('families.json', tree.families);
writeJson('sources.json', tree.sources);
writeJson('repositories.json', tree.repositories);
writeJson('media.json', tree.media);

console.log(`Unpacked ${path.basename(gedPath)} -> ./data/`);
console.log(`  People:       ${tree.meta.stats.peopleCount}`);
console.log(`  Families:     ${tree.meta.stats.familiesCount}`);
console.log(`  Sources:      ${tree.meta.stats.sourcesCount}`);
console.log(`  Repositories: ${tree.meta.stats.repositoriesCount}`);
console.log(`  Media items:  ${tree.meta.stats.mediaCount} (all redirected to ./media)`);
console.log(`  Unresolved:   ${tree.meta.stats.unresolvedMediaRefs}`);

const redirectedSamples = Object.values(tree.media)
  .filter((m) => m.originalPaths && m.originalPaths.length > 0)
  .slice(0, 5);
if (redirectedSamples.length > 0) {
  console.log('  Sample media redirects:');
  for (const m of redirectedSamples) {
    console.log(`    ${m.originalPaths?.[0]} -> ${m.file}`);
  }
}
