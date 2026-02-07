const STORAGE_KEYS = {
  token: 'githubToken',
  isPublic: 'gistIsPublic',
  outputMode: 'outputMode',
  readerBaseUrl: 'readerBaseUrl',
  autoOpen: 'autoOpen'
};

const DEFAULTS = {
  [STORAGE_KEYS.token]: '',
  [STORAGE_KEYS.isPublic]: false,
  [STORAGE_KEYS.outputMode]: 'reader',
  [STORAGE_KEYS.readerBaseUrl]: 'https://r.jina.ai',
  [STORAGE_KEYS.autoOpen]: false
};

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

function setStatus(text) {
  $('status').textContent = text;
}

function normalizeBaseUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return DEFAULTS[STORAGE_KEYS.readerBaseUrl];

  let out = raw;
  if (!/^https?:\/\//i.test(out)) out = `https://${out}`;
  out = out.replace(/\/+$/g, '');
  return out;
}

function updateVisibility() {
  const mode = $('outputMode').value;
  $('readerSettings').classList.toggle('hidden', mode !== 'reader');
  $('gistSettings').classList.toggle('hidden', mode !== 'gist');
}

async function load() {
  const stored = await chromeAsync((cb) =>
    chrome.storage.sync.get(
      {
        ...DEFAULTS
      },
      cb
    )
  );

  $('token').value = stored[STORAGE_KEYS.token] || '';
  $('isPublic').checked = Boolean(stored[STORAGE_KEYS.isPublic]);
  $('outputMode').value = stored[STORAGE_KEYS.outputMode] || DEFAULTS[STORAGE_KEYS.outputMode];
  $('readerBaseUrl').value = stored[STORAGE_KEYS.readerBaseUrl] || DEFAULTS[STORAGE_KEYS.readerBaseUrl];
  $('autoOpen').checked = Boolean(stored[STORAGE_KEYS.autoOpen]);

  updateVisibility();
  setStatus('Loaded.');
}

async function save() {
  const token = $('token').value.trim();
  const isPublic = $('isPublic').checked;
  const outputMode = $('outputMode').value === 'gist' ? 'gist' : 'reader';
  const readerBaseUrl = normalizeBaseUrl($('readerBaseUrl').value);
  const autoOpen = $('autoOpen').checked;

  await chromeAsync((cb) =>
    chrome.storage.sync.set(
      {
        [STORAGE_KEYS.token]: token,
        [STORAGE_KEYS.isPublic]: isPublic,
        [STORAGE_KEYS.outputMode]: outputMode,
        [STORAGE_KEYS.readerBaseUrl]: readerBaseUrl,
        [STORAGE_KEYS.autoOpen]: autoOpen
      },
      cb
    )
  );

  setStatus('Saved.');
}

async function clearToken() {
  await chromeAsync((cb) =>
    chrome.storage.sync.set(
      {
        [STORAGE_KEYS.token]: ''
      },
      cb
    )
  );
  $('token').value = '';
  setStatus('Token cleared.');
}

function toggleTokenVisibility() {
  const input = $('token');
  const btn = $('toggleToken');

  if (input.type === 'password') {
    input.type = 'text';
    btn.textContent = 'Hide';
  } else {
    input.type = 'password';
    btn.textContent = 'Show';
  }
}

$('save').addEventListener('click', () => {
  save().catch((e) => setStatus(`Save failed: ${e?.message || e}`));
});

$('clear').addEventListener('click', () => {
  clearToken().catch((e) => setStatus(`Clear failed: ${e?.message || e}`));
});

$('toggleToken').addEventListener('click', toggleTokenVisibility);
$('outputMode').addEventListener('change', () => {
  updateVisibility();
});

load().catch((e) => setStatus(`Load failed: ${e?.message || e}`));
