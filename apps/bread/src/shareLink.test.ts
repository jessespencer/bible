import { describe, expect, it } from "vitest";
import { DEFAULT_TRANSLATION, translationById } from "@jessespencer/bible-ui/translations";
import { refToIndex } from "./search/verses.ts";
import { readSharedVerses, verseShareUrl } from "./shareLink.ts";

describe("verse-only links", () => {
  const page = new URL("https://example.test/bible/bread/?q=a+quiet+garden&topic=grief#old");
  const verses = ["John 3:16", "1 John 4:18", "Psalm 119:105"].map((ref) => refToIndex(ref)!);

  it("drops the complete incoming query and fragment, and round-trips the displayed verses in order", () => {
    const url = new URL(verseShareUrl(page, verses, DEFAULT_TRANSLATION));
    expect(url.pathname).toBe(page.pathname);
    expect(url.search).toBe("");
    expect([...new URLSearchParams(url.hash.slice(1))]).toEqual([
      ["verses", "John.3.16,1John.4.18,Ps.119.105"],
      ["tr", "bsb"],
    ]);
    expect(readSharedVerses(url.hash)).toEqual({ verses, translation: DEFAULT_TRANSLATION });
  });

  it("retains non-default translations without reading a receiver preference", () => {
    const translation = translationById("kjv")!;
    expect(readSharedVerses(new URL(verseShareUrl(page, verses, translation)).hash)?.translation).toBe(translation);
  });

  it.each([
    "#q=a+quiet+garden",
    "#verses=John.3.16",
    "#verses=John.3.16&tr=unknown",
    "#verses=John.3.999&tr=bsb",
    "#verses=Unknown.3.16&tr=bsb",
    "#verses=John.3.16,John.3.16&tr=bsb",
    "#verses=John.3.16,John.3.17,John.3.18,John.3.19&tr=bsb",
  ])("rejects an invalid link: %s", (hash) => {
    expect(readSharedVerses(hash)).toBeNull();
  });
});
