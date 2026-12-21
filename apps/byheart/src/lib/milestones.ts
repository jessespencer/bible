import { chapterParts, defaultVerseCount, type Book, type Verse } from './bible'
import { verseKey, type Progress } from './memory'

// Only retain numbering where it differs from the standard chapter. This lets
// a book span sessions without downloading earlier chapters or saving their text.
const store = 'byheart.numbering'

const numbering = (): Record<string, number[]> => {
  try {
    return JSON.parse(localStorage.getItem(store) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

export const rememberNumbering = (translation: string, book: Book, chapter: number, verses: Verse[]) => {
  if (!verses.length || chapterParts(translation, book, chapter).length > 1) return
  const key = `${translation}:${book.code}:${chapter}`
  const saved = numbering()
  if (verses.length === defaultVerseCount(book, chapter, translation) && verses.every((v, i) => v.verse === i + 1)) {
    if (!saved[key]) return
    delete saved[key]
  } else {
    saved[key] = verses.map((v) => v.verse)
  }
  try {
    localStorage.setItem(store, JSON.stringify(saved))
  } catch {
    // Progress takes priority when storage is full.
  }
}

export const learnedBook = (translation: string, book: Book, progress: Progress, justLearned?: string) => {
  const saved = numbering()
  let count = 0
  for (let chapter = 1; chapter <= book.chapters; chapter++) {
    const numbers = saved[`${translation}:${book.code}:${chapter}`]
    const size = (Array.isArray(numbers) && numbers.length) || defaultVerseCount(book, chapter, translation)
    for (let i = 0; i < size; i++) {
      const key = verseKey(translation, book.code, chapter, numbers?.[i] ?? i + 1)
      if (key !== justLearned && !progress[key]?.box) return 0
    }
    count += size
  }
  return count
}

export const bookRecital = (book: Book) =>
  Array.from({ length: book.chapters }, (_, i) => ({ kind: 'run' as const, chapter: i + 1, from: 1, to: 999 }))
