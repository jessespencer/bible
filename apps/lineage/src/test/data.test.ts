// Checks the timeline data hangs together, so a bad edit fails before deploy.
import { describe, expect, it } from "vitest";
import { bookOffsets, books } from "@jessespencer/bible-ui/bible";
import { figures } from "../data/timeline.ts";
import { LAST_RECORDED_PRIEST_ID, RECORD_RESUMES_ID, priestlyLine } from "../data/priests.ts";
import { CATEGORY_DESCRIPTIONS, CATEGORY_NAMES, CATEGORY_ORDER } from "../lib/categories.ts";
import { ERA_BANDS } from "../lib/eras.ts";
import { MAX_YEAR, MIN_YEAR } from "../lib/scale.ts";
import { parseScripture } from "../lib/scripture.ts";

const allFigures = [...figures, ...priestlyLine];
const ids = new Set(allFigures.map((f) => f.id));
const totalVerses = bookOffsets[books.length - 1]! + books[books.length - 1]!.verseCounts.reduce((a, b) => a + b, 0);

describe("figures", () => {
  it("has people in both views", () => {
    expect(figures.length).toBeGreaterThan(100);
    expect(priestlyLine.length).toBeGreaterThan(10);
  });

  it("gives every figure its own id", () => {
    expect(ids.size).toBe(allFigures.length);
  });

  it("names only parents that exist", () => {
    const orphans = allFigures.filter((f) => f.parent && !ids.has(f.parent)).map((f) => f.id);
    expect(orphans).toEqual([]);
    expect(ids.has(LAST_RECORDED_PRIEST_ID)).toBe(true);
    expect(ids.has(RECORD_RESUMES_ID)).toBe(true);
  });

  it("keeps every life on the timeline", () => {
    const bad = allFigures
      .filter((f) => f.birth > f.death || f.birth < MIN_YEAR || f.death > MAX_YEAR)
      .map((f) => `${f.id} ${f.birth}..${f.death}`);
    expect(bad).toEqual([]);
  });

  it("keeps reigns inside lives", () => {
    const bad = allFigures
      .filter((f) => f.reignStart !== undefined || f.reignEnd !== undefined)
      .filter((f) => f.reignStart === undefined || f.reignEnd === undefined ||
        f.reignStart > f.reignEnd || f.reignStart < f.birth || f.reignEnd > f.death)
      .map((f) => f.id);
    expect(bad).toEqual([]);
  });

  it("puts timeline figures in a named lane", () => {
    const bad = figures.filter((f) => !CATEGORY_ORDER.includes(f.category)).map((f) => f.id);
    expect(bad).toEqual([]);
    for (const category of CATEGORY_ORDER) {
      expect(CATEGORY_NAMES[category]).toBeTruthy();
      expect(CATEGORY_DESCRIPTIONS[category]).toBeTruthy();
    }
  });

  it("cites scripture that parses to real verses", () => {
    const bad = allFigures
      .filter((f) => {
        const passages = parseScripture(f.scriptureRef);
        return passages.length === 0 ||
          passages.some((p) => !(p.start >= 0 && p.end < totalVerses && p.start <= p.end));
      })
      .map((f) => `${f.id}: ${f.scriptureRef}`);
    expect(bad).toEqual([]);
  });
});

describe("eras", () => {
  it("cover the timeline end to end without gaps", () => {
    expect(ERA_BANDS[0]!.startYear).toBe(MIN_YEAR);
    expect(ERA_BANDS[ERA_BANDS.length - 1]!.endYear).toBe(MAX_YEAR);
    ERA_BANDS.slice(1).forEach((band, i) => {
      expect(band.startYear).toBe(ERA_BANDS[i]!.endYear);
    });
  });
});
