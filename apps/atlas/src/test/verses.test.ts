// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { BOOKS, TOTAL_BOOKS } from '../data/books';
import { BOOK_GENRE, GENRES } from '../data/genres';
import {
  OT_VERSES, TOTAL_VERSES, bookPassage, formatRange, locate, neighborPassage,
  parseReference, passageFromParam, passageToParam, verseIndex,
} from '../lib/verses';

describe('verse numbering', () => {
  it('covers the KJV canon', () => {
    expect(TOTAL_VERSES).toBe(31102);
    expect(BOOKS).toHaveLength(TOTAL_BOOKS);
    expect(OT_VERSES).toBe(verseIndex(39, 1, 1));
  });

  it('gives every book one section colour, in order', () => {
    expect(BOOK_GENRE).toHaveLength(TOTAL_BOOKS);
    GENRES.forEach((genre, i) => {
      expect(BOOK_GENRE[genre.firstBook]).toBe(i);
      expect(BOOK_GENRE[genre.lastBook]).toBe(i);
    });
  });

  it('runs from Genesis 1:1 to Revelation 22:21', () => {
    expect(locate(0)).toEqual({ book: 0, chapter: 1, verse: 1 });
    expect(locate(TOTAL_VERSES - 1)).toEqual({ book: 65, chapter: 22, verse: 21 });
  });

  it('turns an index back into the same place', () => {
    for (const verse of [0, 1, 1532, OT_VERSES - 1, OT_VERSES, 26136, TOTAL_VERSES - 1]) {
      const { book, chapter, verse: n } = locate(verse);
      expect(verseIndex(book, chapter, n)).toBe(verse);
    }
  });
});

describe('references', () => {
  it('reads what people type', () => {
    expect(parseReference('John 3:16')?.label).toBe('John 3:16');
    expect(parseReference('1 cor 13:4-7')?.label).toBe('1 Corinthians 13:4–7');
    expect(parseReference('ps 23')?.label).toBe('Psalms 23');
    expect(parseReference('Jude 5')?.label).toBe('Jude 1:5');
    expect(parseReference('Isaiah')?.label).toBe('Isaiah');
  });

  it('refuses what is not there', () => {
    expect(parseReference('')).toBeNull();
    expect(parseReference('Hezekiah 1:1')).toBeNull();
    expect(parseReference('John 22:1')).toBeNull();
    expect(parseReference('John 3:40')).toBeNull();
    expect(parseReference('John 3:16-10')).toBeNull();
  });

  it('round-trips through the URL', () => {
    for (const ref of ['John 3:16', 'Romans 8', 'Genesis', 'Psalms 119:105-112', 'Jude 3']) {
      const passage = parseReference(ref)!;
      const back = passageFromParam(passageToParam(passage))!;
      expect([back.start, back.end]).toEqual([passage.start, passage.end]);
    }
    expect(passageToParam(parseReference('John 3:16')!)).toBe('John.3.16');
  });

  it('steps between neighbours and stops at the ends', () => {
    expect(neighborPassage(bookPassage(0), -1)).toBeNull();
    expect(neighborPassage(bookPassage(65), 1)).toBeNull();
    expect(neighborPassage(parseReference('John 3')!, 1)?.label).toBe('John 4');
    expect(neighborPassage(parseReference('Malachi 4:6')!, 1)?.label).toBe('Matthew 1:1');
    expect(formatRange(0, 1)).toBe('Genesis 1:1–2');
  });
});
