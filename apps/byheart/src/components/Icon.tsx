// Controls share a 24-unit grid and rounded strokes. The surrounding control
// supplies the accessible name, including when its label is visually hidden.
const paths = {
  back: 'M15 18l-6-6 6-6',
  down: 'M6 9l6 6 6-6',
  copy: 'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2ZM4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2',
  check: 'M20 6 9 17l-5-5',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  moon: 'M20.8 13.2A9 9 0 1 1 10.8 3.2a7 7 0 0 0 10 10Z',
  close: 'M6 6l12 12M18 6 6 18',
  backspace: 'M9 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H9l-7-8ZM12 9l6 6m0-6-6 6',
  enter: 'M20 5v8a2 2 0 0 1-2 2H4m5-5-5 5 5 5',
}

export const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg className="icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
)
