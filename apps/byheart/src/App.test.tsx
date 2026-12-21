import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Verse } from './lib/bible'
import { App } from './App'

const fetchChapter = vi.hoisted(() => vi.fn())

vi.mock('./lib/bible', async (original) => ({
  ...(await original<typeof import('./lib/bible')>()),
  fetchChapter,
}))

beforeEach(() => {
  localStorage.clear()
  fetchChapter.mockReset()
  fetchChapter.mockImplementation(
    async (translation: string, _: unknown, chapter: number): Promise<Verse[]> =>
      Array.from({ length: 20 }, (_, i) => ({ chapter, verse: i + 1, text: `${translation} words of ${chapter}:${i + 1}.` })),
  )
})

afterEach(() => history.replaceState(null, '', '/'))

describe('App opened at a verse', () => {
  it('skips the welcome and opens the chapter with the verse chosen, in the translation sent', async () => {
    history.replaceState(null, '', '/bible/byheart/?ref=John.3.16&tr=kjv')
    render(<App />)

    await screen.findByText(/KJV words of 3:16/)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('John')
    expect(screen.getByText('John 3:16')).toBeInTheDocument()
    expect(document.getElementById('verse-16')).toHaveClass('chosen')
    expect(location.pathname + location.search).toBe('/bible/byheart/')
    expect(JSON.parse(localStorage.getItem('byheart.place')!)).toMatchObject({ book: 'JHN', chapter: 3, translation: 'KJV' })
  })

  it("keeps the reader's translation when the one sent isn't offered", async () => {
    localStorage.setItem('byheart.place', JSON.stringify({ translation: 'WEB', book: 'EPH', chapter: 1 }))
    history.replaceState(null, '', '/bible/byheart/?ref=Rom.8.1&tr=lut')
    render(<App />)

    await screen.findByText(/WEB words of 8:1\./)
    expect(screen.getByText('Romans 8:1')).toBeInTheDocument()
  })

  it('welcomes a first visit with no verse as before', () => {
    history.replaceState(null, '', '/bible/byheart/')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'What will you hide in your heart?' })).toBeInTheDocument()
  })
})
