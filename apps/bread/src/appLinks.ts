import { DEFAULT_TRANSLATION, type Translation } from "@jessespencer/bible-ui/translations";
import { indexToParam } from "./search/verses.ts";

/** "?ref=John.3.16": Atlas keeps its own translation unless the reader picked another here. */
export const atlasQuery = (verse: number, translation: Translation): string =>
  `?ref=${indexToParam(verse)}${translation.id === DEFAULT_TRANSLATION.id ? "" : `&tr=${translation.id}`}`;

/**
 * "?ref=John.3.16&tr=bsb": By Heart opens the verse ready to learn, in the words read here.
 * It keeps the reader's own translation where it doesn't offer this one.
 */
export const byHeartQuery = (verse: number, translation: Translation): string =>
  `?ref=${indexToParam(verse)}&tr=${translation.id}`;
