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
    <svg viewBox="-160 -110 320 205" fill="currentColor">
      <g className="book-rays">
        {Array.from({ length: 37 }, (_, i) => (
          <path key={i} transform={`rotate(${(i - 18) * 6} 0 -14)`}
            d={`M-0.9 -50 L0 ${i % 3 === 0 ? -102 : i % 2 ? -76 : -88} L0.9 -50Z`} />
        ))}
      </g>
      {[1, -1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          {[[92, -45, 1], [131, -9, .62], [108, 24, .42], [57, -86, .45], [119, 59, .8]].map(([x, y, size], i) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${size})`}>
              <path className="book-star" style={{ animationDelay: `${i * 120}ms` }}
                d="M0 -14 Q1 -1 10 0 Q1 1 0 14 Q-1 1 -10 0 Q-1 -1 0 -14" />
            </g>
          ))}
          <g stroke="currentColor" strokeLinejoin="round" strokeWidth="2" fill="var(--paper)">
            <path d="M0 79 Q30 65 88 68 L88 14 L0 33Z" />
            <path d="M0 74 Q32 55 82 62 L82 10 L0 30Z" />
            <path d="M0 70 Q34 48 75 55 L75 2 Q32 -2 0 26Z" />
            {[0, 1, 2, 3].map((n) => (
              <path key={n} d="M12 33 Q38 17 63 17" transform={`translate(0 ${n * 7})`} strokeWidth="1.2" />
            ))}
          </g>
        </g>
      ))}
      <path d="M-47 61 L-47 91 L-40 84 L-33 88 L-33 58Z" fill="var(--rubric)" />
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
