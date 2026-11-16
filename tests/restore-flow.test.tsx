import { expect, test } from './kit'

import type { Turn } from '../types'
import { DONE, KEY, PANE, START, world } from './world'

const ROOT = 'C:\\work\\demo'
const A = `${ROOT}\\src\\a.ts`
const GIT = { top: 'C:/work/demo', status: '', numstat: '' }

async function setup($: any, on: any, files: Record<string, string>, git: object | null = GIT) {
  // The prompt as it reaches the engine beneath the mod, with the context lines the mod added.
  const prompts: { text: string; context: readonly string[] }[] = []
  on('prompt.submit', (_$: any, e: any) => {
    prompts.push({ text: e.text, context: e.context ?? [] })
    return { text: e.text, ...(e.context ? { context: e.context } : {}) }
  })
  const w = world(on, { files, ...(git ? { git } : {}) } as any)
  await $.session.start(START)
  await w.clock.settle()
  return { ...w, prompts, kept: w.blobs, lose: () => w.blobs.clear() }
}

/** Whether a drawn Text holds `part`. */
const shows = async (ui: any, part: string) => (await ui.findAll({ type: 'Text' })).some((t: any) => String(t.text ?? '').includes(part))

/** A turn that edits a.ts (the mock tool leaves the file's text as it was) and creates new.ts. */
async function editTurn($: any, clock: any, files?: Record<string, string>) {
  await $.turn.start({ turnId: 't1', text: 'make it B' } as never)
  await $.tool.call({ tool: 'Edit', file_path: A, old_string: 'A', new_string: 'B' } as never)
  // The mock tool writes nothing: the disk takes the turn's text here, so the last edit leaves it so.
  if (files) files[A] = 'B\ny\n'
  await $.tool.call({ tool: 'Edit', file_path: A, old_string: 'x', new_string: 'y' } as never)
  await $.tool.call({ tool: 'Write', file_path: `${ROOT}\\src\\new.ts`, content: 'n\n' } as never)
  await $.turn.complete({ ...DONE, turnId: 't1', answer: 'Done.' } as never)
  await clock.advance(1000)
}

const lastSaved = (history: Turn[][]) => history.at(-1)!

const TYPED = { origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } } as const

/** The pane on History, the latest turn's first step on show (as /trail replay leaves it). */
async function pane($: any, clock: any) {
  // Replay waits a moment for the band to let go of the keys: the test clock has to move.
  const ran = $.command.run({ ...TYPED, command: 'trail', args: 'replay' })
  await clock.advance(500)
  await ran
  return $.ui.mount({ plugin: 'filetrail', surface: 'desktop', ...PANE })
}

test('a turn keeps a copy of each file before its first edit: a blob id, null for a file it made', async ($, on) => {
  const files = { [A]: 'A\nx\n' }
  const { clock, history, kept } = await setup($, on, files)
  await editTurn($, clock)
  const turn = lastSaved(history).at(-1)!
  const snaps = turn.snaps!
  expect(Object.keys(snaps).sort()).toEqual(['c:/work/demo/src/a.ts', 'c:/work/demo/src/new.ts'])
  // One copy for a.ts though it was edited twice: the text before the turn.
  expect(kept.get(snaps['c:/work/demo/src/a.ts']!)).toBe('A\nx\n')
  expect(snaps['c:/work/demo/src/new.ts']).toBe(null)
  expect(turn.after?.['c:/work/demo/src/a.ts']).toBeDefined()
})

test('outside a repo no copy is kept, and History offers no Restore', async ($, on) => {
  const { clock, history } = await setup($, on, { [A]: 'A\nx\n' }, null)
  await editTurn($, clock)
  expect(lastSaved(history).at(-1)!.snaps).toBeUndefined()
  const ui = await pane($, clock)
  expect(await ui.find({ key: 'view-file' })).toBeDefined()
  expect(await ui.find({ key: 'restore' })).toBeUndefined()
  await ui.unmount()
})

