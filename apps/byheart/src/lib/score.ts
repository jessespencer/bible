import type { Book } from './bible'
import { today, writeStore } from './memory'
import { cleanWord, type Token } from './text'

// Optimal string alignment distance, which counts a swapped pair of letters as one slip.
export const editDistance = (a: string, b: string) => {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) rows[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1)
      }
    }
  }
  return rows[a.length][b.length]
}

export const TYPO_MIN_LENGTH = 5

// Case, accents and punctuation never count. A word of five letters or more may carry one slip.
export const judgeWord = (expected: string, typed: string): 'right' | 'typo' | 'wrong' => {
  const want = cleanWord(expected)
  const got = cleanWord(typed)
  if (!got) return 'wrong'
  if (want === got) return 'right'
  if (want.length >= TYPO_MIN_LENGTH && editDistance(want, got) <= 1) return 'typo'
  return 'wrong'
}

// Words a speech engine writes one way for another that sounds the same. ("You're" and "we're"
// already lose their apostrophes and match "your" and "were".)
const HOMOPHONES = [
  ['the', 'thee', 'da'],
  ['your', 'yore', 'yer'],
  ['were', 'where', 'whir'],
  ['their', 'there', 'theyre'],
  ['to', 'too', 'two'],
  ['for', 'four', 'fore'],
  ['him', 'hymn'],
  ['know', 'no'],
  ['knew', 'new'],
  ['son', 'sun'],
  ['our', 'hour', 'are'],
  ['one', 'won'],
  ['by', 'buy', 'bye'],
  ['through', 'threw', 'thru'],
  ['peace', 'piece'],
  ['which', 'witch'],
  ['whole', 'hole'],
  ['holy', 'wholly'],
  ['right', 'write', 'rite'],
  ['heard', 'herd'],
  ['made', 'maid'],
  ['might', 'mite'],
  ['seen', 'scene'],
  ['so', 'sow', 'sew'],
  ['in', 'inn'],
  ['an', 'and'],
]
const soundsLike = new Map<string, number>()
HOMOPHONES.forEach((group, i) => group.forEach((word) => soundsLike.set(word, i)))

// Forgiving match: speech engines hear "unto" as "onto", so a close spelling counts.
export const sounds = (expected: string, heard: string) => {
  if (expected === heard) return true
  const group = soundsLike.get(expected)
  if (group !== undefined && group === soundsLike.get(heard)) return true
  if (expected.length < 4 || heard.length < 4) return false
  return expected.slice(0, 3) === heard.slice(0, 3)
}

// Unstressed little words a speech engine writes one for another: "Father in the Lord" for
// "Father and the Lord", "himself his sons" for "himself as sons", "blessed is" for "blessed us".
// Unlike homophones these are different words, so one only stands for another where the words
// either side were heard.
const WEAK_SWAPS = [
  ['and', 'in', 'an'],
  ['as', 'is', 'his', 'has', 'us'],
  ['of', 'a'],
]
const weakGroup = new Map<string, number>()
WEAK_SWAPS.forEach((group, i) => group.forEach((word) => weakGroup.set(word, i)))

export const weakSwap = (expected: string, heard: string) => {
  const group = weakGroup.get(expected)
  return group !== undefined && group === weakGroup.get(heard)
}

