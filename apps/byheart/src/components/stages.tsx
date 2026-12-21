import { useEffect, useMemo, useRef, useState } from 'react'
import { prefersStillness } from '../lib/motion'
import { alignSpeech, emptyHeard, judgeWord, logRecital, noteHeard, scoreSpeech, type HeardLive } from '../lib/score'
import type { Typing } from '../lib/settings'
import { cleanWord, shuffled, vanishOrder, type Token } from '../lib/text'
import { VoiceMeter } from './VoiceMeter'
import { PassageText, type Reveal, type WordState } from './PassageText'
import { Icon } from './Icon'

export interface TypedProgress {
  reached: number
  helped: Set<number>
  typos: Set<number>
}

interface TypedStageProps {
  tokens: Token[]
  lines: Token[][]
  reveal: Reveal
  targets: number[]
  typing: Typing
  verseNumbers?: number[]
  onDone: (helped: Set<number>, typos: Set<number>) => void
  // Practising, Backspace on an empty word reopens the one before with what you typed in it,
  // even a word given as help.
  canRedo?: boolean
  onProgress?: (progress: TypedProgress) => void
  onSpeak?: () => void
  onTyping?: (typing: Typing) => void
}

// One engine for every typing stage. They differ only in what is left on the page, and in
// whether you type each word whole or only its first letter.
export const TypedStage = (props: TypedStageProps) => {
  const { tokens, lines, reveal, targets, typing, verseNumbers, onDone, canRedo, onProgress, onSpeak, onTyping } = props
  const [position, setPosition] = useState(0)
  const [helped, setHelped] = useState<Set<number>>(new Set())
  const [typos, setTypos] = useState<Set<number>>(new Set())
  const [draft, setDraft] = useState('')
  const [wrong, setWrong] = useState<{ id: number; nonce: number }>()
  const input = useRef<HTMLInputElement>(null)
  const live = useRef({
    position: 0,
    misses: 0,
    helped: new Set<number>(),
    typos: new Set<number>(),
    // What was typed for each word taken, so stepping back reopens it rather than wiping it.
    typed: new Map<number, string>(),
  })
  const longPassage = tokens.length > 70
  const targetSet = useMemo(() => new Set(targets), [targets])
  const words = typing === 'words'

  useEffect(() => {
    input.current?.focus({ preventScroll: true })
  }, [])

  // Follow the words smoothly, but a new passage simply opens at its first word.
  useEffect(() => {
    if (!longPassage) return
    document
      .querySelector(`[data-word="${targets[position]}"]`)
      ?.scrollIntoView({ block: 'center', behavior: position && !prefersStillness() ? 'smooth' : 'instant' })
  }, [longPassage, position, targets])

  // A word given as help keeps what you had tried for it, so going back reopens your attempt.
  const step = (asHelp: boolean, attempt = '') => {
    const state = live.current
    if (state.position >= targets.length) return
    if (asHelp) {
      if (attempt.trim()) state.typed.set(targets[state.position], attempt.trim())
      state.helped.add(targets[state.position])
      setHelped(new Set(state.helped))
    }
    state.position += 1
    state.misses = 0
    setPosition(state.position)
    setDraft('')
    onProgress?.({ reached: state.position, helped: state.helped, typos: state.typos })
    if (state.position === targets.length) onDone(state.helped, state.typos)
  }

  // Back to the word before, its peek or slip forgotten, reopened with what was typed in it
  // so Backspace goes on erasing one letter at a time, as in any text field.
  const back = () => {
    const state = live.current
    if (state.position === 0 || state.position >= targets.length) return
    state.position -= 1
    state.misses = 0
    const id = targets[state.position]
    state.helped.delete(id)
    state.typos.delete(id)
    setHelped(new Set(state.helped))
    setTypos(new Set(state.typos))
    setPosition(state.position)
    setDraft(state.typed.get(id) ?? '')
    state.typed.delete(id)
    onProgress?.({ reached: state.position, helped: state.helped, typos: state.typos })
  }

  // A first miss keeps what was typed on the word, so it can be mended letter by letter.
  // Returns whether you are still on that word.
  const miss = (attempt = '') => {
    const state = live.current
    const id = targets[state.position]
    state.misses += 1
    if (state.misses >= 2) {
      step(true, attempt)
      return false
    }
    setWrong({ id, nonce: Date.now() })
    return true
  }

  const press = (char: string) => {
    const typed = cleanWord(char)
    const state = live.current
    if (!typed || state.position >= targets.length) return
    if (typed === tokens[targets[state.position]].initial) return step(false)
    miss()
  }

  // Where the first letter is already on the page, typing only the rest of the word counts too.
  const judge = (id: number, text: string) => {
    const word = tokens[id].word
    const verdict = judgeWord(word, text)
    if (verdict === 'right' || reveal !== 'initial' || !cleanWord(text)) return verdict
    // Checked before a typo, or "race" for "Grace" would count as one letter wrong.
    const rest = judgeWord(word, `${word.charAt(0)}${text.trim()}`)
    return rest === 'wrong' ? verdict : rest
  }

  // Returns false when the word was wrong and is still to be typed.
  const submit = (text: string) => {
    const state = live.current
    if (!cleanWord(text) || state.position >= targets.length) return true
    const id = targets[state.position]
    const verdict = judge(id, text)
    if (verdict === 'wrong') return !miss(text)
    if (verdict === 'typo') {
      state.typos.add(id)
      setTypos(new Set(state.typos))
    }
    state.typed.set(id, text.trim())
    step(false)
    return true
  }

  // Each word is checked when you finish it with a space. Moving on as soon as it matched
  // would take "in" out of "into" and spill the rest into the next word, so only the
  // passage's last word, with nothing after it, is taken the moment it is spelled right.
  const typeWords = (value: string) => {
    const parts = value.split(/\s+/)
    const rest = parts.pop() ?? ''
    for (const part of parts) {
      // A wrong word stays in the box to be mended; anything typed after it is dropped.
      if (!submit(part)) return setDraft(part)
    }
    const state = live.current
    const last = state.position === targets.length - 1
    if (last && judge(targets[state.position], rest) === 'right') {
      state.typed.set(targets[state.position], rest.trim())
      return step(false)
    }
    setDraft(rest)
  }

  const stateOf = (token: Token): WordState => {
    if (!targetSet.has(token.id)) return 'plain'
    if (helped.has(token.id)) return 'helped'
    if (typos.has(token.id)) return 'typo'
    const at = targets[position]
    if (token.id === at) return 'current'
    return token.id < (at ?? Infinity) ? 'done' : 'todo'
  }

  const at = targets[position]
  // Offered only when the word just behind you went red, since that is what it is for.
  const behind = targets[position - 1]
  const canRedoNow =
    !!canRedo && behind !== undefined && position < targets.length && (helped.has(behind) || typos.has(behind))

  return (
    <div className={words ? 'typed typed-words' : 'typed'} onClick={() => input.current?.focus()}>
      <PassageText
        lines={lines}
        reveal={reveal}
        stateOf={stateOf}
        wrong={wrong}
        verseNumbers={verseNumbers}
        draft={words && at !== undefined ? { id: at, text: draft } : undefined}
      />
      <input
        ref={input}
        className="typed-input"
        aria-label={words ? 'Type each word' : 'Type the first letter of each word'}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="next"
        value={words ? draft : ''}
        onChange={(e) => (words ? typeWords(e.target.value) : [...e.target.value].forEach(press))}
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            e.preventDefault()
            // Tab is Peek, but it is also the key hands reach for to move on. A word already
            // spelled right is taken as typed, not marked as peeked.
            const state = live.current
            const id = targets[state.position]
            if (words && id !== undefined && judge(id, draft) !== 'wrong') submit(draft)
            else step(true, draft)
          } else if (e.key === 'Backspace' && canRedo && !(words && draft)) {
            e.preventDefault()
            // Held down, Backspace stops at the start of the word; stepping back into the one
            // before takes a fresh press, so one long press cannot wipe out several words.
            if (!e.repeat) back()
          } else if (e.key === 'Enter' && words) {
            e.preventDefault()
            submit(draft)
          }
        }}
      />
      <div className="stage-tools">
        <button type="button" className="quiet" onClick={() => step(true, draft)}>
          Peek <kbd>Tab</kbd>
        </button>
        {canRedoNow && (
          <button
            type="button"
            className="quiet"
            onClick={() => {
              back()
              input.current?.focus({ preventScroll: true })
            }}
          >
            Redo{' '}
            <kbd>
              <Icon name="backspace" />
              <span className="sr-only">Backspace</span>
            </kbd>
          </button>
        )}
        {onTyping && (
          <button
            type="button"
            className="quiet"
            onClick={() => {
              setDraft('')
              onTyping(words ? 'initials' : 'words')
              input.current?.focus({ preventScroll: true })
            }}
          >
            {words ? 'Type first letters' : 'Type whole words'}
          </button>
        )}
        {onSpeak && (
          <button type="button" className="quiet" onClick={onSpeak}>
            Say it aloud instead
          </button>
        )}
      </div>
    </div>
  )
}

