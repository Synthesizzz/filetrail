// The History tab: a timeline of turns, one turn's steps, or one file's steps
// across turns, each step drawn as a diff with Prev and Next.

import type { EngineInterface } from 'claude-code'

import type { Blocked, Brought, DiffLine, HistoryView, Step, Turn } from '../types'
import { KIND_LABEL } from './blocked'
import { EDIT_TOOLS } from './history'
import type { Elsewhere } from './history'
import type { RestoreState } from './snapshots'
import { formatBytes } from './image'
import { SELECTED_BG, TONE_SHIMMER } from './files-view'
import { clip, clipCells, clockOf, dayLabel, formatAt, gapMinutes, gapText, keepIndent, NARROW_COLUMNS, NBSP, splitPath, WIDE_COLUMNS, wrapLines } from './paths'

export { dayLabel, formatAt }
import { NO_SVG } from './octicons'
import { rowPresses } from './presses'
import type { RowProps, Seg } from './row'

/** A saved turn's time: a blue that reads on light and dark backgrounds alike. */
export const TIME_COLOR = '#60a5fa'

type Els = ReturnType<EngineInterface['ui']['resolve']>

export const TIMELINE: HistoryView = { turn: null, file: null, step: 0 }

export function summarize(turn: Turn): { files: number; edits: number; add: number; del: number; problems: number } {
  let add = 0
  let del = 0
  let problems = 0
  for (const s of turn.steps) {
    add += s.add
    del += s.del
    if (s.status === 'denied' || s.status === 'failed') problems++
  }
  return { files: new Set(turn.steps.map(s => s.path.toLowerCase())).size, edits: turn.steps.length, add, del, problems }
}

/** Files a turn's summary names before it only counts them. */
export const NAMED_FILES = 2

/**
 * What a turn's summary says it touched: the files' names, in the order first edited,
 * up to NAMED_FILES of them (seen live: "1 file" told nothing until the turn was opened),
 * else how many.
 */
export function filesText(turn: Turn): string {
  const names: string[] = []
  const seen = new Set<string>()
  for (const s of turn.steps) {
    const k = s.path.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    names.push(splitPath(s.rel).name)
  }
  return names.length <= NAMED_FILES ? names.join(' · ') : `${names.length} files`
}

/** Calls of a turn that were blocked, an Edit apart: a refused Edit is already counted as not applied. */
export function blockedCount(turn: Turn): number {
  return (turn.blocked ?? []).filter(b => !EDIT_TOOLS.has(b.tool)).length
}

export function summaryText(turn: Turn): string {
  const s = summarize(turn)
  const n = blockedCount(turn)
  if (!turn.steps.length && n) return `no file edits · ${n} blocked`
  const parts = [filesText(turn), `${s.edits} edit${s.edits === 1 ? '' : 's'}`, `+${s.add} -${s.del}`]
  if (s.problems) parts.push(`${s.problems} not applied`)
  if (n) parts.push(`${n} blocked`)
  return parts.join(' · ')
}

/**
 * Turns as History shows them: steps on files git ignores (a notes file, a build output)
 * left out, and turns left with none, counted in `hidden` (seen live: most turns of a
 * session were one line of a local notes file, burying the edits that matter).
 */
export function withoutIgnored(turns: readonly Turn[], ignored: readonly string[]): { turns: Turn[]; hidden: number } {
  if (!ignored.length) return { turns: [...turns], hidden: 0 }
  const skip = new Set(ignored)
  let hidden = 0
  const kept: Turn[] = []
  for (const t of turns) {
    const steps = t.steps.filter(s => !skip.has(s.path.toLowerCase()))
    // A turn left with blocked calls alone is still worth a line: a refused call is not a file.
    if (!steps.length && !t.blocked?.length) { hidden++; continue }
    kept.push(steps.length === t.steps.length ? t : { ...t, steps })
  }
  return { turns: kept, hidden }
}

export type Placed = { step: Step; turn: Turn }

/** The steps on show for a view: one turn's, or one file's across every turn, oldest first. */
export function stepsOf(turns: readonly Turn[], view: HistoryView): Placed[] {
  if (view.file !== null) {
    const want = view.file.toLowerCase()
    return turns.flatMap(turn => turn.steps.filter(s => s.path.toLowerCase() === want).map(step => ({ step, turn })))
  }
  const turn = turns.find(t => t.id === view.turn)
  return turn ? turn.steps.map(step => ({ step, turn })) : []
}

