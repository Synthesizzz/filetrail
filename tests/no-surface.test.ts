import { expect, test } from './kit'

import { START, world } from './world'

const PHONE = { surface: 'desktop', clientId: 'desktop:default' } as const

// After /reload-plugins the desktop starts the session again before it attaches,
// so the pane's open is refused with no-surface; the pane opens once one attaches.
test('a session that starts with no surface opens the pane when one attaches', async ($, on) => {
  let attached = false
  const w = world(on, { noSurface: () => !attached })
  const opens = w.opens
  await $.session.start(START)
  await w.clock.settle()
  expect(opens).toEqual([])
  expect(w.logs.some(l => l.includes('no-surface'))).toBe(false)

  attached = true
  await $.session.attach(PHONE as any)
  await w.clock.settle()
  expect(opens).toEqual([{ id: 'filetrail', title: 'Trail: demo' }])

  // A second client joining later does not open the pane again.
  await $.session.attach({ surface: 'mobile', clientId: 'mobile:1' } as any)
  await w.clock.settle()
  expect(opens.length).toBe(1)
})

test('a session that starts with a surface opens the pane at once and not again on attach', async ($, on) => {
  const w = world(on)
  await $.session.start(START)
  await w.clock.settle()
  expect(w.opens).toEqual([{ id: 'filetrail', title: 'Trail: demo' }])
  await $.session.attach(PHONE as any)
  await w.clock.settle()
  expect(w.opens.length).toBe(1)
})
