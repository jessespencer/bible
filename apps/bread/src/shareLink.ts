import { books } from "@jessespencer/bible-ui/bible";
import { translationById, type Translation } from "@jessespencer/bible-ui/translations";
import { indexToParam, refToIndex } from "./search/verses.ts";

const bookNames = new Map(books.map(({ osis, name }) => [osis, name]));

export const readSharedVerses = (hash: string): { verses: number[]; translation: Translation } | null => {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const refs = params.get("verses")?.split(",") ?? [];
  const translation = translationById(params.get("tr"));
  if (!translation || refs.length < 1 || refs.length > 3) return null;
  const verses: number[] = [];
  for (const ref of refs) {
    const match = /^(\w+)\.([1-9]\d{0,2})\.([1-9]\d{0,2})$/.exec(ref);
    const book = match && bookNames.get(match[1]!);
    if (!book || !match) return null;
    const verse = refToIndex(`${book} ${match[2]}:${match[3]}`);
    if (verse === null || verses.includes(verse)) return null;
    verses.push(verse);
  }
  return { verses, translation };
};

/** Only references and translation leave this page; the fragment isn't sent in HTTP requests. */
export const verseShareUrl = (page: URL, verses: readonly number[], translation: Translation): string => {
  const url = new URL(page.pathname, page.origin);
  url.hash = new URLSearchParams({ verses: verses.map(indexToParam).join(","), tr: translation.id }).toString();
  return url.href;
};
