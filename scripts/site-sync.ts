import { isDeepStrictEqual } from 'node:util';
import type { BuildResult } from '../src/core/dataset.ts';
import type { Dataset } from '../src/core/types.ts';

const site = process.env.DOKKANDLE_ROOT ?? 'https://dokkandle.net';
export const unitList = `${site}/data/DokkanCharacterData.json`;

/** Compare the playable data, ignoring the input filename and the time of this check. */
export function planSync({ dataset, skipped }: BuildResult, previous: Dataset) {
  if (skipped.length || !dataset.units.length) {
    throw new Error(`Incomplete Dokkandle unit list. ${skipped.join('\n')}`);
  }
  for (const unit of dataset.units) {
    if (!Number.isSafeInteger(unit.id) || unit.id <= 0 || !unit.title || !unit.name) {
      throw new Error(`Invalid Dokkandle unit ${unit.id}.`);
    }
  }

  const obtainment = dataset.units.some(unit => unit.formOf == null && !unit.obtain);
  const links = dataset.units.some(unit => unit.links.some(name => !Object.hasOwn(dataset.links, name)));
  const changed = obtainment || links || !isDeepStrictEqual(dataset.units, previous.units)
    || !isDeepStrictEqual(dataset.links, previous.links);
  return { changed, obtainment, links };
}

export async function downloadThumb(id: number): Promise<Uint8Array> {
  const url = `${site}/images/thumbs/${id}.png`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}.`);
  const bytes = Buffer.from(await response.arrayBuffer());
  // A missing asset can return the site's HTML fallback with HTTP 200.
  if (!bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
    throw new Error(`${url} did not return a PNG.`);
  }
  return bytes;
}