interface OrderStageProps {
  lines: Token[][]
  onDone: (misses: number) => void
}

const phrase = (line: Token[]) =>
  line.map((t) => `${t.before}${t.word}${t.after}`).join(' ')

export const OrderStage = ({ lines, onDone }: OrderStageProps) => {
  const chunks = useMemo(() => {
    if (lines.length >= 3) return lines
    const words = lines.flat()
    const size = Math.max(2, Math.ceil(words.length / 4))
    const out: Token[][] = []
    for (let i = 0; i < words.length; i += size) out.push(words.slice(i, i + size))
    return out
  }, [lines])
  const [placed, setPlaced] = useState(0)
  const [wrong, setWrong] = useState<{ index: number; nonce: number }>()
  const misses = useRef(0)
  const order = useMemo(() => {
    const indices = chunks.map((_, i) => i)
    let mixed = shuffled(indices)
    while (mixed.length > 1 && mixed.every((v, i) => v === i)) mixed = shuffled(indices)
    return mixed
  }, [chunks])

  const choose = (index: number) => {
    if (index !== placed) {
      misses.current += 1
      setWrong({ index, nonce: Date.now() })
      return
    }
    setPlaced(placed + 1)
    if (placed + 1 === chunks.length) onDone(misses.current)
  }

  const chooseRef = useRef(choose)
  chooseRef.current = choose
  const remaining = order.filter((i) => i >= placed)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const pick = remaining[Number(e.key) - 1]
      if (pick !== undefined) chooseRef.current(pick)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="order">
      <div className="order-placed">
        {chunks.map((chunk, i) => (
          <p key={chunk[0].id} className={`sense ${i < placed ? 'order-in' : 'order-slot'}`}>
            {i < placed ? phrase(chunk) : ' '}
          </p>
        ))}
      </div>
      <ol className="order-pile">
        {remaining.map((index, i) => (
          <li key={`${index}-${wrong?.index === index ? wrong.nonce : 0}`}>
            <button
              type="button"
              className={wrong?.index === index ? 'w-wrong' : ''}
              onClick={() => choose(index)}
            >
              <span className="order-key">{i + 1}</span>
              {phrase(chunks[index])}
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

const VANISH_ROUNDS = [0, 0.3, 0.55, 0.8, 1]

interface VanishStageProps {
  tokens: Token[]
  lines: Token[][]
  seed: string
  onDone: () => void
}

export const VanishStage = ({ tokens, lines, seed, onDone }: VanishStageProps) => {
  const [round, setRound] = useState(0)
  const [peeking, setPeeking] = useState(false)
  const order = useMemo(() => vanishOrder(tokens, seed), [tokens, seed])
  const finalRound = round === VANISH_ROUNDS.length - 1
  const hidden = useMemo(
    () => new Set(order.slice(0, Math.round(order.length * VANISH_ROUNDS[round]))),
    [order, round],
  )

  const next = () => (finalRound ? onDone() : setRound(round + 1))
  const nextRef = useRef(next)
  nextRef.current = next
  const stage = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const peekButton = useRef<HTMLButtonElement>(null)

  // Start on the main button, so the keys below act on this stage rather than the menu above.
  useEffect(() => {
    primary.current?.focus({ preventScroll: true })
  }, [])

  // Hold Tab to peek, as Tab peeks in the typing stages. Shift+Tab still leaves for the menu.
  // Holding Space or Enter on the peek button peeks too.
  useEffect(() => {
    const here = () => {
      const active = document.activeElement
      return !active || active === document.body || !!stage.current?.contains(active)
    }
    const onPeekButton = (e: KeyboardEvent) =>
      e.target === peekButton.current && (e.code === 'Space' || e.key === 'Enter')
    const onDown = (e: KeyboardEvent) => {
      if ((e.key === 'Tab' && !e.shiftKey && here()) || onPeekButton(e)) {
        e.preventDefault()
        setPeeking(true)
      } else if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        if (!e.repeat) nextRef.current()
      }
    }
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || onPeekButton(e)) setPeeking(false)
    }
    const stop = () => setPeeking(false)
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', stop)
    }
  }, [])

  return (
    <div className="vanish" ref={stage}>
      <PassageText
        lines={lines}
        reveal="blank"
        stateOf={(t) => (hidden.has(t.id) && !peeking ? 'gone' : 'plain')}
      />
      <div className="stage-tools">
        <button ref={primary} type="button" className="primary" onClick={next}>
          {finalRound ? 'I said it' : round === 0 ? 'I said it. Let some go' : 'Again. Let more go'}
        </button>
        <button
          ref={peekButton}
          type="button"
          className="quiet"
          aria-pressed={peeking}
          onPointerDown={() => setPeeking(true)}
          onPointerUp={() => setPeeking(false)}
          onPointerLeave={() => setPeeking(false)}
        >
          Hold to peek <kbd>Tab</kbd>
        </button>
      </div>
    </div>
  )
}

