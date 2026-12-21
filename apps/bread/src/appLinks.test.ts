import { describe, expect, it } from "vitest";
import { DEFAULT_TRANSLATION, translationById } from "@jessespencer/bible-ui/translations";
import { atlasQuery, byHeartQuery } from "./appLinks.ts";
import { refToIndex } from "./search/verses.ts";

const john316 = refToIndex("John 3:16")!;

describe("links to the other apps", () => {
  it("opens Atlas at the verse, naming only a translation other than the default", () => {
    expect(atlasQuery(john316, DEFAULT_TRANSLATION)).toBe("?ref=John.3.16");
    expect(atlasQuery(john316, translationById("kjv")!)).toBe("?ref=John.3.16&tr=kjv");
  });

  it("opens By Heart at the verse in the translation it was read in", () => {
    expect(byHeartQuery(john316, DEFAULT_TRANSLATION)).toBe("?ref=John.3.16&tr=bsb");
    expect(byHeartQuery(refToIndex("Psalm 119:105")!, translationById("esv")!)).toBe("?ref=Ps.119.105&tr=esv");
  });
});
