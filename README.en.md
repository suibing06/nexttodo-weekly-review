# Weekly Review

[简体中文](README.md)

Turn a week of task history into a readable weekly review: one-line summary, three numbers and two short paragraphs in plain language, with repeated chores merged into one line and a copyable Markdown text for sharing. Offline by default — no AI call, no network — and everything comes from your own NextTodo.

| Report page | Card at the top of Next |
| :---: | :---: |
| ![The report page: summary, three numbers, two paragraphs and merged items](screenshots/01-report.jpg) | ![This week's completion card at the top of Next](screenshots/02-panel.jpg) |

Both are real NextTodo screens. Interface labels and the review copy on the card follow the interface language; task titles stay exactly as you wrote them.

## Features

- **One click**: generate a readable card — a one-line summary, three numbers (done / in progress / overdue), and two plain-language paragraphs ("How it went" and "What to watch next week"). Repeated chores merge into one line with a count and date span. Counting follows NextTodo's own Recap: every non-deleted completion record counts on its `done` day (each occurrence of a repeating task is here); a `done_at` finish also counts once, unless it is already represented by its ending record (the latest-`again` record on the task's current due date), so it is never double-counted. A task given up is not counted via `done_at`, and deleted completion records are not counted.
- **To do next week**: a fixed card under "Done this week" lists tasks due next week (the same source as the Markdown's third section); it hides itself when there is nothing due next week.
- **Do now (optional, off by default)**: unfinished tasks that have a start date set, regardless of whether that date has arrived. Turn on "Show 'Do now'" in settings.
- **Unfinished tasks (optional, off by default)**: unfinished tasks without a start date. Turn on "Show 'Unfinished tasks'" in settings. The two cards are mutually exclusive and together cover all unfinished tasks; the three numbers at the top always count.
- **Grouping and scope**: grouped by folder name; tasks without a folder go to "Uncategorized". Weeks start on Monday by default and can start on Sunday. Scope can be all tasks or one folder (with subfolders); when limited, a note says the data may be incomplete.
- **AI recap (optional, off by default)**: one `nt.ai.complete()` call asks for `summary / highlights / risks / next_focus` JSON for the recap part of the report text. When on, task titles and dates are sent to the AI provider configured in NextTodo and billed by that provider. Rate limits or failures show a toast and keep the plain template.
- **Copy and archive**: copies with `nt.device.copy` when available, otherwise selects a read-only textarea. Copied Markdown omits the `【未分类】` tag on uncategorized tasks by default (the on-page card never shows it); turn on "Show 'Uncategorized' prefix" in settings to keep it. Each week's structured summary is saved under `nt.storage` (`report:2026-W51`), about 2–5 KB; 12 weeks are kept by default, configurable to 4 / 12 / 24, older weeks are dropped.
- **History**: past reports are listed on the page and can be viewed or regenerated from that week's dates.
- **Card at the top of Next**: read-only "Done this week 12 / 18", not tappable (the platform has no API to open a plugin page from a panel).
- **Friday reminder (optional, off by default)**: the background schedules one generation and notification at 18:00 on Friday; the switch is disabled where notifications are unsupported. Closing the app skips a missed run, so the page can still generate on demand.

## Settings

- Week starts on: Monday / Sunday (Monday by default)
- Scope: all tasks / one folder (all by default)
- Tone: formal / concise / casual (headings only)
- AI recap: off by default; when on, task titles and dates are sent to your AI provider
- Friday reminder: off by default; unavailable on the web
- Show "Do now": off by default; when on, shows tasks with a start date set
- Show "Unfinished tasks": off by default; when on, shows tasks without a start date
- Show "Uncategorized" prefix: off by default; when on, copied text keeps the `【未分类】` tag
- Weeks to keep: 4 / 12 / 24 (12 by default)

## Data and permissions

- Only `read`, `ai` and `notify` are requested. No `network`, no `write`, no other permissions; no network requests and no changes to tasks or folders.
- `read` is used for tasks, folders, completion records and the change log. Delay analysis reads the structured `due` field (not the localized wording), checking at most the 60 most relevant recent edits. `nt.history` is `forbidden` when the user picks a folder scope, so delay analysis is skipped and the scope note is shown; report generation still works.
- The plugin's own data is limited to `reviewConfig` and `report:YYYY-Www` keys.

## Development

```sh
npm install
npm test                         # unit tests + browser smoke (settings selects, generate, copy, history, panel, both languages)
npm run build                    # type-check and pack dist/plugin.zip
npm run check -- --strict        # install check and development rules
npm run dev                      # with NextTodo's developer mode, http://127.0.0.1:5174
```

Install `dist/plugin.zip` from Settings → Plugins → Add plugin → Install from file. Rebuild and reinstall after changing `plugin.json`.

## Publishing

1. `npm i -D @nexttodo/plugin@latest`, `npm run build`, `npm run check -- --strict`.
2. Self-check: `npx --yes --allow-git=root github:JunieXD/nexttodo-plugins check suibing06/nexttodo-weekly-review`.
3. Bump `version` in `plugin.json`, commit and push, then tag `v1.0.0` and push it; GitHub Actions publishes the Release with `plugin.zip`.
4. Open a PR to the community list changing only `plugins.json`, adding the self-check entry at the top with today's `added` date.
