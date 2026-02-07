const STORAGE_KEYS = {
  token: 'githubToken',
  isPublic: 'gistIsPublic',
  outputMode: 'outputMode',
  readerBaseUrl: 'readerBaseUrl',
  autoOpen: 'autoOpen'
};

const LOCAL_KEYS = {
  lastRawMarkdownUrl: 'lastRawMarkdownUrl',
  lastGistUrl: 'lastGistUrl'
};

const DEFAULTS = {
  [STORAGE_KEYS.token]: '',
  [STORAGE_KEYS.isPublic]: false,
  [STORAGE_KEYS.outputMode]: 'reader',
  [STORAGE_KEYS.readerBaseUrl]: 'https://r.jina.ai',
  [STORAGE_KEYS.autoOpen]: false
};

const FILE_NAME = 'page.md';
const MAX_MD_BYTES = 5 * 1024 * 1024;
const NOTIFICATION_ID = 'page-to-gist';

function chromeAsync(register) {
  return new Promise((resolve, reject) => {
    try {
      register((result) => {
        const err = chrome.runtime.lastError;
        if (err) reject(new Error(err.message));
        else resolve(result);
      });
    } catch (e) {
      reject(e);
    }
  });
}

function normalizeBaseUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return DEFAULTS[STORAGE_KEYS.readerBaseUrl];

  let out = raw;
  if (!/^https?:\/\//i.test(out)) out = `https://${out}`;
  out = out.replace(/\/+$/g, '');
  return out;
}

function buildReaderUrl(baseUrl, currentUrl) {
  const base = normalizeBaseUrl(baseUrl);
  const url = String(currentUrl || '').trim();
  if (!url) return '';

  if (base.includes('{url}')) return base.replace('{url}', encodeURIComponent(url));
  if (base.endsWith('=')) return `${base}${encodeURIComponent(url)}`;

  return `${base}/${url}`;
}

async function getSettings() {
  const stored = await chromeAsync((cb) =>
    chrome.storage.sync.get(
      DEFAULTS,
      cb
    )
  );

  return {
    token: stored[STORAGE_KEYS.token],
    isPublic: stored[STORAGE_KEYS.isPublic],
    outputMode: stored[STORAGE_KEYS.outputMode],
    readerBaseUrl: stored[STORAGE_KEYS.readerBaseUrl],
    autoOpen: stored[STORAGE_KEYS.autoOpen]
  };
}

async function setLastUrls({ rawMarkdownUrl, gistUrl }) {
  await chromeAsync((cb) =>
    chrome.storage.local.set(
      {
        [LOCAL_KEYS.lastRawMarkdownUrl]: rawMarkdownUrl,
        [LOCAL_KEYS.lastGistUrl]: gistUrl
      },
      cb
    )
  );
}

async function getLastUrls() {
  const stored = await chromeAsync((cb) =>
    chrome.storage.local.get(
      {
        [LOCAL_KEYS.lastRawMarkdownUrl]: '',
        [LOCAL_KEYS.lastGistUrl]: ''
      },
      cb
    )
  );

  return {
    rawMarkdownUrl: stored[LOCAL_KEYS.lastRawMarkdownUrl],
    gistUrl: stored[LOCAL_KEYS.lastGistUrl]
  };
}

async function notify({ title, message }) {
  const iconUrl = chrome.runtime.getURL('icons/icon128.png');

  try {
    await chromeAsync((cb) =>
      chrome.notifications.create(
        NOTIFICATION_ID,
        {
          type: 'basic',
          iconUrl,
          title,
          message
        },
        cb
      )
    );
  } catch {
    // Notifications can be disabled by the user; don't break the workflow.
  }
}

async function openOptions() {
  if (chrome.runtime.openOptionsPage) {
    await chromeAsync((cb) => chrome.runtime.openOptionsPage(cb));
    return;
  }
  // Fallback.
  await chromeAsync((cb) => chrome.tabs.create({ url: chrome.runtime.getURL('options.html') }, cb));
}

async function getActiveTab() {
  const tabs = await chromeAsync((cb) =>
    chrome.tabs.query({ active: true, currentWindow: true }, cb)
  );
  return tabs?.[0];
}

async function ensureOffscreenDocument() {
  // Prefer runtime.getContexts when available.
  if (chrome.runtime.getContexts) {
    try {
      // getContexts/offscreen are newer APIs and tend to be Promise-based.
      const contexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
        documentUrls: [chrome.runtime.getURL('offscreen.html')]
      });

      if (Array.isArray(contexts) && contexts.length > 0) return;
    } catch {
      // If this fails, we'll just attempt to create the doc below.
    }
  }

  // If createDocument is not available, we can't do offscreen clipboard.
  if (!chrome.offscreen?.createDocument) return;

  try {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: [chrome.offscreen?.Reason?.CLIPBOARD || 'CLIPBOARD'],
      justification: 'Copy generated raw Markdown URL to clipboard.'
    });
  } catch (e) {
    // If it already exists, Chrome can throw. That's fine.
    // We'll just proceed with sending a message.
  }
}

