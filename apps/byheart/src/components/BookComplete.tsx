import { useLayoutEffect, useRef } from 'react'
import type { Book } from '../lib/bible'
import { HeartMark } from './Heart'

interface BookCompleteProps {
  book: Book
  count: number
  onRecite?: () => void
  onExit: () => void
}

const IlluminatedBook = () => (
  <div className="book-seal" aria-hidden="true">
    <svg viewBox="-110 -90 220 170" fill="none" stroke="currentColor" strokeWidth="4"
      strokeLinecap="round" strokeLinejoin="round">
      <path className="book-rays" d="M0 -80v11 M-33 -71l6 10 M33 -71l-6 10 M-55 -49l10 5 M55 -49l-10 5" />
      <path d="M0 18Q-34 -4 -76 2v55q42 -6 76 16 34 -22 76 -16V2Q34 -4 0 18v55" />
    </svg>
    <HeartMark />
  </div>
)

export const BookComplete = ({ book, count, onRecite, onExit }: BookCompleteProps) => {
  const title = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    title.current?.focus({ preventScroll: true })
  }, [])

  return (
    <main className="session session-end book-complete">
      <IlluminatedBook />
      <p className="chapter-award">Book complete</p>
      <h1 ref={title} tabIndex={-1}>{book.name}</h1>
      <p className="book-totals">
        {book.chapters} {book.chapters === 1 ? 'chapter' : 'chapters'} · {count.toLocaleString('en-US')} verses
      </p>
      <p className="book-dedication">From the first verse to the last, you’ve learned the whole book by heart.</p>
      {onRecite && <button type="button" className="primary" onClick={onRecite}>Recite the book</button>}
      <button type="button" className="quiet" onClick={onExit}>Back to the chapter</button>
    </main>
  )
}
