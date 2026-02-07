# Page to Gist (Chrome Extension)

A dead-simple Chrome Extension that gives you a Markdown URL for the current page (so an AI agent can read it).

What it does:

- One-click (click the extension icon)
- Two output modes:
  - **Reader URL** (no token): copies a URL like `https://r.jina.ai/https://example.com`
  - **Gist snapshot** (token): extracts readable content (Readability) + converts to Markdown (Turndown), then creates a gist
- Copies the resulting URL to your clipboard

## Install (dev)

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this folder: `page-to-gist-chrome/`

## Configure

Open the extension's **Options** page.

- Output mode:
  - `Copy reader URL` works immediately (no GitHub token)
  - `Create Markdown gist snapshot` requires a GitHub token

Token requirements:

- Classic PAT: enable `gist` scope
- Fine-grained PAT: grant Gists read/write

## Usage

1. Visit any `http(s)` page
2. Click the extension icon

You'll get a Chrome notification, and the URL will be copied to your clipboard.
Click the notification to open it in a new tab.

## Notes / limitations

- Some pages are huge. This extension truncates Markdown to ~5MB to avoid GitHub API / payload pain.
- `chrome://` pages, the Chrome Web Store, and some restricted URLs can't be script-injected.
- Reader URL mode depends on the reader service you point it at (by default: `https://r.jina.ai`).
- Gist snapshot mode captures what you can access in your browser. Don't gist private pages unless you mean it.

## Roadmap ideas (if you want to level it up)

- Selection mode: gist only the selected text
- Screenshot + Markdown pairing
- Add a context menu: "Create Markdown gist from page"
- Add a short-link mode (store and serve from your own domain)
