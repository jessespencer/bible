import "@jessespencer/bible-ui/style.css";
import "./style.css";
import { APPS, appHref, createHeader, loadFonts } from "@jessespencer/bible-ui";
import { shareView } from "@jessespencer/bible-ui/share";
import { initTooltips } from "@jessespencer/bible-ui/tooltip";
import { createTranslationPicker } from "@jessespencer/bible-ui/translation-picker";
import { appendEsvCredit, createEsvKeyForm, EsvKeyError, heldEsv, loadEsv } from "@jessespencer/bible-ui/esv";
import {
  saveTranslation,
  savedTranslation,
  translationById,
  type Translation,
} from "@jessespencer/bible-ui/translations";
import { parseNeedProfile } from "./search/needProfile.ts";
import { createVerseSearch, type VerseSearch } from "./search/search.ts";
import { topics } from "./search/topics.ts";
import { around } from "./search/verses.ts";
import { atlasQuery, byHeartQuery } from "./appLinks.ts";
import { readSharedVerses, verseShareUrl } from "./shareLink.ts";
import { CONTEXT, showCards, skeletonCards } from "./ui/cards.ts";
import { createComposer, topicInSentence, topicName } from "./ui/composer.ts";
import { el, icon, iconButton, prefersStillness, toast } from "./ui/dom.ts";

// The topics and their phrases were tuned on the World English Bible, so search always reads it.
const SEARCH_FILE = translationById("web")!.file!;

// ─── Data: Atlas's files, one string per verse ───────────────────

const bibles = new Map<string, Promise<string[]>>();

const loadBible = (file: string): Promise<string[]> => {
  let bible = bibles.get(file);
  if (!bible) {
    const url = `${import.meta.env.BASE_URL}${import.meta.env.DEV ? "" : "../atlas/"}data/${file}`;
    bible = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`Could not load ${url}`);
      return res.json() as Promise<string[]>;
    });
    bibles.set(file, bible);
    bible.catch(() => bibles.delete(file));
  }
  return bible;
};

let searchReady: Promise<VerseSearch> | null = null;
const getSearch = () => (searchReady ??= loadBible(SEARCH_FILE).then((verses) => createVerseSearch(verses)));

// ─── Shell ───────────────────────────────────────────────────────

loadFonts();
initTooltips();

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((err) => console.warn("Offline copy unavailable", err));
}

const app = document.querySelector<HTMLDivElement>("#app")!;
const header = createHeader({ title: "Bread Alone", subtitle: "Three verses for what you're carrying", appId: "bread", compact: true });
app.append(header.element);

const initialShare = readSharedVerses(location.hash);
let translation: Translation = initialShare?.translation ?? translationById(new URLSearchParams(location.search).get("tr")) ?? savedTranslation();
const picker = createTranslationPicker({
  parent: header.controls,
  current: translation,
  onChange: (picked) => {
    translation = picked;
    saveTranslation(picked);
    if (shared && shown.length) history.replaceState(null, "", shareUrl());
    if (shown.length && !finding) {
      rememberAnswer();
      void showAnswer({ reuse: true });
    }
  },
});

const main = el("main", "bread", app);

const hero = el("section", "hero", main);
const epigraph = el("figure", "epigraph", hero);
el("blockquote", "epigraph__text", epigraph).textContent =
  "Man shall not live by bread alone, but by every word that comes from the mouth of God.";
// Crossway asks that a page quoting the ESV link to www.esv.org.
const epigraphRef = el("figcaption", "epigraph__ref", epigraph);
epigraphRef.append("Matthew 4:4 · ");
const esvLink = el("a", "epigraph__esv", epigraphRef);
esvLink.href = "https://www.esv.org/";
esvLink.target = "_blank";
esvLink.rel = "noopener";
esvLink.textContent = "ESV";

const composer = createComposer(
  (text, steer) => {
    query = text;
    steered = steer;
    void run();
  },
  // Once there's an answer, a chip works like a filter on it: the verses follow straight away.
  (steer) => {
    if (results.hidden) return;
    if (!composer.value() && !steer) return startOver();
    query = composer.value();
    steered = steer;
    void run();
  },
);
hero.append(composer.element);

