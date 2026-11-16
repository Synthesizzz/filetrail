# filetrail

**See what Claude is doing to your files, as it does it.**

filetrail adds a pane to Claude Code with two tabs:

- **Files**: your project's file tree, with git status and a little Claude crab that shows what Claude is up to right now.
- **History**: every change Claude made, turn by turn, with a diff for each edit, so you can replay a turn or come back to it later.

It is built for the Claude Code desktop app and also works in the terminal.

<p align="center">
  <img src="docs/pane.png" alt="The filetrail pane: the card with the branch, git counts, the crab and the files Claude touched, above the colour-coded file tree" width="360">
</p>

## Highlights

- **Follows Claude around.** When Claude reads or edits a file, its row lights up and the tree opens to it.
- **A crab that acts it out.** It reads a book, writes with a pencil, cheers a commit, tears up a deleted file, sends an arrow up on a push, joins two branches on a merge, sweeps a magnifying glass on a search, types at a tiny terminal, checks a clipboard of tests (then cheers or sweats), gets dizzy after an error, thinks with a bubble, works beside a little helper crab, and falls asleep when Claude is idle.
- **Git at a glance.** The branch, ahead/behind counts, changed lines, and the last git commands Claude ran, with GitHub's own icons.
- **Every edit, kept.** A History timeline of each turn's changes, with diffs you can step through, replay or export as Markdown.
- **What a turn changed, under its reply.** The reply that ends a turn which changed files gets a row: `✎ 3 files · +12 −4`, a button per file that opens that file's edit in History, and Replay. It stays with the reply, so an old turn still has it when you scroll back.
- **Put a file back.** In a git repo, History keeps each file as it was before a turn first edited it, and `Restore before this turn` puts it back. It asks first when the file changed since, the text it replaces is kept so the restore can be undone, and Claude is told on your next prompt.
- **Deleted files aren't lost.** Files that Claude, or you, delete are recorded with a copy of their text, so you can check them later.
- **Shell damage is flagged.** A file a Bash or PowerShell command shrank by more than half, or overwrote, gets a yellow flag in the card and a step in History with its old text.
- **Guards.** Mark a file or folder and Claude's edits to it are refused, with the reason; a shell command that names it asks you first. The refusal is kept in History like any other.
- **Stray writes are flagged.** When Claude, or a helper, writes a file outside the project with Edit, Write or NotebookEdit, a `⚠ N files written outside the project` line appears in the card and a note says so the first time; press `show` to list the files.
- **Search inside files.** The `Contents` toggle in the search box looks for your text in the files themselves (`git grep` in a repo), grouped by file with line numbers; press a match to read it in the pane.
- **Links under Claude's replies.** A reply that names `src/app.ts:42` (or `src/app.ts:42-50`, `src/app.ts#L42`) gets a link under it that opens the file in the pane at that line's page.
- **Nothing refused vanishes.** Every tool call that was refused or failed is kept in its turn, with who stopped it and why.
- **The last test run stays.** The card keeps the command, the result and the time after the chip is gone, and warns when a one-file run and a full run disagree.
- **Stale reads are marked.** A file Claude read that has since been committed or changed outside the session carries a `Δ` and says by what. Claude's own edits are not marked: it knows what it wrote.
- **Pictures show.** PNG, JPEG and SVG files open in the pane viewer (drawn on the desktop, described in words on the terminal).
- **Helpers are listed.** When Claude starts a subagent, the card shows it in a short strip, and an Agents tab has a card for each: its task, the model it runs on, how long it worked, its calls and the files it read or wrote. Each turn's helpers share a time bar, so the ones that ran together line up, and a helper another helper started sits under it.

## Install

In a terminal:

```
claude plugin marketplace add Synthesizzz/filetrail
claude plugin install filetrail@filetrail-mods --scope user
```

Or, inside Claude Code:

```
/plugin marketplace add Synthesizzz/filetrail
/plugin install filetrail@filetrail-mods
```

Start a new session, and the pane opens on its own. You can also open it with `/trail`.

