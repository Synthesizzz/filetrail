// Copies of a file's text before a turn first edited it, kept as git blobs (`git hash-object -w`),
// so History can put the file back as it was. Only the blob's id is kept in the turn: the store
// stays small. A blob no ref holds is pruned by git gc after a while (about two weeks by default),
// so an old turn may have lost its copy; reading it then fails and says so.

import type { EngineInterface } from 'claude-code'

import type { Step, Turn } from '../types'

/** How long a git call for a copy may take. */
export const BLOB_MS = 10_000

/** A text as compared after a turn: line endings `\n`, so a CRLF file is not taken for changed. */
export function hashText(text: string): string {
  const t = text.replace(/\r\n?/g, '\n')
  let h = 0x811c9dc5
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `${t.length}:${h.toString(16)}`
}

/** Keys of `snaps` and `after`: the path, lower-cased. */
export const snapKey = (path: string) => path.toLowerCase()

/** A restore asked for and held: the turn and file, what the person must know, and whether it can go on. */
export type RestoreHold = { turn: string; key: string; kind: 'confirm' | 'gone'; note: string }

/**
 * What History offers for a step's file: nothing (no copy, a brought turn, Claude at work), that
 * the turn made the file, the button, or a held restore's note (Restore anyway, or why it cannot).
 */
export type RestoreState =
  | { kind: 'none' }
  | { kind: 'created' }
  | { kind: 'ready' }
  | { kind: 'confirm'; note: string }
  | { kind: 'gone'; note: string }

export function restoreStateOf(step: Step, turn: Turn, held: RestoreHold | null, busy: boolean): RestoreState {
  if (turn.from || busy || !turn.snaps) return { kind: 'none' }
  const key = snapKey(step.path)
  // A file whose every edit was refused or failed is as it was: nothing to put back.
  if (!(key in turn.snaps) || !turn.steps.some(s => s.status === 'ok' && snapKey(s.path) === key)) return { kind: 'none' }
  const sha = turn.snaps[key]
  if (sha === null) return { kind: 'created' }
  if (!sha) return { kind: 'none' }
  if (held && held.turn === turn.id && held.key === key) return { kind: held.kind, note: held.note }
  return { kind: 'ready' }
}

/**
 * Why a file is not as the turn left it: a later turn of this History edited it, it is gone, or
 * something else changed it (the person, git, a tool). Null when it is as the turn left it.
 */
export function changedAfter(turns: readonly Turn[], turn: Turn, path: string, current: string | null): string | null {
  const key = snapKey(path)
  const left = turn.after?.[key]
  if (current !== null && left !== undefined && hashText(current) === left) return null
  if (current === null) return 'The file is gone since this turn.'
  const at = turns.findIndex(t => t.id === turn.id)
  const later = turns.slice(at + 1).some(t => !t.from && t.steps.some(s => s.status === 'ok' && snapKey(s.path) === key))
  return later ? 'A later turn edited this file since.' : 'This file changed outside Claude since this turn.'
}

/** Keeps `text` as a blob in the repo at `cwd`; its id, or null when git could not. */
export async function saveBlob($: EngineInterface, text: string, cwd: string): Promise<string | null> {
  const ran = await $.process.run(['git', 'hash-object', '-w', '--no-filters', '--stdin'], { cwd, stdin: text, timeoutMs: BLOB_MS }).catch(() => null)
  const id = ran && ran.exitCode === 0 ? ran.stdout.trim() : ''
  return /^[0-9a-f]{40,64}$/.test(id) ? id : null
}

/** The text of the blob `id` in the repo at `cwd`, or null when git no longer has it (or could not say all of it). */
export async function readBlob($: EngineInterface, id: string, cwd: string): Promise<string | null> {
  const ran = await $.process.run(['git', 'cat-file', 'blob', id], { cwd, timeoutMs: BLOB_MS }).catch(() => null)
  if (!ran || ran.exitCode !== 0 || ran.isStdoutTruncated) return null
  return ran.stdout
}
