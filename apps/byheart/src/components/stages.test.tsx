import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { senseLines, tokenize } from '../lib/text'
import { ReciteStage, TypedStage, VanishStage } from './stages'

const tokens = tokenize(['Grace to you and peace from God our Father.'])

const trace = (onDone = vi.fn()) => {
  render(
    <TypedStage
      tokens={tokens}
      lines={senseLines(tokens)}
      reveal="ghost"
      targets={tokens.map((t) => t.id)}
      typing="words"
      onDone={onDone}
    />,
  )
  return screen.getByLabelText('Type each word')
}

describe('TypedStage with whole words', () => {
  it('checks a word when it is finished with a space', async () => {
    const input = trace()
    await userEvent.type(input, 'Grace')
    expect(document.querySelector('.w-done')).toBeNull()
    await userEvent.type(input, ' ')
    expect(document.querySelector('.w-done')).toHaveTextContent('Grace')
    expect(input).toHaveValue('')
  })

  it('shows what is typed over the current word', async () => {
    const input = trace()
    await userEvent.type(input, 'Gra')
    expect(document.querySelector('.w-current .draft')).toHaveTextContent('Gra')
  })

  it('accepts one slip in a long word, marked as a typo', async () => {
    const input = trace()
    await userEvent.type(input, 'Grcae ')
    expect(document.querySelector('.w-typo')).toHaveTextContent('Grace')
  })

  it('does not take a word out of the start of a longer one', async () => {
    const input = trace()
    await userEvent.type(input, 'grace tooth ')
    expect(document.querySelector('.w-done')).toHaveTextContent('Grace')
    expect(document.querySelector('.w-current')).toHaveTextContent('to')
  })

  it('gives the word after two misses', async () => {
    const onDone = vi.fn()
    const input = trace(onDone)
    await userEvent.type(input, 'grace tu too ')
    expect(document.querySelector('.w-helped')).toHaveTextContent('to')
    await userEvent.type(input, 'you and peace from God our Father')
    expect(onDone).toHaveBeenCalledWith(new Set([1]), new Set())
  })
})

describe('TypedStage Tab', () => {
  it('takes a word already typed right when Tab is pressed, not as a peek', async () => {
    const input = trace()
    await userEvent.type(input, 'Grace{Tab}')
    expect(document.querySelector('.w-done')).toHaveTextContent('Grace')
    expect(document.querySelector('.w-helped')).toBeNull()
  })

  it('still peeks when nothing right has been typed', async () => {
    const input = trace()
    await userEvent.type(input, 'Gr{Tab}')
    expect(document.querySelector('.w-helped')).toHaveTextContent('Grace')
  })
})

describe('TypedStage with whole words over first letters', () => {
  const initials = () => {
    render(
      <TypedStage
        tokens={tokens}
        lines={senseLines(tokens)}
        reveal="initial"
        targets={tokens.map((t) => t.id)}
        typing="words"
        onDone={vi.fn()}
      />,
    )
    return screen.getByLabelText('Type each word')
  }

  it('shows what is typed over the current word', async () => {
    const input = initials()
    await userEvent.type(input, 'Gra')
    expect(document.querySelector('.w-current .draft')).toHaveTextContent('Gra')
  })

  it('takes the whole word', async () => {
    const input = initials()
    await userEvent.type(input, 'Grace ')
    expect(document.querySelector('.w-done')).toHaveTextContent('Grace')
  })

  it('takes the word without the first letter already shown', async () => {
    const input = initials()
    await userEvent.type(input, 'race o ')
    expect(document.querySelectorAll('.w-done')).toHaveLength(2)
    expect(document.querySelector('.w-helped, .w-typo')).toBeNull()
  })
})