interface SpeechResultLike {
  0: { transcript: string }
  isFinal: boolean
}

interface RecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((e: { results: ArrayLike<SpeechResultLike> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type RecognitionConstructor = new () => RecognitionLike

const recognitionClass = () => {
  const w = window as unknown as Record<string, RecognitionConstructor | undefined>
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export const canSpeak = () => !!recognitionClass()

interface ReciteStageProps {
  tokens: Token[]
  lines: Token[][]
  verseNumbers?: number[]
  onDone: (missed: Set<number>) => void
  onHeard?: (transcript: string, live: HeardLive) => void
  onCancel?: () => void
  // When given, whatever holds the stage shows the listening state, and the stage does not.
  onProblem?: (problem: string) => void
  // Counts presses of a hint button held elsewhere (the test bar). Each new press shows a word.
  hintRequests?: number
}

// How many words ahead hints may show, pressed again and again before any is said.
const HINT_REACH = 3

export const ReciteStage = ({ tokens, lines, verseNumbers, onDone, onHeard, onCancel, onProblem, hintRequests = 0 }: ReciteStageProps) => {
  const [progress, setProgress] = useState({ position: 0, skipped: new Set<number>() })
  const [problem, setProblem] = useState('')
  // Words shown by a hint, held until you say your way past them.
  const [hinted, setHinted] = useState<Set<number>>(() => new Set())
  const latest = useRef({ tokens, onDone, onHeard, onProblem })
  latest.current = { tokens, onDone, onHeard, onProblem }
  const liveRef = useRef<HeardLive | null>(null)
  const positionRef = useRef(0)
  positionRef.current = progress.position

  // Shows the next word not yet shown, a little ahead of where you are. It does not move you on:
  // you still say it, and it counts as missed.
  const hint = () => {
    const position = positionRef.current
    const next = tokens.slice(position, position + HINT_REACH).find((t) => !hinted.has(t.id))
    if (!next) return
    liveRef.current?.hinted.add(next.id)
    setHinted((h) => new Set(h).add(next.id))
  }
  const hintsSeen = useRef(hintRequests)
  useEffect(() => {
    if (hintRequests === hintsSeen.current) return
    hintsSeen.current = hintRequests
    hint()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only a new press should show a word
  }, [hintRequests])

  useEffect(() => {
    const Recognition = recognitionClass()
    if (!Recognition) return
    const recognition = new Recognition()
    let active = true
    let heardBefore = ''
    let session = ''
    // The settled part of this session. Interim results come and go, and Chrome merges several of
    // them into one final result when you pause, so only settled results are counted.
    let settled = ''
    let settledCount = 0
    const live = emptyHeard()
    liveRef.current = live
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = 'en-US'
    recognition.onresult = (e) => {
      // Some browsers (Safari especially) start the list of results afresh mid-recital without
      // ending the session. Settled results never vanish otherwise, so fewer of them is a reset:
      // keep what had settled before it.
      const results = Array.from(e.results)
      const finals = results.filter((r) => r.isFinal)
      if (finals.length < settledCount) {
        heardBefore = `${heardBefore} ${settled}`
        live.resets += 1
      }
      settledCount = finals.length
      settled = finals.map((r) => r[0].transcript).join(' ')
      session = results.map((r) => r[0].transcript).join(' ')
      const transcript = `${heardBefore} ${session}`
      const next = alignSpeech(latest.current.tokens, transcript)
      noteHeard(live, latest.current.tokens, next)
      setProgress(next)
      latest.current.onHeard?.(transcript, live)
      if (next.position === latest.current.tokens.length) {
        active = false
        recognition.stop()
        // The live follower only looks ahead a little; the final score lines up the whole recital.
        const score = scoreSpeech(latest.current.tokens, transcript, true, live)
        logRecital(latest.current.tokens, transcript, live, score)
        latest.current.onDone(score.missed)
      }
    }
    recognition.onerror = (e) => {
      live.errors.push(e.error)
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        active = false
        setProblem('The microphone is blocked for this page.')
        latest.current.onProblem?.('Microphone blocked')
      }
    }
    // Browsers end recognition after a pause, so carry on from what was already heard.
    recognition.onend = () => {
      if (!active) return
      heardBefore = `${heardBefore} ${session}`
      session = ''
      settled = ''
      settledCount = 0
      live.restarts += 1
      try {
        recognition.start()
      } catch (error) {
        live.errors.push(`restart failed: ${String(error)}`)
      }
    }
    recognition.start()
    return () => {
      active = false
      recognition.stop()
    }
  }, [])

  const stateOf = (token: Token): WordState => {
    if (progress.skipped.has(token.id)) return 'helped'
    const at = tokens[progress.position]?.id
    if (token.id === at) return 'current'
    if (token.id < (at ?? Infinity)) return hinted.has(token.id) ? 'helped' : 'done'
    return 'todo'
  }
  const revealOf = (token: Token): Reveal => (hinted.has(token.id) ? 'ghost' : 'blank')

  return (
    <div className="typed recite">
      <PassageText lines={lines} reveal={revealOf} stateOf={stateOf} verseNumbers={verseNumbers} />
      {!onProblem && (
        <div className="stage-tools">
          {problem ? (
            <span className="listening">{problem}</span>
          ) : (
            <span className="listening">
              <VoiceMeter /> Listening
            </span>
          )}
          <button type="button" className="quiet" onClick={hint} disabled={!!problem}>
            Next word
          </button>
          {onCancel && (
            <button type="button" className="quiet" onClick={onCancel}>
              Back to typing
            </button>
          )}
        </div>
      )}
    </div>
  )
}
