const STORAGE_KEYS = {
  token: 'githubToken',
  isPublic: 'gistIsPublic'
};

const DEFAULTS = {
  [STORAGE_KEYS.isPublic]: false
};

const MAX_BYTES = 5 * 1024 * 1024; // Keep payloads reasonable. Big pages can get stupid.

function $(id) {
  return document.getElementById(id);
}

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

function setStatus(text, { isError = false } = {}) {
  const el = $('status');
  el.textContent = text;
  el.classList.toggle('error', isError);
}

function setGistLink(url) {
  const a = $('gistLink');
  if (!url) {
    a.style.display = 'none';
    a.textContent = ' ';
    a.href = '#';
    return;
  }
  a.style.display = 'block';
  a.textContent = url;
  a.href = url;
}

async function getActiveTab() {
  const tabs = await chromeAsync((cb) =>
    chrome.tabs.query({ active: true, currentWindow: true }, cb)
  );
  return tabs?.[0];
}

async function getSettings() {
  const stored = await chromeAsync((cb) =>
    chrome.storage.sync.get(
      {
        [STORAGE_KEYS.token]: undefined,
        ...DEFAULTS
      },
      cb
    )
  );
  return {
    token: stored[STORAGE_KEYS.token],
    isPublic: stored[STORAGE_KEYS.isPublic]
  };
}

async function openOptions() {
  if (chrome.runtime.openOptionsPage) {
    await chromeAsync((cb) => chrome.runtime.openOptionsPage(cb));
    return;
  }
  // Fallback: should not be needed.
  window.open(chrome.runtime.getURL('options.html'));
}

async function capturePage(tabId) {
  const results = await chromeAsync((cb) =>
    chrome.scripting.executeScript(
      {
        target: { tabId },
        args: [MAX_BYTES],
        func: (maxBytes) => {
          const approxBytes = (str) => new TextEncoder().encode(str).length;

          const truncateToBytes = (str, limit) => {
            if (approxBytes(str) <= limit) return { content: str, truncated: false };

            // Binary search max prefix that fits.
            let lo = 0;
            let hi = str.length;
            while (lo < hi) {
              const mid = Math.ceil((lo + hi) / 2);
              const slice = str.slice(0, mid);
              if (approxBytes(slice) <= limit) lo = mid;
              else hi = mid - 1;
            }

            return { content: str.slice(0, lo), truncated: true };
          };

          const rawHtml = document.documentElement ? document.documentElement.outerHTML : '';
          const { content, truncated } = truncateToBytes(rawHtml, maxBytes);

          return {
            title: document.title,
            url: location.href,
            html: content,
            truncated
          };
        }
      },
      cb
    )
  );

  const [{ result }] = results;

  return result;
}

function buildMeta({ title, url, truncated }) {
  const now = new Date().toISOString();
  const truncNote = truncated
    ? `\n\nNOTE: HTML was truncated to ${MAX_BYTES} bytes because some pages are enormous.`
    : '';

  return [
    `# Page Capture`,
    ``,
    `- Title: ${title || '(no title)'}`,
    `- URL: ${url}`,
    `- Captured: ${now}`,
    truncNote
  ]
    .join('\n')
    .trim();
}

async function createGist({ token, isPublic, title, url, html, truncated }) {
  const description = `Page capture: ${title || url}`;

  const payload = {
    description,
    public: Boolean(isPublic),
    files: {
      'page.html': { content: html },
      'meta.md': { content: buildMeta({ title, url, truncated }) }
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

async function main() {
  setStatus('Loading…');
  setGistLink(null);

  $('openOptions').addEventListener('click', openOptions);

  let tab;
  try {
    tab = await getActiveTab();
  } catch (e) {
    setStatus(`Could not read active tab.\n${e?.message || e}`, { isError: true });
    $('createGist').disabled = true;
    return;
  }

  $('tabTitle').textContent = tab?.title || '(no title)';
  $('tabUrl').textContent = tab?.url || '(no url)';

  const settings = await getSettings();
  $('visibility').textContent = settings.isPublic ? 'public' : 'secret';

  if (!settings.token) {
    setStatus('Missing GitHub token. Open Options and paste a token with gist access.', {
      isError: true
    });
    $('createGist').textContent = 'Open Options';
    $('createGist').addEventListener('click', openOptions);
    return;
  }

  setStatus('Ready.');

  $('createGist').addEventListener('click', async () => {
    setGistLink(null);
    $('createGist').disabled = true;

    try {
      const active = await getActiveTab();
      if (!active?.id) throw new Error('No active tab id.');
      if (!active?.url || !/^https?:\/\//.test(active.url)) {
        throw new Error(`This tab URL is not capturable: ${active?.url || '(unknown)'}`);
      }

      setStatus('Capturing page DOM…');
      const captured = await capturePage(active.id);

      const safeHtml = captured?.html || '';
      const truncated = Boolean(captured?.truncated);

      setStatus('Creating gist…');
      const gist = await createGist({
        token: settings.token,
        isPublic: settings.isPublic,
        title: captured?.title || active.title,
        url: captured?.url || active.url,
        html: safeHtml,
        truncated
      });

      const gistUrl = gist?.html_url;
      setStatus(truncated ? 'Gist created (truncated HTML).' : 'Gist created.');
      setGistLink(gistUrl);

      if (gistUrl) {
        await chromeAsync((cb) => chrome.tabs.create({ url: gistUrl }, cb));
      }
    } catch (e) {
      setStatus(e?.message || String(e), { isError: true });
    } finally {
      $('createGist').disabled = false;
    }
  });
}

main();