/** Line numbers beside each diff line: old numbers for kept and removed lines, new ones for added. */
export function gutter(diff: readonly DiffLine[], start: number | null): string[] {
  if (start === null) return diff.map(() => '')
  let oldNo = start
  let newNo = start
  let known = true
  return diff.map(l => {
    if (l.op === '~') { known = false; return '' }
    if (!known) return ''
    if (l.op === ' ') { newNo++; return String(oldNo++) }
    if (l.op === '-') return String(oldNo++)
    return String(newNo++)
  })
}

/** '' for an applied step; a step with no answer yet is still running while its turn is live. */
export function statusLabel(step: Step, isLive = false): string {
  if (step.status === 'ok') return ''
  if (step.status === 'pending') return isLive ? 'running…' : 'no answer'
  return step.status
}

/** A turn's title: "Now" while it runs, its time once saved. */
export function turnTitle(turn: Turn, now: number, liveId: string | null): string {
  return `${turn.id === liveId ? 'Now' : formatAt(turn.at, now)}  ${turn.prompt || '(no prompt)'}`
}

/** Diff lines a step shows before Show all; a longer diff folds there (Replay Theater kept 12). */
export const FOLD_LINES = 20

/**
 * One diff line as drawn: the gutter and mark in non-breaking spaces so they keep
 * their columns, the code with its indentation kept but free to wrap at single spaces.
 * (Every space non-breaking cut long lines off in a narrow dock; plain spaces lose
 * the indentation, which the desktop collapses.)
 */
export function diffLineText(l: DiffLine, num: string, gutterWidth: number): string {
  const mark = l.op === '~' ? ' ' : l.op
  const prefix = `${gutterWidth ? num.padStart(gutterWidth) + ' ' : ''}${mark} `.replace(/ /g, NBSP)
  return prefix + keepIndent(l.t)
}

/**
 * One diff line split in two columns: the left holds the number and the mark in
 * non-breaking spaces (the same width on every row of a diff, `width` cells), the
 * code its indentation kept. A line that wraps then sits under its own first line.
 */
export function diffParts(l: DiffLine, num: string, gutterWidth: number): { left: string; code: string; width: number } {
  const mark = l.op === '~' ? ' ' : l.op
  const left = `${gutterWidth ? num.padStart(gutterWidth) + ' ' : ''}${mark}`.replace(/ /g, NBSP)
  return { left, code: keepIndent(l.t), width: left.length }
}

/** An added row's fill: a faint green; a removed row's, a faint red. Desktop only: the terminal paints a translucent fill opaque. */
export const ADD_BG = '#22c55e24'
export const DEL_BG = '#ef444424'

function diffRows(els: Els, step: Step, max = Infinity) {
  const { Box, Text } = els
  // The desktop only: the terminal draws a translucent fill opaque (its table is marked in NO_SVG).
  const tinted = 'Client' in els && !!els.Client && !NO_SVG.has(els)
  if (!step.diff.length) return [<Text key="diff-none" dimColor>  (no line changes)</Text>]
  const nums = gutter(step.diff, step.line)
  const w = Math.max(0, ...nums.map(n => n.length))
  return step.diff.slice(0, max).map((l, k) => {
    const color = l.op === '+' ? 'success' : l.op === '-' ? 'error' : undefined
    const dim = l.op === ' ' || l.op === '~'
    const tint = tinted ? (l.op === '+' ? ADD_BG : l.op === '-' ? DEL_BG : undefined) : undefined
    const part = diffParts(l, nums[k]!, w)
    return (
      <Box key={`diff-row-${k}`} flexDirection="row" gap={1} {...(tint ? { backgroundColor: tint } : {})}>
        <Box key={`diff-gutter-${k}`} width={part.width} flexShrink={0}>
          <Text mono dimColor={dim} {...(color ? { color } : {})}>{part.left}</Text>
        </Box>
        <Box key={`diff-code-${k}`} flexGrow={1} flexShrink={1} minWidth={0}>
          <Text mono wrap="wrap" dimColor={dim} {...(color ? { color } : {})}>{part.code}</Text>
        </Box>
      </Box>
    )
  })
}