describe('TypedStage going back', () => {
  const practise = (canRedo: boolean) => {
    render(
      <TypedStage
        tokens={tokens}
        lines={senseLines(tokens)}
        reveal="ghost"
        targets={tokens.map((t) => t.id)}
        typing="words"
        canRedo={canRedo}
        onDone={vi.fn()}
      />,
    )
    return screen.getByLabelText('Type each word')
  }

  it('steps back to a peeked word on Backspace and lets it be typed again', async () => {
    const input = practise(true)
    await userEvent.type(input, '{Tab}')
    expect(document.querySelector('.w-helped')).toHaveTextContent('Grace')
    await userEvent.type(input, '{Backspace}')
    expect(document.querySelector('.w-helped')).toBeNull()
    expect(document.querySelector('.w-current')).toHaveTextContent('Grace')
    await userEvent.type(input, 'Grace ')
    expect(document.querySelector('.w-done')).toHaveTextContent('Grace')
  })

  it('only erases letters while a word is being typed', async () => {
    const input = practise(true)
    await userEvent.type(input, 'Grace to{Backspace}')
    expect(input).toHaveValue('t')
    expect(document.querySelector('.w-done')).toHaveTextContent('Grace')
  })

  it('reopens the word before with what was typed in it, to erase one letter at a time', async () => {
    const input = practise(true)
    await userEvent.type(input, 'Grace {Backspace}')
    expect(input).toHaveValue('Grace')
    expect(document.querySelector('.w-done')).toBeNull()
    await userEvent.type(input, '{Backspace}')
    expect(input).toHaveValue('Grac')
    await userEvent.type(input, 'e ')
    expect(document.querySelector('.w-done')).toHaveTextContent('Grace')
  })

  it('keeps a wrong word in the box so it can be mended without losing the word before', async () => {
    const input = practise(true)
    await userEvent.type(input, 'Grace tu ')
    expect(input).toHaveValue('tu')
    expect(document.querySelector('.w-current')).toHaveTextContent('to')
    await userEvent.type(input, '{Backspace}o ')
    expect(document.querySelectorAll('.w-done')).toHaveLength(2)
    expect(document.querySelector('.w-helped')).toBeNull()
  })

  it('reopens a peeked word with what was tried before the peek', async () => {
    const input = practise(true)
    await userEvent.type(input, 'Gr{Tab}')
    expect(document.querySelector('.w-helped')).toHaveTextContent('Grace')
    await userEvent.type(input, '{Backspace}')
    expect(input).toHaveValue('Gr')
    expect(document.querySelector('.w-helped')).toBeNull()
    await userEvent.type(input, '{Backspace}')
    expect(input).toHaveValue('G')
  })

  it('reopens a word given after two misses with the last attempt', async () => {
    const input = practise(true)
    await userEvent.type(input, 'Grace zz {Backspace}{Backspace}qq ')
    expect(document.querySelector('.w-helped')).toHaveTextContent('to')
    await userEvent.type(input, '{Backspace}')
    expect(input).toHaveValue('qq')
    expect(document.querySelectorAll('.w-done')).toHaveLength(1)
  })

  it('stops at the start of the word while Backspace is held down', async () => {
    const user = userEvent.setup()
    const input = practise(true)
    await user.type(input, 'Grace to')
    await user.keyboard('{Backspace>6/}')
    expect(input).toHaveValue('')
    expect(document.querySelector('.w-done')).toHaveTextContent('Grace')
    expect(document.querySelector('.w-current')).toHaveTextContent('to')
  })

  it('offers Redo only once the word behind is red, and it steps back', async () => {
    const input = practise(true)
    await userEvent.type(input, 'Grace ')
    expect(screen.queryByRole('button', { name: /redo/i })).toBeNull()
    await userEvent.type(input, '{Tab}')
    await userEvent.click(screen.getByRole('button', { name: /redo/i }))
    expect(document.querySelector('.w-helped')).toBeNull()
    expect(document.querySelector('.w-current')).toHaveTextContent('to')
    expect(screen.queryByRole('button', { name: /redo/i })).toBeNull()
  })

  it('does not go back in a test', async () => {
    const input = practise(false)
    await userEvent.type(input, '{Tab}{Backspace}')
    expect(document.querySelector('.w-helped')).toHaveTextContent('Grace')
    expect(screen.queryByRole('button', { name: /redo/i })).toBeNull()
  })
})

