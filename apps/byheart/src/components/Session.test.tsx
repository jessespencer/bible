import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getBook, type Verse } from '../lib/bible'
import { Session } from './Session'

const fetchChapter = vi.hoisted(() => vi.fn())

vi.mock('../lib/bible', async (original) => ({
  ...(await original<typeof import('../lib/bible')>()),
  fetchChapter,
}))

const verses = (from: number, to: number): Verse[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ chapter: 1, verse: from + i, text: `Words of ${from + i}.` }))

const recite = async (translation: string) => {
  render(
    <Session
      items={[{ kind: 'run', chapter: 1, from: 1, to: 25 }]}
      book={getBook('JUD')}
      translation={translation}
      progress={{}}
      onRecord={() => {}}
      onExit={() => {}}
      returnTo="Ephesians 1"
    />,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Begin' }))
}

beforeEach(() => {
  fetchChapter.mockReset()
  fetchChapter.mockImplementation(async (_: string, __: unknown, ___: number, part = 0) =>
    [verses(1, 9), verses(10, 17), verses(18, 25)][part],
  )
})

describe('Session in the ESV', () => {
  it('recites a chapter over half its book one part at a time', async () => {
    await recite('ESV')
    expect(await screen.findByRole('heading', { name: 'Jude 1:1–9' })).toBeInTheDocument()
    expect(screen.getByText(/1 of 3/)).toBeInTheDocument()
    expect(fetchChapter).toHaveBeenCalledWith('ESV', expect.anything(), 1, 0)
    expect(fetchChapter).toHaveBeenCalledTimes(1)
  })

  it('carries a quiet credit and a link to www.esv.org beside the text', async () => {
    await recite('ESV')
    await screen.findByRole('heading', { name: 'Jude 1:1–9' })
    const hint = document.querySelector('.session-foot') as HTMLElement
    expect(hint).toHaveTextContent(/ESV® Bible © Crossway/)
    expect(screen.getByRole('link', { name: 'esv.org' })).toHaveAttribute('href', 'https://www.esv.org')
    expect(screen.getByText('ESV', { exact: false, selector: '.session-count' })).toBeInTheDocument()
  })

  it('recites a public-domain chapter whole', async () => {
    fetchChapter.mockImplementation(async () => verses(1, 25))
    await recite('BSB')
    expect(await screen.findByRole('heading', { name: 'Jude 1:1–25' })).toBeInTheDocument()
    expect(screen.queryByText(/of 3/)).not.toBeInTheDocument()
  })
})

describe('A recital as a test', () => {
  beforeEach(() => {
    localStorage.clear()
    fetchChapter.mockImplementation(async () => verses(1, 25))
  })

  const begin = async (onRecord = vi.fn()) => {
    const user = userEvent.setup()
    render(
      <Session
        items={[{ kind: 'run', chapter: 1, from: 1, to: 25 }]}
        book={getBook('JUD')}
        translation="BSB"
        progress={{}}
        onRecord={onRecord}
        onExit={() => {}}
        returnTo="Ephesians 1"
      />,
    )
    expect(await screen.findByRole('heading', { name: 'Jude 1:1–25' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Type every word' }))
    await user.click(screen.getByRole('button', { name: 'Begin' }))
    return user
  }

  it('waits for you to begin before showing the passage', async () => {
    await begin()
    expect(screen.getByText('Testing')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
    expect(screen.getByLabelText('Type each word')).toBeInTheDocument()
  })

  it('scores only what was reached when stopped, and grades only those verses', async () => {
    const onRecord = vi.fn()
    const user = await begin(onRecord)
    await user.type(screen.getByLabelText('Type each word'), 'words of 1 words of 2 ')
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.getByRole('heading', { name: '100%' })).toBeInTheDocument()
    expect(screen.getByText('6 of 6 words by heart')).toBeInTheDocument()
    expect(screen.getByText(/Jude 1:1–2 · BSB · typed in full/)).toBeInTheDocument()
    expect(onRecord.mock.calls.map(([key]) => key)).toEqual(['BSB:JUD:1:1', 'BSB:JUD:1:2'])
  })

  it('marks the words given to you and remembers the score', async () => {
    const user = await begin()
    await user.type(screen.getByLabelText('Type each word'), 'words xx yy 1 ')
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.getByRole('heading', { name: '67%' })).toBeInTheDocument()
    expect(screen.getByText('1 missed')).toBeInTheDocument()
    expect(document.querySelector('.score-slip .w-helped')).toHaveTextContent('of')
    expect(JSON.parse(localStorage.getItem('byheart.tests')!)).toHaveProperty(['BSB:JUD:1:1-1:1:words'])
  })
})

describe('Session on Thread', () => {
  it('names both verses and says where to start, up beside the stages', async () => {
    const user = userEvent.setup()
    render(
      <Session
        items={[{ kind: 'learn', chapter: 1, from: 2, to: 2 }]}
        book={getBook('JUD')}
        translation="BSB"
        progress={{ 'BSB:JUD:1:1': { stage: 7, box: 1, due: '2026-01-01', lapses: 0 } }}
        onRecord={() => {}}
        onExit={() => {}}
        returnTo="Jude 1"
      />,
    )
    expect(await screen.findByRole('heading', { name: 'Jude 1:2' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'thread' }))
    expect(screen.getByRole('heading', { name: 'Jude 1:1–2' })).toBeInTheDocument()
    const hint = document.querySelector('.session-hint') as HTMLElement
    expect(hint).toHaveTextContent(/Start with verse 1, which you already know, and carry straight on into 2/)
    expect(hint.compareDocumentPosition(document.querySelector('.stage')!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })
})

describe('Learning a chapter', () => {
  const finishFirstVerse = async (kept: number[], code = 'JUD') => {
    localStorage.clear()
    const onRecite = vi.fn()
    const progress = Object.fromEntries(verses(1, 25).map(({ verse }) => [
      `ESV:${code}:1:${verse}`,
      { stage: 6, box: kept.includes(verse) ? 1 : 0, due: '', lapses: 0 },
    ]))
    render(
      <Session
        items={[{ kind: 'learn', chapter: 1, from: 1, to: 1 }]}
        book={getBook(code)}
        translation="ESV"
        progress={progress}
        onRecord={vi.fn()}
        returnTo="Jude 1"
        onRecite={onRecite}
        onExit={vi.fn()}
      />,
    )
    await userEvent.type(await screen.findByLabelText('Type each word'), 'words of 1 ')
    await screen.findByRole('button', { name: /^Back to (Jude 1|the chapter)$/ }, { timeout: 2500 })
    return onRecite
  }

  it('celebrates the entire book when a gap in the first part of Jude is filled', async () => {
    const onRecite = await finishFirstVerse(verses(2, 25).map((v) => v.verse))
    expect(screen.getByText('Book complete')).toBeInTheDocument()
    expect(screen.getByText('1 chapter · 25 verses')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Recite the book' }))
    expect(onRecite).toHaveBeenCalledWith([{ kind: 'run', chapter: 1, from: 1, to: 999 }])
  })

  it('offers the chapter recital while another chapter is unfinished', async () => {
    fetchChapter.mockResolvedValue(verses(1, 23))
    const onRecite = await finishFirstVerse(verses(2, 23).map((v) => v.verse), 'EPH')
    expect(screen.getByText('Chapter complete')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back to the chapter' })).toBeInTheDocument()
    expect(screen.getByText(/all 23 verses/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Recite the chapter' }))
    expect(onRecite).toHaveBeenCalledWith([{ kind: 'run', chapter: 1, from: 1, to: 23 }])
  })

  it('keeps the normal ending for a single completed part', async () => {
    await finishFirstVerse(verses(2, 9).map((v) => v.verse))
    expect(screen.getByText('It is written.')).toBeInTheDocument()
  })

  it('keeps the normal ending when practising an already learned chapter', async () => {
    await finishFirstVerse(verses(1, 25).map((v) => v.verse))
    expect(screen.getByText('It is written.')).toBeInTheDocument()
  })
})
