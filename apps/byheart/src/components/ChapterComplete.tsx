import { HeartPath } from './Heart'

interface ChapterCompleteProps {
  reference: string
  count: number
  onRecite?: () => void
  onExit: () => void
}

export const ChapterComplete = ({ reference, count, onRecite, onExit }: ChapterCompleteProps) => (
  <main className="session session-end chapter-complete">
    <svg className="chapter-seal" viewBox="-70 -62 140 124" aria-hidden="true" fill="currentColor">
      <g transform="translate(0 12) scale(2.7) translate(-12 -12)">
        <HeartPath />
      </g>
      <path
        d="M0 -48v11 M-28 -40l6 10 M28 -40l-6 10 M-47 -17l10 5 M47 -17l-10 5"
        stroke="currentColor"
        strokeWidth="3.8"
        strokeLinecap="round"
      />
    </svg>
    <p className="chapter-award">Chapter complete</p>
    <h1>{reference}</h1>
    <p className="session-message">You’ve learned all {count} verses by heart.</p>
    {onRecite && <button type="button" className="primary" onClick={onRecite}>Recite the chapter</button>}
    <button type="button" className="quiet" onClick={onExit}>Back to the chapter</button>
  </main>
)