const results = el("section", "results", main);
results.setAttribute("aria-live", "polite");
results.hidden = true;
const resultsHead = el("div", "results__head", results);
const resultsHeading = el("div", "results__heading", resultsHead);
const restart = iconButton("rotateCcw", "Start over", "pill-button results__restart");
resultsHead.append(restart);
const list = el("ol", "cards", results);
const resultsFoot = el("div", "results__foot", results);
const more = iconButton("shuffle", "Three more", "pill-button pill-button--primary");
const shareLink = iconButton("link", "Share these verses", "pill-button");
resultsFoot.append(more, shareLink);

// Every need the app knows, for a reader who would rather choose than write. A grid at the foot
// of the page to begin with; once there's an answer, a row under the composer, to switch need
// without scrolling past the verses.
const browse = el("section", "browse", main);
browse.setAttribute("aria-label", "Needs");
el("h2", "browse__title", browse).textContent = "Or begin with a need";
const grid = el("div", "browse__grid", browse);
const needButtons = new Map<string, HTMLButtonElement>();
// "Worry · Fear": shown as each need's tooltip.
const otherNames = new Map<string, string>();
for (const [key, topic] of Object.entries(topics)) {
  const button = el("button", "need", grid);
  button.type = "button";
  button.setAttribute("aria-pressed", "false");
  el("span", "need__name", button).textContent = topicName(key);
  const rest = topic.label.split(" / ").slice(1).join(" · ");
  if (rest) el("span", "need__more", button).textContent = rest;
  otherNames.set(key, rest);
  button.append(icon("x", "icon need__clear"));
  button.addEventListener("click", () => {
    // The need being shown: picked alone, tapping it again lets go of it; heard in the reader's
    // words, it stays theirs.
    if (button.getAttribute("aria-pressed") === "true") {
      if (!query) startOver();
      return;
    }
    // Before any answer, a need begins the sentence for the reader to finish, or send as it is.
    // Words of their own stay; the need only steers them.
    if (results.hidden) {
      const written = composer.value();
      const ownWords = written && !Object.values(topics).some((t) => t.starter === written);
      composer.set(ownWords ? written : `${topic.starter} `, key, !ownWords);
      composer.focus();
      return;
    }
    query = "";
    steered = key;
    composer.set("", key, true);
    void run();
  });
  if (rest) button.title = rest;
  needButtons.set(key, button);
}

// The row fades only at an end with more needs past it.
const fadeRow = () => {
  const end = grid.scrollWidth - grid.clientWidth;
  grid.classList.toggle("browse__grid--more-before", grid.scrollLeft > 1);
  grid.classList.toggle("browse__grid--more-after", grid.scrollLeft < end - 1);
};
grid.addEventListener("scroll", fadeRow, { passive: true });
addEventListener("resize", fadeRow);

const showNeed = (topic: string | undefined) => {
  browse.classList.toggle("browse--picked", !query);
  for (const [key, button] of needButtons) {
    const on = key === topic;
    button.setAttribute("aria-pressed", String(on));
    button.title = on && !query ? `Let go of ${topicInSentence(key)}` : (otherNames.get(key) ?? "");
  }
  // Bring it into the row's view without moving the page.
  const lit = needButtons.get(topic ?? "");
  if (lit) {
    const row = grid.getBoundingClientRect();
    const chip = lit.getBoundingClientRect();
    grid.scrollLeft += chip.left - row.left - (row.width - chip.width) / 2;
  }
  fadeRow();
};

// ─── State: the need and what has been shown for it ──────────────

let query = "";
let steered: string | undefined;
let shown: number[] = [];
let seen: number[] = [];

let shared = false;
let generation = 0;
let finding = false;
let activeEntry: number | undefined;
let nextEntry = 0;
type Answer = { query: string; steered?: string; shown: number[]; seen: number[]; translation: Translation };
// The browser's persistent history receives only a pointer. The answer lives in this document.
const answers = new Map<number, Answer>();

const privateEntry = (push: boolean) => {
  const previous = activeEntry;
  activeEntry = ++nextEntry;
  if (!push && previous !== undefined) answers.delete(previous);
  if (push) history.pushState({ breadEntry: activeEntry }, "", location.pathname);
  else history.replaceState({ breadEntry: activeEntry }, "", location.pathname);
};

