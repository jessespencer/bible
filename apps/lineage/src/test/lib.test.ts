import { afterEach, describe, expect, it } from "vitest";
import { formatYear, getDefaultPPY, setPixelsPerYear, xToYear, yearToX, getTimelineWidth, MAX_YEAR, MIN_YEAR } from "../lib/scale.ts";
import { parseScripture } from "../lib/scripture.ts";

describe("scale", () => {
  afterEach(() => setPixelsPerYear(1));

  it("maps years to pixels and back at any zoom", () => {
    for (const ppy of [1, getDefaultPPY(), 12.5]) {
      setPixelsPerYear(ppy);
      expect(yearToX(MIN_YEAR)).toBe(0);
      expect(yearToX(MAX_YEAR)).toBe(getTimelineWidth());
      for (const year of [-4004, -1000, -4, 33]) expect(xToYear(yearToX(year))).toBeCloseTo(year);
    }
  });

  it("writes years as BC and AD", () => {
    expect(formatYear(-4004)).toBe("4004 BC");
    expect(formatYear(33)).toBe("33 AD");
    expect(formatYear(0)).toBe("1 BC");
  });
});

describe("parseScripture", () => {
  const labels = (ref: string) => parseScripture(ref).map((p) => p.label);

  it("reads verse ranges across chapters", () => {
    const [passage] = parseScripture("Gen 4:25–5:8");
    expect(passage?.label).toBe("Genesis 4:25–5:8");
    expect(passage?.param).toBe("Gen.4");
  });

  it("reads whole chapters and books", () => {
    expect(labels("Gen 1–5")).toEqual(["Genesis 1–5"]);
    expect(labels("Ruth 1–4")).toEqual(["Ruth"]);
  });

  it("reads ranges that cross books", () => {
    expect(labels("1 Kgs 17–2 Kgs 2")).toEqual(["1 Kings – 2 Kings"]);
  });

  it("reads lists, carrying the book and chapter forward", () => {
    expect(labels("Gen 25:13; 28:9; Isa 60:7")).toEqual(["Genesis 25:13", "Genesis 28:9", "Isaiah 60:7"]);
    const [verse] = parseScripture("John 3:16");
    expect(verse?.param).toBe("John.3.16");
  });
});
