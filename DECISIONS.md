# Decisions

## 2026-02-07

- Use Chrome Extension Manifest V3.
- No build step (plain HTML/JS/CSS) for fast iteration.
- Store GitHub token in `chrome.storage.sync` to keep UX simple across machines.
- One-click capture via `chrome.action.onClicked` (no popup).
- Convert page to Markdown using Readability (`@mozilla/readability`) + Turndown (GFM plugin).
- Truncate generated Markdown to ~5MB to reduce GitHub API failures on massive pages.
- Copy the raw Markdown URL to clipboard via an MV3 offscreen document.
- Provide an optional tokenless \"reader URL\" mode (configurable base URL, default `https://r.jina.ai`).