export type HistoryActions = {
  set: (v: HistoryView) => void
  /** Shows a path in the Files tab, selected; `rel` given for a brought step, whose file may be in this folder at that path. */
  reveal: (path: string, rel?: string) => void
  /** Shows the file in the pane, at the page holding a line; `rel` as for reveal. */
  view: (path: string, line: number | null, rel?: string) => void
  /** Quotes a step into the prompt box for the person to ask about. */
  ask: (step: Step, turn: Turn) => void
  /** Writes the project's whole history to a Markdown file. */
  exportAll: () => void
  /** Closes the pane. */
  close: () => void
  /** Shows another folder's History here, by its store key. */
  bring?: (key: string) => void
  /** Keeps the brought History in this folder. */
  keep?: () => void
  /** Takes the brought History back off. */
  unbring?: () => void
  /** What the step's file offers to restore (see RestoreState); absent: nothing. */
  restoreOf?: (step: Step, turn: Turn) => RestoreState
  /** Puts the step's file back as it was before its turn; `sure` goes on past a file changed since. */
  restore?: (step: Step, turn: Turn, sure: boolean) => void
}

/** How History fits the pane: narrow (filename-first, shorter titles), normal, or wide (list and diff side by side). */
export type Layout = { width: number; narrow: boolean; wide: boolean }

export function layoutFor(width: number): Layout {
  return { width, narrow: width < NARROW_COLUMNS, wide: width >= WIDE_COLUMNS }
}

type ListOptions = { selected: string | null; width: number; narrow: boolean; elsewhere?: readonly Elsewhere[]; brought?: Brought | null }

/** Folders shown by name under an empty History; the rest are counted. */
export const ELSEWHERE_SHOWN = 3

/** The last folder of a path, for a short label. */
function lastPart(path: string): string {
  const parts = path.split('/').filter(Boolean)
  return parts[parts.length - 1] ?? path
}

/**
 * Under an empty History: the other folders whose history is kept, so a new worktree or a
 * moved folder does not read as history lost. History is kept per folder path.
 */
export function elsewhereText(list: readonly Elsewhere[], now: number): string[] {
  if (!list.length) return []
  const head = `History is kept per folder. ${list.length} other folder${list.length === 1 ? ' has' : 's have'} some:`
  const rows = list.slice(0, ELSEWHERE_SHOWN).map(e => `· ${lastPart(e.path)}  ${formatAt(e.used, now)}  ${formatBytes(e.bytes)}  ${e.path}`)
  const more = list.length > ELSEWHERE_SHOWN ? [`and ${list.length - ELSEWHERE_SHOWN} more`] : []
  return [head, ...rows, ...more]
}

function elsewhereLines(els: Els, list: readonly Elsewhere[], now: number, bring?: (key: string) => void) {
  const lines = elsewhereText(list, now)
  if (!lines.length) return null
  const { Box, Text, Button } = els
  // Each named folder gets a Bring button: its History shows here, nothing is copied.
  return (
    <Box key="elsewhere" flexDirection="column" marginTop={1}>
      {lines.map((l, i) => {
        const e = i >= 1 && i <= ELSEWHERE_SHOWN ? list[i - 1] : undefined
        return e?.key && bring
          ? (
            <Box key={`elsewhere-${i}`} flexDirection="row" gap={1}>
              <Button key={`bring-${i - 1}`} label="Bring" dimColor onPress={() => bring(e.key!)} />
              <Text dimColor wrap="truncate-end">{l}</Text>
            </Box>
          )
          : <Text key={`elsewhere-${i}`} dimColor wrap="truncate-end">{l}</Text>
      })}
    </Box>
  )
}

/** Over History while another folder's turns are on show: how many, from where, and Keep or Undo. */
function broughtStrip(els: Els, shown: Brought | null | undefined, actions: HistoryActions) {
  if (!shown || shown.kept || !shown.turns.length) return null
  const { Box, Text, Button } = els
  const n = shown.turns.length
  return (
    <Box key="brought" flexDirection="row" flexWrap="wrap" gap={1} marginBottom={1}>
      <Text color="claude">{`↪ ${n} turn${n === 1 ? '' : 's'} from ${lastPart(shown.from)}`}</Text>
      {actions.keep ? <Button key="bring-keep" label="Keep" dimColor onPress={() => actions.keep!()} /> : null}
      {actions.unbring ? <Button key="bring-undo" label="Undo" dimColor onPress={() => actions.unbring!()} /> : null}
    </Box>
  )
}

