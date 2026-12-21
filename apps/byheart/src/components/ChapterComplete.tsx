import { Heart } from './Heart'

interface ChapterCompleteProps {
  reference: string
  count: number
  onRecite?: () => void
  onExit: () => void
}

export const ChapterComplete = ({ reference, count, onRecite, onExit }: ChapterCompleteProps) => (
  <main className="session session-end chapter-complete">
    <div className="chapter-seal" aria-hidden="true">
      <svg viewBox="-100 -70 200 140">
        {[1, -1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`}>
            <path d="M-10 61 Q78 42 54 -35" fill="none" stroke="currentColor" strokeWidth="1.5" />
            {[[12, 54], [29, 46], [43, 35], [53, 20], [58, 3], [58, -15]].map(([x, y], i) => (
              <g key={x + '-' + y} transform={`translate(${x} ${y}) rotate(${64 - i * 15})`}>
                <path d="M0 0 Q-16 -6 -13 -20 Q-2 -15 0 0 M0 0 Q14 -4 15 -19 Q4 -15 0 0" />
              </g>
            ))}
            <path d="M54 -31 Q42 -42 46 -56 Q56 -48 54 -31" />
          </g>
        ))}
        {Array.from({ length: 16 }, (_, i) => (
          <path key={i} transform={`rotate(${i * 22.5})`} d={i % 2 ? 'M0 -38 l1 8 h-2Z' : 'M0 -47 l1 17 h-2Z'} />
        ))}
      </svg>
      <Heart />
    </div>
    <p className="chapter-award">Chapter complete</p>
    <h1>{reference}</h1>
    <p className="session-message">You’ve learned all {count} verses by heart.</p>
    {onRecite && <button type="button" className="primary" onClick={onRecite}>Recite the chapter</button>}
    <button type="button" className="quiet" onClick={onExit}>Back to the chapter</button>
  </main>
)
