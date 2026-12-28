import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeUnit } from '../src/core/test-helpers.ts';
import type { Dataset } from '../src/core/types.ts';
import { downloadThumb, planSync } from './site-sync.ts';

const base = makeUnit({ id: 1001, obtain: 'premium' });
const current: Dataset = { source: 'old.json', generatedAt: '2026-11-18', units: [base], links: {} };

describe('Dokkandle sync', () => {
  it('ignores source and timestamp changes on an otherwise identical deployment', () => {
    const dataset = { ...structuredClone(current), source: 'site', generatedAt: '2026-12-28' };
    expect(planSync({ dataset, skipped: [] }, current)).toEqual({ changed: false, obtainment: false, links: false });
  });

  it('picks up changes to existing cards even when the list has the same IDs', () => {
    const dataset = { ...current, units: [{ ...base, atk: base.atk + 1 }] };
    expect(planSync({ dataset, skipped: [] }, current)).toEqual({ changed: true, obtainment: false, links: false });
  });

  it('requests missing classifications and link effects, including links on transformations', () => {
    const unit = makeUnit({ id: 1002, forms: [4002] });
    const form = makeUnit({ id: 4002, formOf: unit.id, links: ['New link'] });
    const dataset = { ...current, units: [base, unit, form] };
    expect(planSync({ dataset, skipped: [] }, current)).toEqual({ changed: true, obtainment: true, links: true });
  });

  it('rejects empty lists and partially converted data', () => {
    expect(() => planSync({ dataset: { ...current, units: [] }, skipped: [] }, current)).toThrow(/Incomplete/);
    expect(() => planSync({ dataset: current, skipped: ['duplicate id'] }, current)).toThrow(/duplicate id/);
  });
});

describe('Dokkandle thumbnails', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('rejects a missing thumbnail even if the server returns a successful HTML fallback', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html>Page not found</html>'));
    await expect(downloadThumb(4002)).rejects.toThrow(/4002.png did not return a PNG/);
  });
});
