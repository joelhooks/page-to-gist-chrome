# Page to Gist (Chrome Extension)

A dead-simple Chrome Extension that converts the current page to Markdown and creates a GitHub Gist.

What it does:

- One-click (click the extension icon)
- Extracts readable content (Readability) + converts to Markdown (Turndown)
- Creates a gist with:
  - `page.md` (captured Markdown)
  - `meta.json` (title, URL, timestamp, flags)
- Copies the **raw Markdown URL** to your clipboard (so you can paste it into an AI agent)

## Install (dev)

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this folder: `page-to-gist-chrome/`

## Configure

Open the extension’s **Options** page and paste a GitHub token.

Token requirements:

- Classic PAT: enable `gist` scope
- Fine-grained PAT: grant Gists read/write

## Usage

1. Visit any `http(s)` page
2. Click the extension icon

You’ll get a Chrome notification, and the raw Markdown URL will be copied to your clipboard.
Click the notification to open the raw Markdown URL (or gist) in a new tab.

## Notes / limitations

- Some pages are huge. This extension truncates Markdown to ~5MB to avoid GitHub API / payload pain.
- `chrome://` pages, the Chrome Web Store, and some restricted URLs can’t be script-injected.
- Don’t gist private pages unless you mean it.

## Roadmap ideas (if you want to level it up)

- Selection mode: gist only the selected text
- Screenshot + Markdown pairing
- Add a context menu: “Create Markdown gist from page”
- Add a “copy Jina reader URL” mode (no token required)
