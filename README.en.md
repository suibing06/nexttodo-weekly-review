# Weekly Review

[简体中文](README.md)

Turn a week of task history into a readable weekly review: a one-line summary, three numbers, two short paragraphs in plain language, and a **Done this week** list with every completion shown directly; copy it as Markdown to share. Offline by default — no AI call, no network — and everything comes from your own NextTodo.

| Report page | Card at the top of Next |
| :---: | :---: |
| ![The report page: summary, three numbers, two paragraphs and this week's completions](screenshots/01-report.jpg) | ![This week's completion card at the top of Next](screenshots/02-panel.jpg) |

Both are real NextTodo screens. Interface labels and the review copy on the card follow the interface language; task titles stay exactly as you wrote them. (1.4.0 reworked the completion list and the top card, so the screenshots will be retaken.)

## Features

- **Done this week (number + list)**:
  - The number is the count of **completions** this week: every completion counts once. Repeating tasks count each non-deleted completion record; plain tasks count via `done_at`. A repeating task's ending `done_at` is not counted twice (deduplicated by its ending record). Tasks given up are not counted via `done_at`; deleted completion records and deleted tasks are not counted.
  - The list shows **all** completions of the week directly, grouped by day and fully expanded by default, one row per completion. Titles are never merged, bracketed suffixes such as "（上午）/（下午）" are never stripped, and there is no "first 5" truncation. The number always equals the number of rows.
