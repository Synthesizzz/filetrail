import { expect, test } from './kit'

import type { Step, Turn } from '../types'
import { restoreStep } from '../hooks/history'
import { changedAfter, hashText, restoreStateOf } from '../hooks/snapshots'

const ROOT = 'C:/work/demo'
const step = (path: string, status: Step['status'] = 'ok'): Step =>
  ({ id: 's', path: `${ROOT}/${path}`, rel: path, tool: 'Edit', note: '', status, line: 1, add: 1, del: 1, diff: [], at: 1 })
const SHA = 'a'.repeat(40)

test('hashText takes CRLF and LF text for the same', () => {
  expect(hashText('a\r\nb\r\n')).toBe(hashText('a\nb\n'))
  expect(hashText('a\nb\n')).not.toBe(hashText('a\nc\n'))
})

test('restoreStateOf: the button when a copy is kept, nothing without one, and created files say so', () => {
  const s = step('src/a.ts')
  const turn: Turn = { id: 't1', at: 1, prompt: 'p', steps: [s, step('src/new.ts'), step('src/x.ts')], snaps: { 'c:/work/demo/src/a.ts': SHA, 'c:/work/demo/src/new.ts': null, 'c:/work/demo/src/x.ts': '' } }
  expect(restoreStateOf(s, turn, null, false)).toEqual({ kind: 'ready' })
  expect(restoreStateOf(step('src/new.ts'), turn, null, false)).toEqual({ kind: 'created' })
  // '' : git could not keep a copy.
  expect(restoreStateOf(step('src/x.ts'), turn, null, false)).toEqual({ kind: 'none' })
  expect(restoreStateOf(step('src/other.ts'), turn, null, false)).toEqual({ kind: 'none' })
  expect(restoreStateOf(s, { ...turn, snaps: undefined }, null, false)).toEqual({ kind: 'none' })
  // Every edit of the file refused: it is as it was.
  const refused = step('src/a.ts', 'denied')
  expect(restoreStateOf(refused, { ...turn, steps: [refused] }, null, false)).toEqual({ kind: 'none' })
})

test('restoreStateOf: nothing while Claude works or on a brought turn; a held restore shows its note', () => {
  const s = step('src/a.ts')
  const turn: Turn = { id: 't1', at: 1, prompt: 'p', steps: [s], snaps: { 'c:/work/demo/src/a.ts': SHA } }
  expect(restoreStateOf(s, turn, null, true)).toEqual({ kind: 'none' })
  expect(restoreStateOf(s, { ...turn, from: 'D:/other' }, null, false)).toEqual({ kind: 'none' })
  const held = { turn: 't1', key: 'c:/work/demo/src/a.ts', kind: 'confirm' as const, note: 'changed' }
  expect(restoreStateOf(s, turn, held, false)).toEqual({ kind: 'confirm', note: 'changed' })
  expect(restoreStateOf(s, { ...turn, id: 't2' }, held, false)).toEqual({ kind: 'ready' })
})

test('changedAfter: null when the file is as the turn left it, CRLF or not; else who changed it', () => {
  const t1: Turn = { id: 't1', at: 1, prompt: 'p', steps: [step('src/a.ts')], after: { 'c:/work/demo/src/a.ts': hashText('new\n') } }
  const t2: Turn = { id: 't2', at: 2, prompt: 'q', steps: [step('src/a.ts')] }
  const t3: Turn = { id: 't3', at: 3, prompt: 'r', steps: [step('src/a.ts', 'denied')] }
  expect(changedAfter([t1], t1, `${ROOT}/src/a.ts`, 'new\r\n')).toBe(null)
  expect(changedAfter([t1, t2], t1, `${ROOT}/src/a.ts`, 'newer\n')).toBe('A later turn edited this file since.')
  expect(changedAfter([t1, t3], t1, `${ROOT}/src/a.ts`, 'newer\n')).toBe('This file changed outside Claude since this turn.')
  expect(changedAfter([t1], t1, `${ROOT}/src/a.ts`, null)).toBe('The file is gone since this turn.')
  // No hash kept (an older version of the mod): it cannot say, so it asks.
  expect(changedAfter([t1], { ...t1, after: undefined }, `${ROOT}/src/a.ts`, 'new\n')).toBe('This file changed outside Claude since this turn.')
})

test('restoreStep is a Restore step from the text replaced to the text put back', () => {
  const s = restoreStep(`${ROOT}/src/a.ts`, ROOT, 'B\n', 'A\n', 'make it B', 5, 'r1')
  expect(s).toMatchObject({ tool: 'Restore', rel: 'src/a.ts', status: 'ok', add: 1, del: 1, note: 'restored to before "make it B"' })
  expect(restoreStep(`${ROOT}/src/a.ts`, ROOT, null, 'A\n', 'p', 5, 'r2')).toMatchObject({ add: 1, del: 0 })
})
