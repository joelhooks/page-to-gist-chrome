# Page to Gist (Chrome Extension)

A dead-simple Chrome Extension that captures the current page’s HTML and creates a GitHub Gist.

What it does:

- Grabs the active tab’s `document.documentElement.outerHTML`
- Creates a gist with:
  - `page.html` (captured HTML)
  - `meta.md` (title, URL, timestamp)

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
2. Click the extension
3. Hit **Create Gist**

It will open the created gist in a new tab.

## Notes / limitations

- Some pages are huge. This extension truncates HTML to ~5MB to avoid GitHub API / payload pain.
- `chrome://` pages, the Chrome Web Store, and some restricted URLs can’t be script-injected.
- Don’t gist private pages unless you mean it.

## Roadmap ideas (if you want to level it up)

- Readability mode: gist the article content (Markdown) instead of full DOM garbage
- Selection mode: gist only the selected text
- Screenshot + HTML pairing
- Add a context menu: “Create Gist from page”