/**
 * A turn's title as coloured runs: the marker when selected, the time in blue (or
 * "Now", shimmering as a write does, while it runs), then the prompt, cut to `budget`
 * characters in all.
 */
export function titleSegs(turn: Turn, now: number, liveId: string | null, selected: boolean, budget: number): Seg[] {
  const isLive = turn.id === liveId
  // The day is the header above the turn: the row has the clock alone.
  const when = isLive ? 'Now' : clockOf(turn.at)
  const segs: Seg[] = []
  if (selected) segs.push({ t: '› ', c: 'claude', b: true })
  segs.push(isLive ? { t: when, c: 'claude', b: true, sh: TONE_SHIMMER.write } : { t: when, c: TIME_COLOR })
  const lead = segs.reduce((n, s) => n + s.t.length, 0) + 2
  segs.push({ t: NBSP + NBSP + clipCells(turn.prompt || '(no prompt)', Math.max(8, budget - lead)), ...(isLive || selected ? { b: true } : {}) })
  return segs
}

/** The dot of a turn, smallest to largest: no edit, 1 to 2, 3 to 9, 10 or more. */
export const DOT_GLYPHS = ['·', '•', '●', '⬤'] as const

/** The colour of a turn with no edit: a grey that reads on light and dark backgrounds alike. */
export const QUIET_COLOR = '#6b7280'

/**
 * A turn's dot on the spine: its size by the edits the turn made, its colour by how it
 * ended: Claude's orange while it runs, red when an edit was not applied, orange when
 * a call was blocked, green when every edit went through, grey when it touched no file.
 */
export function dotOf(turn: Turn, isLive: boolean): { glyph: string; color: string; level: 0 | 1 | 2 | 3 } {
  const n = turn.steps.length
  const level = n >= 10 ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0
  const blocked = blockedCount(turn)
  const color = isLive
    ? 'claude'
    : summarize(turn).problems ? 'error' : blocked ? 'warning' : n ? 'success' : QUIET_COLOR
  return { glyph: DOT_GLYPHS[level], color, level }
}

export type DayTotals = { label: string; turns: number; add: number; del: number }

/** What each day on show holds, in the order the days first come in `turns`: its turns and the lines they added and removed. */
export function dayTotals(turns: readonly Turn[], now: number): DayTotals[] {
  const days = new Map<string, DayTotals>()
  for (const t of turns) {
    const label = dayLabel(t.at, now)
    const day = days.get(label) ?? { label, turns: 0, add: 0, del: 0 }
    const s = summarize(t)
    day.turns++
    day.add += s.add
    day.del += s.del
    days.set(label, day)
  }
  return [...days.values()]
}

/** Columns the spine takes beside the text: the dot's and the space after it. */
export const SPINE_COLUMNS = 2

/** The bars under a dot for a row `lines` lines high; one more reaches the next row's dot, when another row follows. */
export function railBars(lines: number, joins: boolean): string {
  return Array.from({ length: Math.max(0, lines - 1) + (joins ? 1 : 0) }, () => '│').join('\n')
}

/** A turn's summary as coloured runs: counts dim, lines added green, removed red, edits not applied yellow. */
function summaryLine(els: Els, turn: Turn, isLive: boolean) {
  const { Text } = els
  const s = summarize(turn)
  const n = blockedCount(turn)
  if (!turn.steps.length && n) {
    return (
      <Text wrap="wrap">
        {isLive ? <Text color="claude">working · </Text> : null}
        <Text dimColor>no file edits · </Text>
        <Text color="warning">{`${n} blocked`}</Text>
      </Text>
    )
  }
  return (
    <Text wrap="wrap">
      {isLive ? <Text color="claude">working · </Text> : null}
      {turn.from ? <Text dimColor>{`↪ ${lastPart(turn.from)} · `}</Text> : null}
      <Text dimColor>{`${filesText(turn)} · ${s.edits} edit${s.edits === 1 ? '' : 's'} · `}</Text>
      <Text color="success">{`+${s.add}`}</Text>
      <Text dimColor> </Text>
      <Text color="error">{`-${s.del}`}</Text>
      {s.problems ? <Text color="warning">{` · ${s.problems} not applied`}</Text> : null}
      {n ? <Text color="warning">{` · ${n} blocked`}</Text> : null}
    </Text>
  )
}