// Speech engines write "I have" as "I've". Spelled out, each half lines up with its own word.
// Only pronouns expand on 's, so "God's" stays one word.
const CONTRACTED: [RegExp, string][] = [
  [/^(can)['’]t$/i, '$1 not'],
  [/^won['’]t$/i, 'will not'],
  [/^(\p{L}+)n['’]t$/iu, '$1 not'],
  [/^(\p{L}+)['’]ve$/iu, '$1 have'],
  [/^(\p{L}+)['’]ll$/iu, '$1 will'],
  [/^(\p{L}+)['’]re$/iu, '$1 are'],
  [/^(i)['’]m$/i, '$1 am'],
  [/^let['’]s$/i, 'let us'],
  [/^(it|he|she|that|there|here|what|who|where)['’]s$/i, '$1 is'],
]

const spellOut = (word: string) => {
  for (const [pattern, full] of CONTRACTED) if (pattern.test(word)) return word.replace(pattern, full).split(' ')
  return [word]
}

// A contraction the text itself uses ("don't" in some translations) is left as it was said.
const heardWords = (transcript: string, words: string[] = []) => {
  const inText = new Set(words)
  return transcript
    .split(/\s+/)
    .flatMap((word) => (inText.has(cleanWord(word)) ? [word] : spellOut(word)))
    .map(cleanWord)
    .filter(Boolean)
}

const LOOKAHEAD = 4
// A few words heard just ahead are enough to move on past a skipped phrase. Further off they
// prove little: "in him we" opens many verses, so saying the wrong opening must not carry you
// past whole verses. Only a longer run, said on from there, shows you really are further on.
const NEAR_REACH = 12
const NEAR_RUN = 3
const RESYNC_REACH = 80
const RESYNC_RUN = 6

// Speech engines often drop a short word said quickly ("the", "your", "were"). One left out
// between two words heard right after each other is taken as said.
export const DROPPED_LENGTH = 4

// Follows a recital live. It keeps close to the last word it matched. When a short run of words
// is heard a little further on, or a long run far further on, the reciter has skipped ahead and
// it jumps to them.
export const alignSpeech = (tokens: Token[], transcript: string) => {
  const words = tokens.map((t) => cleanWord(t.word))
  const heard = heardWords(transcript, words)
  const skipped = new Set<number>()
  let position = 0
  // Whether the word heard before this one was matched, so nothing stray was said in between.
  let lastMatched = true
  // Whether the word heard before that was matched, so a stray word sat between two heard ones.
  let matchedBeforeLast = true
  const moveTo = (index: number, h: number) => {
    const oneOver = index - position === 1 && position > 0
    const dropped = oneOver && lastMatched && words[position].length <= DROPPED_LENGTH
    const swapped = oneOver && !lastMatched && matchedBeforeLast && weakSwap(words[position], heard[h - 1])
    if (dropped || swapped) return
    for (let s = position; s < index; s++) skipped.add(tokens[s].id)
  }
  const jump = (h: number, length: number, reach: number) => {
    if (h < length - 1) return false
    const run = heard.slice(h - length + 1, h + 1)
    for (let i = position; i + run.length <= Math.min(tokens.length, position + reach); i++) {
      if (run.every((w, k) => sounds(words[i + k], w))) {
        for (let s = position; s < i; s++) skipped.add(tokens[s].id)
        position = i + run.length
        return true
      }
    }
    return false
  }
  heard.forEach((word, h) => {
    for (let i = position; i < Math.min(position + LOOKAHEAD, tokens.length); i++) {
      if (sounds(words[i], word)) {
        moveTo(i, h)
        position = i + 1
        matchedBeforeLast = lastMatched
        lastMatched = true
        return
      }
    }
    matchedBeforeLast = lastMatched
    lastMatched = jump(h, NEAR_RUN, NEAR_REACH) || jump(h, RESYNC_RUN, RESYNC_REACH)
  })
  return { position, skipped }
}

// What the live follower saw over a whole recital: every word it ever matched, and how far it got.
export interface HeardLive {
  matched: Set<number>
  position: number
  // Words shown as a hint. They count as missed, however well they were said after.
  hinted: Set<number>
  // How the recogniser behaved, for the console log at the end of a spoken test.
  restarts: number
  resets: number
  errors: string[]
}

export const emptyHeard = (): HeardLive => ({ matched: new Set(), position: 0, hinted: new Set(), restarts: 0, resets: 0, errors: [] })

// A spoken test that scores oddly can be traced from the console: how much was heard, how the
// recogniser behaved, and how the final score compares with what was matched live.
export const logRecital = (tokens: Token[], transcript: string, live: HeardLive, score: { reached: number; missed: Set<number> }) => {
  console.info('By Heart spoken test', {
    words: tokens.length,
    heardWords: heardWords(transcript, tokens.map((t) => cleanWord(t.word))).length,
    liveMatched: live.matched.size,
    hinted: live.hinted.size,
    livePosition: live.position,
    scoredReached: score.reached,
    scoredMissed: score.missed.size,
    restarts: live.restarts,
    resultResets: live.resets,
    errors: live.errors,
    transcript,
  })
}

// Folds one live alignment into the record. It only grows, so a transcript the browser later
// loses or rewrites cannot take back a word you were seen to say.
export const noteHeard = (heard: HeardLive, tokens: Token[], live: { position: number; skipped: Set<number> }) => {
  for (let i = 0; i < live.position; i++) if (!live.skipped.has(tokens[i].id)) heard.matched.add(tokens[i].id)
  heard.position = Math.max(heard.position, live.position)
}

// How far past where you had got to a short run of matches may carry you, and how long a run
// must be to count from further off.
const SKIP_REACH = 12
const RESUME_RUN = 8

/**
 * Scores a whole recital once it is over. Unlike the live follower it sees everything at
 * once, so it lines the transcript up with the text the way a diff does and a skipped phrase
 * costs only its own words. A stray word matched far ahead, alone, does not count as reaching
 * that far: only matches with a neighbour close by do.
 */
export const scoreSpeech = (tokens: Token[], transcript: string, finished = false, live: HeardLive = emptyHeard()) => {
  const words = tokens.map((t) => cleanWord(t.word))
  const heard = heardWords(transcript, words)
  const n = heard.length
  const m = words.length
  const width = m + 1
  const table = new Uint32Array((n + 1) * width)
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      table[i * width + j] = sounds(words[j - 1], heard[i - 1])
        ? table[(i - 1) * width + j - 1] + 1
        : Math.max(table[(i - 1) * width + j], table[i * width + j - 1])
    }
  }
  const matched: number[] = []
  // The word heard for each match, to tell a word dropped by the engine from one never said.
  const heardAt = new Map<number, number>()
  let i = n
  let j = m
  // Where a phrase recurs ("the Lord Jesus Christ" ends one verse and opens the next), several
  // alignments match as many words. Walking back, prefer to pass over text not yet said, so
  // each word heard sits at its earliest place and a recital is never placed further on than it got.
  while (i > 0 && j > 0) {
    const here = table[i * width + j]
    if (table[i * width + j - 1] === here) j -= 1
    else if (sounds(words[j - 1], heard[i - 1]) && here === table[(i - 1) * width + j - 1] + 1) {
      matched.push(j - 1)
      heardAt.set(j - 1, i - 1)
      i -= 1
      j -= 1
    } else i -= 1
  }
  matched.reverse()

  let reached = 0
  if (finished) reached = m
  else if (matched.length === 1) reached = matched[0] + 1
  else {
    // Matches close together form a run. A run near where you had got to carries you on, past a
    // skipped phrase if need be. One far ahead must be long to count: a few words said after you
    // stopped can always be matched somewhere later in a chapter, and must not reach that far.
    const runs: number[][] = []
    matched.forEach((index) => {
      const run = runs[runs.length - 1]
      if (run && index - run[run.length - 1] <= 3) run.push(index)
      else runs.push([index])
    })
    for (const run of runs) {
      if (run.length < 2) continue
      if (run[0] - reached > SKIP_REACH && run.length < RESUME_RUN) continue
      reached = run[run.length - 1] + 1
    }
  }
  // Whatever was matched live counts too: the final score never falls below what you watched.
  reached = Math.max(reached, live.position)
  const hit = new Set(matched)
  tokens.forEach((t, index) => live.matched.has(t.id) && hit.add(index))
  // A short word between two heard one straight after the other was said and lost by the engine.
  for (let t = 1; t < reached - 1; t++) {
    const before = heardAt.get(t - 1)
    const after = heardAt.get(t + 1)
    if (hit.has(t) || before === undefined) continue
    if (words[t].length <= DROPPED_LENGTH && after === before + 1) hit.add(t)
    // A weak word heard as another ("in" for "and") with both neighbours heard either side of it.
    if (after === before + 2 && weakSwap(words[t], heard[before + 1])) hit.add(t)
  }
  const missed = new Set<number>()
  for (let t = 0; t < reached; t++) if (!hit.has(t) || live.hinted.has(tokens[t].id)) missed.add(tokens[t].id)
  return { reached, missed }
}

export interface VerseScore {
  chapter: number
  verse: number
  words: number
  missed: number
  typos: number
  clean: boolean
  // Only verses with a miss or a slip keep their text, for the scorecard to mark where.
  tokens?: Token[]
  missedIds?: number[]
  typoIds?: number[]
}

// A verse counts once three quarters of it is reached. Stopping earlier leaves it out
// altogether, so a test can end wherever you choose without failing what comes after.
export const VERSE_REACHED = 0.75

export const isClean = (words: number, missed: number) => missed <= Math.floor(words / 20)

export const scoreVerses = (
  tokens: Token[],
  verses: { chapter: number; verse: number }[],
  reached: number,
  missed: Set<number>,
  typos: Set<number> = new Set(),
): VerseScore[] =>
  verses.flatMap((verse, verseIndex) => {
    const own = tokens.filter((t) => t.verseIndex === verseIndex)
    if (!own.length) return []
    const reachedHere = own.filter((t) => t.id < reached).length
    if (reachedHere / own.length < VERSE_REACHED) return []
    const missedIds = own.filter((t) => t.id >= reached || missed.has(t.id)).map((t) => t.id)
    const typoIds = own.filter((t) => typos.has(t.id) && !missedIds.includes(t.id)).map((t) => t.id)
    const clean = isClean(own.length, missedIds.length)
    return [
      {
        chapter: verse.chapter,
        verse: verse.verse,
        words: own.length,
        missed: missedIds.length,
        typos: typoIds.length,
        clean,
        ...(missedIds.length || typoIds.length ? { tokens: own, missedIds, typoIds } : {}),
      },
    ]
  })

export type TestMode = 'speaking' | 'words' | 'initials'

export interface TestScore {
  recalled: number
  words: number
  seconds: number
  date: string
}

export interface TestRecord {
  last: TestScore
  best: TestScore
}

const testsStore = 'byheart.tests'

export const loadTests = (): Record<string, TestRecord> => {
  try {
    return (JSON.parse(localStorage.getItem(testsStore) ?? '{}') ?? {}) as Record<string, TestRecord>
  } catch {
    return {}
  }
}

// Scores only compare within one passage recited one way, so the key holds both.
export const testKey = (translation: string, book: string, scored: VerseScore[], mode: TestMode) => {
  const first = scored[0]
  const last = scored[scored.length - 1]
  return `${translation}:${book}:${first.chapter}:${first.verse}-${last.chapter}:${last.verse}:${mode}`
}

export const share = (s: Pick<TestScore, 'recalled' | 'words'>) => (s.words ? s.recalled / s.words : 0)

export const recordTest = (key: string, score: Omit<TestScore, 'date'>) => {
  const tests = loadTests()
  const previous = tests[key]
  const dated = { ...score, date: today() }
  const best = !previous || share(dated) >= share(previous.best) ? dated : previous.best
  writeStore(testsStore, JSON.stringify({ ...tests, [key]: { last: dated, best } }))
  return previous
}

interface Place {
  chapter: number
  verse: number
}

export const rangeLabel = (book: Book, from: Place, to: Place) => {
  if (from.chapter !== to.chapter) return `${book.name} ${from.chapter}:${from.verse}–${to.chapter}:${to.verse}`
  if (from.verse === to.verse) return `${book.name} ${from.chapter}:${from.verse}`
  return `${book.name} ${from.chapter}:${from.verse}–${to.verse}`
}

// Whole chapters are asked for with an open end, so they are named as chapters.
export const askedLabel = (book: Book, items: { chapter: number; from: number; to: number }[]) => {
  const first = items[0]
  const last = items[items.length - 1]
  if (items.every((i) => i.from === 1 && i.to === 999)) {
    if (items.length === book.chapters) return book.name
    return first.chapter === last.chapter ? `${book.name} ${first.chapter}` : `${book.name} ${first.chapter}–${last.chapter}`
  }
  return rangeLabel(book, { chapter: first.chapter, verse: first.from }, { chapter: last.chapter, verse: last.to })
}
