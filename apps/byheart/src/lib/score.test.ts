import { beforeEach, describe, expect, it } from 'vitest'
import { getBook } from './bible'
import { alignSpeech, askedLabel, emptyHeard, noteHeard, judgeWord, loadTests, recordTest, scoreSpeech, scoreVerses } from './score'
import { tokenize } from './text'

const passage = tokenize([
  'In him we have redemption through his blood,',
  'the forgiveness of our trespasses, according to the riches of his grace.',
])

describe('judgeWord', () => {
  it('ignores case and punctuation', () => {
    expect(judgeWord('blood,', 'Blood')).toBe('right')
    expect(judgeWord('Lord’s', 'lords')).toBe('right')
  })

  it('forgives one slip in a word of five letters or more', () => {
    expect(judgeWord('redemption', 'redemtion')).toBe('typo')
    expect(judgeWord('grace', 'garce')).toBe('typo')
    expect(judgeWord('redemption', 'redmtion')).toBe('wrong')
  })

  it('forgives nothing in a short word', () => {
    expect(judgeWord('him', 'hum')).toBe('wrong')
  })
})

describe('alignSpeech', () => {
  it('jumps ahead when three words in a row are heard further on', () => {
    const { position, skipped } = alignSpeech(passage, 'in him we the forgiveness of our')
    expect(position).toBe(12)
    expect([...skipped].map((id) => passage[id].word)).toEqual(['have', 'redemption', 'through', 'his', 'blood'])
  })
})

describe('alignSpeech with the wrong opening', () => {
  const chapter = tokenize([
    'that we should be holy and blameless before him. In love',
    'he predestined us for adoption to himself as sons through Jesus Christ, according to the purpose of his will,',
    'to the praise of his glorious grace, with which he has blessed us in the Beloved.',
    'In him we have redemption through his blood, the forgiveness of our trespasses,',
  ])
  const upTo = (word: string) => chapter.findIndex((t) => t.word === word) + 1

  it('waits where you are when you say the opening of a later verse', () => {
    const said = 'that we should be holy and blameless before him in him we have'
    expect(alignSpeech(chapter, said).position).toBe(upTo('In'))
  })

  it('picks up again when you correct yourself', () => {
    const said = 'that we should be holy and blameless before him in him we have in love he predestined us'
    const { position, skipped } = alignSpeech(chapter, said)
    expect(position).toBe(upTo('us'))
    expect(skipped.size).toBe(0)
  })

  it('still follows a real skip once you say on from there', () => {
    const said = 'that we should be holy and blameless before him in him we have redemption through his'
    expect(alignSpeech(chapter, said).position).toBe(chapter.findIndex((t) => t.word === 'blood'))
  })
})

describe('words the speech engine loses', () => {
  const verse = tokenize(['having the eyes of your hearts enlightened, that you may know what is the hope'])

  it('takes a short word dropped between two heard words as said', () => {
    const said = 'having eyes of hearts enlightened'
    const { position, skipped } = alignSpeech(verse, said)
    expect(position).toBe(7)
    expect(skipped.size).toBe(0)
    expect(scoreSpeech(verse, said).missed.size).toBe(0)
  })

  it('hears a word written as one that sounds the same', () => {
    const said = 'having thee eyes of yore hearts enlightened'
    expect(alignSpeech(verse, said).skipped.size).toBe(0)
    expect(scoreSpeech(verse, said).missed.size).toBe(0)
  })

  it('still misses a short word when another was said in its place', () => {
    const said = 'having the eyes of my hearts enlightened'
    expect([...alignSpeech(verse, said).skipped].map((id) => verse[id].word)).toEqual(['your'])
    expect([...scoreSpeech(verse, said).missed].map((id) => verse[id].word)).toEqual(['your'])
  })

  it('takes a weak word heard as another between two heard words as said', () => {
    const blessed = tokenize(['Grace to you and peace from God our Father and the Lord Jesus Christ, who has blessed us'])
    const said = 'grace to you and peace from God our father in the Lord Jesus Christ who is blessed us'
    expect(alignSpeech(blessed, said).skipped.size).toBe(0)
    expect(scoreSpeech(blessed, said).missed.size).toBe(0)
  })

  it('takes "us" heard as "is" between two heard words as said', () => {
    const blessed = tokenize(['who has blessed us in Christ with every spiritual blessing'])
    const said = 'who is blessed is in Christ with every spiritual blessing'
    expect(alignSpeech(blessed, said).skipped.size).toBe(0)
    expect(scoreSpeech(blessed, said).missed.size).toBe(0)
  })

  it('still misses a word swapped for one that is not a weak stand-in', () => {
    const glory = tokenize(['the Father of glory, may give you the Spirit of wisdom'])
    const said = 'the father of glory might give you the spirit of wisdom'
    expect([...scoreSpeech(glory, said).missed].map((id) => glory[id].word)).toEqual(['may'])
  })

  it('spells out a contraction so each half meets its own word', () => {
    const heard = tokenize(['For this reason, because I have heard of your faith'])
    const said = "for this reason because I've heard of your faith"
    expect(alignSpeech(heard, said).skipped.size).toBe(0)
    expect(scoreSpeech(heard, said).missed.size).toBe(0)
  })

  it("keeps a contraction the text itself uses, and never splits a possessive", () => {
    const own = tokenize(["Don't be afraid, for it's God's will"])
    const said = "don't be afraid for it's God's will"
    expect(scoreSpeech(own, said).missed.size).toBe(0)
  })

  it('still misses a longer word left out', () => {
    const said = 'having the eyes of your hearts that you may know'
    expect([...scoreSpeech(verse, said).missed].map((id) => verse[id].word)).toEqual(['enlightened'])
  })
})

