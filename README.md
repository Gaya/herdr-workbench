# Herdr Workbench

A [Herdr](https://herdr.dev) layout and set of mods for working with Claude Code.
Built on Herdr 0.1.16's `main` layout.

- **Status bar** (`claude-status`): your Claude plan's 5-hour and weekly usage
  with reset countdowns, plus the focused session's context usage. Bars turn
  amber, then red, as they fill.
- **Projects** (`my-projects`): replaces Herdr's Spaces list. A project is a
  folder you add, opened as one Herdr space. Click a project to go to it (or
  reopen it if it was closed), and use `+` for a new tab in it. Right-click to
  rename, close or remove a project. A space opened in a project's
  folder becomes that project's space; the rest show under "Other spaces".
  Local machine only.
- **Agents list** (`my-agents`): Herdr's agents list, with each Claude session's
  context percentage.
- **Files panel** (`my-files`): a lazy file browser for the focused pane's
  folder, with read-only previews and GitHub-style syntax highlighting. Names
  are coloured by git status in WebStorm's colours (modified, added, untracked,
  ignored, conflicted), and folders that contain changes are tinted. Outside a
  repository it colours the repositories below the folder. Clicking a changed
  file opens its diff in the Changes panel.
- **Changes panel** (`my-changes`): Herdr's Changes panel, extended to every git
  repository up to 3 folders below the current one, with GitHub-coloured diffs.
  Committing goes to the repository of the selected file.

- **Tab bar** (`my-tabs`): Herdr's tab bar, with the Files and Changes buttons
  toggling their own section of the side panel, so both can be open at once.

Files and Changes stack in a right-hand column. Each tab-bar button shows or
hides its section, closing the last one closes the column, and the choice is
remembered per space.

## What it touches outside Herdr

Read this before installing:

- `claude-status` reads your Claude Code login token from the macOS keychain
  (`security find-generic-password -s "Claude Code-credentials"`). It sends the
  token only to Anthropic's usage endpoint,
  `https://api.anthropic.com/api/oauth/usage`. That endpoint is undocumented and
  may change. It never refreshes the token.
- `claude-status` and `my-agents` read files under `~/.claude/` that the
  included status line script writes.
- `my-files` and `my-changes` run `find` and `git` in the focused terminal's
  folder and the folders below it. Committing runs `git add -A` and
  `git commit` in the selected repository.

## Install

1. Copy `layouts/herdr-workbench.json` to `~/.config/herdr-app/layouts/` and the
   folders in `mods/` to `~/.config/herdr-app/mods/`. Don't overwrite anything
   you already have under the same name.
2. Merge the `layout:herdr-workbench` section of `keys.json` into
   `~/.config/herdr-app/keys.json`. It adds `cmd-shift-up` and
   `cmd-shift-down` to switch to the previous or next project, and makes
   `cmd-n` open a new tab in the current project instead of a new space, only
   while this layout shows. Editing `keys.json` makes it yours: Herdr upgrades stop
   adding new default shortcuts to it.
3. Install the Claude Code status line script. It needs `jq`.
   ```sh
   cp claude/statusline-usage.sh ~/.claude/ && chmod +x ~/.claude/statusline-usage.sh
   ```
   Then add this to `~/.claude/settings.json`. If you already have a
   `statusLine`, merge the two scripts instead.
   ```json
   "statusLine": { "type": "command", "command": "~/.claude/statusline-usage.sh" }
   ```
4. Check the mods, then switch to the layout:
   ```sh
   for m in claude-status my-projects my-agents my-changes my-files my-tabs; do herdr-app check ~/.config/herdr-app/mods/$m; done
   herdr-app do layout.switch '{"name":"herdr-workbench"}'
   ```
   `ctrl-shift-l` switches back to your previous layout.

The layout also uses Herdr's shipped `workspace-chrome` and `pane`
mods.
