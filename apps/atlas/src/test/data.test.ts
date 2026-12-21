// @vitest-environment jsdom
// Checks the shipped data files load and fit the verse numbering, so a bad rebuild fails before deploy.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '@jessespencer/bible-ui/translations';
import {
  DEFAULT_MIN_VOTES, createLinkStore, filterLinks, findLink, linkFrom, linkToEnd,
  linkToStart, linkVotes, linksInPassage,
} from '../lib/links';
import { TOTAL_VERSES, parseReference } from '../lib/verses';

const dataFile = (name: string) => join(import.meta.dirname, '../../public/data', name);

const readLinks = () => {
  const file = readFileSync(dataFile('links.bin'));
  return createLinkStore(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
};

describe('links.bin', () => {
  const store = readLinks();

  it('holds every cross-reference', () => {
    expect(store.count).toBeGreaterThan(300_000);
    expect(store.rows.length).toBe(store.count * 4);
  });

  it('points only at real verses, strongest first', () => {
    let previousVotes = Infinity;
    for (let id = 0; id < store.count; id++) {
      const from = linkFrom(store, id);
      const toStart = linkToStart(store, id);
      const toEnd = linkToEnd(store, id);
      const votes = linkVotes(store, id);
      if (from < 0 || from >= TOTAL_VERSES || toStart < 0 || toEnd >= TOTAL_VERSES || toEnd < toStart || votes > previousVotes) {
        throw new Error(`Bad link ${id}: [${from}, ${toStart}, ${toEnd}, ${votes}]`);
      }
      previousVotes = votes;
    }
  });

  it('finds links for a well-known verse', () => {
    const filter = { minVotes: DEFAULT_MIN_VOTES, genre: null };
    expect(filterLinks(store, filter).length).toBeGreaterThan(10_000);
    const john316 = parseReference('John 3:16')!;
    const ids = linksInPassage(store, john316.start, john316.end, filter);
    expect(ids.length).toBeGreaterThan(5);
    const first = ids[0]!;
    expect(findLink(store, linkFrom(store, first), linkToStart(store, first))).not.toBeNull();
  });
});

describe('Bible text files', () => {
  const files = ['bsb.json', ...TRANSLATIONS.flatMap(t => (t.file ? [t.file] : []))];

  it.each([...new Set(files)])('%s has one entry per verse', file => {
    const verses = JSON.parse(readFileSync(dataFile(file), 'utf8')) as unknown[];
    expect(verses).toHaveLength(TOTAL_VERSES);
    expect(verses.every(v => typeof v === 'string')).toBe(true);
    expect(verses.filter(Boolean).length).toBeGreaterThan(TOTAL_VERSES * 0.95);
  });
});
