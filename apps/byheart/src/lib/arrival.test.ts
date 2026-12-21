import { describe, expect, it } from 'vitest'
import { readArrival, withoutArrival } from './arrival'

describe('readArrival', () => {
  it("reads Atlas's and Bread Alone's form of a verse", () => {
    expect(readArrival('?ref=John.3.16')).toEqual({ book: 'JHN', chapter: 3, verse: 16 })
    expect(readArrival('?ref=1John.4.18')).toEqual({ book: '1JN', chapter: 4, verse: 18 })
    expect(readArrival('?ref=Ps.119.105')).toEqual({ book: 'PSA', chapter: 119, verse: 105 })
  })

  it('takes a translation By Heart offers, whatever its case', () => {
    expect(readArrival('?ref=Eph.2.8&tr=kjv')).toEqual({ book: 'EPH', chapter: 2, verse: 8, translation: 'KJV' })
    expect(readArrival('?ref=Eph.2.8&tr=ESV')?.translation).toBe('ESV')
  })

  it("leaves the reader's translation alone for one it doesn't offer", () => {
    expect(readArrival('?ref=Eph.2.8&tr=lut')).toEqual({ book: 'EPH', chapter: 2, verse: 8 })
  })

  it("allows 3 John 15, the ESV's extra verse", () => {
    expect(readArrival('?ref=3John.1.15')?.verse).toBe(15)
  })

  it.each(['', '?tr=kjv', '?ref=John.3', '?ref=Nope.3.16', '?ref=John.22.1', '?ref=John.3.99', '?ref=John.0.1', '?ref=John.3.16x'])(
    'ignores what is not a verse: %s',
    (search) => {
      expect(readArrival(search)).toBeUndefined()
    },
  )
})

describe('withoutArrival', () => {
  it('drops the verse and translation and keeps the rest', () => {
    expect(withoutArrival('https://example.test/bible/byheart/?ref=John.3.16&tr=kjv&x=1#top')).toBe('/bible/byheart/?x=1#top')
    expect(withoutArrival('https://example.test/bible/byheart/?ref=John.3.16')).toBe('/bible/byheart/')
  })
})
