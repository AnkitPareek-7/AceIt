# AceIt // Tracker Terminal

A minimalist, terminal-inspired habit and daily quest tracker built with vanilla HTML, CSS, and ES modules, served locally with Express. All data lives in your browser's `localStorage` with zero accounts, no backend database, and built-in JSON/CSV backup tools.

## Features

### Protocols (Routine Matrix & Metrics)
- **Monthly LED Grid**: Track custom routines across every day of the month with sharp, high-contrast status cells.
- **Custom Cadence**: Choose active weekdays per routine (from 1 day/week to daily `7D`); off days stay dimmed and excluded from metrics.
- **Tracking Date**: Lock in an overall start date so earlier cells remain inactive and all metrics count forward from that day.
- **Per-Routine Streaks**: Live current streak badges appear beside each routine's cadence code (hover to view your best streak). Rest days never break a streak.
- **Three Progress Charts**:
  - **Week Index**: Completion rate for the selected week (`W1`–`W5`).
  - **Month Index**: Completion rate across active days in the visible month.
  - **Consistency Measure**: Cumulative completion rate since each routine's start (or tracking date), without penalizing today until checked.

### Daily Quests
- **Temporal Modes**:
  - **Today**: Full editable action list with a command-prompt input (`>`).
  - **Past Dates**: Read-only by default — click **Edit** to unlock toggling, adding, or dropping items (switches to **Done**), and automatically re-locks when navigating away.
  - **Future Dates**: Click **Plan Future Quest** to schedule items ahead without allowing premature check-offs.
- **Carry-Over**: One-click **Carry Over** copies unfinished quests from the most recent prior active day to today (with Undo).
- **Priority Flags**: Prefix any quest with `!` for high priority (`[!]`) or `~` for low priority (`[~]`). Items sort automatically by priority (high → normal → low).
- **Execution Metrics (2×2)**: Tracks completion rates for Active Day, Prior Active, Month total, and current Week total.

### Personalization & Data
- **Asset Color Picker**: Choose from 7 presets (default Lime `#18ff7c`) or pick any custom hex color to dynamically theme the entire terminal palette.
- **Display Preferences**: Toggle **CRT Scanlines** and the **Blinking Cursor** inside the **Color** dialog.
- **Backup & Export**: Open **Data** in the top bar to export/import full **JSON** backups or download routine history and streak stats as **CSV**.
- **Cross-Tab Sync & Undo**: Changes stay synced across open browser tabs, and destructive actions or carry-overs include an Undo toast.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus the Daily Quests prompt (or the **Edit** / **Plan** button when locked) |
| `[` / `]` | Step Daily Quests backward or forward one day |
| `{` / `}` | Step Protocols backward or forward one month |
| `T` | Jump both Protocols and Daily Quests back to today |
| `Ctrl+Z` / `Cmd+Z` | Undo the last removal or carry-over while the toast is visible |

*(Shortcuts are ignored while typing in inputs or when a dialog is open.)*

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+ recommended)

### Install & Run

```bash
npm install
npm start
```

Open `http://localhost:3000` in your browser.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Express server on port `3000` |
| `npm start` | Same as `dev` (`node server.js`) |
| `npm run build` | Run syntax validation on `server.js` |
| `npm run lint` | Run syntax checks across `server.js` and all `src/js/*.js` modules |

## Project Structure

```text
.
├── index.html
├── server.js
├── package.json
├── LICENSE
└── src
    ├── js
    │   ├── main.js           # Boot sequence, rollover, shortcuts & cross-tab sync
    │   ├── config.js         # Constants, storage keys, presets & shared helpers
    │   ├── storage.js        # Safe localStorage wrappers with JSON repair
    │   ├── feedback.js       # Undo/notice toasts & animation replay
    │   ├── accent.js         # Asset color presets, hex picker & live CSS derivation
    │   ├── prefs.js          # Scanlines & cursor display toggles
    │   ├── backup.js         # JSON backup/restore & CSV export
    │   ├── guide.js          # Guide & shortcuts modal wiring
    │   ├── routine-data.js   # Routine creation, cadence helpers & validation
    │   ├── routine-stats.js  # Schedule-aware rates & streak calculations
    │   ├── routines.js       # Monthly grid, charts, anchors & routine dialogs
    │   ├── focus-stats.js    # Daily Quests summary metrics
    │   └── focus-list.js     # Quests UI, temporal modes, carry-over & priorities
    └── styles
        ├── tokens.css        # Theme colors & typography tokens
        ├── layout.css        # Shell, masthead, pane title bars & controls
        ├── routines.css      # Protocol matrix, streak tags & metric cards
        ├── focus-list.css    # Daily Quests list, mode bars & 2×2 stats
        └── overlays.css      # Dialogs, weekday chips, toggles, toast & scrollbars
```

## License

Licensed under the terms in [LICENSE](./LICENSE).
