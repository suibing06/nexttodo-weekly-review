# Weekly Review

[简体中文](README.md)

Turn a week of task history into a copy-ready Markdown review: completed, in-progress and next-week tasks are grouped by folder automatically, with an optional AI recap grounded in your own data. The default is offline — no AI call, no network — and everything comes from your own NextTodo.

| Report page | Card at the top of Next |
| :---: | :---: |
| ![The report page with Markdown preview and history](screenshots/01-report.jpg) | ![This week's completion card at the top of Next](screenshots/02-panel.jpg) |

Both are real NextTodo screens. The English UI translates labels only; the report's wording follows the tone setting.

## Features

- **One click**: generate a four-section Markdown report — completed this week, in progress, next week, and review. Completion records include tasks finished this week, including records of tasks that were since deleted.
- **Grouping and scope**: grouped by folder name; tasks without a folder go to "Uncategorized". Weeks start on Monday by default and can start on Sunday. Scope can be all tasks or one folder (with subfolders); when limited, a note says the data may be incomplete.
- **AI recap (optional, off by default)**: one `nt.ai.complete()` call asks for `summary / highlights / risks / next_focus` JSON and renders it in section four. When on, task titles and dates are sent to the AI provider configured in NextTodo and billed by that provider. Rate limits or failures show a toast and keep the plain template.
- **Copy and archive**: copies with `nt.device.copy` when available, otherwise selects a read-only textarea. Each week's structured summary is saved under `nt.storage` (`report:2026-W51`), about 2–5 KB; 12 weeks are kept by default, configurable to 4 / 12 / 24, older weeks are dropped.
- **History**: past reports are listed on the page and can be viewed or regenerated from that week's dates.
- **Card at the top of Next**: read-only "Done this week 12 / 18". Tapping it tries to open the plugin page; clients that cannot open a page from a panel show a hint instead.
- **Friday reminder (optional, off by default)**: the background schedules one generation and notification at 18:00 on Friday; the switch is disabled where notifications are unsupported. Closing the app skips a missed run, so the page can still generate on demand.

## Settings

- Week starts on: Monday / Sunday (Monday by default)
- Scope: all tasks / one folder (all by default)
- Tone: formal / concise / casual (headings only)
- AI recap: off by default; when on, task titles and dates are sent to your AI provider
- Friday reminder: off by default; unavailable on the web
- Weeks to keep: 4 / 12 / 24 (12 by default)

## Data and permissions

- Only `read`, `ai` and `notify` are requested. No `network`, no `write`, no other permissions; no network requests and no changes to tasks or folders.
- `read` is used for tasks, folders, completion records and the change log. `nt.history` is `forbidden` when the user picks a folder scope, so delay analysis is skipped and the scope note is shown; report generation still works.
- The plugin's own data is limited to `reviewConfig` and `report:YYYY-Www` keys.

## Development

```sh
npm install
npm test                         # pure functions: week ranges, grouping, AI parsing, retention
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