test('Restore puts the file back, keeps what it replaced in a "restored by you" turn, and tells Claude on the next prompt', async ($, on) => {
  const files = { [A]: 'A\nx\n' }
  const { clock, history, writes, toasts, prompts, kept } = await setup($, on, files)
  await editTurn($, clock, files)
  const ui = await pane($, clock)
  await ui.press({ key: 'restore' })
  await clock.settle()
  expect(writes['C:/work/demo/src/a.ts']).toBe('A\nx\n')
  const back = lastSaved(history).at(-1)!
  expect(back.prompt).toBe('restored by you')
  expect(back.steps.map(s => [s.tool, s.rel, s.add, s.del])).toEqual([['Restore', 'src/a.ts', 2, 2]])
  // The text it replaced is kept, so the restore can be undone.
  expect(kept.get(back.snaps!['c:/work/demo/src/a.ts']!)).toBe('B\ny\n')
  expect(toasts.some(t => t.includes('src/a.ts restored'))).toBe(true)
  await ui.unmount()
  await $.prompt.submit({ text: 'go on' } as never)
  expect(prompts.at(-1)!.context.some(c => c.includes('src/a.ts was restored') && c.includes('make it B'))).toBe(true)
  // Said once.
  await $.prompt.submit({ text: 'and again' } as never)
  expect(prompts.at(-1)!.context.some(c => c.includes('was restored'))).toBe(false)
})

test('a file changed since the turn asks first: the note says why, Restore anyway goes on', async ($, on) => {
  const files = { [A]: 'A\nx\n' }
  const { clock, writes } = await setup($, on, files)
  await editTurn($, clock)
  files[A] = 'changed by hand\n'
  const ui = await pane($, clock)
  await ui.press({ key: 'restore' })
  await clock.settle()
  expect(writes['C:/work/demo/src/a.ts']).toBeUndefined()
  expect(await shows(ui, 'This file changed outside Claude since this turn.')).toBe(true)
  await ui.press({ key: 'restore-anyway' })
  await clock.settle()
  expect(writes['C:/work/demo/src/a.ts']).toBe('A\nx\n')
  await ui.unmount()
})

test('a copy git no longer keeps says so and writes nothing', async ($, on) => {
  const files = { [A]: 'A\nx\n' }
  const { clock, writes, lose } = await setup($, on, files)
  await editTurn($, clock)
  lose()
  const ui = await pane($, clock)
  await ui.press({ key: 'restore' })
  await clock.settle()
  expect(writes['C:/work/demo/src/a.ts']).toBeUndefined()
  expect(await shows(ui, 'Git no longer keeps the copy')).toBe(true)
  await ui.unmount()
})

test('a file the turn created offers no Restore but says it was created', async ($, on) => {
  const files = { [A]: 'A\nx\n' }
  const { clock } = await setup($, on, files)
  await editTurn($, clock)
  const ui = await pane($, clock)
  // The third step is new.ts.
  await ui.press({ key: 'cell-2' })
  await clock.settle()
  expect(await ui.find({ key: 'restore' })).toBeUndefined()
  expect(await shows(ui, 'Created in this turn')).toBe(true)
  await ui.unmount()
})

test('a stored turn from before this version (no copies) shows History as it did', async ($, on) => {
  const old: Turn = { id: 't0', at: 1, prompt: 'old', steps: [{ id: 's', path: 'C:/work/demo/src/a.ts', rel: 'src/a.ts', tool: 'Edit', note: '', status: 'ok', line: 1, add: 1, del: 1, diff: [], at: 1 }] }
  const w = world(on, { files: { [A]: 'A\n' }, git: GIT, stored: { [KEY]: [old] } } as any)
  await $.session.start(START)
  await w.clock.settle()
  const ui = await pane($, w.clock)
  expect(await ui.find({ key: 'restore' })).toBeUndefined()
  await ui.unmount()
})
