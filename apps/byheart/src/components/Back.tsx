import { Icon } from './Icon'

interface BackProps {
  to: string
  onClick: () => void
}

export const Back = ({ to, onClick }: BackProps) => (
  <button type="button" className="back" onClick={onClick} aria-label={`Back to ${to}`}>
    <Icon name="back" />
    <span>{to}</span>
  </button>
)
