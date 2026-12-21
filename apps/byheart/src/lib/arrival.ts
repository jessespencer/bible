import { books as canon } from '@jessespencer/bible-ui/bible'
import { BOOKS, TRANSLATIONS } from './bible'

/** A verse another app sent us to, as `?ref=John.3.16&tr=KJV`: Atlas's form, which Bread Alone uses too. */
export interface Arrival {
  book: string
  chapter: number
  verse: number
  // Only a translation By Heart offers. Otherwise the reader keeps their own.
  translation?: string
}

export const readArrival = (search: string): Arrival | undefined => {
  const params = new URLSearchParams(search)
  const match = /^(\w+)\.([1-9]\d{0,2})\.([1-9]\d{0,2})$/.exec(params.get('ref') ?? '')
  if (!match) return undefined
  // bible-ui's canon and By Heart's books run in the same order.
  const index = canon.findIndex((b) => b.osis === match[1])
  const chapter = Number(match[2])
  const verse = Number(match[3])
  const verses = canon[index]?.verseCounts[chapter - 1]
  // 3 John runs to 15 in the ESV, one past the KJV count.
  if (!verses || verse > verses + 1) return undefined
  const tr = params.get('tr')?.toUpperCase()
  const translation = TRANSLATIONS.find((t) => t.id === tr)?.id
  return { book: BOOKS[index].code, chapter, verse, ...(translation && { translation }) }
}

/** The address without the arrival, so a reload or a later visit opens where the reader has since gone. */
export const withoutArrival = (href: string) => {
  const url = new URL(href)
  url.searchParams.delete('ref')
  url.searchParams.delete('tr')
  return `${url.pathname}${url.search}${url.hash}`
}
