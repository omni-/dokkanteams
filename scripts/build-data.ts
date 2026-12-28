// Builds public/data/units.json and public/images/thumbs from a DokkanWebScraper character file.
//   npm run data -- [path/to/yyyyMMddDokkanCharacterData.json]
//   npm run data -- --main-site path/to/DokkanCharacterData.json [--check]
// With no path it uses the newest dated file in ../DokkanWebScraper/data. Premium/F2P comes from
// data/obtainment.json and link effects from data/links.json, which `npm run obtainment` and
// `npm run links` keep up to date.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { buildDataset, resolveObtain } from '../src/core/dataset.ts';
import type { ScrapedCharacter } from '../src/core/dataset.ts';
import type { Dataset } from '../src/core/types.ts';
import { newestScrape, readLinks, readObtainment, root } from './scraper-files.ts';
import { downloadThumb, planSync, unitList } from './site-sync.ts';

const args = process.argv.slice(2);
const fromSite = args.includes('--main-site');
const input = args.find(arg => !arg.startsWith('--'));
if (args.includes('--check') && !fromSite) throw new Error('--check requires --main-site.');
if (fromSite && !input) throw new Error('Pass the downloaded Dokkandle character file with --main-site.');
const inputPath = input ? resolve(input) : newestScrape();
const thumbSource = join(dirname(inputPath), 'images', 'thumbs');
const dataTarget = join(root, 'public', 'data', 'units.json');
const thumbTarget = join(root, 'public', 'images', 'thumbs');

const characters = JSON.parse(readFileSync(inputPath, 'utf8')) as ScrapedCharacter[];
if (!Array.isArray(characters) || characters.length === 0) {
  throw new Error(`${inputPath} has no characters.`);
}

const obtain = resolveObtain(characters, readObtainment());
const links = readLinks();
const result = buildDataset(characters, fromSite ? unitList : basename(inputPath), { obtain, links });
const { dataset, skipped } = result;
if (fromSite) {
  const previous = JSON.parse(readFileSync(dataTarget, 'utf8')) as Dataset;
  const plan = planSync(result, previous);
  if (args.includes('--check')) {
    for (const [key, value] of Object.entries(plan)) console.log(`${key}=${value}`);
    process.exit(0);
  }
  if (!plan.changed) {
    console.log('Already up to date.');
    process.exit(0);
  }
}
for (const reason of skipped) console.warn(`Skipped ${reason}`);

const unknownLinks = [...new Set(dataset.units.flatMap(unit => unit.links))].filter(link => !Object.hasOwn(links, link)).sort();
if (unknownLinks.length > 0) {
  console.warn(`${unknownLinks.length} links have no effects in data/links.json; run npm run links first: ${unknownLinks.join(', ')}`);
}

const unclassified = dataset.units.filter(unit => unit.formOf == null && unit.obtain == null).map(unit => unit.id);
if (unclassified.length > 0) {
  console.warn(`${unclassified.length} cards aren't marked premium or F2P; run npm run obtainment first: ${unclassified.join(', ')}`);
}
if (fromSite && (unclassified.length || unknownLinks.length)) throw new Error('Incomplete card metadata.');

mkdirSync(thumbTarget, { recursive: true });
const missingThumbs: number[] = [];
let copied = 0;
for (const unit of dataset.units) {
  const source = join(thumbSource, `${unit.id}.png`);
  const target = join(thumbTarget, `${unit.id}.png`);
  if (!fromSite && !existsSync(source)) {
    missingThumbs.push(unit.id);
    continue;
  }
  if (existsSync(target)) continue;
  if (fromSite) writeFileSync(target, await downloadThumb(unit.id));
  else copyFileSync(source, target);
  copied++;
}
if (missingThumbs.length > 0) console.warn(`No thumb for ${missingThumbs.length} units: ${missingThumbs.join(', ')}`);

mkdirSync(dirname(dataTarget), { recursive: true });
writeFileSync(dataTarget, JSON.stringify(dataset));

const forms = dataset.units.filter(unit => unit.formOf != null).length;
const leaders = dataset.units.filter(unit => unit.leader).length;
console.log(
  `Wrote ${dataset.units.length} units (${forms} transformed forms, ${leaders} parsed leader skills) from ${basename(inputPath)}; `
  + `copied ${copied} new thumbs.`,
);
