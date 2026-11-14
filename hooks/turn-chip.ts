// The row under the reply that ends a turn which changed files: how many files and lines, a
// button per file (the first few) and Replay. (A summary under the reply is Replay Theater's idea.)
// The reply is found by its text: the turn's answer ends with the block that closes it.
// No engine calls here.

import type { Chip, ChipFile, Turn } from '../types'

/** Files named on the row; past these, `+N more`. */
export const CHIP_FILES = 4

/** A reply's text as compared: trimmed, line endings `\n`. */
export function normReply(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim()
}

/** True when `text`, a drawn reply block, is how the turn's `answer` ends. Neither may be empty. */
export function matchesReply(answer: string, text: string): boolean {
  const a = normReply(answer)
  const t = normReply(text)
  return a !== '' && t !== '' && a.endsWith(t)
}

/** The chip of a turn: the files its applied steps changed, in the order first touched; null for none. */
export function chipFor(turn: Turn): Chip | null {
  const byPath = new Map<string, ChipFile>()
  for (const s of turn.steps) {
    if (s.status !== 'ok') continue
    const key = s.path.toLowerCase()
    const f = byPath.get(key)
    if (f) { f.add += s.add; f.del += s.del } else byPath.set(key, { path: s.path, rel: s.rel, add: s.add, del: s.del })
  }
  if (byPath.size === 0) return null
  const all = [...byPath.values()]
  return {
    turn: turn.id,
    files: all.slice(0, CHIP_FILES),
    more: Math.max(0, all.length - CHIP_FILES),
    count: all.length,
    add: all.reduce((n, f) => n + f.add, 0),
    del: all.reduce((n, f) => n + f.del, 0),
  }
}

/** `✎ 2 files · +12 −4`. */
export function chipText(chip: Chip): string {
  return `✎ ${chip.count} file${chip.count === 1 ? '' : 's'} · +${chip.add} −${chip.del}`
}
