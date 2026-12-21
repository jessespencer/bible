import { beforeEach, expect, it } from 'vitest'
import { getBook } from './bible'
import { emptyRecord, type Progress } from './memory'
import { learnedBook, rememberNumbering } from './milestones'

beforeEach(() => localStorage.clear())

const known = { ...emptyRecord(), box: 1 }

it('counts every chapter in one translation, including a newly learned verse in the middle', () => {
  const book = getBook('EPH')
  const progress: Progress = {}
  ;[23, 22, 21, 32, 33, 24].forEach((size, i) => {
    for (let n = 1; n <= size; n++) progress[`BSB:EPH:${i + 1}:${n}`] = known
  })
  progress['BSB:EPH:3:7'] = emptyRecord()
  progress['ESV:EPH:3:7'] = known
  expect(learnedBook('BSB', book, progress)).toBe(0)
  expect(learnedBook('BSB', book, progress, 'BSB:EPH:3:7')).toBe(155)
})

it('requires verse 15 for a split ESV 3 John even though the standard numbering ends at 14', () => {
  const book = getBook('3JN')
  const progress = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`ESV:3JN:1:${i + 1}`, known]))
  expect(learnedBook('ESV', book, progress)).toBe(0)
  expect(learnedBook('ESV', book, progress, 'ESV:3JN:1:15')).toBe(15)
})

it('remembers translation-specific gaps without keeping any text', () => {
  const book = getBook('HAG')
  const progress: Progress = {}
  for (const chapter of [1, 2]) {
    const verses = [1, 3].map((verse) => ({ chapter, verse, text: 'Sample text' }))
    rememberNumbering('BSB', book, chapter, verses)
    for (const { verse } of verses) progress[`BSB:HAG:${chapter}:${verse}`] = known
  }
  expect(learnedBook('BSB', book, progress)).toBe(4)
  expect(localStorage.getItem('byheart.numbering')).not.toContain('Sample text')
})