- **In progress / overdue (optional, off by default)**: the three top numbers (Done / In progress / Overdue) **always show**; turning on "Show 'In progress / overdue'" in settings shows the card below and the matching Markdown section (both hidden by default). The card lists every unfinished (not dropped) task, ordered by due date, with overdue days marked.
- **To do next week**: tasks due next week (same source as the Markdown's third section); shows "Nothing planned for next week" when empty.
- **Top card**: read-only "Done this week X / Y items". X is the number of completions this week; Y is X plus unfinished tasks due this week (each repeating task counts its current occurrence; if a repeating task was completed once this week and its next occurrence is also due this week, that next occurrence counts as one unfinished item). Overdue leftovers from earlier weeks are not in Y; they appear in the unfinished card. The card computes live from current data, not from a saved report, so it always shows numbers.
- **Week start**: follows NextTodo's "first day of the week" by default; settings can fix Monday or Sunday. Week keys still follow ISO weeks.
- **Grouping and scope**: grouped by folder name; tasks without a folder go to "Uncategorized". Scope can be all tasks or one folder (with subfolders); when limited, a note says the data may be incomplete. If the configured scope folder has been deleted, it falls back to all tasks and notes `folder-missing` in the diagnostics (no more all-zero stats from a stale folder).
- **AI recap (optional, off by default)**: one `nt.ai.complete()` call asks for `summary / highlights / risks / next_focus` JSON for the recap part of the report text. When on, task titles and dates are sent to the AI provider configured in NextTodo and billed by that provider. Rate limits or failures show a toast and keep the plain template.
- **Copy and archive**: copies with `nt.device.copy` when available, otherwise selects a read-only textarea. Copied Markdown omits the `【未分类】` tag on uncategorized tasks by default; turn on "Show 'Uncategorized' prefix" in settings to keep it. Markdown sections follow the "In progress / overdue" switch: off gives three sections (Done / Next week / AI review); on adds the In-progress section (four sections). Each week's structured summary is saved under `nt.storage` (`report:2026-W51`); 12 weeks are kept by default, configurable to 4 / 12 / 24, older weeks are dropped.
- **History**: past reports are listed and can be viewed or regenerated from that week's dates. Regenerating uses the real current time for "today"/overdue, never the start of that historical week. **Opening the page prefers this week's report; if this week has not been generated yet, it computes one on the spot** (so a new device or a new week never opens empty), and you can still press "Generate this week's report" manually.
- **Weekly reminder (optional, off by default)**: pick any **weekday** and **time** (Friday 18:00 by default). At that time the background generates this week's report, sends one notification, and schedules the next occurrence; saving settings reschedules immediately (turning it off cancels the old schedule); the switch is disabled where notifications are unsupported. Closing the app skips a missed run, so the page can still generate on demand.
- **Error log & feedback (optional, off by default)**: turn on "Show 'Error log & feedback'" in settings to display the block at the bottom of the report page only; it never appears on the settings page. Page errors, generate/save failures, AI failures, reminder scheduling failures and panel failures are recorded in `nt.storage` under `errorLog` (up to 30 entries, about 10 KB); every generation/panel calculation also saves the latest **statistics diagnostic** under `statsDiag` — week range and where the first day came from, scope config and whether the folder still exists, input counts (tasks/completions/dropped/repeating/deleted records), output counts (completed / in progress / overdue / next / panel X-Y), exclusion reasons, and title-free samples (task number/date/reason only). You can "Copy error log", "Open feedback page" (copies the log, then opens a new GitHub issue) or clear it. The log holds time, page, error text and plugin/environment facts (version, plugin ID, language, theme, layout, UA) only — no task titles — and is never uploaded automatically; review the textarea before sending.

## Settings

- Week starts on: Follow NextTodo (default) / Monday / Sunday
- Scope: all tasks / one folder (all by default)
- Tone: formal / concise / casual (headings only)
- AI recap: off by default; when on, task titles and dates are sent to your AI provider
- Weekly reminder: off by default; choose any weekday (Monday–Sunday) and time (Friday 18:00 by default); unavailable on the web
- Show "In progress / overdue": off by default; when on, shows the unfinished/overdue card and the Markdown section (the three top numbers always show)
- Show "Uncategorized" prefix: off by default; when on, copied text keeps the `【未分类】` tag
- Weeks to keep: 4 / 12 / 24 (12 by default)

## Data and permissions

- Only `read`, `ai` and `notify` are requested. No `network`, no `write`, no other permissions; no network requests and no changes to tasks or folders.
- `read` is used for tasks, folders, completion records and the change log. Delay analysis reads the structured `due` field (not the localized wording), checking at most the 60 most relevant recent edits. `nt.history` is `forbidden` when the user picks a folder scope, so delay analysis is skipped and the scope note is shown; report generation still works.
- "Follow NextTodo" reads `nt.data().prefs.week_start` (available since plugin API 1.2; falls back to Monday when absent).
- The plugin's own data is limited to `reviewConfig`, `report:YYYY-Www`, `errorLog` and `statsDiag` keys; `errorLog`/`statsDiag` store diagnostics only and do not intentionally record task titles.
- Large data: stats run in linear/sort time (about 14 ms for 4000 tasks in Node); history is capped by NextTodo's 1 MB per-plugin storage limit, so a huge week keeps only part of its rows while `totals` keeps the real counts (the history page says so; press Regenerate for the full content); the optional AI request sends at most 200 rows per section plus full totals.

## Development

```sh
npm install
npm test                         # unit tests + browser smoke (settings selects, generate, copy, history, panel, both languages)
npm run build                    # type-check and pack dist/plugin.zip
npm run check -- --strict        # install check and development rules
npm run dev                      # with NextTodo's developer mode, http://127.0.0.1:5174
```

The counting rules and real-data expectations live in [DESIGN.md](DESIGN.md).

Install `dist/plugin.zip` from Settings → Plugins → Add plugin → Install from file. Rebuild and reinstall after changing `plugin.json`.

## Publishing

1. `npm i -D @nexttodo/plugin@latest`, `npm run build`, `npm run check -- --strict`.
2. Self-check: `npx --yes --allow-git=root github:JunieXD/nexttodo-plugins check suibing06/nexttodo-weekly-review`.
3. Bump `version` in `plugin.json`, commit and push, then tag `v1.4.1` and push it; GitHub Actions publishes the Release with `plugin.zip`.
4. Open a PR to the community list changing only `plugins.json`, adding the self-check entry at the top with today's `added` date.

> Do not mix "Install from file" and the community install: they use different plugin IDs (`file/weekly-review` vs `suibing06/nexttodo-weekly-review`), and `nt.storage` is not shared, so past reports appear to be lost.