Which scope to choose:

| Scope | Where it's turned on |
|---|---|
| `user` | Every project on your machine |
| `project` | One repo, for everyone who works in it (saved in `.claude/settings.json`) |
| `local` | One repo, just for you |

To get a newer version:

```
claude plugin marketplace update filetrail-mods
claude plugin update filetrail@filetrail-mods
```

Then start a new session.

## A quick tour

### The Files tab

At the top is a **card** showing what's happening right now. Roughly:

```
 my-project                              ↻ ◉ ⊟
 [⎇ main ↑1] [+12 -3 M:2]
 ⚠ 2 files written outside the project   show
 ↑ ✓ pushed origin main · 14:02             +2
 (crab)  Editing app.ts · src          Editing
 TOUCHED · 4
   TS  app.ts       src                    ✎
   MD  README.md                           ◉
```

- **Title bar:** the folder, the toolbar, and chips for the branch (`↑` ahead, `↓` behind) and the repo's changes (`+3 -1 ?:2 M:1` or `clean`).
- **Written outside:** once Claude has written files outside the project (see [Good to know](#good-to-know)), a line on a faint yellow fill says how many, `⚠ 2 files written outside the project`; press `show` to list them and `hide` to put the list away.
- **Last git command:** the last git command Claude ran has a line of its own under the chips, with the time it ran (`✓ pushed origin main · 14:02`); `+2` at its end lists the older ones. A shell redirect such as `2>&1` is left out of what it names.
- **Right now:** the crab, what Claude is doing ("Reading client.test.js · tests"), and a coloured pill: violet reading, orange editing, green committed, red deleted. Between actions it says `Idle` and names the last file touched.
- **More than files:** the card also shows a push (teal), a merge (purple), a search (amber, `Searching "greet" · src`), a shell command in Bash or PowerShell (blue, `Running npm run build`), tests (`Testing…`, then a green `Tests passed` or a red `Tests failed`), a helper Claude started (pink, `Helper review the diff`), and any tool call that failed or was refused (red, `Edit failed · app.ts`). Each shows while it runs and for 5 seconds after. When several things happen, the newest is shown; a helper keeps the card while it works. While a turn runs and nothing else is on, the crab is `Thinking`.
- **What counts as tests:** `npm`/`pnpm`/`yarn`/`bun test`, `jest`, `vitest`, `mocha`, `playwright test`, `pytest` (or `python -m pytest`), `go test`, `cargo test`, `dotnet test`, `mvn`/`gradle test`, `dbt test`, `deno test` and `claude plugin test`.
- **The last test run:** the `Tests passed` / `Tests failed` chip goes after 5 seconds, but a short line stays under the card's row: `✓ passed · npm test · 17:05 · 3.2s ×`. Press the `×` to put it away until the next run. A run that names a test file (`pytest tests/test_a.py`, `vitest run a.test.ts`) or picks tests by name (`-k`, `--grep`) is kept apart from a run of the whole suite, and when the two give different results the card says so: `⚠ per-file run passed, full run failed`, and that warning stays when the line is put away. Nothing shows until the first run, and a command that was refused is not a run.
- **TOUCHED:** the files Claude read, edited, committed or deleted this session, and any you deleted, newest first. Three are shown, with `+N more` for the rest (eight at most). A row Claude has left ends with its tone's mark in its colour: `◉` read, `✎` edited, `✓` committed, `✕` deleted (a file you deleted says `Deleted by you`). Point at the row and the mark says its word (`◉ read`); the file Claude is on has the pill instead. Click a row to jump to it in the tree, double-click to view it, right-click to copy its path. A yellow flag in place of the mark marks a file a shell command harmed (`Shrank −67%`, `Overwritten`, see [Good to know](#good-to-know)), and a `Δ` after a file Claude read says it has changed since (`Δ edited`, `Δ committed`, `Δ changed outside`).
- **Resize the card:** hold the `─── ⋯ ───` bar along its bottom border and drag it down to list more touched files (up to eight), or up to list fewer, down to none. While you hold, the bar previews the size (`▼ 5 files · + c.md, b.md`); the list changes when you let go, the new files typing themselves in. The size is remembered.

Under the card is the **file tree**, with two views you switch between with the `All` and `Now` tabs above it (the chosen one has a fill, and `Now` shows how many files this turn holds; your choice is remembered; in the terminal the chosen one is in brackets):

- **All:** the whole project, opened as you and Claude leave it.
- **Now:** only the way down from the project folder to the files Claude reads, edits, commits or deletes in this turn, each folder on the way open. The folder Claude is working in right now shows whole, so you see its file's neighbours. Once the turn ends they stay on show, and the next turn starts empty. Press a folder there to see it in the All view.

In both views:

- Folders open on a click. Dotfiles are dimmed and `.git` is hidden.
- Colour in the tree means git or Claude, so the rest is quiet: every folder's `■` is the one blue, and names are plain until git (or Claude) colours them. Dot folders and `node_modules` are dimmed, marker and name.
- The `•` before a file takes its type's colour: blue TypeScript, gold JavaScript, teal Python, grey-blue Markdown and text, amber JSON/YAML/TOML, pink CSS, orange HTML and notebooks, purple SQL. Other files stay grey. The type badges in the TOUCHED list (`TS`, `MD`) use the same colours.
- Git status colours each name (yellow modified, green new, red deleted).
- The right edge is four columns that line up from row to row: `●N`, `+N`, `-N`, then git's word. A file with no changes shows nothing there. The last two columns are kept free, so the scrollbar never lies over a value. In a pane too narrow for the columns, a row's values sit close together before its name is cut.
- `●N` counts Claude's edits to a file. A closed folder shows `●` when something inside it was edited.
- `+N -N` are the lines changed (a folder adds up its files') and the last column is a letter (`M`, `A`, `U` untracked, `D`, `R`, `C` conflict). A folder adds up what changed inside it instead: `?:n` new, `M:n` changed, `D:n` deleted.

### Following Claude

- A file Claude **reads** lights violet with `· reading`. A file it **edits** lights orange with `· writing`, with a bright band sweeping across the name as if it were being typed. Every folder above it shimmers along, so you can follow the path down to it.
- The tree opens down to Claude's file and lights it. Other folders fold, so you can see where Claude is. A folder you opened or closed yourself in the last 30 seconds is left alone.
- The whole tree is drawn. When it's longer than the pane, scroll with the wheel like a normal page (the card scrolls with it); the pane stays where you leave it, even while Claude works. The pane doesn't scroll itself to Claude's file, so look for the lit row.
- Bash commands count too: `cat`, `head`, `Get-Content` and the like are followed like a read. `rg`, `grep`, `ls`, `find` light up the folders they search. After a `git commit`, the committed files light green.

### Git commands

The card keeps the last three git commands Claude ran through Bash (commit, push, pull, fetch, checkout, switch, merge, rebase, stash, and `gh pr create` / `merge` / `checkout`):

- `… pushing origin main` while it runs, then `✓ pushed origin main`, a red `✗ push failed`, or a dim `⊘ push denied`.
- A command run in another folder names it, as in `✓ committed · other-repo`, so it isn't mistaken for this project's.

### Deleted files

- **Deleted by Claude** (`rm`, `del`, `Remove-Item`, `git rm`): filetrail reads the file just before it goes and saves it in that turn's History as a `Delete` step.
- **Deleted by you:** found the next time the folder or git status is read, and saved in a turn of its own, `Deleted outside Claude`. If git tracks the file, its text comes from the last commit. Otherwise the step says `no copy kept`.
- The card lists them as `Deleted` or `Deleted by you`. Click one to open its history.

### Search, select and preview

- **Search** by file name across the project. Names that start with your text come first. Pick a result to open the tree there.
- **Search inside files:** turn on `Contents` beside the search box and the same box looks for your text in the files. In a repo it runs `git grep` (so what git ignores is left out and new, untracked files are in); outside a repo it runs a plain recursive `grep` over the folder, skipping `.git` and `node_modules`, so `grep` has to be installed. Case is ignored, your text is taken literally (no patterns), and it waits for you to pause typing and for at least two characters. Matches are grouped by file with their line numbers, the first 200 shown and the total said. Press a match to read the file in the pane on the page that holds the line (400 lines a page, the line numbers are in the gutter; the line is not highlighted), and `← files` comes back to the matches. Enter opens the first match.
- **Select a file** to hand it to Claude: `Claude sees: notes.md` appears, and every prompt you send carries a line naming it, so "this file" means it. Beside it are History, Open (in your default app), Reveal (the file selected in its folder in Explorer, Finder or the file manager), Copy path and Copy full path. `✕` clears it.
- **Ctrl+click** a row (a file or a folder) to show it in the system's file manager, as the Reveal button does, without selecting it or folding the folder. A file that has been deleted shows its folder instead.
- **Guard** a file or a folder so Claude may not change it: press Guard beside the selected file, or **Alt+click** a row (a file or a folder). A red `✕` marks it, dimmed on what a guarded folder holds; press Lift guard, or Alt+click again, to let it go. A file inside a guarded folder says which guard holds it and can only be freed by lifting that one. Whether the desktop sends the Alt key to a pane is not checked yet: if Alt+click does nothing there, the Guard button still works for a file, but a folder cannot be guarded from there yet.
- Typing `@path/to/file` in a prompt also opens the tree to that file.
- **Links under replies:** when Claude's reply names a file of the project with a line, a row of links appears under it, `↳ src/app.ts:42 src/b.ts:7-12`. Press one to open the pane, on Files, with that file shown on the page holding the line. It reads `path:12`, `path:12-20`, `path#L12` and `path#L12-L20`, at most 20 a reply, and only links a file that exists inside the project (a URL, a bare file name, a path with no line, and a file outside the project get no link). It does not link text inside a block that only summarises a reply.
- **Double-click** a file to view it in the pane: Markdown is rendered, code is highlighted with line numbers, 400 lines a page. `← files` goes back. Binary files and files over 2 MB are not shown. PNG, JPEG and SVG files are pictures: on the desktop one is drawn (at most 320 px wide) with a line under it saying its type, its size in pixels and in bytes; a picture over about 88 KB, and every picture on the terminal, is that line of words alone, with `↗` to open it in your image viewer.
- **Toolbar:** `↻` refresh, `◉`/`○` show or hide dotfiles, `⊟` collapse all, `⌖` back to the selected file. Hover an icon to see what it does. A click answers at once: the icon flashes orange (refresh spins) and what was done shows in green for a moment (`✓ Refreshed`, `✓ Dotfiles hidden`).

### The History tab

- A **timeline** of the turns that changed files, newest first, grouped by day. Each day's header says what it held (`TODAY 7 turns +171 -61`). Each turn shows the time, the first line of your prompt, the files, and `+N -N`. Edits that were refused or failed are counted separately, in yellow, and so is a turn's `N blocked` (see below).
- A **spine** runs down the left of the timeline, a dot for each turn. The dot's size says how many edits the turn made (`·` none, `•` 1 or 2, `●` 3 to 9, `⬤` 10 or more) and its colour how it went: green when every edit went through, red when one was not applied, orange when a call was blocked, grey when the turn touched no file, and Claude's orange for the turn that is running. Between two turns 8 minutes or more apart the spine says how long (`23 min earlier`, `1 h 5 min earlier`).
- **Blocked calls:** every tool call of a turn that was refused or ended in an error (Bash, Read, Edit and the rest) is kept with the tool, what it named and the reason the engine gave, and marked `refused (hook)`, `refused (Claude Code)` or `failed`. Open the turn to see the list under its edits. A turn with no edits gets a row, `no file edits · 1 blocked`, only when something was refused; plain failures (a `grep` that finds nothing, a failing test) are kept with a turn that has edits or a refusal and make no row of their own. Those rows are kept 10 at a time, apart from the 50 turns of edits, so they never push an edit turn out. The engine reports every stopped call in one error shape, so the split between a hook and Claude Code's own refusal is read from the words of the reason: a hook's starts with `PreToolUse:<tool> hook error`, and Claude Code's permission refusals say a permission was denied or not granted.
- While Claude works, the current turn sits on top as **Now**, growing with each edit.
- **Open a turn** to step through its edits one diff at a time: numbered cells above, then a framed card for the edit and Prev and Next under it. The card's head has the file, with Show in Files and View file, then the tool, line, `+N -N` and how the edit ended. Under it each diff line has its number and `+` or `-` in a column of its own, so a long line that wraps stays under its first line, and on the desktop added lines are tinted green and removed lines red. A card turns red when the edit was refused and yellow when it failed or got no answer. Long diffs fold after 20 lines, with Show all.
- **Click a file name** to see its edits across every turn. Show in Files takes you to it in the tree. View file (`v`) shows it at the edited line.
- **Ask Claude** puts the edit (file, turn and diff) into the prompt box, so you can add a question and send it.
- **Replay:** after a turn that changed files, a line above the prompt offers `▶ filetrail: 5 edits in 3 files [Replay]`. It opens that turn, and Enter steps through it.
- **Under the reply:** the reply that ends a turn which changed files has `✎ 3 files · +12 −4`, the first four files as buttons (`+N more` past them) and Replay. A file's button opens the turn on that file's first edit.
- **Restore before this turn** (on an edit's card, in a git repo) puts the file back as it was before the turn first edited it. When the file is not as the turn left it, it says why (a later turn edited it, or it changed outside Claude) and waits for `Restore anyway`. The restore is a turn of its own, `restored by you`, whose own Restore puts the file back again, and your next prompt carries a line telling Claude to read the file again. A file the turn created says so instead (delete it yourself from Files). Not while Claude is working, and not on brought turns.
- **Export** writes the whole history as Markdown to `~/.claude/filetrail/exports/`.
- Files git ignores (like a local notes file) are left out, and the header says how many turns were hidden.
- History is kept across sessions for each project: the last 50 turns, up to 200 diff lines per edit, and 3 MiB in total across all projects (the least recently used project is dropped first).
- History is kept per folder path, so a new worktree, a moved folder or a subfolder starts empty. An empty History then names the other folders that do have some, this repo's first (its main folder, its other worktrees and subfolders), then the most recently used, with when and how big, and counts the rest, so it does not read as lost.
- **Bring History from another folder:** press Bring beside a folder on the empty History page, or run `/trail bring` for the numbered list and `/trail bring 2` to pick one. Its turns show in History marked `↪ <folder>`, under a line `↪ N turns from <folder>` with Keep and Undo. Nothing is copied: the turns stay in the other folder, which the store drops last when it runs out of room. Keep (`/trail bring keep`) moves them here for good; turns past this folder's 50 stay where they were. Undo (`/trail unbring`) takes them back off before Keep, and moves them back after it. One folder can be shown at a time.
- **A brought edit's buttons look in this folder first.** Show in Files and View file open the file at the same path here (a worktree of the same repo has the same files). When it is not here, View file shows the old path, and Show in Files says the file is in the other folder, or gone with it.
- **Edits anywhere in the repo are recorded**, also when the session started in a subfolder: a file above that folder is named from the repo's top. Outside a git repo, History records the session's folder only.
- On a wide pane (about 100 columns or more), History splits in two: turns on the left, the picked turn on the right, with a soft fill behind the picked row.

### The Agents tab

The tab sits beside Files and History from the start. Once Claude has started a helper (a subagent) in the session its label counts them, and `/trail agents` opens the pane on it at any time.

- **It opens by itself.** The first helper Claude starts in a turn turns the pane to this tab, and opens the pane if it was closed, without taking the keyboard. Later helpers in the same turn leave the tab where you put it; the next turn does it again.

- **A group for each turn**, the newest on top, headed with when its first helper started, how many there were, how many still work and how long they took together: `Turn 10:05 · 3 helpers · 1 working · 2m 40s`. Helpers the session had before a reload, which Claude Code lists without their turn, are grouped as `Earlier`.
- A **row for each helper**, in the order they started, two lines long. Beside a crab in a pose for what the helper last did (writing or reading a file, thinking before its first one, cheering when it is done, sweating when it failed, in a hard hat to write, glasses to read and a medal when done), the first line has `▸`, the task it was given and, at the right, how long it has worked. The second line is a bar for the group's time from its first start to its last end: `━` is when this helper worked and `·` is the rest, so helpers that ran at the same time have their `━` over the same cells. After the bar come the model it runs on (`Haiku 5.5`), `failed` if it failed, and how many tools it called. Press the task to open the row (`▾`) to its type and every file it read (`◉`) or wrote (`✎`), and press a file to see it in the pane. The row stays open until you press the task again. The crab is drawn on the desktop (for the first eight rows); a terminal shows a glyph.
- **A helper started by another helper** goes under it, set in with `└` (two levels at most, deeper ones stay at the second), and stays in its parent's group even if it started in a later turn. A helper whose parent is no longer listed stands on its own.
- The **strip on the card** (the Files tab's top) names the helpers at work, two at most, with `+N more helper`; press it to open the tab. It goes when none is working.
- The files are the ones a helper named in its own `Read`, `Edit` and `Write` calls that went through. What a shell command did to files is not counted for a helper. The list is kept for the session (50 helpers, 30 files each) and starts again when the session does; a helper that was already running comes back from Claude Code's own list, without its calls, files, model and turn.
- Helpers are read from what Claude Code reports as they start, call tools and finish, so the tab needs no polling. Tokens and cost are not shown here.

## Commands

| Command | What it does |
|---|---|
| `/trail` | Open the pane |
| `/trail agents` | Open the pane on the Agents tab |
| `/trail replay` | Open the latest turn that changed files |
| `/trail export` | Save the history as Markdown and say where (brought turns included) |
| `/trail bring` | List the folders with History, this repo's first. `/trail bring <number>` shows that folder's History here, without copying it |
| `/trail bring keep` | Move the History on show from another folder into this one |
| `/trail unbring` | Take brought History back off (before Keep), or move kept turns back to their folder (after it) |
| `/trail clear` | Say how many turns would be deleted. `/trail clear yes` deletes this project's history (other projects are left alone) |

## Keyboard

While the pane has the keyboard:

| Key | Does |
|---|---|
| `f`, `h` | Files tab, History tab |
| `p`, `n` | Previous and next edit |
| `b` | Back to the timeline |
| `t` | From a file's history to the turn of the edit on show |
| `o` | Show the edit's file in Files |
| `v` | View the edit's file in the pane, at its line |
| `a` | Ask Claude about the edit on show |
| `s` | Show all, or fewer, lines of a long diff |
| `c`, Escape | Close the pane (Escape when Replay opened it) |
| `e` | Export (on the timeline) |

In the line above the prompt, `r` presses Replay once that line has the keys (click it, or press ctrl+x tab).

## Good to know

- **It's its own pane.** Mods can't draw into the desktop app's built-in Files panel, so filetrail docks on the right instead.
- **Desktop first.** It works in the terminal, but the terminal layout has had less care.
- **History records the built-in file tools** (Edit, Write, MultiEdit). A file changed by a Bash or PowerShell command is in History only when the command names it (a script, a redirect, `tee`, `sed -i`) and it came out much worse: shrunk by more than half, down to under half its `#` headings (Markdown files only), or rewritten by a `>` redirect. Then it is a `Bash` step with its old text kept as removed lines and a yellow flag in the card. A file the command does not name (a script that opens its own files) is not watched. Everything else the command changed shows only when the tree and git status catch up at the end of the turn.
- **"Changed since" is a guess from the disk and git.** A read file is compared by a checksum of its text and by commits since the read; "changed outside" means the text differs and neither Claude's edit nor a commit explains it. Files too large to read or binary are not tracked, and a read by a helper may not count.
- **Bash is read from the command's words, not its output.** A command built at run time (`$VAR`, backticks) or anything after a `cd` is skipped, so an unusual command may be missed. A failed git command is one where Bash reported an error.
- **Diffs:** an Edit's diff covers only the replaced text, not the whole file. A Write of a file over 400 lines shows as all removed, then all added.
- **Guards stop Claude's tools, not you, and not every shell trick.** Edit, Write and NotebookEdit calls on a guarded path are refused, by the path it lands on (so a link to a guarded file is held too). A Bash or PowerShell command is checked by its words only: it asks you when it names a guarded path (in full, from the project folder, with `./` or `~`), and a path it builds itself (`$VAR`, a wildcard, after a `cd`) goes unseen. A command naming a folder that holds a guard, such as `rm -rf .`, is not caught either. The list lives in filetrail's own store, never in the project, so it is not committed. If that store cannot be read, edits go through and a note says guards are off.
- **The written-outside line counts what Edit, Write and NotebookEdit did, and only calls that went through.** A write from a Bash or PowerShell command is not counted (its target is not known), and neither is a call that was refused, guarded or failed. Where the project ends is the repo's top folder when there is one, else the folder the session started in. Claude's own config folder (`.claude` in your home folder) and the temp folders (`/tmp`, `/var/tmp`, `/var/folders`, the user's `AppData\Local\Temp`, `C:\Windows\Temp`) are not counted, since work goes there on purpose. The list is this session's, newest first, 50 files at most.
- **Searching inside files is `git grep` or `grep`, not an index.** It misses binary files, files git ignores (in a repo), anything over what the command returns (4 MiB of output), and anything it cannot read; a search that runs over 15 seconds is cut off. Without `grep` on the machine, outside a repo, it says it could not search.
- **Reply links read the reply's text.** They are drawn under each block of a reply that names a reference, below the reply as the app draws it; whether a desktop block that carries them keeps its own text selection and right-click menu has not been checked in the app.
- **The row under a reply finds its reply by text.** A turn's last answer is matched to the reply block it ends with, so two turns ending in the same words may swap rows, and a reply the app never draws (seen live on the desktop for a turn's last block now and then) gets none: the Replay line above the prompt still offers that turn.
- **Restore keeps its copies in git, not in filetrail's store.** Each copy is a git blob (`git hash-object -w`) that no branch points to, so `git gc` may prune one after about two weeks; Restore then says the copy is gone. Outside a git repo there are no copies, and files changed by a shell command, notebooks and files outside the project cannot be restored. Copies are made at the first edit of a file in a turn, which adds one git call per file per turn.
- **Deletions you make** are noticed only while a session is open, and only in folders on show or for files git tracks. A file that disappears while another appears in the same folder is treated as a rename. Deletions found within 5 seconds after a turn count as Claude's (for commands like `rm *.log` that filetrail can't read).
- **Big folders** show their first 500 entries.
- **The project** is the folder the session started in.

## Development

```
claude plugin validate .
claude plugin test .
tsc -p .
```

`tsc` uses the types Claude Code writes to `.claude-plugin/types/` once it has loaded the mod. That folder is generated and not committed.

To try a change in your installed copy, raise `version` in `.claude-plugin/plugin.json`, run the two update commands from [Install](#install), and start a new session.

## Credits

- `hooks/diff.ts` is adapted from Replay Theater in [claude-code-playground](https://github.com/anthropics/claude-code-playground) (Apache License 2.0). The replay offer, opening a turn with the keyboard on the pane, and folding long diffs follow its design.
- Drawing rows in a surface module, the shimmer, and the git bar's verbs and colours follow [claude-code-filetree](https://github.com/data-goblin/claude-code-filetree) by Kurt Buhler (MIT License), whose feature set also inspired the tree.
- The git icons are [Octicons](https://github.com/primer/octicons) by GitHub (MIT License).

See NOTICE for the full notices.

## License

Apache License 2.0. See LICENSE.
