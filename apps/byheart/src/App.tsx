import { currentTheme, onThemeChange, setTheme as saveTheme } from '@jessespencer/bible-ui/theme'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PageView } from './components/PageView'
import { Session, type SessionItem } from './components/Session'
import { StructureMap } from './components/StructureMap'
import { StructureQuiz } from './components/StructureQuiz'
import { Welcome } from './components/Welcome'
import { WhereIsIt } from './components/WhereIsIt'
import { readArrival, withoutArrival } from './lib/arrival'
import { keepStorage } from './lib/backup'
import { getBook } from './lib/bible'
import { revealFrom, withTransition } from './lib/motion'
import { emptyRecord, loadProgress, saveProgress, writeStore, type Progress, type VerseRecord } from './lib/memory'
import {
  gradeStructure,
  loadStructureRecall,
  outlineOf,
  saveStructureRecall,
  sectionAfter,
  sectionSpans,
  type Section,
} from './lib/outline'
import { WHERE_MINIMUM, startedVerses } from './lib/where'

const placeStore = 'byheart.place'

const loadPlace = () => {
  const fallback = { translation: 'BSB', book: 'EPH', chapter: 1 }
  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(placeStore) ?? '{}') as Partial<typeof fallback>) }
  } catch {
    return fallback
  }
}

export const App = () => {
  // A verse another app sent us to opens its chapter with the verse chosen, ready to learn.
  const [arrival, setArrival] = useState(() => readArrival(location.search))
  const [place, setPlace] = useState(() => {
    const saved = loadPlace()
    if (!arrival) return saved
    const { book, chapter, translation = saved.translation } = arrival
    return { ...saved, book, chapter, translation }
  })
  // Arriving at a verse says what to learn, so the welcome's questions are already answered.
  const [welcoming, setWelcoming] = useState(() => !arrival && !localStorage.getItem(placeStore))
  const [progress, setProgress] = useState<Progress>(loadProgress)
  const [session, setSession] = useState<SessionItem[]>()
  const [theme, setTheme] = useState(currentTheme)
  const [view, setView] = useState<'page' | 'map' | 'quiz' | 'where'>('page')
  const [section, setSection] = useState<Section>()
  const [recall, setRecall] = useState<Progress>(loadStructureRecall)
  const book = getBook(place.book)
  const pageName = book.chapters === 1 ? book.name : `${book.name} ${place.chapter}`
  const outline = outlineOf(book.code)
  const mapScroll = useRef(0)

  // bible-ui keeps the choice, shared with Atlas and Lineage and followed across tabs.
  useEffect(() => onThemeChange(setTheme), [])

  // By Heart's paper is a shade off bible-ui's, so the browser chrome takes ours.
  useLayoutEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f5f0e6' : '#020611')
  }, [theme])

  // Nothing is saved until the welcome is answered, so it returns if left unfinished.
  useEffect(() => {
    if (!welcoming) writeStore(placeStore, JSON.stringify(place))
  }, [place, welcoming])
  useEffect(() => {
    saveProgress(progress)
    if (Object.keys(progress).length) keepStorage()
  }, [progress])
  useEffect(() => saveStructureRecall(recall), [recall])

  // The page takes the verse once. Reloading, or coming back from a session, shouldn't take it again.
  useEffect(() => {
    if (location.search) history.replaceState(history.state, '', withoutArrival(location.href))
  }, [])
  if (arrival && (session || view !== 'page')) setArrival(undefined)

  // Another open tab may have saved since, and this tab would otherwise write over it.
  useEffect(() => {
    const onStorage = () => {
      setProgress(loadProgress())
      setRecall(loadStructureRecall())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const updateRecord = useCallback((key: string, update: (record: VerseRecord) => VerseRecord) => {
    setProgress((current) => ({ ...current, [key]: update(current[key] ?? emptyRecord()) }))
  }, [])

  // Coming back from a recital or the quiz lands on the row you left, not the top.
  useLayoutEffect(() => {
    if (!session) window.scrollTo(0, view === 'map' ? mapScroll.current : 0)
  }, [session, view])

  const leaveSession = useCallback(() => withTransition('screen', () => setSession(undefined)), [])
  const leaveQuiz = useCallback(() => withTransition('screen', () => setView('map')), [])
  const leaveWhere = useCallback(() => withTransition('screen', () => setView('page')), [])

  const gradeQuestion = useCallback((key: string, clean: boolean) => {
    setRecall((current) => ({ ...current, [key]: gradeStructure(current[key] ?? emptyRecord(), clean) }))
  }, [])

  const reciteSection = (chosen: Section) => {
    mapScroll.current = window.scrollY
    withTransition('screen', () => {
      setSection(chosen)
      setSession(sectionSpans(outline!, chosen).map((span) => ({ kind: 'run', ...span })))
    })
  }

  if (welcoming) {
    return (
      <Welcome
        book={place.book}
        translation={place.translation}
        onBegin={(chosenBook, translation, chapter) =>
          withTransition('screen', () => {
            setPlace({ ...place, book: chosenBook, translation, chapter })
            setWelcoming(false)
          })
        }
      />
    )
  }

  if (session) {
    const sectionRun =
      view === 'map' && section
        ? {
            name: section.name,
            onNext:
              sectionAfter(outline!, section) &&
              (() =>
                withTransition('screen', () => {
                  setSession(undefined)
                  setView('quiz')
                })),
          }
        : undefined
    return (
      <Session
        key={session[0]?.kind}
        onRecite={(run) => withTransition('screen', () => setSession([run]))}
        items={session}
        book={book}
        translation={place.translation}
        progress={progress}
        onRecord={updateRecord}
        onExit={leaveSession}
        returnTo={pageName}
        section={sectionRun}
      />
    )
  }

  if (view === 'quiz' && outline) {
    return (
      <StructureQuiz
        book={book}
        outline={outline}
        recall={recall}
        focus={section}
        onGrade={gradeQuestion}
        onExit={leaveQuiz}
      />
    )
  }

  if (view === 'where') {
    return <WhereIsIt book={book} translation={place.translation} progress={progress} onExit={leaveWhere} returnTo={pageName} />
  }

  if (view === 'map' && outline) {
    return (
      <StructureMap
        book={book}
        outline={outline}
        translation={place.translation}
        progress={progress}
        recall={recall}
        onBack={() => withTransition('screen', () => setView('page'))}
        onRecite={reciteSection}
        onQuiz={() => {
          mapScroll.current = window.scrollY
          withTransition('screen', () => {
            setSection(undefined)
            setView('quiz')
          })
        }}
      />
    )
  }

  return (
    <PageView
      book={book}
      chapter={place.chapter}
      translation={place.translation}
      progress={progress}
      theme={theme}
      arrival={arrival}
      onBook={(code, chapter = 1) => setPlace({ ...place, book: code, chapter })}
      onChapter={(chapter) => setPlace({ ...place, chapter })}
      onTranslation={(translation) => setPlace({ ...place, translation })}
      onTheme={(origin) => revealFrom(origin, () => saveTheme(currentTheme() === 'light' ? 'dark' : 'light'))}
      onStart={(items) => withTransition('screen', () => setSession(items))}
      onMap={
        outline &&
        (() => {
          mapScroll.current = 0
          withTransition('screen', () => setView('map'))
        })
      }
      onWhere={
        startedVerses(progress, place.translation, book.code).length >= WHERE_MINIMUM
          ? () => withTransition('screen', () => setView('where'))
          : undefined
      }
    />
  )
}