async function closeOffscreenDocument() {
  if (!chrome.offscreen?.closeDocument) return;

  try {
    await chrome.offscreen.closeDocument();
  } catch {
    // ignore
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function copyToClipboard(text) {
  await ensureOffscreenDocument();

  const send = () =>
    chromeAsync((cb) =>
      chrome.runtime.sendMessage(
        {
          type: 'COPY_TO_CLIPBOARD',
          text
        },
        cb
      )
    );

  let res;
  try {
    res = await send();
  } catch (e) {
    // Offscreen doc creation can be async without a callback. Give it a beat.
    await sleep(150);
    res = await send();
  }

  await closeOffscreenDocument();

  if (!res?.ok) {
    throw new Error(res?.error || 'Clipboard copy failed.');
  }
}

async function injectExtractor(tabId) {
  await chromeAsync((cb) =>
    chrome.scripting.executeScript(
      {
        target: { tabId },
        files: [
          'vendor/Readability.js',
          'vendor/turndown.js',
          'vendor/turndown-plugin-gfm.js',
          'content/extract_markdown.js'
        ]
      },
      cb
    )
  );
}

async function extractMarkdownFromTab(tabId) {
  await injectExtractor(tabId);

  const results = await chromeAsync((cb) =>
    chrome.scripting.executeScript(
      {
        target: { tabId },
        args: [MAX_MD_BYTES],
        func: (maxBytes) => {
          if (typeof window.__pageToGistExtractMarkdown !== 'function') {
            throw new Error('Markdown extractor was not injected.');
          }
          return window.__pageToGistExtractMarkdown(maxBytes);
        }
      },
      cb
    )
  );

  return results?.[0]?.result;
}

async function createGist({ token, isPublic, title, url, markdown, truncated, usedReadability }) {
  const description = `Markdown capture: ${title || url}`;

  const meta = {
    title: title || null,
    url,
    capturedAt: new Date().toISOString(),
    truncated: Boolean(truncated),
    usedReadability: Boolean(usedReadability)
  };

  const payload = {
    description,
    public: Boolean(isPublic),
    files: {
      [FILE_NAME]: { content: markdown },
      'meta.json': { content: JSON.stringify(meta, null, 2) + '\n' }
    }
  };

  const res = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    let details = '';
    try {
      const data = await res.json();
      details = data?.message ? `\n\nGitHub: ${data.message}` : '';
      if (Array.isArray(data?.errors) && data.errors.length) {
        details += `\nErrors: ${JSON.stringify(data.errors)}`;
      }
    } catch {
      // ignore
    }

    throw new Error(`GitHub API error (${res.status} ${res.statusText}).${details}`);
  }

  return await res.json();
}

async function openUrlInNewTab(url) {
  if (!url) return;
  await chromeAsync((cb) => chrome.tabs.create({ url }, cb));
}

async function handleClick() {
  const tab = await getActiveTab();

  if (!tab?.id) {
    await notify({ title: 'Page to Gist', message: 'No active tab found.' });
    return;
  }

  if (!tab?.url || !/^https?:\/\//.test(tab.url)) {
    await notify({
      title: 'Page to Gist',
      message: `Can't capture this tab: ${tab?.url || '(unknown url)'}`
    });
    return;
  }

  const settings = await getSettings();

  if (settings.outputMode === 'reader') {
    const readerUrl = buildReaderUrl(settings.readerBaseUrl, tab.url);
    if (!readerUrl) {
      await notify({ title: 'Page to Gist', message: 'Could not build a reader URL.' });
      return;
    }

    await setLastUrls({ rawMarkdownUrl: readerUrl, gistUrl: '' });

    try {
      await copyToClipboard(readerUrl);
      await notify({ title: 'Page to Gist', message: 'Copied Markdown reader URL to clipboard.' });
    } catch {
      await notify({
        title: 'Page to Gist',
        message: 'Reader URL ready. Clipboard copy failed. Opening it...'
      });
      await openUrlInNewTab(readerUrl);
      return;
    }

    if (settings.autoOpen) {
      await openUrlInNewTab(readerUrl);
    }

    return;
  }

  if (!settings.token) {
    await notify({
      title: 'Page to Gist',
      message: 'Missing GitHub token for gist mode. Open Options to set one.'
    });
    await openOptions();
    return;
  }

  await notify({ title: 'Page to Gist', message: 'Converting page to Markdown...' });

  const extracted = await extractMarkdownFromTab(tab.id);
  const title = extracted?.title || tab.title || '(no title)';
  const url = extracted?.url || tab.url;
  const markdown = extracted?.markdown || '';

  if (!markdown.trim()) {
    await notify({ title: 'Page to Gist', message: 'Markdown extraction returned empty content.' });
    return;
  }

  await notify({ title: 'Page to Gist', message: 'Creating gist...' });

  const gist = await createGist({
    token: settings.token,
    isPublic: settings.isPublic,
    title,
    url,
    markdown,
    truncated: extracted?.truncated,
    usedReadability: extracted?.usedReadability
  });

  const rawMarkdownUrl = gist?.files?.[FILE_NAME]?.raw_url;
  const gistUrl = gist?.html_url;

  await setLastUrls({ rawMarkdownUrl: rawMarkdownUrl || '', gistUrl: gistUrl || '' });

  try {
    if (rawMarkdownUrl) {
      await copyToClipboard(rawMarkdownUrl);
    }

    const msgParts = [];
    msgParts.push('Copied raw Markdown URL to clipboard.');
    if (extracted?.truncated) msgParts.push('Content was truncated.');

    await notify({ title: 'Page to Gist', message: msgParts.join(' ') });

    if (settings.autoOpen) {
      await openUrlInNewTab(rawMarkdownUrl || gistUrl);
    }
  } catch (e) {
    // Clipboard can be flaky depending on Chrome constraints.
    await notify({
      title: 'Page to Gist',
      message: 'Gist created. Clipboard copy failed. Opening gist...'
    });

    await openUrlInNewTab(gistUrl || rawMarkdownUrl);
  }
}

chrome.action.onClicked.addListener(() => {
  // MV3 service workers don't like uncaught rejections.
  handleClick().catch(async (e) => {
    await notify({ title: 'Page to Gist', message: e?.message || String(e) });
  });
});

chrome.notifications.onClicked.addListener(() => {
  getLastUrls()
    .then(({ rawMarkdownUrl, gistUrl }) => openUrlInNewTab(rawMarkdownUrl || gistUrl))
    .catch(() => {});
});
