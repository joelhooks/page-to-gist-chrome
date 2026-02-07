# Decisions

## 2026-02-07

- Use Chrome Extension Manifest V3.
- No build step (plain HTML/JS/CSS) for fast iteration.
- Store GitHub token in `chrome.storage.sync` to keep UX simple across machines.
- Capture full page DOM via `document.documentElement.outerHTML`.
- Truncate captured HTML to ~5MB to reduce GitHub API failures on massive pages.