const rememberAnswer = () => {
  if (activeEntry !== undefined) answers.set(activeEntry, { query, steered, shown: [...shown], seen: [...seen], translation });
};

const shareUrl = () => verseShareUrl(new URL(location.href), shown, translation);

/** Answered or not: the needs move to sit under the composer while there are verses. */
const setAnswered = (answered: boolean) => {
  main.classList.toggle("bread--answered", answered);
  results.hidden = !answered;
  if (answered) hero.after(browse);
  else main.append(browse);
};

const appFor = (id: string) => appHref(APPS.find((a) => a.id === id)!);
const atlasHref = (verse: number) => `${appFor("atlas")}${atlasQuery(verse, translation)}`;
const byHeartHref = (verse: number) => `${appFor("byheart")}${byHeartQuery(verse, translation)}`;

const renderHead = () => {
  resultsHeading.replaceChildren();
  if (shared) {
    el("h2", "results__title", resultsHeading).textContent = "Shared verses";
    showNeed(undefined);
    return;
  }
  const need = parseNeedProfile(query, steered);
  const title = el("h2", "results__title", resultsHeading);
  title.append(need.primaryTopic === "general" ? "Three verses for today" : "Three verses for ");
  if (need.primaryTopic !== "general") el("em", "", title).textContent = topicInSentence(need.primaryTopic);
  if (query) el("p", "results__query", resultsHeading).textContent = `“${query}”`;
  showNeed(need.primaryTopic);
};

/**
 * The cards' verses and the ones around them; the ESV loads only those, live from Crossway.
 * The found verses go first, so where Crossway's half-a-book limit bites, context gives way.
 */
const cardText = async (): Promise<string[]> => {
  if (!translation.remote) return loadBible(translation.file!);
  const verses = [...shown, ...shown.flatMap((verse) => around(verse, CONTEXT))];
  await loadEsv(verses);
  const text: string[] = [];
  for (const verse of verses) {
    const held = heldEsv(verse);
    if (held !== undefined) text[verse] = held;
  }
  return text;
};

// The real list takes the skeleton's place.
const swapIn = (waiting?: HTMLElement | null) => {
  waiting?.remove();
  if (!list.isConnected) results.insertBefore(list, resultsFoot);
};

// Crossway asks for a link to www.esv.org wherever ESV text is shown; its full notice is behind Credits.
const notice = el("p", "results__notice");
appendEsvCredit(notice);

/** Prints the found verses. `waiting` skeleton cards stay up until their text has loaded too. */
const render = async (current: () => boolean, waiting?: HTMLElement | null) => {
  let text: string[];
  try {
    text = await cardText();
  } catch (error) {
    if (!current()) return;
    if (!(error instanceof EsvKeyError)) throw error;
    swapIn(waiting);
    renderHead();
    list.replaceChildren();
    resultsHeading.append(createEsvKeyForm(error.message, () => void showAnswer({ reuse: true })));
    return;
  }
  if (!current()) return;
  swapIn(waiting);
  renderHead();
  await showCards(list, { verses: shown, text, translation, atlasHref, byHeartHref }, current);
  if (!current()) return;
  shareLink.disabled = !shown.length;
  if (translation.remote) resultsFoot.after(notice);
  else notice.remove();
};