describe('scoreSpeech', () => {
  it('counts a word shown as a hint as missed', () => {
    const live = emptyHeard()
    live.hinted.add(4)
    const { missed } = scoreSpeech(passage, 'in him we have redemption through his blood')
    expect(missed.size).toBe(0)
    expect([...scoreSpeech(passage, 'in him we have redemption through his blood', false, live).missed]).toEqual([4])
  })

  it('costs a skipped phrase only its own words', () => {
    const { reached, missed } = scoreSpeech(passage, 'in him we have the forgiveness of our trespasses', false)
    expect(reached).toBe(13)
    expect([...missed].map((id) => passage[id].word)).toEqual(['redemption', 'through', 'his', 'blood'])
  })

  it('does not count a stray word far ahead as reaching it', () => {
    const { reached } = scoreSpeech(passage, 'in him we have redemption okay grace')
    expect(reached).toBe(5)
  })

  it('never scores below what the live follower matched, even if the transcript later loses it', () => {
    const live = emptyHeard()
    const whole = 'in him we have redemption through his blood the forgiveness of our trespasses'
    noteHeard(live, passage, alignSpeech(passage, whole))
    // The browser drops the start of the recital from its results.
    const { reached, missed } = scoreSpeech(passage, 'the forgiveness of our trespasses', false, live)
    expect(reached).toBe(13)
    expect(missed.size).toBe(0)
  })

  it('does not reach far ahead on a few words said after the recital', () => {
    const chapter = tokenize([
      'Paul an apostle of Christ Jesus by the will of God to the saints who are in Ephesus and are faithful in Christ Jesus',
      'Grace to you and peace from God our Father and the Lord Jesus Christ',
      'Blessed be the God and Father of our Lord Jesus Christ who has blessed us in Christ with every spiritual blessing',
    ])
    const recited = chapter.filter((t) => t.verseIndex < 2)
    const said = `${recited.map((t) => t.word).join(' ')} every spiritual blessing`
    const { reached, missed } = scoreSpeech(chapter, said)
    expect(reached).toBe(recited.length)
    expect(missed.size).toBe(0)
  })

  it('follows a long run resumed after a skipped verse', () => {
    const chapter = tokenize([...passage.map((t) => t.word).join(' ').split(/(?<=blood,) /), 'and he lavished it upon us in all wisdom and insight making known to us the mystery of his will'])
    const words = chapter.map((t) => t.word)
    const said = [...words.slice(0, 8), ...words.slice(20)].join(' ')
    expect(scoreSpeech(chapter, said).reached).toBe(chapter.length)
  })

  it('scores to the end once the recital is finished', () => {
    const { reached, missed } = scoreSpeech(passage, 'in him we have redemption through his blood', true)
    expect(reached).toBe(passage.length)
    expect(missed.size).toBe(passage.length - 8)
  })
})

describe('scoreVerses', () => {
  const verses = [
    { chapter: 1, verse: 7 },
    { chapter: 1, verse: 8 },
  ]

  it('leaves out a verse reached less than three quarters of the way', () => {
    const scored = scoreVerses(passage, verses, 10, new Set())
    expect(scored.map((s) => s.verse)).toEqual([7])
    expect(scored[0]).toMatchObject({ words: 8, missed: 0, clean: true })
    expect(scored[0].tokens).toBeUndefined()
  })

  it('counts the unreached end of a verse it includes as missed', () => {
    const scored = scoreVerses(passage, verses, passage.length - 1, new Set())
    expect(scored[1]).toMatchObject({ words: 12, missed: 1, clean: false, missedIds: [19] })
  })

  it('keeps the wording of a verse that stumbled', () => {
    const scored = scoreVerses(passage, verses, passage.length, new Set([0, 1]), new Set([4]))
    expect(scored[0]).toMatchObject({ missed: 2, typos: 1, clean: false, missedIds: [0, 1], typoIds: [4] })
    expect(scored[0].tokens).toHaveLength(8)
  })
})

describe('recordTest', () => {
  beforeEach(() => localStorage.clear())

  it('keeps the last and the best score, and returns what came before', () => {
    expect(recordTest('k', { recalled: 9, words: 10, seconds: 30 })).toBeUndefined()
    const before = recordTest('k', { recalled: 7, words: 10, seconds: 20 })
    expect(before?.best.recalled).toBe(9)
    expect(loadTests().k.best.recalled).toBe(9)
    expect(loadTests().k.last.recalled).toBe(7)
  })
})

describe('askedLabel', () => {
  const eph = getBook('EPH')

  it('names whole chapters and books', () => {
    expect(askedLabel(eph, [{ chapter: 2, from: 1, to: 999 }])).toBe('Ephesians 2')
    expect(askedLabel(eph, Array.from({ length: 6 }, (_, i) => ({ chapter: i + 1, from: 1, to: 999 })))).toBe('Ephesians')
  })

  it('names a span of verses', () => {
    expect(askedLabel(eph, [{ chapter: 1, from: 3, to: 14 }])).toBe('Ephesians 1:3–14')
    expect(askedLabel(eph, [{ chapter: 1, from: 15, to: 23 }, { chapter: 2, from: 1, to: 10 }])).toBe('Ephesians 1:15–2:10')
  })
})
