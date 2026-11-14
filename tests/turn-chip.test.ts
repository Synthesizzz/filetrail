import { expect, test } from './kit'

import type { Step, Turn } from '../types'
import { CHIP_FILES, chipFor, chipText, chipView, matchesReply, normReply } from '../hooks/turn-chip'

function step(path: string, add: number, del: number, status: Step['status'] = 'ok'): Step {
  return { id: `s${Math.random()}`, path: `c:/p/${path}`, rel: path, tool: 'Edit', note: '', status, line: 1, add, del, diff: [], at: 1 }
}

const turn = (steps: Step[]): Turn => ({ id: 't1', at: 1, prompt: 'p', steps })

test('chipFor: a turn that changed no file has no chip', () => {
  expect(chipFor(turn([]))).toBe(null)
  expect(chipFor(turn([step('a.ts', 1, 0, 'denied'), step('b.ts', 2, 0, 'failed')]))).toBe(null)
})

test('chipFor: one entry per file, in the order first touched, counts summed', () => {
  const chip = chipFor(turn([step('b.ts', 2, 1), step('a.ts', 1, 0), step('B.ts', 3, 2)]))!
  expect(chip.turn).toBe('t1')
  expect(chip.files.map(f => f.rel)).toEqual(['b.ts', 'a.ts'])
  expect(chip.files[0]).toMatchObject({ add: 5, del: 3 })
  expect(chip.count).toBe(2)
  expect([chip.add, chip.del]).toEqual([6, 3])
})

test('chipFor: steps that were refused or failed are not counted', () => {
  const chip = chipFor(turn([step('a.ts', 2, 0), step('a.ts', 9, 9, 'denied'), step('c.ts', 4, 4, 'failed')]))!
  expect(chip.files.map(f => f.rel)).toEqual(['a.ts'])
  expect([chip.add, chip.del]).toEqual([2, 0])
})

test(`chipFor: past ${CHIP_FILES} files the rest are counted as more`, () => {
  const chip = chipFor(turn(['a', 'b', 'c', 'd', 'e'].map(n => step(`${n}.ts`, 1, 0))))!
  expect(chip.files.length).toBe(CHIP_FILES)
  expect(chip.more).toBe(1)
  expect(chip.count).toBe(5)
})

test('chipText says files and lines', () => {
  expect(chipText(chipFor(turn([step('a.ts', 12, 4), step('b.ts', 0, 0)]))!)).toBe('✎ 2 files · +12 −4')
  expect(chipText(chipFor(turn([step('a.ts', 1, 0)]))!)).toBe('✎ 1 file · +1 −0')
})

test('matchesReply: the answer ends with the drawn block, line endings and edges aside', () => {
  expect(matchesReply('Done.\n\nAll green.', 'All green.')).toBe(true)
  expect(matchesReply('All green.\r\n', '  All green.')).toBe(true)
  expect(matchesReply('All green.', 'Not this.')).toBe(false)
  expect(matchesReply('All green.', '')).toBe(false)
  expect(matchesReply('', 'x')).toBe(false)
  expect(normReply(' a\r\nb ')).toBe('a\nb')
})

test('chipView: a file of the turn opens the turn on its first edit, counted as History counts the turn', () => {
  const t = { ...turn([step('a.ts', 1, 0), step('b.ts', 1, 0), step('a.ts', 1, 0)]), id: 't2' }
  expect(chipView([t], 't2', 'c:/p/b.ts', [])).toEqual({ turn: 't2', file: null, step: 1 })
  // History leaves out the steps on files git ignores, so b.ts is the turn's first step there.
  expect(chipView([t], 't2', 'C:/P/b.ts', ['c:/p/a.ts'])).toEqual({ turn: 't2', file: null, step: 0 })
})

test('chipView: a file git ignores opens on its own, on this turn\'s first edit of it', () => {
  const t1 = { ...turn([step('notes.md', 1, 0)]), id: 't1' }
  const t2 = { ...turn([step('a.ts', 1, 0), step('notes.md', 1, 0), step('notes.md', 1, 0)]), id: 't2' }
  // notes.md has three edits across both turns: t2's first is the second of them.
  expect(chipView([t1, t2], 't2', 'c:/p/notes.md', ['c:/p/notes.md'])).toEqual({ turn: 't2', file: 'c:/p/notes.md', step: 1 })
})