describe('VanishStage', () => {
  const vanish = (onDone = vi.fn()) => {
    render(<VanishStage tokens={tokens} lines={senseLines(tokens)} seed="test" onDone={onDone} />)
    return onDone
  }
  const gone = () => document.querySelectorAll('.w-gone').length

  it('brings every word back while Tab is held', async () => {
    const user = userEvent.setup()
    vanish()
    await user.keyboard(' ')
    expect(gone()).toBeGreaterThan(0)
    await user.keyboard('{Tab>}')
    expect(gone()).toBe(0)
    await user.keyboard('{/Tab}')
    expect(gone()).toBeGreaterThan(0)
  })

  it('peeks while Space is held on the peek button, without moving on', async () => {
    const user = userEvent.setup()
    const onDone = vanish()
    await user.keyboard(' ')
    const before = gone()
    screen.getByRole('button', { name: /hold to peek/i }).focus()
    await user.keyboard('[Space>]')
    expect(gone()).toBe(0)
    await user.keyboard('[/Space]')
    expect(gone()).toBe(before)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('starts with the main button focused', () => {
    vanish()
    expect(screen.getByRole('button', { name: /let some go/i })).toHaveFocus()
  })
})

describe('ReciteStage', () => {
  // A stand-in for the browser's recogniser that lets a test say what it heard.
  class FakeRecognition {
    static last: FakeRecognition
    continuous = false
    interimResults = false
    lang = ''
    onresult: ((e: { results: { 0: { transcript: string }; isFinal: boolean }[] }) => void) | null = null
    onerror = null
    onend = null
    constructor() {
      FakeRecognition.last = this
    }
    start() {}
    stop() {}
    hear(...results: string[]) {
      this.send(results.map((transcript) => ({ transcript, isFinal: true })))
    }
    send(results: { transcript: string; isFinal: boolean }[]) {
      act(() => this.onresult?.({ results: results.map(({ transcript, isFinal }) => ({ 0: { transcript }, isFinal })) }))
    }
  }

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).SpeechRecognition
  })

  it('keeps what was heard when the browser starts its results afresh mid-recital', () => {
    ;(window as unknown as Record<string, unknown>).SpeechRecognition = FakeRecognition
    const onHeard = vi.fn()
    render(<ReciteStage tokens={tokens} lines={senseLines(tokens)} onDone={vi.fn()} onHeard={onHeard} onProblem={vi.fn()} />)
    FakeRecognition.last.hear('grace to you', 'and peace')
    // Safari can drop the earlier results without ending the session.
    FakeRecognition.last.hear('from god')
    const [transcript, live] = onHeard.mock.lastCall!
    expect(transcript).toMatch(/grace to you and peace\s+from god/)
    expect(live.position).toBe(7)
    expect(live.matched.size).toBe(7)
  })

  it('does not hear a phrase twice when Chrome settles several interim results into one', () => {
    ;(window as unknown as Record<string, unknown>).SpeechRecognition = FakeRecognition
    const onHeard = vi.fn()
    render(<ReciteStage tokens={tokens} lines={senseLines(tokens)} onDone={vi.fn()} onHeard={onHeard} onProblem={vi.fn()} />)
    FakeRecognition.last.send([
      { transcript: 'grace to', isFinal: false },
      { transcript: ' you', isFinal: false },
    ])
    // The list shrinks as the two interim results settle into one final result.
    FakeRecognition.last.send([{ transcript: 'grace to you', isFinal: true }])
    const [transcript, live] = onHeard.mock.lastCall!
    expect(transcript.trim()).toBe('grace to you')
    expect(live.resets).toBe(0)
    expect(live.position).toBe(3)
    expect(live.matched.size).toBe(3)
  })

  it('shows the next word on a hint, without moving on, and counts it as missed', async () => {
    ;(window as unknown as Record<string, unknown>).SpeechRecognition = FakeRecognition
    const user = userEvent.setup()
    const onDone = vi.fn()
    const { container } = render(<ReciteStage tokens={tokens} lines={senseLines(tokens)} onDone={onDone} />)
    FakeRecognition.last.hear('grace to you')
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    const shown = container.querySelector('[data-word="3"]')!
    expect(shown).toHaveClass('w-current', 'r-ghost')
    expect(container.querySelector('[data-word="4"]')).toHaveClass('r-blank')
    FakeRecognition.last.hear('grace to you and peace from god our father')
    expect(onDone).toHaveBeenCalledWith(new Set([3]))
  })
})
