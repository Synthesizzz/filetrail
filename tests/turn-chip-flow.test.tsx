import { expect, test } from './kit'

import { DONE, START, world } from './world'

const ROOT = 'C:\\work\\demo'
const FILES: Record<string, string> = {
  [`${ROOT}\\src\\a.ts`]: 'one\ntwo\n',
  [`${ROOT}\\src\\b.ts`]: 'x\n',
}
const reply = (text: string, extra: object = {}) => ({ component: 'AssistantMessage', props: { text, isFirstOfReply: false, ...extra } }) as const

/** One turn that edits a.ts twice and b.ts once, then answers `answer`. */
async function editTurn($: any, clock: any, turnId: string, answer: string) {
  await $.turn.start({ turnId, text: `do ${turnId}` } as never)
  await $.tool.call({ tool: 'Edit', file_path: `${ROOT}\\src\\a.ts`, old_string: 'one', new_string: 'ONE' } as never)
  await $.tool.call({ tool: 'Edit', file_path: `${ROOT}\\src\\b.ts`, old_string: 'x', new_string: 'y\nz' } as never)
  await $.tool.call({ tool: 'Edit', file_path: `${ROOT}\\src\\a.ts`, old_string: 'two', new_string: 'TWO' } as never)
  await $.turn.complete({ ...DONE, turnId, answer } as never)
  await clock.advance(1000)
}

async function setup($: any, on: any) {
  const w = world(on, { files: FILES })
  await $.session.start(START)
  await w.clock.settle()
  return w
}

const mount = ($: any, id: string, text: string, extra: object = {}) =>
  $.ui.mount({ plugin: 'filetrail', surface: 'desktop', requestId: id, ...reply(text, extra) })

test('the reply that ends a turn which changed files gets its chip: files and lines, a button per file, Replay', async ($, on) => {
  const { clock } = await setup($, on)
  await editTurn($, clock, 't1', 'Edited both files.\n\nAll done.')
  const ui = await mount($, 'm1', 'All done.')
  expect(await ui.find({ type: 'Text', text: '✎ 2 files · +4 −3' })).toBeDefined()
  const buttons = (await ui.findAll({ type: 'Button' })).map((b: any) => [b.key, b.props?.label])
  expect(buttons).toEqual([['chip-src/a.ts', 'a.ts'], ['chip-src/b.ts', 'b.ts'], ['chip-replay', 'Replay']])
  // The engine's own drawing of the reply stays above the chip.
  expect((await ui.findAll({})).some((el: any) => el.type === 'engine')).toBe(true)
  await ui.unmount()
})

test('a block in the middle of the turn, a summary and a reply of a turn that changed no file get no chip', async ($, on) => {
  const { clock } = await setup($, on)
  await editTurn($, clock, 't1', 'Edited both files.\n\nAll done.')
  await $.turn.start({ turnId: 't2', text: 'just talk' } as never)
  await $.turn.complete({ ...DONE, turnId: 't2', answer: 'Nothing to change.' } as never)
  await clock.advance(1000)
  for (const [id, text, extra] of [['m0', 'Looking at a.ts first.', {}], ['m1', 'All done.', { isSummary: true }], ['m2', 'Nothing to change.', {}]] as const) {
    const ui = await mount($, id, text, extra)
    expect(await ui.find({ key: 'chip-replay' })).toBeUndefined()
    await ui.unmount()
  }
})

test('two turns that end with the same words each give their chip to their own reply', async ($, on) => {
  const { clock } = await setup($, on)
  await editTurn($, clock, 't1', 'Done.')
  await $.turn.start({ turnId: 't2', text: 'again' } as never)
  await $.tool.call({ tool: 'Edit', file_path: `${ROOT}\\src\\b.ts`, old_string: 'y', new_string: 'w' } as never)
  await $.turn.complete({ ...DONE, turnId: 't2', answer: 'Done.' } as never)
  await clock.advance(1000)
  // The newest reply is drawn first, as the transcript's bottom is.
  const second = await mount($, 'm2', 'Done.')
  const first = await mount($, 'm1', 'Done.')
  expect(await second.find({ type: 'Text', text: '✎ 1 file · +1 −1' })).toBeDefined()
  expect(await first.find({ type: 'Text', text: '✎ 2 files · +4 −3' })).toBeDefined()
  // Drawn again (a scroll), each keeps its own.
  await second.unmount()
  const again = await mount($, 'm2', 'Done.')
  expect(await again.find({ type: 'Text', text: '✎ 1 file · +1 −1' })).toBeDefined()
  await again.unmount()
  await first.unmount()
})

test('pressing a file opens the turn in History on that file\'s first edit', async ($, on) => {
  const { clock, opens, states } = await setup($, on)
  await editTurn($, clock, 't1', 'All done.')
  const ui = await mount($, 'm1', 'All done.')
  await ui.press({ key: 'chip-src/b.ts' })
  await clock.settle()
  await ui.unmount()
  expect(opens.some((o: any) => o.id === 'filetrail')).toBe(true)
  expect(states.tab?.at(-1)).toBe('history')
  expect(states.view?.at(-1)).toMatchObject({ file: null, step: 1 })
})

test('a reply that names a file with a line and ends a turn gets its links and its chip', async ($, on) => {
  const { clock } = await setup($, on)
  await editTurn($, clock, 't1', 'See src/a.ts:1 for the change.')
  const ui = await mount($, 'm1', 'See src/a.ts:1 for the change.')
  const keys = (await ui.findAll({ type: 'Button' })).map((b: any) => b.key)
  expect(keys).toEqual(['ref-src/a.ts:1', 'chip-src/a.ts', 'chip-src/b.ts', 'chip-replay'])
  await ui.unmount()
})

test('pressing a file git ignores opens that file in History, and the files after it keep their place', async ($, on) => {
  const w = world(on, { files: FILES, git: { top: 'C:/work/demo', status: '', numstat: '', ignored: 'src/a.ts\n' } } as any)
  await $.session.start(START)
  await w.clock.settle()
  await editTurn($, w.clock, 't1', 'All done.')
  const ui = await mount($, 'm1', 'All done.')
  // History shows t1 without a.ts, so b.ts is its first step.
  await ui.press({ key: 'chip-src/b.ts' })
  await w.clock.settle()
  expect(w.states.view?.at(-1)).toMatchObject({ file: null, step: 0 })
  // a.ts is not in the turn as History shows it: it opens on its own, on t1's first edit of it.
  await ui.press({ key: 'chip-src/a.ts' })
  await w.clock.settle()
  const last = w.states.view?.at(-1) as any
  expect(last).toMatchObject({ turn: 't1', step: 0 })
  expect(String(last?.file).toLowerCase().split(String.fromCharCode(92)).join('/')).toBe('c:/work/demo/src/a.ts')
  await ui.unmount()
})