const showAnswer = async ({ again = false, reuse = false } = {}) => {
  const mine = ++generation;
  finding = !reuse;
  const current = () => mine === generation;
  composer.setBusy(true);
  shareLink.disabled = true;
  if (shared) more.remove();
  else if (!more.isConnected) resultsFoot.prepend(more);
  more.disabled = true;
  setAnswered(true);
  results.querySelector(".cards--waiting")?.remove();
  let waiting: HTMLElement | null = null;
  try {
    if (!list.childElementCount) {
      list.remove();
      waiting = skeletonCards(results);
      results.insertBefore(waiting, resultsFoot);
    }
    if (!reuse) {
      const search = await getSearch();
      if (!current()) return;
      finding = false;
      const need = parseNeedProfile(query, steered);
      if (!again) seen = [];
      shown = search.find(need, { exclude: seen, shuffle: again });
      if (!shown.length) {
        seen = [];
        shown = search.find(need, { shuffle: true });
      }
      seen.push(...shown);
      rememberAnswer();
    }
    await render(current, waiting);
    if (current() && !again && results.getBoundingClientRect().top > innerHeight * 0.6) {
      results.scrollIntoView({ behavior: prefersStillness() ? "auto" : "smooth", block: "start" });
    }
  } catch (error) {
    if (!current()) return;
    console.error(error);
    waiting?.remove();
    resultsHeading.replaceChildren();
    el("p", "results__error", resultsHeading).textContent = "The verses couldn't load. Check your connection and try again.";
  } finally {
    if (current()) {
      finding = false;
      composer.setBusy(false);
      more.disabled = false;
    }
  }
};

const run = ({ again = false } = {}) => {
  if (!query && !steered) return;
  if (!again) privateEntry(results.hidden || shared);
  shared = false;
  void showAnswer({ again });
};

/** Back to the beginning: no verses, no need, an empty field. */
const startOver = ({ fromHistory = false } = {}) => {
  generation++;
  finding = false;
  activeEntry = undefined;
  shared = false;
  query = "";
  steered = undefined;
  shown = [];
  seen = [];
  composer.set("");
  composer.setBusy(false);
  results.querySelector(".cards--waiting")?.remove();
  list.classList.remove("cards--leaving");
  list.replaceChildren();
  resultsHeading.replaceChildren();
  showNeed(undefined);
  setAnswered(false);
  if (!fromHistory) history.pushState(null, "", location.pathname);
  scrollTo({ top: 0, behavior: prefersStillness() ? "auto" : "smooth" });
  // Not on touch screens, where focusing would throw up the keyboard over the needs.
  if (matchMedia("(hover: hover)").matches) composer.focus();
};

restart.addEventListener("click", () => startOver());
more.addEventListener("click", () => void run({ again: true }));
shareLink.addEventListener("click", async () => {
  if (shareLink.disabled || !shown.length) return;
  const outcome = await shareView("Bread Alone", shareUrl());
  if (outcome === "copied") toast("Link copied");
  if (outcome === "failed") toast("Couldn't copy the link");
});

/** Load a verse-only link, or consume an older search link without keeping its words in the address. */
const fromUrl = (): boolean => {
  const link = readSharedVerses(location.hash);
  const url = new URLSearchParams(location.search);
  if (link) {
    activeEntry = undefined;
    shared = true;
    query = "";
    steered = undefined;
    shown = link.verses;
    seen = [];
    translation = link.translation;
    picker.set(translation);
    composer.set("");
    if (url.size) history.replaceState(null, "", shareUrl());
    void showAnswer({ reuse: true });
    return true;
  }
  const q = url.get("q")?.trim().slice(0, 500) ?? "";
  const topic = url.get("topic");
  const known = topic && Object.prototype.hasOwnProperty.call(topics, topic) ? topic : undefined;
  if (!q && !known) {
    if (url.has("q")) history.replaceState(null, "", location.pathname);
    return false;
  }
  translation = translationById(url.get("tr")) ?? translation;
  picker.set(translation);
  shared = false;
  query = q;
  steered = known;
  composer.set(query, steered, !q);
  privateEntry(false);
  void showAnswer();
  return true;
};

addEventListener("popstate", (event) => {
  const key = event.state?.breadEntry;
  const answer = answers.get(key);
  if (answer) {
    activeEntry = key;
    shared = false;
    query = answer.query;
    steered = answer.steered;
    shown = answer.shown;
    seen = [...answer.seen];
    translation = answer.translation;
    picker.set(translation);
    composer.set(query, steered, !query);
    void showAnswer({ reuse: true });
  } else if (!fromUrl()) {
    translation = savedTranslation();
    picker.set(translation);
    startOver({ fromHistory: true });
  }
});

// A shared link opens on its verses; otherwise the index builds while the reader writes.
// Safari has no requestIdleCallback.
if (!fromUrl()) (window.requestIdleCallback ?? setTimeout)(() => void getSearch());