function timeline(els: Els, turns: readonly Turn[], actions: HistoryActions, now: number, liveId: string | null, opts: ListOptions, hidden = 0) {
  const { Box, Text, Button } = els
  const Client = 'Client' in els ? els.Client : undefined
  const { set } = actions
  const saved = turns.filter(t => t.id !== liveId).length
  // The text sits beside the spine, so it has that much less of the column; a title gets two of its lines at most.
  const room = Math.max(8, opts.width - SPINE_COLUMNS)
  const budget = Math.max(24, room * 2 - 4)
  const title = (turn: Turn) => clipCells(turnTitle(turn, now, liveId), budget)
  const totals = new Map(dayTotals(turns, now).map(d => [d.label, d]))
  const newest = [...turns].reverse()
  if (!turns.length) {
    return (
      <Box key="timeline" flexDirection="column">
        <Text dimColor>No edits recorded yet.</Text>
        <Text dimColor>Edits Claude makes in this project show here, newest first.</Text>
        {elsewhereLines(els, opts.elsewhere ?? [], now, actions.bring)}
      </Box>
    )
  }
  return (
    <Box key="timeline" flexDirection="column">
      {broughtStrip(els, opts.brought, actions)}
      <Box key="timeline-head" flexDirection="row" flexWrap="wrap" gap={1} marginBottom={1}>
        <Text dimColor>{saved} turn{saved === 1 ? '' : 's'}{liveId ? ' · 1 running' : ''}{hidden ? ` · ${hidden} hidden (git-ignored files)` : ''}</Text>
        <Button key="export" label="Export" hotkey="e" dimColor onPress={() => actions.exportAll()} />
      </Box>
      {newest.map((turn, k) => {
        const isLive = turn.id === liveId
        const isSelected = turn.id === opts.selected
        const key = `turn-${turn.id}`
        const open = () => set({ turn: turn.id, file: null, step: 0 })
        const segs = titleSegs(turn, now, liveId, isSelected, budget)
        if (Client) rowPresses.set(key, open)
        // A header where the day changes, with what the day held, as the card's TOUCHED caption is drawn.
        const day = dayLabel(turn.at, now)
        const newer = newest[k - 1]
        const older = newest[k + 1]
        const newDay = !newer || dayLabel(newer.at, now) !== day
        const joins = !!older && dayLabel(older.at, now) === day
        // Time between this turn and the one above it, said when it was long enough to count.
        const gap = newDay || !newer ? '' : gapText(gapMinutes(newer.at, turn.at))
        const dot = dotOf(turn, isLive)
        // The spine runs beside the text as high as the text is: the title and the summary, wrapped as the pane wraps them.
        const lines = wrapLines(segs.map(s => s.t).join(''), room) + wrapLines(summaryText(turn) + (isLive ? 'working · ' : ''), room)
        const total = totals.get(day)
        return (
          <Box key={`row-${turn.id}`} flexDirection="column">
            {newDay && total
              ? (
                <Box key={`day-${turn.id}`} flexDirection="row" flexWrap="wrap" gap={1}>
                  <Text size="caption" weight="semibold" dimColor>{day.toUpperCase()}</Text>
                  <Text size="caption" dimColor>{`${total.turns} turn${total.turns === 1 ? '' : 's'}`}</Text>
                  {total.add || total.del ? <Text size="caption" color="success">{`+${total.add}`}</Text> : null}
                  {total.add || total.del ? <Text size="caption" color="error">{`-${total.del}`}</Text> : null}
                </Box>
              )
              : null}
            {gap
              ? (
                <Box key={`gap-${turn.id}`} flexDirection="row">
                  <Box key="gap-rail" flexDirection="column" width={SPINE_COLUMNS}><Text color={QUIET_COLOR}>│</Text></Box>
                  <Text size="caption" dimColor>{gap}</Text>
                </Box>
              )
              : null}
            <Box key={`spine-${turn.id}`} flexDirection="row">
              <Box key={`rail-${turn.id}`} flexDirection="column" width={SPINE_COLUMNS}>
                <Text key={`dot-${turn.id}`} color={dot.color}>{dot.glyph}</Text>
                {lines > 1 || joins ? <Text key={`bars-${turn.id}`} color={dot.color}>{railBars(lines, joins)}</Text> : null}
              </Box>
              <Box key={`body-${turn.id}`} flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0} paddingBottom={1} {...(Client && isSelected ? { backgroundColor: SELECTED_BG } : {})}>
                {/* A Client, as in the Files tree: a desktop Button drops the colours of the Text in it. */}
                {Client
                  ? <Client key={key} module="./row.tsx" width="100%" props={{ segs, wrap: true, hoverAt: segs.length - 1 } satisfies RowProps} />
                  : (
                    <Button key={key} plain onPress={open}>
                      {isSelected ? '› ' : ''}
                      <Text wrap="wrap" {...(isLive ? { color: 'claude' as const } : {})} {...(isLive || isSelected ? { weight: 'semibold' as const } : {})}>{title(turn)}</Text>
                    </Button>
                  )}
                {summaryLine(els, turn, isLive)}
              </Box>
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

/** A turn's blocked calls, one line each: who stopped it, the tool, what it named, why. */
function blockedSection(els: Els, turn: Turn) {
  const { Box, Text } = els
  const list: readonly Blocked[] = turn.blocked ?? []
  if (!list.length) return null
  return (
    <Box key="blocked" flexDirection="column" marginTop={1}>
      <Text size="caption" weight="semibold" dimColor>{`BLOCKED · ${list.length}`}</Text>
      {list.map(b => (
        <Text key={`blocked-${b.id}`} wrap="wrap">
          <Text color={b.kind === 'failed' ? 'warning' : 'error'}>{KIND_LABEL[b.kind]}</Text>
          <Text weight="semibold">{` ${b.tool}`}</Text>
          {b.call ? <Text mono dimColor>{` ${b.call}`}</Text> : null}
          {b.reason ? <Text dimColor>{` · ${b.reason}`}</Text> : null}
        </Text>
      ))}
    </Box>
  )
}

/** The frame of a step's card: red for an edit the person refused, yellow for one that failed or got no answer, else grey. */
function cardColor(step: Step): string {
  return step.status === 'denied' ? 'error' : step.status === 'ok' ? QUIET_COLOR : 'warning'
}

function stepper(
  els: Els, turns: readonly Turn[], view: HistoryView, actions: HistoryActions, now: number, layout: Layout,
  liveId: string | null,
) {
  const { Box, Text, Button } = els
  const { set } = actions
  const steps = stepsOf(turns, view)
  const only = !steps.length && view.file === null ? turns.find(t => t.id === view.turn) : undefined
  if (only?.blocked?.length) {
    // A turn with no file edits: its blocked calls are all there is to show.
    return (
      <Box key="stepper-blocked" flexDirection="column">
        <Box key="nav-top" flexDirection="row" flexWrap="wrap" gap={1}>
          {!layout.wide && <Button key="back" label="◀ Timeline" hotkey="b" dimColor onPress={() => set(TIMELINE)} />}
          <Button key="close" label="Close" hotkey="c" role="dismiss" dimColor onPress={() => actions.close()} />
        </Box>
        <Text weight="semibold" wrap="wrap">{clip(turnTitle(only, now, liveId), Math.max(24, layout.width * 2 - 4))}</Text>
        <Text dimColor>No file edits in this turn.</Text>
        {blockedSection(els, only)}
      </Box>
    )
  }
  if (!steps.length) {
    return layout.wide
      ? <Text key="stepper-empty" dimColor>No edits in this turn.</Text>
      : timeline(els, turns, actions, now, liveId, { selected: null, width: layout.width, narrow: layout.narrow })
  }
  const k = Math.max(0, Math.min(view.step, steps.length - 1))
  const { step, turn } = steps[k]!
  // Another step folds its diff again.
  const go = (to: number) => set({ ...view, step: Math.max(0, Math.min(to, steps.length - 1)), full: false })
  const folds = step.diff.length > FOLD_LINES
  const status = statusLabel(step, turn.id === liveId)
  const fileTurns = new Set(steps.map(p => p.turn.id)).size
  const fileName = layout.narrow ? splitPath(steps[0]!.step.rel).name : steps[0]!.step.rel
  const header = view.file !== null
    ? `${fileName} · ${steps.length} edit${steps.length === 1 ? '' : 's'} across ${fileTurns} turn${fileTurns === 1 ? '' : 's'}`
    : clip(turnTitle(turn, now, liveId), Math.max(24, layout.width * 2 - 4))
  const { name, dir } = splitPath(step.rel)

  return (
    <Box key="stepper" flexDirection="column">
      {/* Rows of buttons wrap: a docked pane is narrow, and a row that does not cut its last button off (seen live: Close). */}
      <Box key="nav-top" flexDirection="row" flexWrap="wrap" gap={1}>
        {/* Side by side the turn list is on show, so there is nothing to go back to. */}
        {!layout.wide && <Button key="back" label="◀ Timeline" hotkey="b" dimColor onPress={() => set(TIMELINE)} />}
        {view.file !== null && <Button key="to-turn" label="This turn" hotkey="t" dimColor onPress={() => set({ turn: turn.id, file: null, step: turn.steps.indexOf(step) })} />}
        <Button key="close" label="Close" hotkey="c" role="dismiss" dimColor onPress={() => actions.close()} />
      </Box>
      <Text weight="semibold" wrap="wrap">{header}</Text>
      <Box key="strip" flexDirection="row" flexWrap="wrap" gap={0}>
        {steps.map((_, n) => (
          <Button key={`cell-${n}`} plain {...(n === k ? {} : { dimColor: true })} onPress={() => go(n)}>{n === k ? `[${n + 1}]` : ` ${n + 1} `}</Button>
        ))}
      </Box>
      <Text weight="semibold">step {k + 1} of {steps.length}</Text>
      {/* One framed card for the step: the file as its head, then what the edit was, then its lines. */}
      <Box key="step-card" flexDirection="column" borderStyle="round" borderColor={cardColor(step)} paddingX={1} minWidth={0} overflow="hidden">
        <Box key="file-row" flexDirection="row" flexWrap="wrap" gap={2}>
          {/* Narrow, the file name leads: a path cut at the end loses the part that matters. */}
          {layout.narrow
            ? <Button key="file-filter" plain onPress={() => set({ turn: null, file: step.path, step: 0 })}><Text weight="semibold">{name}</Text>{dir ? <Text dimColor> {dir}</Text> : null}</Button>
            : <Button key="file-filter" plain onPress={() => set({ turn: null, file: step.path, step: 0 })}>{step.rel}</Button>}
          <Button key="reveal" label="Show in Files" hotkey="o" dimColor onPress={() => (turn.from ? actions.reveal(step.path, step.rel) : actions.reveal(step.path))} />
          <Button key="view-file" label="View file" hotkey="v" dimColor onPress={() => (turn.from ? actions.view(step.path, step.line, step.rel) : actions.view(step.path, step.line))} />
          {restoreButton(els, step, turn, actions)}
        </Box>
        {restoreNote(els, step, turn, actions)}
        <Box key="meta" flexDirection="row" flexWrap="wrap" gap={2}>
          <Text dimColor>{step.tool}{step.note ? ` · ${step.note}` : ''}{step.line !== null ? ` · line ${step.line}` : ''}{view.file !== null ? ` · ${formatAt(turn.at, now)}` : ''}{turn.from ? ` · from ${lastPart(turn.from)}` : ''}</Text>
          <Text color="success">+{step.add}</Text>
          <Text color="error">-{step.del}</Text>
          {status ? <Text color={step.status === 'denied' ? 'error' : 'warning'}>{status}</Text> : null}
        </Box>
        <Box key="diff" flexDirection="column" marginTop={1}>
          {diffRows(els, step, folds && !view.full ? FOLD_LINES : Infinity)}
          {folds && !view.full && <Button key="show-all" label={`Show all (${step.diff.length - FOLD_LINES} more lines)`} hotkey="s" dimColor onPress={() => set({ ...view, step: k, full: true })} />}
          {folds && view.full && <Button key="show-fewer" label="Show fewer" hotkey="s" dimColor onPress={() => set({ ...view, step: k, full: false })} />}
        </Box>
      </Box>
      <Box key="nav" flexDirection="row" flexWrap="wrap" gap={2} marginTop={1}>
        <Button key="prev" label="◀ Prev" hotkey="p" onPress={() => go(k - 1)} />
        {/* The ring starts on Next, so Enter steps forward as soon as the pane has the keys. */}
        <Button key="next" label="Next ▶" hotkey="n" autoFocus onPress={() => go(k + 1)} />
        <Button key="ask" label="Ask Claude" hotkey="a" dimColor onPress={() => actions.ask(step, turn)} />
      </Box>
      {view.file === null ? blockedSection(els, turn) : null}
    </Box>
  )
}

/** The step card's Restore button, when its file has a copy from before the turn. */
function restoreButton(els: Els, step: Step, turn: Turn, actions: HistoryActions) {
  const { Button } = els
  const state = actions.restoreOf?.(step, turn)
  if (!state || state.kind !== 'ready' || !actions.restore) return null
  return <Button key="restore" label="Restore before this turn" dimColor onPress={() => actions.restore!(step, turn, false)} />
}

/** Under the file row: that the turn made the file, or a held restore's note (with Restore anyway when it can go on). */
function restoreNote(els: Els, step: Step, turn: Turn, actions: HistoryActions) {
  const { Box, Text, Button } = els
  const state = actions.restoreOf?.(step, turn)
  if (!state) return null
  if (state.kind === 'created') return <Text key="restore-created" dimColor>Created in this turn: nothing to restore. Show in Files to delete it yourself.</Text>
  if (state.kind === 'gone') return <Text key="restore-gone" color="warning" wrap="wrap">{state.note}</Text>
  if (state.kind !== 'confirm' || !actions.restore) return null
  return (
    <Box key="restore-confirm" flexDirection="row" flexWrap="wrap" gap={2}>
      <Text color="warning" wrap="wrap">{state.note} Restoring replaces that too.</Text>
      <Button key="restore-anyway" label="Restore anyway" onPress={() => actions.restore!(step, turn, true)} />
    </Box>
  )
}

/** Share of a wide pane the turn list takes; the diff has the rest. */
export const LIST_SHARE = 0.34

/**
 * The History tab's body. Narrow or normal: the timeline, or one turn's (or file's)
 * steps. Wide: both at once, the turn list on the left and on the right the turn
 * picked there, the latest one until something is picked.
 */
export function historyView(
  els: Els, allTurns: readonly Turn[], view: HistoryView, actions: HistoryActions, now: number, width: number,
  liveId: string | null = null, ignored: readonly string[] = [], elsewhere: readonly Elsewhere[] = [], brought: Brought | null = null,
) {
  const layout = layoutFor(width)
  const isTimeline = view.turn === null && view.file === null
  // The timeline and a turn leave out files git ignores; a file asked for by name shows whole.
  const { turns, hidden } = withoutIgnored(allTurns, ignored)
  const stepTurns = (v: HistoryView) => (v.file !== null ? allTurns : turns)
  if (!layout.wide) {
    return isTimeline
      ? timeline(els, turns, actions, now, liveId, { selected: null, width, narrow: layout.narrow, elsewhere, brought }, hidden)
      : stepper(els, stepTurns(view), view, actions, now, layout, liveId)
  }
  const { Box, Text } = els
  const latest = turns.at(-1)?.id ?? null
  const shown: HistoryView = isTimeline && latest ? { turn: latest, file: null, step: 0 } : view
  const listWidth = Math.floor(width * LIST_SHARE)
  return (
    <Box key="wide" flexDirection="row" gap={2}>
      <Box key="wide-list" width={`${Math.round(LIST_SHARE * 100)}%`} flexDirection="column">
        {timeline(els, turns, actions, now, liveId, { selected: shown.file === null ? shown.turn : null, width: listWidth, narrow: listWidth < NARROW_COLUMNS, elsewhere, brought }, hidden)}
      </Box>
      <Box key="wide-step" flexGrow={1} flexDirection="column">
        {turns.length
          ? stepper(els, stepTurns(shown), shown, actions, now, { ...layout, width: width - listWidth - 2 }, liveId)
          : <Text dimColor>Pick a turn on the left.</Text>}
      </Box>
    </Box>
  )
}
